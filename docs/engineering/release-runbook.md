# 发布与上线 Runbook

> 适用：`main` → Vercel 生产环境。唯一目标：**CI 不绿不上线**。
> 最后核对：2026-12-01（对应提交见 `git log`）。

## 1. 上线链路

```text
git push origin main
        │
        ▼
GitHub Actions「CI」 quality job
  check:tokens → lint → typecheck → test:unit → build
        │ 全绿
        ▼
deploy job（仅 main push 或手动 Run workflow）→ POST Vercel Deploy Hook
        │
        ▼
Vercel 构建 → Production 域名 https://tech-centric.vercel.app
```

- 门禁定义：`.github/workflows/ci.yml`
- `vercel.json` 里 `git.deploymentEnabled.main = false`：Vercel **不再**跟着 push 自动构建，
  只有 Deploy Hook 能触发生产部署。Deploy Hook 不受该配置影响（只受已废弃的 `github.enabled = false` 影响）。
- 结果是：CI 红 / 被取消的提交不会上线；PR 预览部署仍按分支自动创建（受 Vercel 登录保护）。

## 2. 一次性配置（约 5 分钟，只需做一次）

1. Vercel → 项目 `tech-centric` → Settings → Git → **Deploy Hooks**
   - Name：`github-actions`
   - Branch：`main`
   - 创建后复制生成的 URL（形如 `https://api.vercel.com/v1/integrations/deploy/prj_xxx/yyy`）
2. GitHub → 仓库 → Settings → Secrets and variables → Actions → **New repository secret**
   - Name：`VERCEL_DEPLOY_HOOK_URL`
   - Secret：上一步的 URL
3. 验证：Actions → CI → **Run workflow**（分支选 `main`）→ `quality` 绿后 `deploy` 输出
   `deploy hook: HTTP 200`（或 201），Vercel Deployments 里出现一条来源为 Deploy Hook 的记录。

> ⚠️ 在完成第 2 步之前，`main` 的 push **不会**自动上线（自动部署已被 `vercel.json` 关闭）。
> 这是有意的门禁，不是故障。未配置 secret 时 `deploy` job 只打印 notice 后跳过，不会把 CI 弄红。

## 3. 日常发布步骤

```bash
pnpm check:tokens && pnpm lint && pnpm typecheck && pnpm test:unit && pnpm build
git push origin main
# 等 CI quality + deploy 绿
# 执行 §5 冒烟
```

- 单测：`pnpm test:unit`（64 个文件 / 387 个用例）
- E2E：`pnpm test:e2e` 目前**本地手动**运行，需要真实 Supabase 测试账号；尚未接入 CI（见 §7）

## 4. 数据库、RAG 与配置（不会自动化，需人工确认）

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
| `NEXT_PUBLIC_SITE_URL` | sitemap / robots 的绝对地址，生产填 `https://tech-centric.vercel.app` |

可选：`OPENAI_CHAT_MODEL`。**不要**在 Vercel 配置 `HTTPS_PROXY`（那是本地代理用的）。

## 5. 发布后冒烟清单

- [ ] 未登录（无痕窗口）打开 `https://tech-centric.vercel.app/`，首页正常渲染、顶栏显示「登录」而非「登出」
- [ ] 未登录打开 `/projects`、`/about`，数据与联系方式正常
- [ ] 未登录打开 `/knowledge`、`/admin`，仍被重定向到 `/login`
- [ ] 登录后打开 `/knowledge`、`/admin/workflows` 无报错
- [ ] 右下角 RAG 助手问一句，能返回答案与来源
- [ ] Vercel → Deployments：最新一条来源是 Deploy Hook，状态 Ready
- [ ] 本次若含 SQL 变更：确认补丁已执行（未部署时的回退行为见 [project-status.md](../product/project-status.md) §3.5）

## 6. 回滚

| 场景 | 操作 |
|------|------|
| 代码问题 | Vercel → Deployments → 上一个 Ready 的生产部署 → **Promote to Production**（即时回滚） |
| 需要修代码 | 直接 revert 提交并 push，重新走 CI 门禁 |
| 数据库 | SQL 补丁默认只增不改；破坏性变更前先做 Supabase 备份 |

## 7. 已知缺口（下一阶段）

1. **E2E 未进 CI**：`e2e/` 有 5 个 spec，依赖真实 Supabase 账号与种子数据；建议单独 job + 测试账号 secrets，优先跑 `core-paths.spec.ts`。
2. **访客可见范围已定义为公开**（2026-12-01）：庭院内容页、`robots.txt` / `sitemap.xml`、公开 RAG 助手无需登录；`/knowledge`、`/studio`、`/admin` 保持登录可见。清单在 `src/features/auth/publicPaths.ts`，新增公开页面必须同步登记，否则访客会被重定向。档案馆公开记录详情仍为登录可见，sitemap 已不再收录。
3. **无 staging 环境**：预览部署受 Vercel Authentication 保护，人工验收需登录。
4. **无监控 / 告警**：目前只能靠 Vercel 部署状态与人工冒烟发现故障。
5. **部署 Hook 触发的是 main 最新提交**：并发 push 时以最新提交为准；CI 的 `concurrency` 已取消旧运行。

## 8. 故障排查

| 现象 | 原因 | 处理 |
|------|------|------|
| CI 在 `Build` 阶段报 `TypeError: util.markAsUncloneable is not a function` | Node < 22.19，`undici` 8 不兼容 | 工作流已固定 Node 22；本地也要用 Node 22（`engines.node = 22.x`） |
| CI 报 `Multiple versions of pnpm specified` | workflow 里写了 `version`，`package.json` 又有 `packageManager` | 只保留 `packageManager`，workflow 不写 `version` |
| 部署后线上还是旧页面 | 未配置 `VERCEL_DEPLOY_HOOK_URL`，或 Vercel 构建失败 | 看 Actions 的 `deploy` job 输出和 Vercel Deployments 状态 |
| `deploy` job 显示 notice 但没有部署 | 仓库 secret 未配置 | 按 §2 配置 `VERCEL_DEPLOY_HOOK_URL` |

## 9. 相关文档

- [CI 工作流](../../.github/workflows/ci.yml)
- [前端代码规范](./前端代码规范.md)
- [SQL 执行顺序](../../scripts/sql/README.md)
- [项目状态](../product/project-status.md)
- Vercel 官方：[Deploy Hooks](https://vercel.com/docs/deploy-hooks) · [Git Configuration](https://vercel.com/docs/project-configuration/git-configuration)
