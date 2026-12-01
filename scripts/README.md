# Scripts

维护脚本与 Supabase SQL。SQL 的当前完整 Schema 与执行顺序见 [sql/README.md](./sql/README.md)；知识库表结构见 [docs/setup/SupabaseSetup.sql](../docs/setup/SupabaseSetup.sql)。

## 目录

| 路径 | 说明 |
|------|------|
| [sql/](./sql/) | 全量建表、种子数据与当前 Schema 说明 |
| [sql/archive/](./sql/archive/) | 历史增量补丁（仍属于当前 Schema 的部分见 [sql/README.md](./sql/README.md)） |
| [rag/](./rag/) | RAG 环境检查、索引、评测（由 `pnpm rag:*` 调用，tsx 执行） |
| [codegen/](./codegen/) | 从 `src/features/content/data/initialResources.ts` 生成 resources SQL |
| [workflows/](./workflows/) | 给已有账号写入「内容创作流水线」示例流程 |
| [check-style-tokens.mjs](./check-style-tokens.mjs) | 样式 token 守门：旧变量 / 未定义 token / 组件 hex |

## 常用命令

```bash
pnpm rag:check      # 验证 embedding 环境
pnpm rag:index      # 重建 RAG 索引
pnpm rag:evaluate   # RAG 质量评测
pnpm sql:resources  # 由 seed 重新生成 scripts/sql/setup-resources.sql
```

> 脚本统一用 `tsx` 执行，直接读取 `tsconfig.json` 的 `@/*` 路径别名，不再需要 `--compiler-options`。

## 样式 Token 检查

```bash
pnpm check:tokens
```

检查项：`var(--color-*)` 旧变量、未定义的 `var(--sg-*)`、组件内硬编码 hex（3D/SVG 插画白名单）。已接入 CI。

## 数据库

按 [sql/README.md](./sql/README.md) 的顺序执行。归档补丁用于查阅当前 Schema 的演进，不要跳过仍属于当前结构的条目。

> **RAG 索引策略**：`indexer.ts` 使用 `SUPABASE_SERVICE_ROLE_KEY` 读取公开 `kb_records` / `vibe_coding` / `all_projects`，应用层过滤 `is_public`；访客侧仍依赖 `archive/patch-phase-a-kb-is-public.sql` 的匿名读公开行策略。
