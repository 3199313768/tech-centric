# 后台管理 UI / 代码巡检收口报告

- 日期：2026-12-01
- 范围：`/admin` 仪表盘、知识库、资源管理、技能管理、系统设置、流程工作台，以及后台壳层/导航/表格/弹窗/空状态/移动端
- 视觉基线：后台 Oxygen 设计系统（`2026-11-05-admin-oxygen-migration`）；流程画布内部按既定例外保留 SpiritGarden `--sg-*` token
- 验证尺寸：1440×960、390×844

## 1. 结论

本轮修复了后台的实际可用性缺陷、状态不同步、移动端不可读问题，并清理了项目既有的 lint/typecheck/unit/build 基线失败。

最终校验：

```bash
pnpm check:tokens   # ✅
pnpm lint           # ✅ 0 error（3 个既有 warning）
pnpm typecheck      # ✅
pnpm test:unit      # ✅ 58 files / 369 tests
pnpm build          # ✅
```

## 2. 已修复的 UI 问题

| 编号 | 类型 | 问题 | 修复 |
|------|------|------|------|
| UI-01 | 交互可用性 | 390px 下知识表格类型列被压到 54px，`text` 徽标 30×42 竖排，内容被裁切 | 固定列宽 + 表格 760px 最小宽 + 横向滚动区 + `nowrap` 徽标 + 滑动提示 |
| UI-02 | 交互可用性 | 画布空白区域无法拖拽平移，移动端右侧节点不可达 | 排除节点/连线/工具栏/小地图后，其余区域都可平移 |
| UI-03 | 交互可用性 | 节点 `pointerdown` + `onClick` 双触发，Shift 多选永远选不中第二个 | 移除 article 重复 onClick，只保留一次选中 |
| UI-04 | 交互可用性 | AI 执行中“取消运行”被禁用 | 执行中也可取消，由 abort + `cancelWorkflow` 收敛 |
| UI-05 | 数据完整性 | 知识库只取 50 条，`hasMore` 被页面丢弃 | 加载更多、已加载计数、失败重试、搜索范围提示 |
| UI-06 | 细节疏漏 | 操作列 104px 导致“编辑/删除”竖排 | 132px + `flex-wrap: nowrap` + 数值列右对齐 |
| UI-07 | 规范一致性 | 后台显示 `text/code/learning` 英文枚举 | 统一中文 label：`KB_RECORD_TYPES` / `getResourceCategoryLabel` |
| UI-08 | 视觉层级 | 保存态被操作通知覆盖 | 保存 chip 常驻 + 独立瞬时通知（8s 消失） |
| UI-09 | 交互可用性 | 资源/技能列表无搜索、无分页 | 泛型 `AdminTable`：搜索、10 条/页、计数、空结果清除 |
| UI-10 | 视觉层级 | 移动端工作流底部 Tab 被挤出首屏 | 扣除 56px 壳层顶栏，Tab 底部 833.6px < 844px |
| UI-11 | 细节疏漏 | 切换流程/运行/人工节点时输入串值 | Player 以 `workflow/run/waiting` 为 key 重置 |
| UI-12 | 交互可用性 | 删除整条流程无确认 | Oxygen `AlertDialog`，显示流程名/节点数/可撤销 |
| UI-13 | 交互可用性 | 导航只能鼠标拖拽、无落点反馈 | 拖拽高亮 + `Alt+↑/↓` + 焦点回位 + `aria-live` |
| UI-14 | 细节疏漏 | 服务端错误塞进“内容”字段 | `formError`（表单级）+ `contentError`（字段级）分层 |
| UI-15 | 规范一致性 | 10.5px 眉题、30-34px 触控目标 | 12px 档 + 移动端 44px |
| UI-16 | 视觉层级 | 移动端顶栏与页面标题重复 | 顶栏固定“管理工作台”，页面标题承担当前任务 |
| UI-17 | 交互可用性 | 侧栏 Tab 无方向键 | `ArrowLeft/Right/Home/End` + roving tabIndex |
| UI-18 | 细节疏漏 | 预览/运行模式空画布仍显示可点编辑按钮 | 按 readOnly 禁用并提示 |
| UI-19 | 细节疏漏 | 资源外链窄列换行、无新窗口语义 | “打开”+ 外链图标 + `aria-label` |
| UI-20 | 无障碍 | 横向滚动表格容器不可聚焦 | `useTableRegion` 给 wrapper 补 `role=region` + `tabindex=0` + 焦点环 |
| UI-21 | 细节疏漏 | 标签筛选值删除后落空 | 派生“全部标签/类型”，不复制筛选状态 |

## 3. 代码架构收敛

