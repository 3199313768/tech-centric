# Tech-Centric

个人技术主页，杂志式布局 + WebGL 粒子封面。

## 技术栈
- **AI 框架**：OpenAI   
- **数据库**：supabase
- **部署**：Vercel
- **框架**：Next.js 16 (App Router)、React 19
- **样式**：Tailwind CSS 4、CSS 变量（明暗主题）
- **动画**：Framer Motion、WebGL（SpiritDustCanvas）
- **主题**: next-themes

## 开发

要求 Node **22.x**（`undici` 8 依赖 Node ≥ 22.19；Node 20 下 `next build` 会在收集页面数据阶段失败）。

```bash
pnpm dev
```

访问 [http://localhost:3000](http://localhost:3000)。

> `dev` / `build` 使用 Turbopack（Next.js 16 默认）。构建阶段 `next/font` 会在线拉取 Google Fonts；若网络抖动导致 `Module not found: .../font/google/font`，重跑 `pnpm build` 即可（不是代码问题）。


## 项目结构

```
src/
├── app/                    # 路由层：页面装配 + Route Handler
│   ├── (site)/             # /、/projects、/skills…
│   ├── (knowledge)/        # /knowledge
│   ├── (auth)/             # /login、/forgot-password、/reset-password、/auth/callback
│   └── api/                # resources / rag / admin
├── features/               # 业务域（UI + 领域逻辑 + 静态数据）
│   ├── portfolio/          # 首页、站点壳、projects/showcase/site、seed 数据、stats、skills
│   ├── content/            # 知识库、资源、草本集
│   ├── ai-assistant/       # RAG、DeepSeek/OpenAI
│   ├── studio/             # 工作流、工作台
│   ├── admin/              # 后台管理
│   └── auth/               # 登录、角色、会话
└── shared/                 # 跨域共享
    ├── supabase/           # server / client / admin / middleware
    ├── hooks/              # React Hooks
    ├── utils/              # 纯函数
    ├── styles/             # globals.css + tokens/keyframes/base/components
    └── ui/spirit/          # SpiritGarden 设计系统
docs/                       # 文档（索引见 docs/README.md）
scripts/                    # 维护脚本与 Supabase SQL（见 scripts/README.md）
```

## 前端代码规范

人类开发者与 AI 编码均遵循 [docs/engineering/前端代码规范.md](docs/engineering/前端代码规范.md)（中级基线 / 高级专题 / 项目定制三档）。文档索引见 [docs/README.md](docs/README.md)。AI 入口见 [AGENTS.md](AGENTS.md)，Cursor 自动规则见 [.cursor/rules/](.cursor/rules/)。

本地验证：

```bash
pnpm check:tokens
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm build
```

### 样式结构

```text
src/shared/styles/globals.css            # 入口：@import + @theme
src/shared/styles/tokens.css             # 原始色板 + 语义角色 + 间距/圆角/阴影
src/shared/styles/keyframes.css          # 全站 @keyframes
src/shared/styles/base.css               # 重置、滚动条、文本选择、页面纹理
src/shared/styles/components.css         # 组件与页面样式
```

新代码只用角色变量（`--sg-surface-*`、`--sg-text-*`、`--sg-accent-*` 等），不要新增 `--color-*` 或组件 hex。`pnpm check:tokens` 已接入 CI。

## 部署

生产地址：<https://tech-centric.vercel.app>（Vercel 项目 `tech-centric`）。

**自动部署**：push `main` 后 Vercel 直接自动构建并发布，无需手动操作。GitHub Actions「CI」并行跑质量检查（token / lint / typecheck / 单测 / build），结果只作提示，不阻塞上线。

数据库/RAG 人工步骤、冒烟清单、回滚方式与故障排查见 [docs/engineering/release-runbook.md](docs/engineering/release-runbook.md)。

**访问范围**：庭院内容页（`/`、`/about`、`/projects`、`/skills`、`/vibe`、`/resources`、`/showcase`、`/search`、`/changelog`、`/stats`）、`robots.txt` / `sitemap.xml` 与公开 RAG 助手对访客开放；`/knowledge`（档案馆）、`/studio`（工作台）、`/admin`（后台）仍需登录。公开路径清单见 [src/features/auth/publicPaths.ts](src/features/auth/publicPaths.ts)。

## 流程工作台

入口：`/admin/workflows`（仅 `super_admin`）。流程画布与运行记录持久化在 Supabase `workflow_user_state` 表，首次初始化执行 `scripts/sql/setup-workflow-user-state.sql`。

- **画布优先布局**：顶部是流程名/保存状态/运行入口，左侧「流程 / 节点 / 模板」分页栏，右侧属性面板可收起；运行时从底部升起运行抽屉，画布保持可见。宽度小于 1100px 时改为画布 + 底部「画布 / 流程 / 节点 / 模板 / 属性」切换。
- **命令面板**：`⌘K` / `Ctrl+K` 搜索节点、模板和操作；画布右下角有小地图，可直接拖动定位；点击连线可原地改说明或删除。
- **快捷键**：`⌘K` 命令面板、`⌘Z` 撤销、`⇧⌘Z` 重做、`Delete` / `Backspace` 删除选中节点或连线、`Esc` 取消选中；画布支持 `⌘/Ctrl + 滚轮` 缩放、普通滚轮平移、双指捏合缩放。
- **模板库**：侧栏「从模板开始」提供 4 条可直接运行的模板：内容创作、需求评审、故障复盘、周报生成；空画布按钮会载入内容创作模板。没有任何已保存流程时，页面也会自动展示一条完整示例。
- **AI 生成流程**：侧栏「用一句话生成流程」、命令面板（⌘K）或空画布「AI 生成」都可以打开生成弹窗；描述一句需求，服务端会让 DeepSeek 生成受控的流程规格，再展开成带开始、AI/人工步骤、判断分支和结束的完整流程。生成结果会先过结构校验，不合格会自动重试一次；生成后仍可编辑、撤销和导出。DeepSeek 不可用时，生成和工作流里的 AI 节点执行都会自动尝试已配置的 OpenAI 兼容中转（`OPENAI_BASE_URL` / `OPENAI_CHAT_MODEL`）。
- **流程管理**：新建空白 / 从模板新建 / 复制、重命名、删除（删除最后一个会自动补一条带「开始」节点的空白流程）。新建空白流程会自动放入「开始」节点、切到「节点」面板，并从开始节点自动接上第一个新节点，省掉一次手动拖线；重命名支持 `Enter` 确认、`Esc` 取消，列表操作按钮默认收敛、悬停/聚焦时展开。工具栏「撤销 / 重做」覆盖增删改（约 600ms 内的连续输入或拖动合并为一步）。
- **导入 / 导出**：可导出当前流程或全部流程为 JSON，文件会带上 `version`、`exportedAt`、`exportedFrom` 等元信息；也能把单条流程或 `{ workflows: [...] }` 备份文件导回画布。导入会重新生成 ID；若检测到与现有流程重名或原始 ID 相同，会先弹窗让你选择「新建副本」或「覆盖现有流程」，覆盖时保留现有流程 ID 以延续运行记录（上限 20 条、512KB）。
- **流程设置**：不选中节点时，右侧面板可改流程名称、说明、入口节点，并增删改「运行输入」（名称、类型、是否必填）；输入会出现在运行前的表单里。每个输入旁提供 `{{inputs.字段ID}}` 一键复制，可直接粘贴到后续 AI 节点 Prompt 或判断条件中。
- **流程检查**：右侧常驻检查面板会提前指出入口缺失、不可达节点、断头、判断分支缺失、AI 未启用、重复输出变量等问题。空白草稿不报红色阻断错误，而是显示添加「开始」节点 / 载入示例 / AI 生成的初始化引导；只有已有节点后的结构或配置问题才用强错误提示。点击检查项会定位并选中对应节点，「入口节点未设置」会直接聚焦右侧入口选择器。
- **节点管理**：从左侧点击或拖入新增；拖动位置，改标题/说明/颜色/执行方式/AI 配置；右侧「删除节点」会同时清理相连连线，并在入口被删时自动改选入口。系统/循环节点暂未接入执行能力，面板中已标注「未接入」并禁用。
- **人工响应变量**：人工确认、输入、选择和判断节点可设置「响应变量名」，运行时会存成 `variables.名字`，Prompt 中直接引用；留空则退回节点 ID。
- **Prompt 变量**：AI 节点会列出可引用的运行输入、上游 AI 输出和上游人工响应，点击即可插入 Prompt；未识别变量会直接提示，不用等运行报错。
- **连线管理**：从输出锚点拖到输入锚点创建；点击连线（或键盘 Tab + Enter）选中后，可改「连线说明」或删除，画布上会显示说明标签。
- **运行方式**：切到「运行」，填写流程声明的输入（各模板的字段不同），点击「开始运行」。缺少开始节点、入口未设置或存在未解决错误时，运行面板会列出「运行前置检查」及一键修复动作，顶栏也会提示具体缺哪一项，而不是静默无响应。AI 节点会调用服务端 DeepSeek；人工节点会暂停等待确认或选择。
- **失败处理**：AI 节点保留错误端口，失败后可重试当前节点，或点「走错误分支」进入兜底连线。
- **运行记录**：运行页的「运行记录」折叠列表可切换查看历史运行、删除已完成/失败/取消的记录；运行中的记录需先取消才能删除。
- **执行明细**：运行页展示本次输入，以及每一步的状态、耗时、AI 字符用量、错误和输出，失败不用再猜。
- **自动判断**：判断节点可切换「自动条件」，用 `inputs.xxx` / `variables.xxx` 写表达式（支持 `== != > >= < <= && ||` 和括号），为真走「是」、为假走「否」；流程检查会用示例值试算表达式，运行时失败会记录在判断节点上。
- **控制节点**：开始 / 判断 / 循环 / 结束；结束节点没有输出端口，到达即完成。
- **给已有账号补一条示例流程**（幂等，只追加或切换，不删除原有流程）：
  ```bash
  pnpm exec ts-node --project tsconfig.json --compiler-options '{"module":"CommonJS","moduleResolution":"node"}' scripts/workflows/seed-starter.ts [user-id]
  ```

## RAG AI 助手

首页右下角的公开 AI 助手使用站内资料和公开知识库记录进行 RAG 问答。

### 环境变量

```bash
OPENAI_API_KEY=your_openai_api_key
# 默认 https://api.openai.com/v1，可不写
OPENAI_BASE_URL=https://api.openai.com/v1
# 国内无法直连时，配置本机代理（Clash 等），Node 不会自动走系统代理
HTTPS_PROXY=http://127.0.0.1:7890
EMBEDDING_MODEL=text-embedding-3-small
DEEPSEEK_API_KEY=your_deepseek_api_key
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
RAG_REINDEX_SECRET=your_reindex_secret
```

### 官方 OpenAI + 本地代理

若 `OPENAI_BASE_URL=https://api.openai.com/v1` 且 `pnpm run rag:check` 出现 `Connect Timeout`：

1. 确认 VPN/Clash 等已开启，并记住 HTTP 代理端口（常见 `7890` / `7897`）
2. 在 `.env.local` 或终端设置：
   ```bash
   export HTTPS_PROXY=http://127.0.0.1:7890
   export HTTP_PROXY=http://127.0.0.1:7890
   ```
3. 再执行 `pnpm run rag:check`

### OneAPI / New API 配置（无法使用代理时的备选）

RAG **索引与检索**依赖 `/v1/embeddings`，仅配置 chat 模型不够。按下列步骤在中转后台开通 embedding：

1. **新增渠道**
   - 类型：`OpenAI`
   - 模型：`text-embedding-3-small`（推荐）或 `text-embedding-ada-002`
   - 填入可用的 OpenAI API Key 或上游代理地址
2. **创建令牌**
   - 分组需包含上述 embedding 模型
   - 复制令牌到 `OPENAI_API_KEY`
3. **填写 `.env.local`**
   ```bash
   OPENAI_BASE_URL=https://你的OneAPI域名/v1
   OPENAI_API_KEY=sk-xxxxxxxx
   EMBEDDING_MODEL=text-embedding-3-small
   ```
4. **自检（索引前必跑）**
   ```bash
   pnpm run rag:check
   ```
   通过后再执行 `pnpm run rag:index`。

> 注意：向量维度必须为 **1536**，与 `scripts/sql/setup-rag.sql` 中 `vector(1536)` 一致。若上游只提供其他维度，需改库表并重建索引。

### Supabase 初始化

1. 在 Supabase SQL Editor 执行 `scripts/sql/setup-rag.sql`（站点表与其它 SQL 见 [scripts/README.md](scripts/README.md)）。
2. 确认 `rag_documents`、`rag_chunks` 和 `match_rag_chunks` 创建成功。
3. 确认 RLS 已启用，且没有开放匿名直接读取 RAG 表。

### 索引资料

```bash
pnpm run rag:check   # 先验证 embedding 中转
pnpm run rag:index
```

索引来源包括 `src/features/*/data/*` 静态资料（portfolio/data、content/data）、Supabase `projects` / `all_projects` 项目数据，以及 `kb_records` 中的文本和代码记录。
