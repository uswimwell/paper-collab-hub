// 本地开发服务器：静态前端 + 同源 Function 路由（假库/假存储，无云凭据）。
// 仅绑定回环地址；数据库状态落盘 dev/.data/state.json，重启不丢笔记与登录。
import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { createApplication } from '../functions/router.mjs';
import { createFakeDb, createFakeStorage } from '../test/fake-db.mjs';
import { seed, loadSeedAssets, backfillPaperMeta, ensureDemoPersonas } from './seed.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const WEB = path.join(ROOT, 'web');
const PORT = Number(process.env.PORT || 8787);
const ORIGIN = `http://127.0.0.1:${PORT}`;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
};

const db = createFakeDb();
const storage = createFakeStorage();

const TABLES = ['users', 'sessions', 'auth_limiter', 'papers', 'collections', 'shares', 'notes', 'comments', 'attachments', 'submissions', 'paper_docs', 'api_keys', 'paper_tags'];
const DATA_FILE = process.env.HUB_STATE_FILE
  ? path.resolve(process.env.HUB_STATE_FILE)
  : path.join(ROOT, 'dev', '.data', 'state.json');
const RESET = process.argv.includes('--reset');
const EPHEMERAL = process.argv.includes('--ephemeral');

let restored = false;
if (!EPHEMERAL && !RESET && existsSync(DATA_FILE)) {
  try {
    const state = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    for (const t of TABLES) if (Array.isArray(state?.tables?.[t])) db.seed(t, state.tables[t]);
    restored = true;
  } catch (error) {
    console.error('本地状态文件无法读取，改用全新种子：', error.message);
  }
}

let persistTimer = null;
function persistNow() {
  clearTimeout(persistTimer);
  persistTimer = null;
  const tables = Object.fromEntries(TABLES.map((t) => [t, db.dump(t)]));
  return mkdir(path.dirname(DATA_FILE), { recursive: true })
    .then(() => writeFile(`${DATA_FILE}.tmp`, JSON.stringify({ version: 1, savedAt: new Date().toISOString(), tables })))
    .then(() => rename(`${DATA_FILE}.tmp`, DATA_FILE))
    .catch((error) => console.error('本地状态保存失败：', error.message));
}
function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(persistNow, 60);
}
db.control.onWrite = EPHEMERAL ? undefined : schedulePersist;

const info = restored ? { users: [], papers: db.dump('papers').length } : await seed(db, storage);
if (restored) { await backfillPaperMeta(db); await ensureDemoPersonas(db); await loadSeedAssets(db, storage); }
if (!EPHEMERAL) await persistNow();
const handle = createApplication({ db, storage, origin: ORIGIN });

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, ORIGIN);
    if (url.pathname.startsWith('/functions/v1/app')) {
      const request = new Request(ORIGIN + req.url, {
        method: req.method,
        headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req),
        duplex: 'half',
      });
      const response = await handle({ request });
      const headers = Object.fromEntries(response.headers.entries());
      const cookies = response.headers.getSetCookie?.() || [];
      delete headers['set-cookie'];
      if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(response.status, headers);
      const bytes = Buffer.from(await response.arrayBuffer());
      res.end(bytes);
      return;
    }
    let filePath = path.normalize(path.join(WEB, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!filePath.startsWith(WEB) || !existsSync(filePath)) filePath = path.join(WEB, 'index.html');
    const bytes = await readFile(filePath);
    res.writeHead(200, {
      'content-type': TYPES[path.extname(filePath)] || 'application/octet-stream',
      // 本地开发：禁用缓存，避免浏览器沿用旧的 app.js/reader.js 造成「改了没生效」。
      'cache-control': 'no-store',
    });
    res.end(bytes);
  } catch (error) {
    console.error(error);
    if (res.headersSent) { res.end(); return; }
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('dev server error');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`本地预览: ${ORIGIN}`);
  console.log(restored ? `已恢复本地状态：${info.papers} 篇文献（笔记、收藏与登录会话都保留）` : `样例文献: ${info.papers} 篇`);
  console.log('开发账号（仅本地）:');
  for (const line of (info.users.length ? info.users : ['admin / admin-password-2026', 'demo-a / demo-password-2026', 'demo-b / demo-password-2026'])) console.log(`  ${line}`);
  console.log(EPHEMERAL ? '临时内存模式（--ephemeral，不落盘）' : `数据文件: ${DATA_FILE}（重置：node dev/server.mjs --reset）`);
});