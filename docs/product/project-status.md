# 项目状态与未完成项审查

> 审查日期：2026-12-01（发布门禁修复与文档口径复核；上一次 2026-06-11）
> 最近提交：`65d9080` fix(ci): run on Node 22 for undici 8 compatibility（2026-12-01）
> 仓库：`Tech-Centric`（Next.js 16 + Supabase + SpiritGarden）

对照来源：代码库、`docs/product/` PRD、`docs/superpowers/` 设计与计划、`scripts/README.md`、工程规范 C4。

---

## 1. 总览

| 模块 | 状态 | 说明 |
|------|------|------|
| 站点子页（projects / skills / vibe / resources） | ✅ | Supabase CRUD + SpiritGarden UI |
| 知识库 `/knowledge` | ✅ MVP | CRUD、标签、分页、全局 Cmd+K 录入 |
| 公开 RAG 助手 | ✅ 核心 | 全站浮动助手（庭院导引），Ask / Contact 双模式 |
| SpiritGarden 暖色主题 | ✅ | 全局 token + 子页场景化 + 氛围层 |
| UI 创意优化 | ✅ 三轮 | 见 [ui-creative-optimization-proposal.md](./ui-creative-optimization-proposal.md) §5 |
| 移动端导航 | ✅ | ≤1024px 抽屉 + overlay + Esc 关闭；顶栏含「档案馆」 |
| RAG 样式与移动端 bottom-sheet | ✅ | 角色化触发器 + 气泡 spring；≤640px 贴底抽屉 |
| 知识库浏览视图 | ✅ | 列表 / 网格切换（桌面）；记录类型场景化 |
| 知识库 → RAG 索引 | ✅ 代码已修 | service_role 读库 + 仅收录 `is_public`；线上需跑 `pnpm rag:index` 确认 |
| 自动化测试 | ✅ 单测 / ⚠️ E2E | 64 个测试文件、387 个用例；E2E 5 个 spec 仅本地手动 |
| CI 与发布门禁 | ✅ | 2026-12-01 修复 pnpm 版本冲突；quality 全绿才触发 Vercel Deploy Hook |
| 访客公开访问 | ✅ | 庭院内容页 + 公开 RAG 免登录；档案馆 / 工作台 / 后台仍需登录（`src/features/auth/publicPaths.ts`） |
| 独立联系聊天气泡页 | ❌ | 归档设计未落地（§7） |

**本地门禁**（2026-12-01）：`pnpm check:tokens`、`pnpm lint`、`pnpm typecheck`、`pnpm test:unit`（387 通过）、`pnpm build` 均已通过。

---

## 2. 近期交付记录

### 2.1 已提交（`4bac32f`）

| 范围 | 内容 |
|------|------|
| `src/app/globals.css` | `sg-nav-drawer`、`sg-rag-*` 全套样式 |
| `src/components/home/shell/Navigation.tsx` | 紧凑屏抽屉导航、hydration 修复 |
| `src/components/rag/**` | 问答 / 联系 / 来源列表改用 `sg-rag-*` |
| `src/utils/useBreakpoint.ts` | SSR 首屏默认值、监听收敛 |
| `docs/product/project-status.md` | 首版状态文档 |

### 2.2 产品设计优化 Phase A–D（已提交）

| Phase | 范围 | 内容 |
|-------|------|------|
| **A** | 信任与转化 | 园主页 `/about`、Footer、项目详情、知识库 `is_public`、RAG 公开索引 |
| **B** | 内容深度 | vibe 长文 `/vibe/[slug]`、知识库公开详情、RAG 情境化、项目精选 |
| **C** | 发现与运营 | 展柜 `/showcase`、全站搜索 `/search`、技能↔项目关联、庭园志 `/changelog`、工作台 `/studio` |
| **D** | 探索 | 庭园度量 `/stats`、资源失效检测、知识库 tag 关联推荐（i18n 暂缓） |

详见 [phase-a-work-items.md](./phase-a-work-items.md) … [phase-d-work-items.md](./phase-d-work-items.md)。

### 2.3 UI 创意优化 Phase 1–3（已提交）

| Phase | 范围 | 内容 |
|-------|------|------|
| **1** | 基础设施 | `SpiritAtmosphereShell`、全站助手、档案馆 Tab、首页 Featured 接 DB、RAG 角色化、CSS 氛围层、导航墨迹 |
| **2** | 场景化 | 子页 Hero 动画、列表 exhibit / 墨水条 / 叶片 tag / 书架透视、知识库类型视觉、`useScrollReveal`、`SpiritEmptyState` |
| **3** | 深度创意 | 动态度量仪（`homeStats`）、知识库列表/网格切换、Contact 打字指示器 + 气泡 spring、Hero 季节 overlay |

