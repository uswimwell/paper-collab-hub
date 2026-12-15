# 课题组文献协作库（handoff）

一个课题组文献精读协作站：匿名读公开样例；组员登录后收藏、写私有/组内笔记、推荐与讨论；支持成员上传精读 HTML；管理员处理异常下架与遗留数据。

## 技术栈

- 前端：原生 HTML / CSS / JavaScript，hash 路由，静态文件在 `web/`
- 后端：`functions/router.mjs`（Request/Response 接口，核心业务）
- 线上生产入口：`functions/index.ts`，Deno + Qoder Sites SDK
- 数据库：PostgreSQL 兼容，结构见 `schema.sql`（`app` schema）
- 内容：中文精读 / 中英对照 HTML；上传正文存 `paper_docs`，也可走对象存储

## 重要：这份代码不是“clone 就能跑”的通用 Node 项目

`functions/index.ts` 依赖 Qoder Sites 平台生成的：

```text
functions/_qoder/backend.mjs
functions/_qoder/storage.mjs
```

这两个文件不在本仓库中。它们分别负责数据库和对象存储适配。

- 如果部署到 **Qoder Sites**：平台会生成这两个适配器，代码可接近 1:1 运行。
- 如果部署到 **NAS / 普通服务器**：需要替换为 Postgres 与本地卷/MinIO/S3 适配器，或用 Node 重写入口。具体见 [DEPLOY-NAS.md](DEPLOY-NAS.md)。

## 本地预览与测试

需要 Node.js 20+。

```bash
# 后端闭环测试（不需要线上数据库）
node --test test/check.mjs

# 本地假数据库预览（默认 8787；使用 dev/.data 持久化）
node dev/server.mjs

# 清空本地假数据后重新 seed
node dev/server.mjs --reset
```

本地预览使用 `dev/.data/`，已在 `.gitignore` 中排除，不能提交。

## 接手人快速开始

```bash
git clone https://github.com/uswimwell/paper-collab-hub.git
cd paper-collab-hub
git checkout -b nas-deploy
node --test test/check.mjs
```

先读 [DEPLOY-NAS.md](DEPLOY-NAS.md)。不要直接改 `main`；在 `nas-deploy` 分支上改，确认后再合并/推送。

## 成员上传

```bash
HUB_KEY=hub_xxx \
node scripts/upload-paper.mjs \
  --explain "中文精读.html" \
  --bilingual "中英对照.html" \
  --title "论文标题" \
  --category "评估、泛化与校准"
```

也可以用 `HUB_USER` / `HUB_PASS` 登录后上传。详细流程见 [docs/精读上传SOP.md](docs/精读上传SOP.md)。

## 目录说明

```text
web/                 前端静态文件
functions/           后端核心（router、http、session、password、validate）
schema.sql           Postgres 表结构
seed-assets/         3 篇公开演示内容（HTML + 元数据）
scripts/             成员上传脚本
upload-kit/          分发给组员的上传工具源码
test/                后端测试与 fake DB
dev/server.mjs       本地假数据库预览服务器
dev/seed.mjs         本地演示数据 seed
docs/                精读上传 SOP
```

## 没有放进仓库的内容

以下内容**故意不提交**，避免隐私与密钥泄露：

- 线上数据库：`users`、`sessions`、`api_keys`、`notes`、`collections` 等真实数据
- `dev/.data/state.json`（本地用户、会话、密码哈希、笔记）
- `dev/.tmp-*`（cookie、登录响应、临时抓取页）
- `dev/seed-prod.mjs`（线上生产种子）
- `dev-log/`（带真实成员姓名的截图与历史记录）
- `.qoder.site`（Qoder Sites 站点描述）
- `paper_notes/`、`文献PDF/`（论文 PDF 与研究数据）
- `seed-assets/users.json`、`seed-assets/uploads.json`（账号与用户内容）

接手人如果需要真实业务数据，请单独做**脱敏导出**，不要从 GitHub 或聊天记录里拿真实成员数据。

## 交接注意

1. 仓库当前为 **public**；如果后续要放入真实数据、数据库导出或密钥，请先改回 private。
2. 不要在仓库里提交 `.env`、数据库密码、对象存储密钥、Qoder 账号信息。
3. 部署到新域名后，必须修改：
   - `functions/http.mjs` 的 `PUBLIC_ORIGIN`
   - `functions/http.mjs` 的 `EXTRA_TRUSTED_ORIGINS`
   - 如 API 路由变化，修改 `web/api.js` 的 `API_BASE`
4. `__Host-` 会话 Cookie 需要 HTTPS；只用 `http://NAS-IP:端口` 测试时登录可能失败。
5. 真实成员密码、API Key、私有笔记不要交给第三方；如需迁移，先取得组员同意并脱敏。
