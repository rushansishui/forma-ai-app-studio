# Forma

[![CI](https://github.com/rushansishui/forma-ai-app-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/rushansishui/forma-ai-app-studio/actions/workflows/ci.yml)

**把一句想法，变成能用的应用。**

Forma 是一个类似 Atoms 的 AI 应用工作台：用户用自然语言描述需求，智能体规划并生成一个**可以真实操作、数据会自动保存、还能继续对话迭代**的网页应用。它不是一个「点一下生成漂亮截图」的演示，而是一条从想法到可分享链接的完整产品链路。

> **在线试玩（GitHub Pages 静态版）**：<https://rushansishui.github.io/forma-ai-app-studio/> <br>
> **公开源码**：<https://github.com/rushansishui/forma-ai-app-studio>
>
> **笔试提交说明（实现思路、取舍、完成度、后续优先级）**：[SUBMISSION.md](SUBMISSION.md)
>
> 在线试玩版把同一套模板、沙箱预览桥接，以及一条可选的**浏览器端自带 Key 真实 AI 链路**搬进了浏览器：不填 Key 也能用内置演示引擎体验 7 套真实应用；点右上角「演示引擎」，填入你自己的任意 OpenAI 兼容 Key，就能在线调用真实模型生成与修改应用。Key 只存在当前标签页的 `sessionStorage`，由浏览器直连模型服务，不经过 Forma 或 GitHub。下面介绍的是**完整全栈版**——另外提供服务端 SQLite 持久化、版本回退、一键公开发布，以及由服务端安全保管 Key 的 AI 调用。

| 能力 | 在线试玩版（GitHub Pages） | 完整全栈版（本仓库运行） |
| --- | --- | --- |
| 输入想法 → 生成应用 | ✓（内置模板匹配，或自带 Key 调真实 AI） | ✓（演示引擎 / 服务端配置模型） |
| 真实交互 + sandbox 预览 | ✓ | ✓ |
| 名称 / 主题对话修改 | ✓ | ✓ |
| 数据持久化 | 当前浏览器 `localStorage` | 服务端 SQLite，跨刷新 / 再打开仍在 |
| 版本历史与回退 | — | ✓ |
| 一键发布公开链接 | — | ✓ |
| 真实 AI 任意应用 + 规划 / 校验 / 自动修复 | ✓（访问者自带 Key，浏览器直连模型） | ✓（服务端配置 Key，密钥不下发浏览器） |
| API Key 存放 | 当前标签页 `sessionStorage`，关闭标签页即清除 | 服务端环境变量 |
| 公开访客共享数据 | — | ✓ |

两个入口共用 `templates/` 里的 7 套应用。在线版由 `scripts/build-static-demo.mjs` 打包到 `docs/`，与全栈版可分别独立维护。在线 AI 模式要求模型服务允许浏览器 CORS 请求；若服务不允许，使用完整全栈版即可（浏览器只调用自己的后端）。

![Forma 首页](docs/screenshots/home.png)

## 目录

- [它现在能做什么](#它现在能做什么)
- [快速开始](#快速开始)
- [接入真实大模型](#接入真实大模型)
- [一次完整的使用路径](#一次完整的使用路径)
- [系统架构](#系统架构)
- [关键工程决策与取舍](#关键工程决策与取舍)
- [项目结构](#项目结构)
- [API](#api)
- [测试与验证](#测试与验证)
- [部署](#部署)
- [已知边界与下一步](#已知边界与下一步)

## 它现在能做什么

- **从需求生成应用**：输入一句自然语言，得到应用名称、说明与可交互的第一版。
- **可选真实 AI**：全栈版在服务端配置模型 Key；在线试玩版也可以在浏览器里自带 Key 调用真实模型，生成任意应用、校验、自动修复并继续对话修改。不填 Key 时仍是诚实的 7 模板演示引擎。
- **真实交互预览**：预览的是完整应用，支持菜单、计时器、Kanban、报名表、记账等真实流程，不是静态截图。
- **持久化数据**：预览里的 `localStorage` 操作会自动同步到服务器数据库。刷新、重新打开、恢复版本或发布之后，数据都还在。
- **对话式迭代**：在左侧继续告诉智能体改什么，成功修改会生成新版本并重新加载预览。
- **版本历史与回退**：每次生成保存完整代码快照；恢复旧版本会创建新版本，不删除中间历史，也保留当前应用数据。
- **可检查的代码与数据**：右侧切换「代码 / 数据 / 历史」，查看生成的 `index.html`、真实持久化快照明细和版本列表。
- **一键发布**：得到一个无需登录的公开链接。访客的操作同样会持久化。
- **响应式工作台**：桌面端对话 + 预览并排；移动端一键在「对话 / 应用」间切换，预览还支持桌面、平板、手机三种宽度。
- **无需注册**：按题目要求没有登录门槛，首次打开就能开始。

### 7 套内置应用（演示引擎）

没有配置模型密钥时，Forma 会诚实显示「演示引擎」，使用 7 套可真实操作的单文件应用，而不是假装成模型生成：

| 应用 | 类型 | 真实可做的事 |
| --- | --- | --- |
| 拾光咖啡 | 点单 · 零售 | 分类菜单、购物袋加减与备注、下单生成取餐码、取餐状态、订单恢复 |
| 一隅专注 | 效率 · 个人 | 25/5/15 分钟倒计时、按结束时间跨刷新续跑、任务清单、七日专注统计 |
| 向北客户簿 | 销售 · 协作 | 四阶段管道、新增/编辑/删除线索、推进阶段、搜索、金额统计 |
| 栖木习惯 | 生活 · 成长 | 七日打卡格、连续天数、添加/删除习惯、今日进度 |
| 在场灵感夜 | 活动 · 报名 | 两日日程、三档票种、带校验的报名、生成电子票、报名人数 |
| 未迟工作室 | 品牌 · 官网 | 作品案例弹层、服务与流程、带校验的咨询表单 |
| 小满账本 | 财务 · 生活 | 收支记录、分类/类型筛选、预算进度、分类占比、删除撤销 |

![七套内置应用](docs/screenshots/templates-contact-sheet.jpg)

演示引擎的能力边界是明确的：已有应用上，它只处理**名称与主色修改**；如果用户在对话里要求「加搜索」等功能修改，它会直接说明当前限制，不会伪造新版本。配置模型后，这类请求会进入真实 AI 编辑链路——在线版从右上角「演示引擎」接入，全栈版通过服务端环境变量接入。

## 快速开始

只想马上玩一下？直接打开 **<https://rushansishui.github.io/forma-ai-app-studio/>**（无需安装、无需登录；页面会把应用数据保存在当前浏览器）。想在线调用真实模型，点右上角「演示引擎 / AI 已连接」，填入你自己的 OpenAI 兼容 Key 即可。想体验完整的服务端持久化、版本历史和公开发布，按下面的步骤在本地或自己的服务器运行全栈版。

要求：**Node.js ≥ 22.13**（开发时使用 Node 22.21；数据库使用 Node 内置的 `node:sqlite`，无需本地编译原生模块）。

```bash
npm install
npm run dev
# 打开 http://localhost:3000
```

生产模式：

```bash
npm run build
npm run start -- -p 3000
```

交付时使用的本地工作区已经预置了一个干净的示例工作台（7 个已生成的示例应用；`data/` 不入库，公开仓库克隆后会是空数据库）。从空数据库开始使用时，可以：

1. 直接输入想法，或点首页的 7 个「用这个灵感」；
2. 或者保持服务运行，在另一个终端执行 `npm run seed:demo`，通过公开 API 重新生成 7 个示例应用（会把「拾光咖啡」设为已发布示例）。

镜像方式运行见[部署](#部署)。

## 接入真实大模型

### 在线试玩版：浏览器内自带 Key（BYOK）

1. 打开 <https://rushansishui.github.io/forma-ai-app-studio/>。
2. 点击右上角 **「演示引擎」**，在弹窗中选择 OpenAI / DeepSeek / OpenRouter 预设，或选「自定义」填入 API Base URL、模型名、Key 和最大输出 tokens。
3. 点击「保存并启用 AI」。状态变成「AI 已连接」后，首页输入任意需求会走和全栈版相同的 **规划 → 完整 HTML → 静态校验 → 最多两轮自动修复 → 对话修改** 浏览器端流水线；后续修改也会调用真实模型。
4. Key 只写入当前标签页的 `sessionStorage`，由浏览器直连你指定的模型服务，不经过 Forma 或 GitHub；关闭标签页后需要重新填写。点「断开 AI」会立即清除。

这个模式要求模型服务允许浏览器跨域请求（CORS）；如果服务不允许，或你希望 Key 只存在服务端，请使用完整全栈版。在线版只把工作区与数据保存在浏览器 `localStorage`，没有服务端版本历史和公开发布；这些是下面完整全栈版的能力。

![在线试玩版：自带 Key 接入真实 AI](docs/screenshots/online-ai-dialog.png)

*浏览器端 BYOK 的真实 AI 生成与修改已用本地 CORS mock 模型验证（规划 → 代码 → 校验 → 修复 → 编辑 → 持久化），不依赖外部 API：*

![在线试玩版：AI 已生成并修改应用](docs/screenshots/online-ai.png)

### 完整全栈版：服务端保管 Key

复制 `.env.example` 为 `.env.local`，填入任意 **OpenAI Chat Completions 兼容**服务的配置：

```dotenv
AI_API_KEY=sk-your-key
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4.1-mini

# 可选
AI_MAX_TOKENS=16000
AI_TEMPERATURE=0.55
# DATA_DIR=./data
```

例如 DeepSeek：

```dotenv
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-chat
```

重启开发 / 生产服务后，首页与工作台的引擎状态会变成 **「AI 已连接」**。密钥只存在服务端环境变量中，不会发送到浏览器。未配置或移除 `AI_API_KEY` 时，自动回到演示引擎。

真实 AI 模式下的流水线：

1. **规划**：模型产出应用名称、一句话描述、功能要点；
2. **搭建**：模型生成完整单文件 HTML（内联 CSS / JS）；
3. **静态校验**：检查 `doctype`、完整结构、脚本能否编译、是否使用 `localStorage`、是否包含网络请求 / 外挂脚本等；
4. **自动修复**：校验不通过时把具体问题反馈给模型，最多修复 2 轮；
5. **对话修改**：把当前 HTML 与新要求一起交给模型，输出完整新版本；保留兼容的 `localStorage` 键与数据。

前端实现上只向模型要求「一个完整的、可审核的 HTML 文档」，再由平台负责接入、校验、隔离与保存。在完整全栈版中，模型调用、代码校验和文件写入都发生在服务端，Key 不会下发到浏览器；在线试玩版的 BYOK 模式则使用同一套静态校验规则在浏览器内完成。

> 没有真实 API Key 时，可以用两个离线集成测试验证 AI 调用链路：`npm run test:ai` 验证全栈服务端路径；`npm run test:ai:browser` 验证在线试玩版的浏览器 BYOK 路径。它们都会在本机启动一个极小的 OpenAI 兼容 mock，不访问外部网络。

## 一次完整的使用路径

1. 在首页的输入框描述需求（或从 7 个模板中选一个带回输入框）。
2. 点击「开始生成」，进入工作台；左侧显示真实的阶段进度，右侧从骨架过渡到应用预览。
3. 在预览里操作应用：加购物车、开始计时、添加线索、提交报名……操作会在约半秒内自动保存到服务器。
4. 打开「数据」可以看到真实的 `localStorage` JSON 快照；打开「代码」可以查看或下载完整 HTML；打开「历史」可以恢复任意旧版本。
5. 在左侧继续输入修改要求。演示引擎下可试「把主色换成海盐蓝」或「改名为「山茶小馆」」；接入模型后可做任意功能修改。
6. 点右上角「分享」→「发布并生成链接」，将链接发给别人。访客在公开页的每次操作也会保存到同一个应用快照中。

![Forma 工作台](docs/screenshots/builder.png)

公开页也运行在隔离的 sandbox iframe 中：

![公开应用](docs/screenshots/public-app.png)

移动端工作台：

![移动端预览](docs/screenshots/builder-mobile-preview.png)

## 系统架构

```mermaid
flowchart LR
  U[Browser] -->|SSR / HTTP| N[Next.js App Router]
  N --> P[(SQLite<br/>projects · messages · versions)]
  N --> G[Generation orchestrator]
  G --> D[Demo engine<br/>7 bundled HTML apps]
  G --> A[AI provider\nplan → code → validate → repair]
  G --> P
  B[Builder UI] -->|NDJSON stage stream| N
  B --> S[Preview iframe\nsandbox · opaque origin]
  S -->|postMessage localStorage snapshot| B
  B -->|PUT /data · debounced| N
  PUB[Public wrapper] --> S2[Public iframe\nsame sandbox rules]
  S2 -->|postMessage snapshot| PUB
  PUB -->|PUT /api/public/:slug/data| N
  B -. share .-> PUB
```

### 生成编排

- `lib/generate.ts` 是统一入口，根据引擎模式与项目上一个版本选择演示引擎或 AI。
- `app/api/projects/[id]/generate/route.ts` 负责加锁、写对话、管理状态、向客户端发送 NDJSON 阶段事件，并在成功时原子写入「项目 + 版本快照 + 助手消息」。
- 成功生成失败不会破坏上一版：已有代码的项目即使新修改失败，旧版本仍然可预览、可重试。
- 同一项目的生成有进程内锁，重复请求返回「正在生成中」，避免并发写坏版本。

### 数据持久化与预览桥

生成应用的运行环境是一个**不透明源（opaque origin）的 sandbox iframe**，因此原生 `localStorage` 不可用。平台在文档 `<head>` 最前面注入一小段桥接脚本：

- 用兼容标准 Storage API 的 `Proxy` 提供 `localStorage`（含属性访问、`length`、`key` 等）；
- 生成应用每次 `setItem / removeItem / clear` 后，把纯字符串键值快照发给父页面；
- 工作台监听 `message` 并做来源、`appId`、类型和大小校验，420ms 防抖后 `PUT /api/projects/:id/data`；
- 重新加载或刷新版本时，父页面把最新的快照作为 `window.__FORMA_BOOT__` 重新注入；
- 页面离开 / 刷新 / 隐藏时还会触发最佳努力的 keepalive 快照，减少来不及防抖的丢失。

平台同时强制注入与模式匹配的 CSP（默认 `default-src 'none'`，不允许网络与对象嵌入）。模板自带或模型可能附带的 CSP meta 会被替换，避免多重 CSP 误拦截桥接请求，也避免放宽限制。

公开发布不是把生成 HTML 直接作为同源页面返回：`app/p/[slug]/page.tsx` 渲染一个全屏 wrapper，生成应用仍在 sandbox iframe 里，wrapper 只负责把快照转发到公开数据接口。这样生成代码**没有 Forma 的同源权限，不能调用项目 API 或读取其它项目**。

### 版本模型

- `projects`：当前名称、状态、当前 HTML、配置、预览数据、公开 slug 等；
- `messages`：用户 / 助手对话（失败的系统错误也在其中，由 UI 标记和呈现）；
- `versions`：每次成功生成的快照，包含编号、代码、名称、主题配置、摘要与时间。

恢复旧版本会**创建一个新的最新版本**而不是改写历史；应用数据不随版本回退（避免把用户数据当成代码的一部分丢掉）。这也意味着回退代码时应保持数据 schema 兼容，生成 prompt 里明确提醒模型尽量不要改已有存储键与结构。

## 关键工程决策与取舍

### 1. 生成完整 HTML，而不是生成一个 React 项目

**选择**：每次生成一个自包含的单文件 HTML；平台负责托管、隔离、版本与持久化桥接。

**为什么**：交付物可靠且可立即运行；没有为每个生成应用执行 `npm install / build` 的风险和延迟；代码可以在「代码」页完整审阅，也能直接导出。

**代价**：大型多页面应用的结构化编辑不如 AST / 组件化方案灵活；依赖模型输出质量；必须额外做静态检查、修复循环和较强的运行时隔离。对本题所需的快速、可用的「生成一个能操作的应用」来说，这是更稳的取舍。

### 2. 数据不是附赠品：localStorage → 服务器快照

**选择**：不强迫生成应用适配一套固定数据库 schema，而是兼容标准 `localStorage` API，把键值快照同步到服务端。

**为什么**：模型只需要会写最简单的持久化代码；任何应用（无论便签、CRM 或点单）都能复用同一套隔离与保存机制；用户刷新或分享之后数据仍在。

**代价**：整份快照保存，多个同时写入者之间是 last-write-wins；应用自身负责迁移自己的 JSON schema。目前通过 512KB 上限和延迟防抖控制风险。

### 3. 演示引擎也是真产品，不伪装成 AI

**选择**：内置 7 套完整应用，作为无密钥时的确定性演示引擎；明确展示引擎状态与能力边界。

**为什么**：没有 API Key 的评审者仍然能完整体验「生成 → 交互 → 持久化 → 迭代 → 回退 → 分享」；不会因为网络或密钥问题看到一个死掉的原型。

**代价**：自由需求的覆盖有限。生成任意应用需要配置模型。这个边界被明确展示，而且界面会告诉用户怎么接入模型，而不是给出不相关的假应用。

### 4. 隔离优先的运行模型

**选择**：预览与公开页都运行在不含 `allow-same-origin` 的 sandbox iframe 中，使用严格 CSP；数据通过经过校验的 postMessage 桥传递。

**为什么**：生成代码可能来自不可信模型输出，不应拥有 Forma 同源 Cookie / API 权限。即便模型生成了恶意或跑飞的代码，它的影响面也被限制在 sandbox 里。

**代价**：不能使用原生 `localStorage`、外部字体加载或网络请求，需要在提示词、静态校验和桥接脚本之间维持契约。对外部依赖的自由度因此降低。

### 5. SQLite + 单 Node 服务

**选择**：Node 内置 `node:sqlite`（`DatabaseSync`），WAL 模式、显式事务，启动自动建表，单实例 Node 进程；没有原生编译依赖，Docker 镜像更小、安装更稳。

**为什么**：零外部依赖，可直接跑在本地、Docker 或有持久磁盘的容器平台；足够支撑原型与单人工作流。

**代价**：不适合 serverless 多实例部署（Vercel 之类共享临时文件系统不能持久保存）；没有真实并发写入合并。想做多租户 SaaS，下一步应是 Postgres / Turso 等网络数据库 + 对象存储 + 鉴权。

### 6. 体验上的几个小取舍

- 生成进度用**真实的阶段事件**（理解 / 规划 / 搭建 / 校验 / 修复），不是假进度条；但为了快速首屏，没有把模型 token 逐字流到聊天区。
- 应用修改是「完整版本替换」而非 diff 补丁，方便审核、回退与每次保存同一份版本快照。
- 首页项目卡直接渲染**实际应用的缩略预览**（等比缩小的同款 sandbox iframe），而不是预制封面图。
- 完成或失败时优先保证上一版本可用；错误会保留在对话中并给出可重试操作。
- 中文与英文标题混排、暖纸色 + 森林绿 / 柑橘橙 / 青柠黄的编辑感视觉，是刻意的品牌化选择；同时保证 390px 下无横向溢出、可键盘操作、有可见聚焦态。

## 项目结构

```text
app/
  page.tsx                    首页（服务端读取工作台项目）
  build/[id]/page.tsx         应用工作台
  p/[slug]/page.tsx           公开发布的 wrapper 页面
  api/                        项目、生成、数据、发布、恢复、状态、公开数据
  globals.css                 全局设计系统、首页与工作台样式
components/
  home-view.tsx               首页交互与项目列表
  builder.tsx                 工作台：对话、预览、代码、数据、历史、分享
  public-app.tsx              公开应用的隔离宿主与保存桥
  prompt-composer.tsx         首页输入框
  project-thumbnail.tsx       首页真实应用缩略预览
  engine-info-modal.tsx       引擎说明与接入方式
  modal.tsx                   可访问、支持焦点陷阱的弹层
lib/
  ai.ts                       OpenAI 兼容调用、规划、校验与修复
  demo.ts                     演示引擎：模板匹配、名称 / 主色修改
  generate.ts                 生成编排入口
  db.ts                       SQLite schema 与数据访问
  preview-bridge.ts           sandbox 存储桥、CSP、启动数据注入
  template-meta.ts            7 套模板的元数据与主题色
  types.ts / utils.ts / ...
templates/                    7 个自包含、可单独打开的 HTML 应用
scripts/
  check-templates.mjs         模板静态与占位符回归检查
  e2e.mjs                     真实浏览器端到端验收（60 项断言）
  static-e2e.mjs              在线试玩版验收（28 项断言）
  static-ai-e2e.mjs           在线版浏览器 BYOK AI 验收（32 项断言）
  mock-ai.mjs / ai-e2e.mjs    AI provider 服务端离线集成测试（18 项断言）
  build-static-demo.mjs       把 7 套模板打包到 GitHub Pages 静态试玩版
  seed-demo.mjs               通过公开 API 生成 7 个示例应用
docs/
  index.html / demo.css / demo.js / templates-data.js
                              GitHub Pages 在线试玩版（演示引擎 + 浏览器 BYOK AI）
  DEPLOYMENT.md               部署与持久化说明
  screenshots/                README 使用的真实截图
.github/workflows/ci.yml     GitHub Actions：构建 + 四套浏览器测试
Dockerfile / docker-compose.yml / render.yaml / fly.toml.example
```

## API

| Method | Path | 作用 |
| --- | --- | --- |
| `GET` | `/api/status` | 当前引擎（演示 / AI）与模型 |
| `GET` / `POST` | `/api/projects` | 项目列表 / 以 prompt 创建草稿 |
| `GET` / `PATCH` / `DELETE` | `/api/projects/:id` | 详情 / 改名 / 删除 |
| `POST` | `/api/projects/:id/generate` | 首次生成或对话修改；返回 NDJSON 阶段事件 |
| `PUT` | `/api/projects/:id/data` | 保存预览的 localStorage 快照 |
| `POST` | `/api/projects/:id/publish` | 发布（生成唯一 slug）或取消发布 |
| `POST` | `/api/projects/:id/restore` | 把某个历史版本恢复为新的最新版本 |
| `GET` / `PUT` | `/api/public/:slug/data` | 公开应用读取 / 保存共享数据 |

生成接口的 NDJSON 每一行是一个事件：`stage`（含阶段与说明）、`done`（返回完整项目）、`error`（错误、是否可重试、最新项目）。项目 ID 为随机短 ID；公开链接形如 `/p/app-<10位十六进制>`。

## 测试与验证

| 命令 | 测什么 |
| --- | --- |
| `npm run check` | TypeScript 严格检查 + 7 套模板的占位符、单脚本编译、必要控件、存储键、无网络依赖等静态检查 |
| `npm run test:e2e` | 需要 `npm run start` 已运行且是 demo 引擎；真实 Chrome + Playwright，60 项断言覆盖创建、预览、交互、持久化、代码/数据、对话修改、版本回退、发布、公开页、移动端和删除 |
| `npm run test:static` | 对 GitHub Pages / `docs/` 在线试玩版做 28 项浏览器断言：生成、sandbox、真实交互、本地持久化、刷新恢复、主题修改、数据/代码标签、下载、新建、移动端。设置 `STATIC_DEMO_URL=https://rushansishui.github.io/forma-ai-app-studio/` 可直接测线上地址 |
| `npm run test:ai` | 需要先 `npm run build`；自动启动 mock 模型与独立 Forma 实例，验证真实 AI provider 路径的 18 项断言，不消耗外部 API |
| `npm run test:ai:browser` | 自动启动启用 CORS 的 mock 模型，通过在线试玩版的设置弹窗填入测试 Key，验证浏览器直连 AI 的规划 / 生成 / 静态校验 / 修改 / 持久化 / 断开清理，共 32 项断言 |

本次最终验证结果：

- `npm run check`：通过（TypeScript 0 错误，7/7 模板 PASS）。
- `npm run test:e2e`：**PASS — 60 browser assertions completed.**（本地构建与公网隧道访问两种方式都通过）
- `npm run test:static`：**PASS — 28 static playground assertions completed.**
- `npm run test:ai`：**PASS — 18 AI-provider assertions completed.**
- `npm run test:ai:browser`：**PASS — 32 browser-side BYOK AI assertions completed.**
- **GitHub Actions CI**：通过（Ubuntu + Node 22：安装、类型检查、模板检查、生产构建、在线试玩版 E2E、浏览器 BYOK AI E2E、完整全栈 E2E、服务端 AI 链路 E2E 全部成功）。
- 另外人工检查了 1440 / 768 / 390 宽度下的截图与三视口预览；每个模板还进行过核心交互刷新恢复测试。

> Docker 路径也已实际验证：本机执行 `docker build -t forma-studio:test .` 成功；用该镜像在 3100 端口启动容器（挂载持久卷到 `/app/data`）后，`E2E_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` 的 60 项断言全部通过；重启容器后 SQLite 中的项目仍然存在。

测试会自己创建并在结束时删除测试项目，不污染你的工作台。AI 测试使用独立 `DATA_DIR`（`data/ai-e2e`），结束后清理。

小提示：

- Playwright 使用本机 Chrome / Edge，不下载额外浏览器；找不到时设置 `CHROME_PATH`；
- `test:e2e` 或 `seed:demo` 可以用 `E2E_BASE_URL` / `FORMA_URL` 指向另一端口；
- 无头环境可运行 `npm run dev -- -p 3000` 作为测试目标。

## 部署

仓库提供了 `Dockerfile` 和 `docker-compose.yml`，服务监听 `3000`，SQLite 数据放在持久卷 `/app/data`。

```bash
cp .env.example .env        # 可留空 AI_API_KEY，先以演示引擎运行
docker compose up --build -d
# 打开 http://localhost:3000
```

或者直接：

```bash
docker build -t forma-studio .
docker run -d --name forma -p 3000:3000 -v forma_data:/app/data \
  -e AI_API_KEY= -e AI_BASE_URL=https://api.openai.com/v1 -e AI_MODEL=gpt-4.1-mini \
  forma-studio
```

如果选择 Railway、Render、Fly.io 或一台 VPS：使用仓库 Dockerfile 部署，**把持久卷挂载到 `/app/data`**，并配置 `AI_API_KEY / AI_BASE_URL / AI_MODEL`。

- **Render**：仓库带有 `render.yaml` Blueprint（Docker、健康检查 `/api/status`、1GB 磁盘、单实例）。在 Render 连接本仓库即可按 Blueprint 创建；Render 的持久磁盘需要付费实例，`AI_API_KEY` 在控制台设置为 secret。
- **Fly.io**：复制 `fly.toml.example` 为 `fly.toml`、修改全局唯一 app 名，然后创建 volume、设置 `AI_API_KEY` secret 并 `fly deploy`。
- **Railway**：选择 Dockerfile 部署，在服务里加一个挂载到 `/app/data` 的 Volume，设置同样的环境变量；保持单副本。

**不建议直接部署到 Vercel**：本地 SQLite 文件系统不是持久的，多实例之间也无法共享。更详细的说明见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。

## 已知边界与下一步

这是按笔试要求完成的**单用户、无注册**原型；在把它当作产品继续演进之前，还有这些清晰的边界：

- **演示引擎不是任意代码生成器**。它适合离线验收完整产品链路；真正自由需求需要配置模型。演示模式下已有应用只支持改名称与主色。
- **在线试玩版的 BYOK AI 仍是浏览器直连**：需要访问者自己的 Key，并且模型服务必须允许 CORS；Key 只在当前标签页（sessionStorage），关闭标签页即清除；工作区和数据只保存在该浏览器。想要 Key 留在服务端、服务端持久化与公开分享，使用完整全栈版。
- **没有鉴权与多租户隔离**。按题目要求不做注册，因此所有工作台 API 在本实例内都是开放的；公开链接的访客也会共享同一份应用数据。若上线给真实用户，需要加登录、所有权校验、公开应用的独立数据命名空间与限流。
- **单实例 SQLite**。不支持横向扩容；同一应用被所有者和公开访客同时写入时是 last-write-wins。真实协作需要数据库事务、事件日志或合并策略。
- **Node 内置 SQLite 仍标为 experimental**：本项目使用 `node:sqlite` 避免原生模块编译，Node 22 会打印实验性警告；它适合本作业与单实例 Demo，正式产品可平滑换成 libSQL / Postgres 等更成熟的数据库服务。
- **生成质量依赖模型**。静态校验覆盖结构、脚本语法、持久化与禁用网络，但不等于形式化验证；更复杂的应用仍可能出现运行时逻辑缺陷。隔离层确保这些问题局限在 sandbox 内。
- **模型输出大小与时间有上限**：AI 生成 HTML 限制在 150 KB 内，失败最多自动修复两轮；预览数据快照上限 512 KB、每个项目保留最近 30 个版本。
- **未做实时订阅**。公开访客的保存不会实时推送到已打开的工作台；刷新或继续操作时以最新快照为准。

如果继续做，我会优先补上的顺序是：账号与所有权、AI provider 的令牌级流式输出、公开数据的按访客/会话隔离，以及完整全栈版的稳定公网托管（当前稳定公网入口是 GitHub Pages 的浏览器试玩版；完整版适合本地 / 自有容器平台运行）。

---

**Forma** · built with Next.js 16, React 19, TypeScript, SQLite, and a lot of attention to the small interactions.
