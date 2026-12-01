# 发布与上线 Runbook

> 适用：`main` → Vercel 生产环境。**push 即自动部署**（Vercel Git 集成）。
> 最后核对：2026-12-01。

## 1. 上线链路

```text
git push origin main
        ├──────────────► Vercel 自动构建 → Production https://tech-centric.vercel.app
        │
        └──────────────► GitHub Actions「CI」quality job
                          check:tokens → lint → typecheck → test:unit → build
```

- **Vercel 部署与 CI 并行**：Vercel 只看 Git push，不等 Actions 结果；CI 负责质量提示，**不阻塞上线**。
- CI 定义：[.github/workflows/ci.yml](../../.github/workflows/ci.yml)；CI 红了要尽快修复，避免带着已知问题继续发布。
- 若以后想改成「CI 绿才上线」：需要一次性配置 Vercel Deploy Hook + 仓库 secret，并关闭 main 的自动部署。
  可参考 Git 历史中的 `3f65c78` / `838894c`（已回退），或 [Vercel Deploy Hooks 文档](https://vercel.com/docs/deploy-hooks)。

## 2. 日常发布步骤

```bash
pnpm check:tokens && pnpm lint && pnpm typecheck && pnpm test:unit && pnpm build
git push origin main
# 打开 Vercel → Deployments 等最新一条 Ready
# 执行 §4 冒烟
```

- 单测：`pnpm test:unit`（66 个文件 / 397 个用例）
- E2E：`pnpm test:e2e` 目前**本地手动**运行，需要真实 Supabase 测试账号；尚未接入 CI（见 §6）

## 3. 数据库、RAG 与配置（不会自动化，需人工确认）

| 变更类型 | 操作 | 说明 |
|----------|------|------|
| 表结构 / RLS / RPC | 按 [scripts/sql/README.md](../../scripts/sql/README.md) 顺序在 Supabase SQL Editor 执行 | 补丁只增不改；先备份 |
| RAG 索引 | `pnpm rag:check` → `pnpm rag:index` | 知识库内容变更后需要重建，否则助手答不到新内容 |
| 环境变量 | Vercel → Settings → Environment Variables | 见下表；**改完必须 Redeploy** |

生产必填（Vercel）：

| 变量 | 用途 |
|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 访客与登录态 |
| `SUPABASE_SERVICE_ROLE_KEY` | RAG 索引读取 + 管理端写操作 |
| `DEEPSEEK_API_KEY` | 工作流 AI / 流程生成 |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `EMBEDDING_MODEL` | RAG 向量与备用聊天 |
| `RAG_REINDEX_SECRET` | `/api/rag/reindex` 鉴权 |

可选：`OPENAI_CHAT_MODEL`、`NEXT_PUBLIC_SITE_URL`（不配时 sitemap / robots 会自动使用 Vercel 域名）。
**不要**在 Vercel 配置 `HTTPS_PROXY`（那是本地代理用的）。

## 4. 发布后冒烟清单

- [ ] 未登录（无痕窗口）打开 `https://tech-centric.vercel.app/`，首页正常渲染、顶栏显示「登录」而非「登出」
- [ ] 未登录打开 `/projects`、`/about`，数据与联系方式正常
- [ ] 未登录打开 `/knowledge`、`/admin`，仍被重定向到 `/login`
- [ ] 登录后打开 `/knowledge`、`/admin/workflows` 无报错
- [ ] 右下角 RAG 助手问一句，能返回答案与来源
- [ ] Vercel → Deployments：最新一条状态 Ready，来源是 Git push
- [ ] 本次若含 SQL 变更：确认补丁已执行（回退行为见 [project-status.md](../product/project-status.md) §3.5）

## 5. 回滚

| 场景 | 操作 |
|------|------|
| 代码问题 | Vercel → Deployments → 上一个 Ready 的生产部署 → **Promote to Production**（即时回滚） |
| 需要修代码 | revert 提交后 push，Vercel 会再次自动部署 |
| 数据库 | SQL 补丁默认只增不改；破坏性变更前先做 Supabase 备份 |

## 6. 已知缺口（下一阶段）

1. **CI 不阻塞部署**：Vercel 构建独立于 Actions，CI 红也可能上线。要强门禁需配 Deploy Hook（§1）。
2. **E2E 未进 CI**：`e2e/` 有 5 个 spec，依赖真实 Supabase 账号与种子数据；建议单独 job + 测试账号 secrets，优先跑 `core-paths.spec.ts`。
3. **访客可见范围**：庭院内容页、`robots.txt` / `sitemap.xml`、公开 RAG 助手无需登录；`/knowledge`、`/studio`、`/admin` 保持登录可见。清单在 `src/features/auth/publicPaths.ts`，新增公开页面必须同步登记。档案馆公开记录详情仍为登录可见，sitemap 已不再收录。
4. **无 staging 环境**：预览部署受 Vercel Authentication 保护，人工验收需登录。
5. **无监控 / 告警**：目前只能靠 Vercel 部署状态与人工冒烟发现故障。

## 7. 故障排查

| 现象 | 原因 | 处理 |
|------|------|------|
| CI 在 `Build` 阶段报 `TypeError: util.markAsUncloneable is not a function` | Node < 22.19，`undici` 8 不兼容 | 工作流已固定 Node 22；本地也要用 Node 22（`engines.node = 22.x`） |
| CI 报 `Multiple versions of pnpm specified` | workflow 里写了 `version`，`package.json` 又有 `packageManager` | 只保留 `packageManager`，workflow 不写 `version` |
| 本地 `pnpm build` 报 `Module not found: .../font/google/font` | next/font 在线拉取 Google Fonts 抖动 | 重跑 `pnpm build`，不是代码问题 |
| push 后 Vercel 没有部署 | 仓库里有 `vercel.json` 的 `git.deploymentEnabled.main = false`，或 Vercel Git 集成断开 | 检查 `vercel.json` 与 Vercel → Settings → Git |
| 部署后线上还是旧页面 | Vercel 构建失败，或环境变量缺失 | 看 Vercel Deployments 日志 |

## 8. 相关文档

- [CI 工作流](../../.github/workflows/ci.yml)
- [前端代码规范](./前端代码规范.md)
- [SQL 执行顺序](../../scripts/sql/README.md)
- [项目状态](../product/project-status.md)
- Vercel 官方：[Deploy Hooks](https://vercel.com/docs/deploy-hooks) · [Git Configuration](https://vercel.com/docs/project-configuration/git-configuration)
