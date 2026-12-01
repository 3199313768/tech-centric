import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * 样式契约测试统一入口。
 * 样式已经拆到 tokens / keyframes / base / components，测试不能再只读 globals.css。
 */
const STYLE_FILES = [
  'src/app/styles/tokens.css',
  'src/app/styles/keyframes.css',
  'src/app/styles/base.css',
  'src/app/styles/components.css',
  'src/app/globals.css',
]

export function readAllStyles(): string {
  return STYLE_FILES.map((file) => readFileSync(resolve(process.cwd(), file), 'utf8')).join('\n')
}
