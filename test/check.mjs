// 本地闭环演练：node --test test/check.mjs
// 覆盖：首管引导、建号、匿名/演示/真实三级可见性、收藏→私有笔记→推荐→讨论、
// 私有隔离、刷新保活、退出失效、强制改密、幂等、限流、CSRF、禁用、演示重置。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication, WEAK_LOGIN_GRACE_UNTIL, weakLoginBlocked } from '../functions/router.mjs';
import { createFakeDb, createFakeStorage } from './fake-db.mjs';
import { hashPassword } from '../functions/passwords.mjs';

const ORIGIN = 'http://127.0.0.1:8787';
const BASE = `${ORIGIN}/functions/v1/app`;

function makeApp() {
  const db = createFakeDb();
  const storage = createFakeStorage();
  const handle = createApplication({ db, storage, origin: ORIGIN });
  const call = async (method, path, { body, cookie, headers = {}, origin = ORIGIN } = {}) => {
    const h = { ...headers };
    if (origin) h.origin = origin;
    if (cookie) h.cookie = cookie;
    if (body !== undefined) h['content-type'] = 'application/json';
    const request = new Request(BASE + path, {
      method, headers: h, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const response = await handle({ request });
    const setCookie = response.headers.get('set-cookie');
    const type = response.headers.get('content-type') || '';
    const payload = type.includes('application/json') ? await response.json() : await response.text();
    return {
      status: response.status, body: payload, cookie: setCookie ? setCookie.split(';')[0] : null,
      headers: Object.fromEntries(response.headers.entries()),
    };
  };
  return { db, storage, call };
}

const uuid = () => crypto.randomUUID();
const PASSWORD = 'lab-password-12345';

async function bootstrapAdmin(app) {
  const r = await app.call('POST', '/api/bootstrap', {
    body: { username: 'admin', password: PASSWORD, display_name: '管理员' },
  });
  assert.equal(r.status, 201);
  return r.cookie;
}

async function seedPapers(app, adminCookie) {
  const demoPaper = {
    id: uuid(), slug: '2017_Roberts_demo', doi: '10.1111/demo', title: '演示文献·BirdNET 监测',
    title_en: 'Demo paper', authors: 'Roberts', year: 2017, venue: 'Ecography',
    category: '检测、分类与个体识别', tags: 'BirdNET', topics: '', metrics: 'JIF 4.0（示例）',
    visibility: 'public_demo', created_at: new Date().toISOString(),
  };
  const groupPaper = {
    id: uuid(), slug: '2025_Thompson_group', doi: '10.1111/ibi.13357', title: '组内文献·后处理框架',
    title_en: 'Group paper', authors: 'Thompson', year: 2025, venue: 'Ibis',
    category: '评估、泛化与校准', tags: '阈值', topics: '', metrics: 'JIF 2.9（2025 年度）',
    visibility: 'group', created_at: new Date().toISOString(),
  };
  app.db.seed('papers', [demoPaper, groupPaper]);
  const now = new Date().toISOString();
  app.db.seed('attachments', [
    { id: uuid(), paper_id: demoPaper.id, owner_id: 'seed', visibility: 'public', kind: 'explain', object_path: `papers/${demoPaper.id}/explain.html`, filename: '讲解.html', status: 'ready', created_at: now },
    { id: uuid(), paper_id: groupPaper.id, owner_id: 'seed', visibility: 'group', kind: 'explain', object_path: `papers/${groupPaper.id}/explain.html`, filename: '讲解.html', status: 'ready', created_at: now },
  ]);
  app.storage.put(`papers/${demoPaper.id}/explain.html`, '<html><body>演示精读正文</body></html>');
  app.storage.put(`papers/${groupPaper.id}/explain.html`, '<html><body>组内精读正文</body></html>');
  return { demoPaper, groupPaper };
}

async function login(app, username, password = PASSWORD) {
  const r = await app.call('POST', '/api/login', { body: { username, password } });
  assert.equal(r.status, 200, `login ${username}: ${JSON.stringify(r.body)}`);
  return { cookie: r.cookie, user: r.body.user };
}

test('完整协作闭环与权限隔离', async () => {
  const app = makeApp();
  const adminCookie = await bootstrapAdmin(app);
  assert.equal((await app.call('POST', '/api/bootstrap', { body: { username: 'other', password: PASSWORD } })).status, 403);

  for (const [name, isDemo] of [['demo-a', true], ['demo-b', true], ['member-m', false]]) {
    const r = await app.call('POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { username: name, password: PASSWORD, display_name: name, role: 'member', is_demo: isDemo },
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
  }
  const { demoPaper, groupPaper } = await seedPapers(app);

  // 匿名：只见演示文献，组内文献与正文均 404。
  const anonList = await app.call('GET', '/api/papers');
  assert.equal(anonList.status, 200);
  assert.deepEqual(anonList.body.map((p) => p.id), [demoPaper.id]);
  assert.equal((await app.call('GET', `/api/papers/${groupPaper.id}`)).status, 404);
  assert.equal((await app.call('GET', `/api/papers/${groupPaper.id}/content?kind=explain`)).status, 404);
  const anonContent = await app.call('GET', `/api/papers/${demoPaper.id}/content?kind=explain`);
  assert.equal(anonContent.status, 200);
  assert.match(anonContent.body, /演示精读正文/);

  const a = await login(app, 'demo-a');
  const b = await login(app, 'demo-b');

  // 演示账号同样看不到组内文献。
  assert.equal((await app.call('GET', `/api/papers/${groupPaper.id}`, { cookie: a.cookie })).status, 404);

  // A：收藏 → 私有笔记 → 组内笔记 → 推荐（组员身份进待审核）。
  assert.equal((await app.call('POST', `/api/collections/${demoPaper.id}`, { cookie: a.cookie, body: { read_status: 'reading' } })).status, 201);
  const privateKey = uuid();
  const privateNote = await app.call('POST', '/api/notes', {
    cookie: a.cookie, headers: { 'idempotency-key': privateKey },
    body: { paper_id: demoPaper.id, body: 'A 的私有笔记', visibility: 'private' },
  });
  assert.equal(privateNote.status, 201);
  const groupNote = await app.call('POST', '/api/notes', {
    cookie: a.cookie, headers: { 'idempotency-key': uuid() },
    body: { paper_id: demoPaper.id, body: 'A 的组内笔记', visibility: 'group' },
  });
  assert.equal(groupNote.status, 201);
  const shareKey = uuid();
  const share = await app.call('POST', '/api/shares', {
    cookie: a.cookie, headers: { 'idempotency-key': shareKey },
    body: { paper_id: demoPaper.id, reason: '阈值标定值得全组读' },
  });
  assert.equal(share.status, 201);
  assert.equal(share.body.status, 'published');

  // 幂等：同键同载荷重放返回既有记录；同键不同载荷冲突。
  const replay = await app.call('POST', '/api/notes', {
    cookie: a.cookie, headers: { 'idempotency-key': privateKey },
    body: { paper_id: demoPaper.id, body: 'A 的私有笔记', visibility: 'private' },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.id, privateNote.body.id);
  const conflict = await app.call('POST', '/api/notes', {
    cookie: a.cookie, headers: { 'idempotency-key': privateKey },
    body: { paper_id: demoPaper.id, body: '篡改载荷', visibility: 'private' },
  });
  assert.equal(conflict.status, 409);

  // 免审核：提交即发布，B 立即可见；历史 publish 接口仅管理员可用。
  const feedBefore = await app.call('GET', '/api/feed', { cookie: b.cookie });
  assert.equal(feedBefore.body.length, 1);
  const pending = await app.call('GET', '/api/admin/pending', { cookie: adminCookie });
  assert.equal(pending.body.length, 0);
  assert.equal((await app.call('POST', `/api/shares/${share.body.id}/publish`, { cookie: b.cookie })).status, 403);
  assert.equal((await app.call('POST', `/api/shares/${share.body.id}/publish`, { cookie: adminCookie })).status, 409);
  const feedAfter = await app.call('GET', '/api/feed', { cookie: b.cookie });
  assert.equal(feedAfter.body.length, 1);
  assert.equal(feedAfter.body[0].shared_by_name, 'demo-a');

  const comment = await app.call('POST', '/api/comments', {
    cookie: b.cookie, headers: { 'idempotency-key': uuid() },
    body: { share_id: share.body.id, body: 'B 的讨论回复' },
  });
  assert.equal(comment.status, 201);
  const comments = await app.call('GET', `/api/comments?share_id=${share.body.id}`, { cookie: a.cookie });
  assert.equal(comments.body.length, 1);
  assert.equal(comments.body[0].author_name, 'demo-b');

  // 私有隔离：B 的笔记列表只有 A 的组内笔记 + B 自己的，绝无 A 的私有笔记。
  const bNotes = await app.call('GET', `/api/notes?paper_id=${demoPaper.id}`, { cookie: b.cookie });
  assert.equal(bNotes.body.length, 1);
  assert.equal(bNotes.body[0].body, 'A 的组内笔记');
  const aNotes = await app.call('GET', `/api/notes?paper_id=${demoPaper.id}`, { cookie: a.cookie });
  assert.equal(aNotes.body.length, 2);

  // 刷新保活：同一 Cookie 的新请求仍然有效，云端记录仍在。
  const meAgain = await app.call('GET', '/api/me', { cookie: a.cookie });
  assert.equal(meAgain.body.user.username, 'demo-a');
  const mine = await app.call('GET', '/api/mine', { cookie: a.cookie });
  assert.equal(mine.body.length, 1);
  assert.equal(mine.body[0].read_status, 'reading');

  // 笔记版本冲突与删除。
  const patch = await app.call('PATCH', `/api/notes/${privateNote.body.id}`, {
    cookie: a.cookie, body: { body: 'A 的私有笔记·改', version: 1 },
  });
  assert.equal(patch.status, 200);
  assert.equal((await app.call('PATCH', `/api/notes/${privateNote.body.id}`, {
    cookie: a.cookie, body: { body: '过期版本', version: 1 },
  })).status, 409);
  assert.equal((await app.call('DELETE', `/api/notes/${groupNote.body.id}`, { cookie: b.cookie })).status, 404);
  assert.equal((await app.call('DELETE', `/api/notes/${groupNote.body.id}`, { cookie: a.cookie })).status, 200);
  assert.equal((await app.call('GET', `/api/notes?paper_id=${demoPaper.id}`, { cookie: b.cookie })).body.length, 0);

  // 撤回推荐后推荐流清空。
  assert.equal((await app.call('POST', `/api/shares/${share.body.id}/revoke`, { cookie: a.cookie })).status, 200);
  assert.equal((await app.call('GET', '/api/feed', { cookie: b.cookie })).body.length, 0);

  // 退出：会话立即失效。
  assert.equal((await app.call('POST', '/api/logout', { cookie: b.cookie })).status, 200);
  assert.equal((await app.call('GET', '/api/me', { cookie: b.cookie })).body.user, null);
  assert.equal((await app.call('GET', '/api/mine', { cookie: b.cookie })).status, 401);

  // 真实成员：可见组内文献；强制改密前业务请求被拦。
  const m = await login(app, 'member-m');
  assert.equal(m.user.must_change_password, true);
  assert.equal((await app.call('GET', '/api/papers', { cookie: m.cookie })).status, 403);
  assert.equal((await app.call('POST', '/api/me/password', {
    cookie: m.cookie, body: { current_password: PASSWORD, new_password: 'member-new-password-99' },
  })).status, 200);
  const mList = await app.call('GET', '/api/papers', { cookie: m.cookie });
  assert.equal(mList.body.length, 2);
  assert.equal((await app.call('GET', `/api/papers/${groupPaper.id}/content?kind=explain`, { cookie: m.cookie })).status, 200);

  // CSRF：缺 Origin 的不安全请求被拒。
  assert.equal((await app.call('POST', '/api/login', { body: { username: 'demo-a', password: PASSWORD }, origin: null })).status, 403);

  // 禁用成员：既有会话失效，登录被拒。
  const mId = m.user.id;
  assert.equal((await app.call('POST', `/api/admin/users/${mId}/disable`, { cookie: adminCookie, body: { disabled: true } })).status, 200);
  assert.equal((await app.call('GET', '/api/mine', { cookie: m.cookie })).status, 401);
  assert.equal((await app.call('POST', '/api/login', { body: { username: 'member-m', password: 'member-new-password-99' } })).status, 403);

  // 演示重置：清空演示账号的收藏/笔记/讨论/推荐。
  await app.call('POST', `/api/collections/${demoPaper.id}`, { cookie: a.cookie, body: { read_status: 'read' } });
  const reset = await app.call('POST', '/api/admin/demo-reset', { cookie: adminCookie });
  assert.equal(reset.status, 200);
  assert.ok(reset.body.cleared > 0);
  assert.equal((await app.call('GET', '/api/mine', { cookie: a.cookie })).body.length, 0);
  assert.equal((await app.call('GET', `/api/notes?paper_id=${demoPaper.id}`, { cookie: a.cookie })).body.length, 0);

  // 口令不落明文。
  for (const u of app.db.dump('users')) {
    assert.ok(!JSON.stringify(u).includes(PASSWORD));
    assert.ok(!JSON.stringify(u).includes('member-new-password-99'));
  }
});

test('登录限流：固定窗口累计，失败也计数', async () => {
  const app = makeApp();
  await bootstrapAdmin(app);
  let last;
  for (let i = 0; i < 11; i += 1) {
    last = await app.call('POST', '/api/login', { body: { username: 'admin', password: 'wrong-password-xx' } });
  }
  assert.equal(last.status, 429);
  assert.ok(last.body.error === 'rate_limited');
});

test('写入结果未知不重放：notes 丢响应后同键显式恢复', async () => {
  const app = makeApp();
  const adminCookie = await bootstrapAdmin(app);
  const { demoPaper } = await seedPapers(app);
  const key = uuid();
  app.db.control.dropTable = 'notes';
  const lost = await app.call('POST', '/api/notes', {
    cookie: adminCookie, headers: { 'idempotency-key': key },
    body: { paper_id: demoPaper.id, body: '丢响应的笔记', visibility: 'private' },
  });
  assert.equal(lost.status, 503);
  const writesBefore = app.db.control.writes.filter((t) => t === 'notes').length;
  const recovered = await app.call('POST', '/api/notes', {
    cookie: adminCookie, headers: { 'idempotency-key': key },
    body: { paper_id: demoPaper.id, body: '丢响应的笔记', visibility: 'private' },
  });
  assert.equal(recovered.status, 200);
  assert.equal(app.db.control.writes.filter((t) => t === 'notes').length, writesBefore + 1);
  assert.equal(app.db.dump('notes').length, 1);
});

test('站点初始化状态与非法文献地址', async () => {
  const app = makeApp();
  const initial = await app.call('GET', '/api/site');
  assert.equal(initial.status, 200);
  assert.equal(initial.body.initialized, false);
  await bootstrapAdmin(app);
  const after = await app.call('GET', '/api/site');
  assert.equal(after.status, 200);
  assert.equal(after.body.initialized, true);
  const bad = await app.call('GET', '/api/papers/not-a-uuid');
  assert.equal(bad.status, 404);
  assert.equal(bad.body.error, 'not_found');
});


test('测试窗口内弱口令可登录，窗口结束后阻断且管理员可重置恢复', async () => {
  const app = makeApp();
  const adminCookie = await bootstrapAdmin(app);
  const weak = await hashPassword('123456');
  const weakId = uuid();
  app.db.seed('users', [{
    id: weakId, username: 'weakmember', display_name: '弱口令组员', role: 'member',
    password_salt: weak.salt, password_hash: weak.hash, password_iterations: weak.iterations,
    must_change_password: false, is_demo: false, created_at: new Date().toISOString(),
  }]);
  const expected = weakLoginBlocked({ is_demo: false }, '123456', Date.now()) ? 403 : 200;
  const r = await app.call('POST', '/api/login', { body: { username: 'weakmember', password: '123456' } });
  assert.equal(r.status, expected);
  if (expected === 403) assert.equal(r.body.error, 'weak_password_blocked');
  assert.equal(weakLoginBlocked({ is_demo: false }, '123456', WEAK_LOGIN_GRACE_UNTIL), true);
  assert.equal(weakLoginBlocked({ is_demo: false }, '123456', WEAK_LOGIN_GRACE_UNTIL - 1), false);
  const short = await hashPassword('abcdefghi');
  app.db.seed('users', [{
    id: uuid(), username: 'shortmember', display_name: '短口令组员', role: 'member',
    password_salt: short.salt, password_hash: short.hash, password_iterations: short.iterations,
    must_change_password: false, is_demo: false, created_at: new Date().toISOString(),
  }]);
  const expected2 = weakLoginBlocked({ is_demo: false }, 'abcdefghi', Date.now()) ? 403 : 200;
  const r2 = await app.call('POST', '/api/login', { body: { username: 'shortmember', password: 'abcdefghi' } });
  assert.equal(r2.status, expected2);
  if (expected2 === 403) assert.equal(r2.body.error, 'weak_password_blocked');
  const weakReset = await app.call('POST', `/api/admin/users/${weakId}/reset-password`, {
    cookie: adminCookie, body: { password: 'password123' },
  });
  assert.equal(weakReset.status, 400);
  assert.equal(weakReset.body.error, 'invalid_password');
  // 管理员重置强口令后，该成员可登录并被要求首次改密。
  const reset = await app.call('POST', `/api/admin/users/${weakId}/reset-password`, {
    cookie: adminCookie, body: { password: 'strong-temp-pass-2026' },
  });
  assert.equal(reset.status, 200, JSON.stringify(reset.body));
  const recovered = await app.call('POST', '/api/login', { body: { username: 'weakmember', password: 'strong-temp-pass-2026' } });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.user.must_change_password, true);
});

test('上传内容清洗、正文 CSP 与演示号禁传', async () => {
  const app = makeApp();
  const adminCookie = await bootstrapAdmin(app);
  const demo = await app.call('POST', '/api/admin/users', {
    cookie: adminCookie,
    body: { username: 'demo-a', password: PASSWORD, display_name: '演示 A', role: 'member', is_demo: true },
  });
  assert.equal(demo.status, 201);
  const demoLogin = await login(app, 'demo-a');
  const demoImport = await app.call('POST', '/api/papers/import', {
    cookie: demoLogin.cookie, headers: { 'idempotency-key': uuid() },
    body: { title: '演示上传', category: '评估、泛化与校准', docs: { explain: { filename: 'x.html', html: '<p>x</p>' } } },
  });
  assert.equal(demoImport.status, 403);

  const malicious = '<html><body><scr<script></script>ipt>alert(1)</script><img src=x onerror=alert(1)><a href="jav&#x61;script:alert(1)">x</a><svg onload=alert(1)></svg></body></html>';
  const imp = await app.call('POST', '/api/papers/import', {
    cookie: adminCookie, headers: { 'idempotency-key': uuid() },
    body: { title: 'XSS 清洗样例', category: '评估、泛化与校准', docs: { explain: { filename: 'xss.html', html: malicious } } },
  });
  assert.equal(imp.status, 201, JSON.stringify(imp.body));
  const doc = app.db.dump('paper_docs').find((d) => d.paper_id === imp.body.id && d.kind === 'explain');
  assert.ok(doc);
  assert.doesNotMatch(doc.html, /<\s*script/i);
  assert.doesNotMatch(doc.html, /\son(?:error|load)\s*=/i);
  assert.doesNotMatch(doc.html, /javascript:/i);
  assert.doesNotMatch(doc.html, /jav&#x61;script/i);
  assert.match(doc.html, /href="#"/i);
  // 演示账号遗留的 Bearer Key 也必须失效。
  const rawKey = 'hub_legacy_demo_key';
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawKey))), (b) => b.toString(16).padStart(2, '0')).join('');
  app.db.seed('api_keys', [{
    id: uuid(), user_id: demo.body.id, key_hash: digest, label: 'legacy', created_at: new Date().toISOString(),
    last_used_at: null, revoked_at: null,
  }]);
  const legacyKey = await app.call('GET', '/api/me/uploads', { headers: { authorization: `Bearer ${rawKey}` } });
  assert.equal(legacyKey.status, 401);
  const content = await app.call('GET', `/api/papers/${imp.body.id}/content?kind=explain`, { cookie: adminCookie });
  assert.equal(content.status, 200);
  assert.match(content.headers['content-security-policy'], /script-src 'none'/);
  assert.match(content.headers['content-security-policy'], /sandbox allow-same-origin/);
  assert.match(content.headers['content-security-policy'], /frame-ancestors 'self'/);
});

