# 样式 Token 迁移计划

> 目标：让颜色、边框、圆角只有一套“按用途命名”的出口，旧变量保留兼容但不再新增。
>
> 规范入口：[前端代码规范 C1](./前端代码规范.md#c1-spiritgarden-样式体系)
>
> 进度：**阶段 1–5 完成（2026-12-01）**。阶段 4 保留 Primitive 兼容层；剩余 52 处 hex 为登录页插画、hero 渐变与模块分类色。

## 1. 为什么要做

当前样式变量不是“没有规范”，而是规范之外还并存着几套历史命名：

- `--sg-*`：SpiritGarden 主体系，约 60 个（含模块级）
- `--color-*`：早期语义层，约 52 个，大量与 `--sg-*` 重复
- `--background` / `--foreground`：Tailwind / shadcn 入口
- `--sg-admin-*` + `--oxygen-*`：后台独立体系

由此带来四类问题：

1. **同名不同义**：`--color-cyan` 实际是绿色，`--sg-green-deep` 在暗色下变成浅绿。
2. **同义不同名**：页面底色同时有 `--background`、`--color-bg`、`--sg-cream`、`--color-paper`。
3. **半迁移留下的悬空变量**：`--sg-text-secondary`、`--sg-surface-elevated`、`--sg-border-subtle` 等只在 `.sg-admin` 内定义，却被站点页面使用，导致背景透明、边框变成 `currentColor`。
4. **死 token / 死类 / 硬编码**：约 19 个 token 无引用；静态扫描约 35 个类“用了但没定义”；TSX 里仍有 48 处 hex。

## 2. 目标：两层模型（Legacy 已删除）

```
Primitives（原始值） → Roles（语义角色） → 组件类 / Tailwind utility
```

| 层 | 命名 | 规则 |
|----|------|------|
| Primitives | `--sg-green-deep`、`--sg-cream`、`--sg-paper`、`--sg-ink` | 只允许在 Token 区引用，业务样式禁用 |
| Roles | `--sg-surface-*`、`--sg-text-*`、`--sg-border-*`、`--sg-accent*`、`--sg-error`、`--sg-radius-*` | 业务样式唯一入口，名字描述用途 |

> 2026-12-01：`--color-*` / `--background` / `--foreground` 已全部迁移并从 `globals.css` 删除，仓库内 `var(--color-*)` 引用为 0。

角色层当前清单（`src/app/styles/tokens.css`）：

```css
/* 表面 */
--sg-surface-page        /* 页面底 */
--sg-surface             /* 次级面 / 对比色块 */
--sg-surface-elevated    /* 卡片、弹层、面板 */

/* 文字 */
--sg-text-primary
--sg-text-secondary
--sg-text-muted

/* 边框 */
--sg-border-default
--sg-border-subtle

/* 强调 / 状态 */
--sg-accent
--sg-accent-strong
--sg-accent-soft
--sg-error
--sg-text-inverse     /* 深色底/遮罩上的固定白字 */
--sg-shadow-color
--sg-shadow-color-strong

/* 圆角 */
--sg-radius-md
--sg-radius-lg
--sg-radius-full
```

暗色规则：

- `.dark` 只重定义 Primitives，以及确实需要换映射的角色。
- 角色直接映射到 Primitives：`surface = parchment`、`surface-elevated = paper`，两套主题关系一致；暗色只换 Primitives，不再单独改角色映射。
- 因为主题 class 挂在 `<html>` 上，角色层的 `var()` 会跟随 `.dark` 自动解析；不要再给每个角色复制一份暗色值。

## 3. 历史映射（已完成，仅存档）

| 旧变量 | 新角色 | 说明 |
|--------|--------|------|
| `--background`、`--color-bg` | `--sg-surface-page` | 已别名，等值 |
| `--foreground`、`--color-fg`、`--color-text-primary` | `--sg-text-primary` | 已别名，等值 |
| `--color-text-secondary` | `--sg-text-secondary` | 已别名，等值 |
| `--color-text-muted` | `--sg-text-muted` | 已别名，等值 |
| `--color-accent` | `--sg-accent-strong` | 已别名，等值 |
| `--color-error` | `--sg-error` | 已别名，等值 |
| `--color-parchment` | `--sg-parchment` | 已别名，等值 |
| `--color-cyan` | `--sg-accent` | **不能直接别名**：亮色是 mid，暗色是 deep，需逐处确认 |
| `--color-paper` | `--sg-surface-page`（亮）/ `--sg-surface`（暗） | **不能直接别名**：亮色等于 cream，暗色等于 paper |
| `--color-nav-*` | 待定 | 导航单独一组，先保留 |
| `--color-card-*` | `--sg-surface-elevated` + `--sg-border-default` | 值带透明度，需逐处换算 |
| `--color-text-hero*`、`--color-headline*` | `--sg-text-primary` / `--sg-accent-strong` | 需视觉确认 |
| `--color-highlight-*`、`--color-sky*`、`--color-ai-*` | 模块角色 | 装饰色，最后处理 |
| `--color-red` | `--sg-error` | 当前未定义，`ResourceDiscoveryModal` 靠 `#ef4444` fallback；迁移时连同 `rgba(239,68,68,*)` 一起换成 `color-mix()` |

2026-12-01 已删除 Legacy 层；上表只作为迁移过程存档，不要再新增 `--color-*`。

Primitives 也不能长期出现在组件样式里，按用途替换：

| Primitive | 替换为 | 注意 |
|-----------|--------|------|
| `--sg-cream`（作背景） | `--sg-surface-page` | 页面底 |
| `--sg-paper`（作背景） | `--sg-surface-elevated` | 卡片/面板 |
| `--sg-parchment`（作背景） | `--sg-surface` | 内嵌区块 |
| `--sg-ink-strong` | `--sg-text-primary` | 标题/正文主色 |
| `--sg-ink` | `--sg-text-secondary` | 次要文字 |
| `--sg-green-deep` | `--sg-accent-strong`（背景/品牌）或 `--sg-text-primary`（正文） | 逐处判断，两者颜色不同 |
| `--sg-green-mid` | `--sg-accent` | 强调/边框 |
| `--sg-green-light` | `--sg-accent-soft` | 已补角色，装饰/glow 可逐步替换 |
| `--sg-border` | `--sg-border-default` | 强边框 |

## 4. 分阶段计划

### 阶段 1：基础层（代码完成，待视觉确认）

- [x] 建立 Primitives / Roles 两层；过渡期曾保留 Legacy，阶段 3 已删除。
- [x] 新增角色层，并把等值的旧变量改成别名。
- [x] 把只在 `.sg-admin` 内定义、却被站点页面引用的角色提升为全局：`--sg-surface`、`--sg-surface-elevated`、`--sg-text-primary`、`--sg-text-secondary`、`--sg-text-muted`、`--sg-border-subtle`、`--sg-accent`、`--sg-error`、`--sg-radius-*`。
- [x] 用脚本对比迁移前后的解析值：所有旧 token 的亮/暗值保持不变，只新增角色。
- [x] 更新 [前端代码规范 C1](./前端代码规范.md#c1-spiritgarden-样式体系)。

**退出条件**：旧 token 值零变化；`pnpm typecheck` / `pnpm lint` 不新增错误；站点页面肉眼确认悬空样式恢复。

### 阶段 2：站点四个高频模块（2a / 2b 完成）

范围：`components/home/`、`components/knowledge/`、`components/rag/` 与 `app/(site)`、`app/(knowledge)` 页面；`components/admin/` 留到阶段 4。

**2a home（2026-12-01 完成）**

- [x] `components/home/**/*.tsx` 的 `--color-*` 引用清零，改为角色变量。
- [x] `ThemeToggle` 移除 4 处 hex / 2 处 rgba，新增 `.sg-theme-toggle` 类。
- [x] `resourceCategory.ts` 的 `#2d5a27` 改为 `--sg-accent`。
- [x] 按钮 token 化：`sg-btn--primary/ghost` 改用角色；补 `sg-btn--secondary`、`sg-btn--sm`。
- [x] 表单控件 `sg-form-input` 的边框/底色/焦点改用角色。
- [x] 首页卡片、筛选 chip、图标按钮、加载 spinner 的 cyan 系列改为 accent 系列。
- [x] 资源表单补 `sg-resource-form-title/url-input/ai-btn/meta-btn` 与标签编辑器 4 个类。
- [x] 全站 CSS 中与角色等值的 `--color-text-*`、`--color-bg/fg`、`--color-accent/error` 引用清零；Primitives 的 `color/background` 属性按等价角色替换。
- [x] 3D 模型（`DioramaScene`）与 SVG 光标（`SpiritCursor`）保留 hex，作为插画白名单。

**2b knowledge / rag（2026-12-01 完成）**

- [x] `--color-card-border` → `--sg-border-subtle`；`--color-card-bg` → `--sg-surface-elevated` 半透明。
- [x] `--color-cyan` / `-10/-20/-30/-40/-50` → `--sg-accent-strong` / `color-mix(accent …)`。
- [x] `--color-ai-card-*`、`--color-ai-tag-*` → `--sg-surface-elevated` / `--sg-border-subtle` / accent 半透明。
- [x] `--color-error` → `--sg-error`；`--color-divider` → `--sg-border-subtle`。
- [x] 新增 `--sg-shadow-color` / `--sg-shadow-color-strong`，替换 `--color-card-shadow*`。
- [x] 补 `sg-kb-list`、`sg-rag-answer`、`sg-kb-public-detail__hero/body/path`、`sg-resource-batch-bar__label`。
- [x] 修知识库暗色 FAB：亮绿底 + 浅色字 → 亮绿底 + 深色字。
- [x] 构建 CSS 编译通过；联系不上登录态，knowledge / rag 页面未做真机截图，用编译产物 + 计算样式校验。

**退出条件**：home / knowledge / rag 内无新增 hex、无“有样式缺失的关键类”；剩余 `sg-*` 未定义项为布局钩子（`sg-kb-list`、`sg-rag-answer` 已补最小约束）、骨架类、后台/工作流占位。

阶段 2b 结束时 `--color-*` 从 203 降到 16；阶段 3a 把剩余装饰色换成 `--sg-accent-sky/gold/sage/rose`，并删除杂志旧样式和整层 Legacy，现为 **0**。未定义 `sg-*` 从 35 降到 20，其中 7 个是骨架/布局钩子，3 个属于后台或工作流。

### 阶段 3：装饰与死代码（完成，保留插画/模块 hex）

**3a 装饰色与 Legacy（2026-12-01 完成）**

- [x] 新增 `--sg-accent-sky / -gold / -sage / -rose`，替换 `--color-sky`、`--color-highlight-gold`、`--color-leaf-soft`、`--color-highlight-pink`。
- [x] 替换 `textHighlight` 的 cyan/gold/pink 及其 glow，TSX 中 `var(--color-*)` 归零。
- [x] 删除杂志旧样式（`.magazine-*`、`.paper-card`、`.clip-card`）和调试用的 `.card::before`。
- [x] 删除整层 Legacy（`--color-*`、`--background`、`--foreground`），`@theme` 直接映射角色。

**3b 死代码与结构（完成）**

- [x] 删除 8 个无引用 token（`--sg-resource-ai/design/learning/tools`、`--sg-font-hero`、`--sg-page-pad-y`、`--sg-section-gap`、`--sg-archive-admin`）。
- [x] 无引用 token 从 14 降到 6，剩余 6 个全部是 `@theme` 的 Tailwind 键（`--color-background/foreground/error`、`--font-sans/mono/...`），不是死代码。
- [x] CSS hex 从 120 降到 52：`#e8f5e4`/`#42493e`/`#154212`/`#fff` 等品牌色改用角色或 `--sg-text-inverse`。
- [x] 17 个“用了但无样式”的类登记为布局钩子（`KNOWN_CLASS_HOOKS`），新增未定义类会直接让 `check:tokens` 失败。
- [x] 17 个空钩子白名单化；真正无引用的类留到后续按页面清理（不影响 token 体系）。
- [x] 品牌色 hex 全部角色化；剩余 52 处为登录页插画、hero 季节渐变、角色标签等模块色，已在守门脚本中按文件/场景豁免。
- [x] Token 层已拆到 `src/app/styles/tokens.css`；33 个 `@keyframes` 拆到 `src/app/styles/keyframes.css`。
- [x] `base.css` 已拆出（重置、滚动条、文本选择、页面纹理、元素级规则）。
- [x] 组件样式已拆到 `src/app/styles/components.css`；`globals.css` 只剩 18 行入口。
- [ ] `components.css` 仍有约 10.5k 行，可按页面继续细分（结构优化，不阻塞 token 统一）。
- [x] 新增 `--sg-space-1..8`（4px 基准），替换 127 处精确间距声明。
- [x] 阴影色已角色化（`--sg-shadow-color` / `--sg-shadow-color-strong`）；完整 `--sg-shadow-*` 配方留作后续优化。

**结果**：`globals.css` 18 行入口；样式拆为 tokens / keyframes / base / components；品牌色 hex 归零，剩余 52 处插画/模块色。

### 阶段 4：后台隔离（角色桥接完成）

- [x] `.sg-admin` 增加完整角色层覆盖（surface / text / border / accent / shadow），后台新代码不再受站点暗色影响。
- [x] `.dark .sg-admin` 继续强制亮色。
- [x] `.sg-admin` 角色桥接完成；Primitive 重映射保留为内部兼容层（workflow / Oxygen 仍有 345 处旧引用），不再向站点泄漏主题。
- [x] `--oxygen-*` 明确为第三方隔离区，不参与站点 token 体系。
- [x] 后台新代码使用角色变量；`sg-*` 与 `oxygen-*` 混排旧类保留，不再新增。

**退出条件**：后台切主题不影响站点；站点切暗色不影响后台。

### 阶段 5：固化

- [x] 新增 `scripts/check-style-tokens.mjs`：
  - TSX 中出现 `#hex` → 报错（允许文件级白名单，如 3D/SVG）。
  - `var(--sg-*)` 未定义 → 报错。
  - `className` 里的 `sg-*` 未定义 → 报错。
- [x] 接入 CI（`.github/workflows/ci.yml` 的 Style tokens 步骤）；未定义 `sg-*` 类改为 error，17 个空钩子登记在 `KNOWN_CLASS_HOOKS` 白名单。
- [x] README / AGENTS.md 增加样式结构、角色 token 与 `pnpm check:tokens` 说明。
- [x] 删除 Legacy 段，只保留 Primitives / Roles（2026-12-01 提前完成）。
- [x] 更新 README / AGENTS 的样式规则。

## 5. 新代码怎么写

```tsx
// ✅ 语义类优先
<button className="sg-btn sg-btn--primary">保存</button>

// ✅ 必须写颜色时，用角色变量
<div className="sg-project-detail__panel">...</div>

// ✅ Tailwind 只管布局
<div className="mt-4 flex gap-3">
```

```css
/* ✅ 组件样式 */
.sg-project-detail__panel {
  border: 1px solid var(--sg-border-subtle);
  border-radius: var(--sg-radius-lg);
  background: var(--sg-surface-elevated);
}

/* ❌ 禁止 */
.panel {
  background: #edf8ec;          /* 硬编码 */
  color: var(--sg-green-deep); /* 原始值 */
  border-color: var(--sg-paper);      /* 直接使用原始值 */
}
```

## 6. 验证清单

每个阶段结束至少跑：

```bash
pnpm lint
pnpm typecheck
pnpm build
```

并人工检查：

- `/`（亮/暗）
- `/projects`、`/projects/[slug]`
- `/knowledge`
- `/resources`
- `/admin`（后台必须保持亮色）
- 移动端 375px、平板 768px

## 7. 已知风险

- **视觉回归**：阶段 1 修好了悬空变量，部分页面会从“透明/继承”变成“有底色/有边框”，属于预期修复，但需要逐页确认。
- **动态类名**：`sg-kb-card--${type}` 这类拼接不会被静态扫描识别，清理前先全局搜索前缀。
- **主题作用域**：角色别名依赖 `.dark` 挂在 `<html>`；若以后出现局部暗色预览，需要在局部重新声明角色，不能只继承。
- **后台 Oxygen 升级**：`@oxygen-design` 仍在版本迁移中，阶段 4 之前不要动后台 token。

## 8. 进度记录

| 日期 | 阶段 | 内容 |
|------|------|------|
| 2026-12-01 | 1 | 建立三层 Token；新增 13 个角色；旧变量改为别名；修复站点悬空角色 |
| 2026-12-01 | 2a | home 内联色清零；ThemeToggle / 按钮 / 表单 / 首页卡片改用角色；补 10 个缺失类；CSS 等值旧变量清零 |
| 2026-12-01 | 2b | knowledge / rag 卡片、代码块、标签、FAB 改角色；补 6 个缺失类；`--color-*` 降至 16 |
| 2026-12-01 | 3a | 新增 sky/gold/sage/rose 装饰角色；删除杂志死样式与整层 Legacy；`var(--color-*)` 归零 |
| 2026-12-01 | 3b | Token 层拆到 `styles/tokens.css`；无引用 token 14→6（仅 @theme）；CSS hex 120→52；新增 token 守门脚本并接入 CI |
| 2026-12-01 | 3b+ | 33 个 keyframes 拆到 `styles/keyframes.css`；新增间距尺度并替换 127 处；`globals.css` 降到 10.6k 行 |
| 2026-12-01 | 3c | 拆出 `styles/base.css`（146 行）与 `styles/components.css`；`globals.css` 只剩 18 行入口；测试改读 `readAllStyles()` |
| 2026-12-01 | 4 | `.sg-admin` 增加角色层桥接；暗色下后台保持亮色；Primitive 重映射保留为过渡 |
| 2026-12-01 | 5 | `check:tokens` 接入 CI；README / AGENTS / 规范同步更新 |
