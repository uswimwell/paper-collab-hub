# NAS 部署说明（Docker + Postgres + Nginx）

目标环境：群晖 / 威联通 / TrueNAS 等支持 Docker 的 NAS。  
如果 NAS 只支持文件存储、不支持 Docker，需要换一台小主机或虚拟机。

## 1. 目标架构

```text
浏览器
  │  HTTPS 443
  ▼
NAS 反向代理 / Nginx
  ├── /                         -> web 容器（静态前端）
  └── /functions/v1/app/api/*   -> api 容器（Node 20）
                                   ├── Postgres（业务数据）
                                   └── 本地卷 / MinIO（正文与图片）
```

- 对外只映射 **443/80** 到 Nginx/反向代理。
- **不要**把 Postgres 5432、MinIO 9000 映射到公网。
- 演示/内网测试可以只开 NAS 内网地址；公网访问建议 HTTPS + 强口令。

## 2. 当前代码上 NAS 必须做的改造

### 2.1 后端入口

`functions/index.ts` 是 Qoder Sites 的 Deno 入口，不能直接在 Node 上跑。  
用 `dev/server.mjs` 作为参考，写一个 Node 入口：

```js
import http from 'node:http';
import { createApplication } from '../functions/router.mjs';
import { createPgDb } from './db-postgres.mjs';
import { createLocalStorage } from './storage-local.mjs';

const app = createApplication({
  db: createPgDb(process.env.DATABASE_URL),
  storage: createLocalStorage(process.env.STORAGE_DIR),
  origin: process.env.PUBLIC_ORIGIN,
});
```

`functions/router.mjs` 使用标准 `Request` / `Response`，Node 20+ 原生支持；核心业务不需要重写。

### 2.2 数据库适配器

`functions/index.ts` 原本依赖平台生成的 `functions/_qoder/backend.mjs`；本仓库没有这个文件。  
需要实现一个 Postgres 适配器，接口参考：

- `test/fake-db.mjs`：`from().select()/insertIfAbsent()/update()/delete()/eq()/in()/order()/limit()` 等
- `dev/server.mjs`：Node HTTP 入口如何调用 `createApplication`

建议直接用 `pg` 包，连接串放 `DATABASE_URL`，不要写进代码。

### 2.3 存储适配器

原本依赖 `functions/_qoder/storage.mjs`；本仓库没有这个文件。  
两种做法：

1. **本地卷（最简单）**：把 HTML/图片写到 NAS 的 `STORAGE_DIR`，实现 `put/get/delete`。
2. **MinIO/S3**：用 MinIO 容器，按 S3 SDK 实现同样的接口。

如果只是先把站跑起来，正文可以优先走 `paper_docs` 表；存储适配器只处理附件/图片。

### 2.4 路由与 Origin

- 前端固定请求 `/functions/v1/app/api`（见 `web/api.js`）。
- Nginx 反代保留这个前缀到 `api:8787`，前端不用改；如果改成 `/api`，要同步修改 `web/api.js`。
- 修改 `functions/http.mjs`：
  - `PUBLIC_ORIGIN` 改为 NAS 的 HTTPS 域名
  - `EXTRA_TRUSTED_ORIGINS` 加入 NAS 域名（含端口，如测试用 `https://nas.example.com:5443`）
- 不配置会导致登录/写操作 `origin_forbidden`。

### 2.5 Cookie 与 HTTPS

当前会话使用 `__Host-` Cookie。`__Host-` 要求：

- HTTPS
- `Secure`
- `Path=/`
- 不能带 `Domain`

如果只用 `http://NAS-IP:端口` 测试，登录可能拿不到 Cookie。  
正式环境请用 NAS 反向代理 + Let's Encrypt/自签证书上 HTTPS；临时 HTTP 测试需要修改 Cookie 名称/属性（不推荐长期这样）。

### 2.6 数据库与内容

1. 建 Postgres 数据库，确保有 `app` schema（`schema.sql`）。
2. 导入 `schema.sql`。
3. 导入演示内容：
   - `seed-assets/*.html`
   - `seed-assets/papers.json`
   - `seed-assets/attachments.json`
   - `seed-assets/ids.json`
4. `seed-assets/users.json` 与 `uploads.json` **没有放进仓库**（含账号/用户内容）；本地演示账号由 `dev/seed.mjs` 生成，生产请重新建管理员与成员。
5. 如果要把当前线上内容迁到 NAS，请单独做**脱敏导出**：只导 `papers`、`paper_docs`、`attachments` 元数据、`paper_tags`、公开 `shares/comments`；不要导 `users`、`sessions`、`api_keys`、`notes`、`collections`。

## 3. Docker 组合建议

```text
nas-deploy/
├── docker-compose.yml
├── nginx.conf
├── Dockerfile.api
├── db-postgres.mjs
├── storage-local.mjs
└── .env                 # 不提交；DATABASE_URL / PUBLIC_ORIGIN 等
```

容器：

- `web`：Nginx，托管 `web/` 静态文件，并反代 `/functions/v1/app/api` 到 `api:8787`
- `api`：Node 20，运行 `server.mjs`
- `db`：Postgres 16，挂载 NAS 卷
- `minio`（可选）：对象存储；不用就挂本地卷

NAS 反向代理只需把 `https://你的域名` 转到 `web:80`。数据库和 MinIO 只加入 Docker 内部网络。

## 4. 安全要求

- 不要把 5432、9000 映射到公网。
- 公网访问必须 HTTPS；NAS 防火墙只开 443/80。
- 如果 NAS 只在校内/内网，弱口令是你们自己的选择；一旦做公网端口映射，弱口令风险很高，建议至少改成 10 位以上。
- 不要把 `.env`、数据库密码、API Key 提交到 GitHub。
- 真实成员姓名、私有笔记、收藏、上传正文不要给外包；用 demo 数据联调，迁移真实数据另行授权并脱敏。
- 定期备份 Postgres 与存储卷。

## 5. 验收清单

- [ ] 匿名首页能打开，公开样例可读
- [ ] 演示账号能登录，登录后默认进「我的文献库」
- [ ] 收藏/私有笔记/推荐/讨论闭环可用
- [ ] A 的私有笔记，B 看不到
- [ ] 成员上传 HTML 后，`contentStatus=200`，列表可见
- [ ] 管理员能处理异常下架/遗留数据
- [ ] `node --test test/check.mjs` 7/7
- [ ] 刷新后数据仍在
- [ ] 新域名已加入 `EXTRA_TRUSTED_ORIGINS`
- [ ] HTTPS 下 `__Host-` Cookie 正常
- [ ] 只映射 443/80，数据库/存储未暴露公网