关键新增文件（重构前路径，现归入 `src/features/*`）：`SpiritAtmosphereShell.tsx`、`featured.ts`、`homeStats.ts`、`useScrollReveal.ts`、`SpiritEmptyState.tsx`、`HerbEntry.tsx`、`TypingIndicator.tsx`

设计文档：[ui-creative-optimization-proposal.md](./ui-creative-optimization-proposal.md) · [spec](../superpowers/specs/2026-06-11-ui-creative-optimization-design.md) · [plan](../superpowers/plans/2026-06-11-ui-creative-optimization.md)

---

## 3. 功能与架构缺口（建议优先处理）

### 3.1 ~~RAG 无法索引知识库记录（P0）~~（已解决，2026-12-01 复核）

原问题：索引脚本用 **anon** 客户端读 `kb_records`，而 RLS 只允许 `auth.uid() = user_id`，匿名读不到，索引时 warn 后跳过。

现状：`rag/indexer.ts` 改用 `SUPABASE_SERVICE_ROLE_KEY`（`rag/indexer.ts:51`）绕开 RLS，并在应用层用 `.eq('is_public', true)` 只收录公开记录；`kb_records.is_public` 由 `patch-phase-a-kb-is-public.sql` 提供，访客侧匿名读公开行。

**剩余动作（运维）**：生产环境执行 `pnpm rag:check` → `pnpm rag:index`，确认知识库条目进入索引。

### 3.2 `projects` 表未纳入 RAG（P1）

索引只读 `all_projects` 且 `is_public = true`；`projects` 表没有公开可见性字段，未纳入（见 `src/features/ai-assistant/rag/indexer.ts`）。

### 3.3 知识库变更后不自动 reindex（P1）

`src/features/content/knowledge/actions.ts` 仅 `revalidatePath('/knowledge')`，不触发 `rag:index` 或 `/api/rag/reindex`。

### 3.4 ~~浮动助手仅首页~~（已解决）

`SpiritAtmosphereShell` 已在 `(site)` 与 `(knowledge)` 全站挂载 `FloatingAssistant`。

### 3.5 Supabase 推荐补丁（P1，运维）

| 脚本 | 用途 | 未部署时回退行为 |
|------|------|------------------|
| `patch-kb-user-tags-rpc.sql` | `get_kb_user_tags` | 客户端分页扫描 tags |
| `patch-rag-rate-limit.sql` | `check_rag_rate_limit` | 进程内 `Map` 限流 |

执行顺序见 `scripts/README.md`。

### 3.6 环境变量与发布门禁（运维）

**应用环境变量**：`OPENAI_API_KEY`、`DEEPSEEK_API_KEY`、`NEXT_PUBLIC_SUPABASE_*`、`SUPABASE_SERVICE_ROLE_KEY`、`RAG_REINDEX_SECRET`、`NEXT_PUBLIC_SITE_URL`。国内本地可能需要 `HTTPS_PROXY`（Vercel 上不要配）。索引前：`pnpm rag:check` → `pnpm rag:index`。

**发布门禁**（2026-12-01 建立）：CI 的 `quality` 全绿后才会调用 Vercel Deploy Hook；`vercel.json` 已关闭 `main` 自动部署。**待人工完成**：Vercel 创建 Deploy Hook → 写入仓库 secret `VERCEL_DEPLOY_HOOK_URL`，否则 main 不会自动上线。步骤见 [release-runbook.md](../engineering/release-runbook.md)。

---

## 4. 产品 Backlog

来源：[knowledge-prd.md](./knowledge-prd.md)、[knowledge-issues.md](./knowledge-issues.md)、[product-design-optimization.md](./product-design-optimization.md)（**Q1–Q5 已确认，2026-06-11**）。

| 优先级 | 项 | 状态 |
|--------|-----|------|
| **P0** | Phase A：园主 Tab + `/about` + Footer 邮箱 + `all_projects` 详情字段 + `kb_records.is_public` | 代码已落地，待 SQL |
| **P0** | Phase B：vibe 长文 + RAG 深链 + 知识库公开详情 + 项目精选 | 代码已落地，待 SQL |
| P2 | Code 类型显式语言字段 | 未实现 |
| P2 | 知识库图片 `next/image`（`RecordCard` 等仍 `<img>`） | 未实现 |
| P3 | 图片 OCR 自动打标签 | 交付文档延伸 |
| P3 | 知识库内嵌在线沙盒 | 交付文档延伸 |

