# Tech-Centric 文档索引

## 项目结构（重构后）

```
src/
├── app/                    # 路由层：页面装配 + Route Handler
│   ├── (site)/             # /、/projects、/skills、/vibe、/resources、/about、/showcase、/search、/changelog、/stats、/studio
│   ├── (knowledge)/        # /knowledge、/knowledge/[id]
│   ├── (auth)/             # /login、/forgot-password、/reset-password、/auth/callback
│   ├── admin/              # /admin、/admin/{knowledge,resources,settings,skills,workflows}
│   └── api/                # /api/resources/*、/api/rag/*、/api/admin/workflows/*
├── features/               # 业务域：UI + 领域逻辑 + 静态数据
│   ├── portfolio/          # components(首页/壳层) + projects/showcase/site + data + stats + skills
│   ├── content/            # components/knowledge + knowledge/resources/vibe + data(seed) + 分类工具
│   ├── ai-assistant/       # components(rag) + rag/deepseek/openai
│   ├── studio/             # workflows + 工作台 queries/actions
│   ├── admin/              # components(后台) + navigation
│   └── auth/               # components(登录) + roles/session
├── shared/                 # 跨域共享层
│   ├── supabase/           # server / client / admin / middleware
│   ├── hooks/              # useBreakpoint、useScrollReveal、useSyncInitialData、useKeyPressEvent
│   ├── utils/              # textHighlight、watercolorHover
│   ├── styles/             # globals.css + tokens/keyframes/base/components
│   └── ui/spirit/          # SpiritGarden 设计系统（theme/feedback/shell/resource）
└── middleware.ts           # 会话刷新 + 路由守卫
```

- 依赖方向：`features → shared` 单向；`shared/` 不反向 import `features/`
- `features` 之间避免互相引用；`admin` 读取其他域数据是既有例外
- `src/app/` 只放路由页面、layout、`loading.tsx`、`robots.ts`、`sitemap.ts` 与 `api/`
- 静态种子数据位置见 [engineering/seed-data.md](./engineering/seed-data.md)
- Supabase SQL 与当前完整 Schema 见 [scripts/sql/README.md](../scripts/sql/README.md)

## 对外契约（重构不得改变）

| 类别 | 路径 |
|------|------|
| 页面 | `/`、`/about`、`/changelog`、`/projects`、`/projects/[slug]`、`/skills`、`/vibe`、`/vibe/[slug]`、`/resources`、`/showcase`、`/search`、`/stats`、`/studio`、`/knowledge`、`/knowledge/[id]`、`/admin`、`/admin/{knowledge,resources,settings,skills,workflows}` |
| 鉴权 | `/login`、`/forgot-password`、`/reset-password`、`/auth/callback` |
| API | `/api/resources/{meta,autofill,explore,health}`、`/api/rag/{chat,feedback,reindex}`、`/api/admin/workflows/{generate,execute}` |
| 特殊 | `/robots.txt`、`/sitemap.xml` |

## 文档索引

