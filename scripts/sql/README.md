# Supabase SQL

`scripts/sql/` 只保留**全量建表脚本**与**种子数据**；历史增量补丁统一归档在 [archive/](./archive/)，用于查阅当前完整 Schema 的演进。

## 一、基线建表（新环境按序执行）

1. [docs/setup/SupabaseSetup.sql](../../docs/setup/SupabaseSetup.sql) — 知识库 `kb_records`、索引与 RLS
2. [setup-profiles.sql](./setup-profiles.sql) — `profiles` 表、注册 trigger、RLS 读策略
3. [setup-projects-db.sql](./setup-projects-db.sql) — `projects` / `all_projects`
4. [seed-projects.sql](./seed-projects.sql) — 项目种子数据（可选）
5. [setup-ai-skills.sql](./setup-ai-skills.sql) — `ai_skills`
6. [setup-vibe-coding.sql](./setup-vibe-coding.sql) — `vibe_coding`
7. [setup-resources.sql](./setup-resources.sql) — `resources`（可用 `pnpm sql:resources` 从 `src/features/content/data/initialResources.ts` 重新生成）
8. [setup-rag.sql](./setup-rag.sql) — RAG 向量表与基础 RPC
9. [setup-workflow-user-state.sql](./setup-workflow-user-state.sql) — `workflow_user_state`（流程画布与运行记录）

## 二、archive/ 中仍属于当前 Schema 的补丁

在基线之后按序执行，才能得到与线上一致的完整结构：

1. [archive/patch-kb-user-tags-rpc.sql](./archive/patch-kb-user-tags-rpc.sql) — 标签聚合 RPC
2. [archive/patch-rag-rate-limit.sql](./archive/patch-rag-rate-limit.sql) — RAG 聊天分布式限流
3. [archive/patch-rag-hybrid-search-feedback.sql](./archive/patch-rag-hybrid-search-feedback.sql) — 混合检索、引用与匿名反馈表（尝试启用 `pg_cron` 90 天清理）
4. [archive/patch-all-projects-sort-order.sql](./archive/patch-all-projects-sort-order.sql) — `all_projects.sort_order`
5. [archive/patch-phase-a-all-projects-detail.sql](./archive/patch-phase-a-all-projects-detail.sql) — 项目详情字段
6. [archive/patch-phase-a-kb-is-public.sql](./archive/patch-phase-a-kb-is-public.sql) — 知识库记录级公开读
7. [archive/patch-phase-b-vibe-entries.sql](./archive/patch-phase-b-vibe-entries.sql) — 草本集 `kind` / `slug` / `body`
8. [archive/patch-owner-auth-write.sql](./archive/patch-owner-auth-write.sql) — 写权限从匿名收敛到 authenticated
9. [archive/patch-super-admin-write.sql](./archive/patch-super-admin-write.sql) — 写权限进一步收敛到 `super_admin`

> ⚠️ 顺序要求：`patch-owner-auth-write.sql` 必须早于 `patch-super-admin-write.sql`，后者会替换前者创建的 `Authenticated users can manage *` 策略。已有库如果只想升级到超管写权限，也要先确认 `profiles` 表存在。

## 三、仅历史参考

| 文件 | 说明 |
|------|------|
| [archive/patch-projects-rls-write.sql](./archive/patch-projects-rls-write.sql) | 早期匿名写策略，已被 `patch-owner-auth-write.sql` / `patch-super-admin-write.sql` 取代 |
| [seed-phase-b-blog-to-vibe.sql](./seed-phase-b-blog-to-vibe.sql) | blogPosts → vibe 的一次性迁移种子（可选） |

## 四、说明

- 不修改线上表结构 / RLS / 环境变量名是仓库红线；本目录只做归档，不改 SQL 内容。
- 访客侧读取依赖 `patch-phase-a-kb-is-public.sql` 的匿名只读策略；RAG 索引脚本使用 `SUPABASE_SERVICE_ROLE_KEY`，在应用层过滤 `is_public`。