| 编号 | 收敛内容 |
|------|----------|
| A-01 | 知识类型 label 从 4 处收敛为 `KB_RECORD_TYPES` + `getKbRecordTypeLabel()` |
| A-02 | 节点选中从 `selectedNodeId` + `selectedNodeIds` 双源收敛为一个数组，主节点派生 |
| A-03 | 资源/技能表格收敛为泛型 `AdminTable<T>`，搜索/分页/空结果只实现一次 |
| A-04 | 导航排序持久化收敛为 `persistNavOrder()`，拖拽/键盘/重试共用 |
| A-05 | 知识库 `hasMore` 从查询贯通到 UI |
| A-06 | 后台导航 href/label 收敛到 `lib/admin/navigation.ts`，页面标题复用 |
| A-07 | `ResourceItem` 从 `data/resources` 迁到 `lib/resources/types.ts`，UI 不再依赖种子数据 |
| A-08 | 删除 101 行 Oxygen 迁移后无引用的 `.sg-admin__*` / `.sg-admin-page` 死样式 |
| A-09 | 仪表盘知识统计改为精确 count，不再用 `50+` 近似 |
| A-10 | AI 节点温度/重试/超时输入在 blur 时按范围收敛，避免 NaN/越界 |
| A-11 | `readLimitedRequestBody` 从 Route Handler 移到 `lib/rag/limitedBody.ts`，修复 Next Route 导出约束 |

## 4. 既有基线失败修复

| 问题 | 修复 |
|------|------|
| `next build` 报 Route 导出 `readLimitedRequestBody` 非法 | 移到 `src/lib/rag/limitedBody.ts`，route 只导出 `POST` |
| `playwright.config.ts` `reducedMotion` 类型错误 | 改放 `use.contextOptions` |
| `scoring.ts` `reduce` 返回类型错误 | `reduce<number>` |
| `SiteNavMoreMenu` effect 内 setState | `useSyncExternalStore` 处理 hydration；路由变化改为派生 `open` |
| `scripts/rag/evaluate-rag.ts` 7 个 require 错误 | 文件级 eslint 说明（路径别名需 runtime 注册） |
| `lazyUi.test.ts` 6 个过期源码断言 | 对齐当前 `(site)/loading.tsx`、home page、权限门控 `canManage &&`、skeleton class |

## 5. 验证结果

```text
pnpm check:tokens  ✅ 92 tokens / 1145 classes
pnpm lint          ✅ 0 errors / 3 warnings（既有 <img> 与 DioramaScene deps）
pnpm typecheck     ✅ 0 errors
pnpm test:unit     ✅ 58 files / 369 tests
pnpm build         ✅ 35 个页面产出，/admin/* 路由全部生成
```

## 6. 明确未做的两项（决策，不是遗漏）

### 6.1 资源/技能服务端分页

现状：后台列表已是客户端搜索 + 10 条/页；数据源仍是一次性 `select('*')`。

不做的原因：

- 公共 `/resources`、`/skills` 页也复用同一查询，直接改默认分页会破坏前台“展示全部”的行为；
- 正确方案需要拆分“公共全量查询”和“后台分页查询”，并引入 URL `q/page` 状态与 count 查询；
- 当前数据量远低于 50，客户端分页没有可观测性能问题。

触发条件：单表接近 500 条，或首屏 TTFB 因列表查询明显上升。届时按 `range + count + URL 参数` 实施，禁止无 UI 的 `limit`。

### 6.2 工作流外框整体 Oxygen 化

现状：画布外框仍以 `sg-workflow-*` 为主，只有删除确认使用 Oxygen；设计稿要求“画布外层 UI 使用 Oxygen”。

不做的原因：

- Workbench 768 行，画布/侧栏/Inspector 与 SG 样式、e2e 选择器强耦合；
- 一次性迁移会同时改布局、交互和测试，回归风险高于收益；
- 本轮已先修外框的可读性、触控目标、移动端首屏与删除确认。

建议顺序：Topbar → Sidebar → Inspector → 运行抽屉；每步保留 `sg-workflow-*` 类作为过渡选择器。

## 7. 关键文件

- `src/components/admin/KnowledgeWorkbench.tsx`
- `src/components/admin/AdminDataTable.tsx`
- `src/components/admin/useTableRegion.ts`
- `src/components/admin/AdminShell.tsx`
- `src/components/admin/workflows/WorkflowWorkbench.tsx`
- `src/components/admin/workflows/WorkflowCanvas.tsx`
- `src/components/admin/workflows/WorkflowPlayer.tsx`
- `src/components/admin/workflows/WorkflowSidebar.tsx`
- `src/components/admin/workflows/WorkflowInspector.tsx`
- `src/lib/admin/navigation.ts`
- `src/lib/knowledge/constants.ts`
- `src/lib/knowledge/queries.ts`
- `src/lib/resources/types.ts`
- `src/lib/rag/limitedBody.ts`
- `src/app/styles/components.css`