| 目录 | 文档 | 用途 |
|------|------|------|
| [engineering/](./engineering/) | [前端代码规范.md](./engineering/前端代码规范.md) | 工程规范 SSOT（Part A/B/C）；被 [AGENTS.md](../AGENTS.md) 与 [.cursor/rules/](../.cursor/rules/) 引用 |
| [engineering/](./engineering/) | [release-runbook.md](./engineering/release-runbook.md) | **发布与上线 Runbook**：CI 门禁、Deploy Hook 配置、冒烟、回滚、已知缺口 |
| [engineering/](./engineering/) | [seed-data.md](./engineering/seed-data.md) | 静态种子数据（portfolio/data、content/data）位置与用途 |
| [engineering/](./engineering/) | [样式Token迁移计划.md](./engineering/样式Token迁移计划.md) | 样式 token 分层与迁移记录 |
| [product/](./product/) | [knowledge-prd.md](./product/knowledge-prd.md) | 碎片知识库产品需求（As-is / To-be） |
| [product/](./product/) | [knowledge-issues.md](./product/knowledge-issues.md) | 知识库问题审查与修复记录 |
| [product/](./product/) | [project-status.md](./product/project-status.md) | **项目状态与未完成项审查**（全站 backlog） |
| [product/](./product/) | [2026-12-01-admin-ui-audit.md](./product/2026-12-01-admin-ui-audit.md) | **后台管理 UI/代码巡检收口报告**（修复清单、架构收敛、验证结果、遗留决策） |
| [product/](./product/) | [ui-creative-optimization-proposal.md](./product/ui-creative-optimization-proposal.md) | **UI 创意优化方案**（已确认） |
| [product/](./product/) | [product-design-optimization.md](./product/product-design-optimization.md) | **产品设计优化建议**（模块与 IA，**决策已确认** §12） |
| [product/](./product/) | [phase-a-work-items.md](./product/phase-a-work-items.md) | **Phase A 云效工作项**（信任与转化） |
| [product/](./product/) | [phase-b-work-items.md](./product/phase-b-work-items.md) | **Phase B 云效工作项**（内容深度） |
| [product/](./product/) | [phase-c-work-items.md](./product/phase-c-work-items.md) | **Phase C 云效工作项**（发现与运营） |
| [product/](./product/) | [phase-d-work-items.md](./product/phase-d-work-items.md) | **Phase D 云效工作项**（探索） |
| [superpowers/specs/](./superpowers/specs/) | [2026-06-11-ui-creative-optimization-design.md](./superpowers/specs/2026-06-11-ui-creative-optimization-design.md) | UI 创意优化设计定稿 |
| [superpowers/plans/](./superpowers/plans/) | [2026-06-11-ui-creative-optimization.md](./superpowers/plans/2026-06-11-ui-creative-optimization.md) | UI 创意优化实施计划 |
| [setup/](./setup/) | [SupabaseSetup.sql](./setup/SupabaseSetup.sql) | 知识库表结构、索引与 RLS 初始化脚本 |
| [../scripts/](../scripts/) | [scripts/README.md](../scripts/README.md) | 维护脚本入口；SQL 执行顺序见 [scripts/sql/README.md](../scripts/sql/README.md) |
| [delivery/](./delivery/) | [knowledge-walkthrough.md](./delivery/knowledge-walkthrough.md) | 知识库 MVP 交付说明与使用指引 |
| [完成报告/](./完成报告/) | [报告-RAG质量反馈闭环.md](./完成报告/AI/RAG公开助手/20260721/报告-RAG质量反馈闭环.md) | RAG 公开助手混合检索、精确引用、质量评测与匿名反馈交付记录 |
| [调试记录/](./调试记录/) | [调试-分阶段加载与答案同时显示.md](./调试记录/AI/RAG公开助手/20260721/调试-分阶段加载与答案同时显示.md) | RAG 助手加载阶段与流式答案同时渲染的根因及修复 |
| [superpowers/](./superpowers/) | `plans/`、`specs/` | AI 工作流实现计划与设计规格 |
| [archive/](./archive/) | [contact-chat-redesign.md](./archive/contact-chat-redesign.md) | 已完成/归档的设计稿 |

> `product/`、`完成报告/`、`调试记录/`、`superpowers/`、`archive/` 是历史记录，文中出现的旧路径（`src/components/*`、`src/lib/*`）只代表当时的实现，不再维护。

## 快速入口

- **写代码前**：读 [engineering/前端代码规范.md](./engineering/前端代码规范.md)
- **找目录 / 依赖方向**：本文「项目结构」
- **看未完成项**：读 [product/project-status.md](./product/project-status.md)
- **改知识库**：读 [product/knowledge-prd.md](./product/knowledge-prd.md) + [product/knowledge-issues.md](./product/knowledge-issues.md)
- **初始化数据库**：按 [scripts/sql/README.md](../scripts/sql/README.md) 的顺序执行；知识库表结构见 [setup/SupabaseSetup.sql](./setup/SupabaseSetup.sql)
- **上线 / 回滚**：读 [engineering/release-runbook.md](./engineering/release-runbook.md)
- **查静态数据**：[engineering/seed-data.md](./engineering/seed-data.md)
