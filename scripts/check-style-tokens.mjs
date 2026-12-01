#!/usr/bin/env node
/**
 * 样式 Token 守门脚本
 *
 * 目的：在 CI / 本地提前发现三类回归：
 * 1. 新增或残留 `var(--color-*)` 旧变量（Legacy 已删除）
 * 2. `var(--sg-*)` 引用了不存在的 token（拼写错误）
 * 3. 组件里出现硬编码 hex（3D/SVG 插画白名单除外）
 *
 * 用法：pnpm check:tokens
 * 退出码：0 = 通过（允许 warning）；1 = 有 error
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const TOKEN_FILES = [
  'src/shared/styles/tokens.css',
  'src/shared/styles/base.css',
  'src/shared/styles/components.css',
  'src/shared/styles/globals.css',
]
const HEX_ALLOWLIST = new Set([
  'src/features/portfolio/components/landing/DioramaScene.tsx',
  'src/features/portfolio/components/shell/SpiritCursor.tsx',
])
// 由 JS 在运行时写入的自定义属性，不要求在 CSS 里定义
const DYNAMIC_VAR_PREFIXES = ['--sg-diorama-', '--sg-heat']

/**
 * 有意保留、但没有独立样式的布局钩子。
 * 它们要么由子元素样式撑起布局，要么是骨架/内联样式的容器；
 * 新增类不能直接加到这里，必须先确认真的是空钩子。
 */
const KNOWN_CLASS_HOOKS = new Set([
  'oxygen-admin-toolbar__search', // 后台 Oxygen 工具栏，阶段 4 处理
  'sg-about-contact', // 关于页 section，子元素已有样式
  'sg-changelog-item__head', // 更新日志 header，h2/meta 已有样式
  'sg-home-skeleton', // 首页骨架容器
  'sg-resource-form-panel', // 面板样式走内联 style
  'sg-showcase-group', // 展柜分组，父级 gap 控制
  'sg-skeleton-herb-entry', // 骨架布局钩子
  'sg-skeleton-kb-sidebar', // 骨架布局钩子
  'sg-skeleton-rail__line', // 骨架布局钩子（尺寸由 --title/--meta 提供）
  'sg-skeleton-workshop-card', // 骨架布局钩子
  'sg-skeleton-workshop-panel', // 骨架布局钩子
  'sg-stats-bar-item', // 统计条 item，父级 gap 控制
  'sg-studio-links', // 工作台快捷入口 section
  'sg-studio__hero', // 工作台 header
  'sg-vibe-detail__actions', // 详情操作区，子按钮已有样式
  'sg-workflow-command__group', // 工作流命令面板，正在迭代
  'sg-workshop-section', // 技能工坊 section
])

/** 递归收集 src 下的样式与组件文件 */
function collectFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git'].includes(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...collectFiles(full))
    else if (/\.(css|tsx|ts)$/.test(entry.name)) out.push(full)
  }
  return out
}

const files = collectFiles(join(ROOT, 'src'))
const cssText = TOKEN_FILES.map((file) => readFileSync(join(ROOT, file), 'utf8')).join('\n')

/** 收集 CSS 自定义属性定义 */
const definedVars = new Set()
for (const line of cssText.split('\n')) {
  const match = line.match(/^\s*(--[\w-]+)\s*:/)
  if (match) definedVars.add(match[1])
}

/** 收集 sg-* / oxygen-* / spirit-* 类定义 */
const definedClasses = new Set()
for (const match of cssText.matchAll(/\.([a-zA-Z][\w-]*)/g)) {
  const name = match[1]
  if (name.startsWith('sg-') || name.startsWith('oxygen-') || name.startsWith('spirit-')) {
    definedClasses.add(name)
  }
}

const errors = []
const warnings = []

for (const file of files) {
  const rel = relative(ROOT, file)
  const text = readFileSync(file, 'utf8')

  // 1. Legacy 变量
  for (const match of text.matchAll(/var\((--color-[\w-]+)/g)) {
    errors.push(`${rel}: 使用了已删除的旧变量 ${match[1]}`)
  }

  if (!file.endsWith('.css') && !file.endsWith('.tsx')) continue

  // 2. 未定义的 sg-* token
  for (const match of text.matchAll(/var\((--sg-[\w-]+)/g)) {
    const name = match[1]
    if (definedVars.has(name)) continue
    if (DYNAMIC_VAR_PREFIXES.some((prefix) => name.startsWith(prefix))) continue
    errors.push(`${rel}: ${name} 未在 tokens.css / globals.css 中定义`)
  }

  if (!file.endsWith('.tsx')) continue

  // 3. 组件硬编码 hex（插画白名单除外）
  if (!HEX_ALLOWLIST.has(rel)) {
    for (const match of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
      errors.push(`${rel}: 硬编码颜色 ${match[0]}（请改用角色变量或加入白名单）`)
    }
  }

  // 4. className 里引用了未定义的 sg-* 类（warning，不阻断）
  for (const match of text.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
    const raw = match[1] ?? match[2] ?? ''
    for (const name of raw.matchAll(/[a-zA-Z][\w-]*/g)) {
      const cls = name[0]
      if (!cls.startsWith('sg-') || cls.endsWith('--')) continue
      if (!definedClasses.has(cls) && !KNOWN_CLASS_HOOKS.has(cls)) {
        errors.push(`${rel}: className 里的 ${cls} 没有 CSS 定义`)
      }
    }
  }
}

console.log(`Token 定义：${definedVars.size} 个；类定义：${definedClasses.size} 个`)

if (warnings.length) {
  console.log(`\n⚠️  ${warnings.length} 个 warning：`)
  for (const warning of [...new Set(warnings)]) console.log(`  - ${warning}`)
}

if (errors.length) {
  console.error(`\n❌ ${errors.length} 个 error：`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}

console.log('\n✅ 样式 token 检查通过')
