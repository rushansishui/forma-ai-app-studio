# 部署与持久化说明

> 稳定公网试玩入口：<https://rushansishui.github.io/forma-ai-app-studio/>（GitHub Pages 静态版，数据保存在浏览器；右上角可自带 Key 接入浏览器端真实 AI）。
> 本文说明如何部署**完整全栈版**（SQLite 持久化、版本历史、公开发布、服务端保管模型 Key）。

Forma 是一个单进程 Next.js 应用 + 本地 SQLite 文件，因此部署时最重要的是两件事：

1. **给 `/app/data` 一块持久磁盘**（容器卷或平台 persistent volume）；
2. **只运行一个实例**（不要同时拉多个副本写同一个 SQLite 文件）。

## 1. Docker Compose（推荐）

根目录已有 `Dockerfile`、`.dockerignore` 与 `docker-compose.yml`。

```bash
cp .env.example .env
# 编辑 .env：AI_API_KEY 可留空（演示引擎），也可填 OpenAI 兼容模型配置
docker compose up --build -d
docker compose logs -f forma
```

打开 `http://localhost:3000`。数据保存在 named volume `forma_data` 内（挂载到 `/app/data`）。容器带有 health check，会定期请求 `/api/status`。

如果需要带持久化卷重建：

```bash
docker compose down          # 不加 -v，卷会保留
docker compose up --build -d
```

备份：

```bash
docker run --rm -v forma_forma_data:/data -v "$PWD:/backup" alpine \
  sh -c 'cp /data/forma.db* /backup/'
```

> 卷的实际名称通常是 `<compose 项目名>_forma_data`，可用 `docker volume ls` 确认。备份最好在流量低时进行，并同时保留 `-wal` / `-shm` 文件；或先停容器再只备份 `forma.db`。

## 2. 直接 Docker

```bash
docker build -t forma-studio .
docker run -d --name forma -p 3000:3000 -v forma_data:/app/data \
  -e AI_API_KEY=sk-... \
  -e AI_BASE_URL=https://api.openai.com/v1 \
  -e AI_MODEL=gpt-4.1-mini \
  forma-studio
```

不传 `AI_API_KEY` 时使用内置演示引擎。`AI_BASE_URL` 要指向提供 `/chat/completions` 的 OpenAI 兼容根地址，例如：

| 服务 | AI_BASE_URL | AI_MODEL 示例 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini`（按账号可用模型调整） |
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` |
| OpenRouter | `https://openrouter.ai/api/v1` | 账号可用的模型名 |
| 自建兼容服务 | 你的根地址 | 你的模型名 |

`AI_MAX_TOKENS` 默认 16000；某些模型的输出上限更低时请调小。`AI_TEMPERATURE` 默认 0.55，若模型不支持 temperature，可设置 `AI_TEMPERATURE=`（空）或在请求失败时让客户端自动重试。

## 3. Railway / Render / Fly.io / VPS

选择能运行 Dockerfile 的容器平台，并：

- 为服务挂载 persistent volume 到 **`/app/data`**；
- 配置 `AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL`、`AI_MAX_TOKENS`；
- 将健康检查路径设为 `/api/status`，端口 3000；
- 只保留 **1 个实例 / 1 个容器副本**；
- 前面加 HTTPS 反向代理 / 平台自带 TLS。

仓库里已经准备了两种平台配置：

- **Render Blueprint**：`render.yaml`（Docker、健康检查 `/api/status`、1GB 磁盘挂载 `/app/data`、单实例；持久磁盘需要付费实例）。在 Render 里连接公开仓库即可按 Blueprint 创建，`AI_API_KEY` 在控制台填写为 secret。
- **Fly.io**：复制 `fly.toml.example` 为 `fly.toml`，把 app 名改成全局唯一；`fly volumes create forma_data --region sin --size 1`，`fly secrets set AI_API_KEY=...`，然后 `fly deploy`。
- **Railway**：选 Dockerfile 构建，手动添加挂载到 `/app/data` 的 Volume，配置环境变量并保持单副本。

`DATA_DIR` 默认是进程工作目录下 `./data`；容器里已固定为 `/app/data`。如果自行用 PM2 / systemd / `npm run start` 在裸机部署，把 `DATA_DIR` 设到一个固定、可持久写、有备份的路径。

VPS 上可直接：

```bash
npm ci
npm run build
DATA_DIR=/srv/forma-data npm run start -- -p 3000
```

然后用 Caddy / Nginx 做 HTTPS 反代。请务必保持单实例，不要使用 cluster 模式。

## 4. 当前不适合的方式

- **Vercel / Netlify Functions 等 serverless**：临时文件系统不持久，多实例之间看不到同一份 SQLite；需要先迁移到 Postgres / Turso + 对象存储才适合。
- **同一个 SQLite 挂到多个 regional replica**：文件锁无法跨节点共享，可能损坏或读到旧数据。
- **公开给真实大流量用户**：这个原型按笔试要求不做鉴权与多租户隔离，工作台 API 与所有公开访客共享当前实例数据；应作为个人 demo / review 环境使用。

## 5. 发布后的快速验收

部署完成后依次检查：

```bash
curl -s https://your-domain.example/api/status
# 应返回 {"engine":{"mode":"demo"|"ai","model":"...","label":"...","hint":"..."}}

# 若服务器在 demo 引擎并且你想预置示例：
FORMA_URL=https://your-domain.example npm run seed:demo
```

浏览器里：

1. `/` 能正常加载，右下水印与项目缩略图都来自真实服务；
2. 创建一个应用 → 看到阶段进度 → 预览可用；
3. 在应用里做一次写操作（例如加入购物袋）→ 刷新后仍在；
4. 「数据 / 代码 / 历史」可切换；发布后 `/p/app-...` 可打开、可操作、刷新后数据仍在；
5. 取消发布后公开链接返回 404。

## 6. 运行后的维护清单

- **备份** `forma.db`（连同停容器时的 WAL 文件），并定期验证恢复；
- **升级模型** 时先在一个新实例 / 新数据目录验证真实 provider 链路，再切换；
- **不要提交** `.env.local` 或 `data/` 到版本库（`.gitignore` 已包含）；
- 若要改成真实对外产品：先加登录与项目所有者校验、公开应用独立数据分区、限流、审计与数据库迁移，再考虑扩容。