test('DOI 查重不泄露其他成员的私有文献', async () => {
  const app = makeApp();
  const adminCookie = await bootstrapAdmin(app);
  for (const [name, isDemo] of [['member-a', false], ['member-b', false]]) {
    const r = await app.call('POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { username: name, password: PASSWORD, display_name: name, role: 'member', is_demo: isDemo },
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
  }
  await app.db.from('users').update({ must_change_password: false }).eq('username', 'member-a');
  await app.db.from('users').update({ must_change_password: false }).eq('username', 'member-b');
  const a = await login(app, 'member-a');
  const b = await login(app, 'member-b');
  const privatePaper = {
    id: uuid(), slug: 'member-a-private', doi: '10.9999/private-secret', title: 'A 的私密文献',
    title_en: '', authors: 'A', year: 2025, venue: 'Test', category: '评估、泛化与校准',
    tags: '', topics: '', metrics: '', visibility: 'group', hidden: true, owner_id: a.user.id,
    created_at: new Date().toISOString(),
  };
  app.db.seed('papers', [privatePaper]);
  const bSub = await app.call('POST', '/api/submissions', {
    cookie: b.cookie, headers: { 'idempotency-key': uuid() },
    body: { title: 'B 的公开投稿', category: '评估、泛化与校准', doi: '10.9999/private-secret', reason: '测试' },
  });
  assert.equal(bSub.status, 201, JSON.stringify(bSub.body));
  assert.equal(bSub.body.title, undefined);
  const aSub = await app.call('POST', '/api/submissions', {
    cookie: a.cookie, headers: { 'idempotency-key': uuid() },
    body: { title: 'A 自己的投稿', category: '评估、泛化与校准', doi: '10.9999/private-secret', reason: '测试' },
  });
  assert.equal(aSub.status, 409);
  assert.equal(aSub.body.paper_id, privatePaper.id);
  const bImport = await app.call('POST', '/api/papers/import', {
    cookie: b.cookie, headers: { 'idempotency-key': uuid() },
    body: { title: 'B 的上传', category: '评估、泛化与校准', doi: '10.9999/private-secret', docs: { explain: { filename: 'x.html', html: '<p>B</p>' } } },
  });
  assert.equal(bImport.status, 201, JSON.stringify(bImport.body));
  assert.notEqual(bImport.body.id, privatePaper.id);
});