知识库 MVP 严重项见 [knowledge-issues.md](./knowledge-issues.md)（均已 ✅）。

---

## 5. 内容与配置占位

| 项 | 位置 | 说明 |
|----|------|------|
| 社交链接 | `src/features/portfolio/data/personal.ts` | 已替换为真实 GitHub + 邮箱，无占位 |
| 知识库入口 | `SITE_NAV_TABS`（`src/features/portfolio/site/routes.ts`） | 含「庭院」「档案馆」「园主」 |
| 匿名写 RLS | `patch-projects-rls-write.sql` | 个人站临时；生产慎用 |
| 线上可见性 | `src/features/auth/publicPaths.ts` | ✅ 2026-12-01 改为公开站点：庭院内容页与 SEO 文件放行，档案馆 / 工作台 / 后台保持私有 |

---

## 6. 工程质量与历史债

| 项 | 说明 |
|----|------|
| 自动化测试 | ✅ `pnpm test:unit`：64 个文件 / 387 用例；E2E 5 个 spec 仅本地手动（需真实账号） |
| 代码风格债 | C4：历史组件引号/分号混用 |
| `KbRecord` 宽类型 | `[key: string]: unknown` |
| CI | `.github/workflows/ci.yml`：check:tokens + lint + typecheck + test:unit + build；`quality` 全绿才部署 |
| 部署 | Vercel 生产 <https://tech-centric.vercel.app>；门禁见 [release-runbook.md](../engineering/release-runbook.md) |
| Superpowers plans | checkbox `- [ ]` 为过程痕迹，以本文件与代码为准 |

---

## 7. 归档设计未落地

[contact-chat-redesign.md](../archive/contact-chat-redesign.md) 规划独立 `ContactChat` 全页气泡联系（打字动画、微信二维码等）。

**现状**：无 `ContactChat` 组件；联系能力在浮动助手 Contact Mode（`src/features/ai-assistant/rag/contactFlow.ts` + `src/features/ai-assistant/components/rag/contact/*`）。独立联系 Tab / 全屏页需重新立项。

---

## 8. RAG v1 Non-Goals（非缺陷）

- 独立 `/ask` 页
- 访客聊天持久化
- Contact 写 Supabase / 后端发邮件
- LLM 改写联系邮件
- 专用外部向量库

---

## 9. 建议执行顺序

1. **配置发布门禁**（5 分钟，一次性）：Vercel 建 Deploy Hook → 仓库 secret `VERCEL_DEPLOY_HOOK_URL`。未配置前 main 不会自动上线（见 [release-runbook.md](../engineering/release-runbook.md) §2）。
2. **决定线上可见性**：全站登录是保持私有，还是放行公开页面与 `robots.txt` / `sitemap.xml`（§5、runbook §7）。
3. **Supabase 执行推荐 SQL** + `pnpm rag:check` + `pnpm rag:index`，验证知识库条目已进索引。
4. PRD P2：代码语言字段、`next/image`。
5. 知识库变更后自动 reindex（§3.3）。
6. E2E 接入 CI（测试账号 secrets + 先跑 `core-paths.spec.ts`）。
7. 中长期：OCR / 沙盒等 P3。

---

## 10. 相关文档

| 文档 | 用途 |
|------|------|
| [release-runbook.md](../engineering/release-runbook.md) | **发布与上线**：CI 门禁、Deploy Hook、冒烟、回滚 |
| [knowledge-prd.md](./knowledge-prd.md) | 知识库 As-is / To-be |
| [knowledge-issues.md](./knowledge-issues.md) | 知识库问题与修复 |
| [knowledge-walkthrough.md](../delivery/knowledge-walkthrough.md) | MVP 交付说明 |
| [scripts/README.md](../../scripts/README.md) | SQL 顺序与 RAG 命令 |
| [前端代码规范.md](../engineering/前端代码规范.md) | 工程规范与 C4 |
| `docs/superpowers/specs/` | RAG、Contact Mode 设计 |
| `docs/superpowers/plans/` | 实现计划（过程文档） |

---

*功能合入或 PRD 变更时请同步更新「审查日期」与 §1 总览表。*
