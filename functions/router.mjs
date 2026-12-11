// 课题组文献协作库 · 业务路由。
// 应用身份一律来自本应用自己的会话校验（数据库会话摘要），绝不使用 ctx.user / 平台身份 /
// Host 头 / 浏览器提交的 owner_id。可见性谓词在每次请求的数据读取处强制执行。
import { AppError, applicationPath, errorJson, json, readJson, requireTrustedOrigin, rows } from './http.mjs';
import {
  CATEGORIES, PASSWORD_MIN_CHARS, TITLE_MAX_CHARS, WEAK_PASSWORDS, boundedText, canonicalUsername, isUuid, oneOf, optionalText,
  validateDisplayName, validatePassword,
} from './validate.mjs';
import { hashPassword, verifyPassword, verifyPasswordAgainstDummy } from './passwords.mjs';
import { SESSION_TTL_MS, clearSessionCookie, createSession, revokeSession, sessionCookie, validateSession } from './sessions.mjs';
import { consume } from './limiter.mjs';

const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
const NOTE_BODY_LIMIT_BYTES = 131072;
const COMMENT_BODY_LIMIT_BYTES = 32768;
const READ_STATUSES = ['unread', 'reading', 'read', 'archived', 'removed'];
const CONTENT_KINDS = ['explain', 'bilingual'];
// 精读正文只允许静态文档：脚本、对象、表单、顶层导航全部关闭。
// 这是正则清洗之外的硬边界，历史遗留的上传内容同样受约束。
const CONTENT_CSP = "default-src 'none'; script-src 'none'; object-src 'none'; "
  + "style-src 'unsafe-inline'; img-src data: https:; font-src data:; media-src data: https:; "
  + "connect-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; "
  + "frame-ancestors 'self'; sandbox allow-same-origin";

// 测试窗口：用户明确要求真实成员继续使用 123456；从 2026-11-30 顺延一年。
// 到期后自动恢复弱口令阻断，无需再次发版。
export const WEAK_LOGIN_GRACE_UNTIL = Date.parse('2027-11-30T23:59:59+08:00');
export function weakLoginBlocked(user, password, now = Date.now()) {
  return !user.is_demo && now >= WEAK_LOGIN_GRACE_UNTIL
    && ([...password].length < PASSWORD_MIN_CHARS || WEAK_PASSWORDS.has(String(password).toLowerCase()));
}

// function_backend SDK 要求显式列名（不支持 '*'），order 须带 { ascending }。
const PAPER_COLUMNS = 'id,slug,doi,title,title_en,authors,year,venue,category,tags,topics,metrics,fit,coverage,visibility,hidden,owner_id,created_at';
const SHARE_COLUMNS = 'id,paper_id,shared_by,source,reason,status,created_at,published_at,revoked_at,revoked_by';
const NOTE_COLUMNS = 'id,paper_id,owner_id,visibility,body,anchor,color,version,created_at,updated_at,deleted_at';
const COMMENT_COLUMNS = 'id,share_id,author_id,body,created_at,deleted_at';
const SUBMISSION_COLUMNS = 'id,owner_id,title,title_en,authors,year,venue,doi,link,category,reason,note,status,admin_note,paper_id,created_at,updated_at';
const SUBMISSION_STATUSES = ['pending', 'reading', 'ready', 'published', 'returned', 'withdrawn'];

// DOI 归一化：去掉 doi.org 链接与 doi: 前缀，统一小写，用于查重/入库比对。
function normalizeDoi(raw) {
  return String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
    .replace(/^doi:\s*/, '');
}
const encoder = new TextEncoder();
const sha256Hex = async (text) => {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

class SessionRequired extends Error {
  constructor(state) { super('login_required'); this.state = state; }
}

const retryAfter = (result) => ({ 'retry-after': String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))) });

function unauthorized(state) {
  return state === 'invalid'
    ? errorJson('login_required', 401, { 'set-cookie': clearSessionCookie() })
    : errorJson('login_required', 401);
}

async function requireSession(db, request) {
  const result = await validateSession(db, request);
  if (result.state !== 'valid') throw new SessionRequired(result.state);
  return result.session;
}

async function loadUser(db, userId) {
  const found = rows(await db.from('users')
    .select('id,username,display_name,role,must_change_password,is_demo,disabled_at,password_salt,password_hash,password_iterations')
    .eq('id', userId).limit(1));
  if (found.length !== 1 || found[0].disabled_at != null) throw new SessionRequired('invalid');
  return found[0];
}

function publicUser(user) {
  return {
    id: user.id, username: user.username, display_name: user.display_name,
    role: user.role, is_demo: !!user.is_demo, must_change_password: !!user.must_change_password,
  };
}

// 可选会话：匿名返回 null；Cookie 无效按匿名处理并顺手清 Cookie 由调用方决定。
async function optionalUser(db, request) {
  const result = await validateSession(db, request);
  if (result.state !== 'valid') return null;
  try { return await loadUser(db, result.session.userId); } catch { return null; }
}

// 文献可见性：public_demo 所有人可读；group 仅真实成员（管理员/组员）可读；
// 演示账号与匿名只能读 public_demo。
function canSeePaper(user, paper) {
  if (paper.hidden === true && user?.role !== 'admin' && paper.owner_id !== user?.id) return false;
  if (paper.visibility === 'public_demo') return true;
  return !!user && !user.is_demo;
}

function paperPublic(row, names = null) {
  return {
    id: row.id, slug: row.slug, doi: row.doi, title: row.title, title_en: row.title_en,
    authors: row.authors, year: row.year, venue: row.venue, category: row.category,
    tags: row.tags, topics: row.topics, metrics: row.metrics, fit: row.fit, coverage: row.coverage,
    visibility: row.visibility, hidden: row.hidden === true, personal: row.hidden === true && !!row.owner_id,
    owner_id: row.owner_id || null, owner_name: row.owner_id && names ? (names.get(row.owner_id) || '') : '',
    created_at: row.created_at || null,
  };
}

async function allPapers(db) {
  return rows(await db.from('papers').select(PAPER_COLUMNS).order('created_at', { ascending: true }).limit(1000));
}

async function nameMap(db) {
  const list = rows(await db.from('users').select('id,display_name').limit(500));
  return new Map(list.map((u) => [u.id, u.display_name]));
}

async function contentKinds(db, paperId) {
  const found = rows(await db.from('attachments').select('kind,visibility')
    .eq('paper_id', paperId).eq('status', 'ready').limit(20));
  return found.filter((a) => a.visibility !== 'private').map((a) => a.kind);
}

async function myCollections(db, userId) {
  const found = rows(await db.from('collections').select('paper_id,read_status')
    .eq('user_id', userId).limit(1000));
  const removed = new Set(found.filter((c) => c.read_status === 'removed').map((c) => c.paper_id));
  const map = new Map(found.filter((c) => c.read_status !== 'removed').map((c) => [c.paper_id, c.read_status]));
  // 在文献里写过摘记/高亮即视为「精读中」，不要求事先手动收藏；显式移出的尊重用户选择。
  const notes = rows(await db.from('notes').select('paper_id,deleted_at').eq('owner_id', userId).limit(1000));
  for (const n of notes) if (n.deleted_at == null && !removed.has(n.paper_id) && !map.has(n.paper_id)) map.set(n.paper_id, 'reading');
  return map;
}

async function getPaperOr404(db, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const found = rows(await db.from('papers').select(PAPER_COLUMNS).eq('id', id).limit(1));
  if (found.length !== 1) throw new AppError('not_found', 404);
  return found[0];
}

function boundedPassword(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || encoder.encode(raw).length > 256) {
    throw new AppError('invalid_input', 400);
  }
  return raw;
}

async function createUser(db, { username, password, displayName, role, isDemo, mustChange }) {
  const derived = await hashPassword(password);
  const id = crypto.randomUUID();
  const created = rows(await db.from('users').insertIfAbsent({
    id, username, display_name: displayName, role,
    password_salt: derived.salt, password_hash: derived.hash, password_iterations: derived.iterations,
    must_change_password: mustChange, is_demo: isDemo, created_at: new Date().toISOString(),
  }, { onConflict: 'username' }).select('id,username'));
  if (created.length !== 1) {
    const winner = rows(await db.from('users').select('id').eq('username', username).limit(1));
    if (winner.length === 1) throw new AppError('username_taken', 409);
    throw new AppError('user_unconfirmed', 503);
  }
  return id;
}

async function bootstrap(db, request) {
  const existing = rows(await db.from('users').select('id').limit(1));
  if (existing.length > 0) throw new AppError('bootstrap_closed', 403);
  const body = await readJson(request);
  const username = canonicalUsername(body?.username);
  const password = validatePassword(body?.password);
  const displayName = validateDisplayName(body?.display_name ?? username);
  const limit = await consume(db, 'register', username);
  if (!limit.allowed) return errorJson('rate_limited', 429, retryAfter(limit));
  const id = await createUser(db, { username, password, displayName, role: 'admin', isDemo: false, mustChange: false });
  const { token } = await createSession(db, id);
  return json({ user: { id, username, display_name: displayName, role: 'admin', is_demo: false, must_change_password: false } }, 201,
    { 'set-cookie': sessionCookie(token, SESSION_TTL_SECONDS) });
}

async function login(db, request) {
  const body = await readJson(request);
  const username = canonicalUsername(body?.username);
  const limit = await consume(db, 'login', username);
  if (!limit.allowed) return errorJson('rate_limited', 429, retryAfter(limit));
  const password = boundedPassword(body?.password);
  const found = rows(await db.from('users')
    .select('id,username,display_name,role,is_demo,must_change_password,disabled_at,password_salt,password_hash,password_iterations')
    .eq('username', username).limit(1));
  if (found.length !== 1) {
    await verifyPasswordAgainstDummy(password);
    return errorJson('invalid_credentials', 401);
  }
  const user = found[0];
  const ok = await verifyPassword(password, {
    salt: user.password_salt, hash: user.password_hash, iterations: user.password_iterations,
  });
  if (!ok) return errorJson('invalid_credentials', 401);
  if (user.disabled_at != null) return errorJson('account_disabled', 403);
  if (weakLoginBlocked(user, password)) {
    return errorJson('weak_password_blocked', 403, { 'set-cookie': clearSessionCookie() });
  }
  const { token } = await createSession(db, user.id);
  return json({ user: publicUser(user) }, 200, { 'set-cookie': sessionCookie(token, SESSION_TTL_SECONDS) });
}

async function logout(db, request) {
  const result = await validateSession(db, request);
  if (result.state === 'valid' && result.session) {
    try { await revokeSession(db, result.session.digest); } catch {
      return errorJson('logout_unconfirmed', 503);
    }
  }
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() });
}

async function changePassword(db, request, user) {
  const body = await readJson(request);
  const current = boundedPassword(body?.current_password);
  const next = validatePassword(body?.new_password);
  const ok = await verifyPassword(current, {
    salt: user.password_salt, hash: user.password_hash, iterations: user.password_iterations,
  });
  if (!ok) return errorJson('invalid_credentials', 401);
  const derived = await hashPassword(next);
  const updated = rows(await db.from('users').update({
    password_salt: derived.salt, password_hash: derived.hash, password_iterations: derived.iterations,
    must_change_password: false,
  }).eq('id', user.id).select('id'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  return json({ ok: true });
}

async function listPapers(db, request, user) {
  const url = new URL(request.url);
  const category = url.searchParams.get('category') || '';
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  let query = db.from('papers').select(PAPER_COLUMNS);
  if (!user || user.is_demo) query = query.eq('visibility', 'public_demo');
  if (category) {
    oneOf(category, CATEGORIES);
    query = query.eq('category', category);
  }
  let list = rows(await query.order('created_at', { ascending: true }).limit(1000));
  if (user?.role !== 'admin') list = list.filter((p) => p.hidden !== true || p.owner_id === user?.id);
  if (q) {
    // 组合检索：按空格分词、全部命中才算；年份/期刊/指标进入检索字段；
    // DOI 的 doi.org 链接与 doi: 前缀归一化后再比较。
    const tokens = normalizeDoi(q).replace(/\s+/g, ' ').split(' ').filter(Boolean);
    list = list.filter((p) => {
      const hay = [p.title, p.title_en, p.authors, p.tags, p.topics, p.doi, p.venue, p.category,
        p.metrics, p.fit, p.coverage, String(p.year || '')]
        .filter(Boolean).join(' ').toLowerCase();
      const hayNorm = hay.replace(/https?:\/\/(dx\.)?doi\.org\//g, '');
      return tokens.every((t) => hayNorm.includes(t));
    });
  }
  const mine = user ? await myCollections(db, user.id) : new Map();
  const myTags = new Map();
  if (user) {
    const rowsT = rows(await db.from('paper_tags').select('paper_id,tag,deleted_at').eq('user_id', user.id).limit(1000));
    for (const t of rowsT) {
      if (t.deleted_at != null) continue;
      if (!myTags.has(t.paper_id)) myTags.set(t.paper_id, []);
      myTags.get(t.paper_id).push(t.tag);
    }
  }
  const kinds = new Map();
  const atts = rows(await db.from('attachments').select('paper_id,kind,visibility').eq('status', 'ready').limit(1000));
  for (const a of atts) {
    if (a.visibility === 'private') continue;
    if (!kinds.has(a.paper_id)) kinds.set(a.paper_id, []);
    kinds.get(a.paper_id).push(a.kind);
  }
  const names = await nameMap(db);
  return json(list.map((p) => ({
    ...paperPublic(p, names), kinds: kinds.get(p.id) || [], my_status: mine.get(p.id) || null, my_tags: myTags.get(p.id) || [],
  })));
}

async function paperDetail(db, id, user) {
  const paper = await getPaperOr404(db, id);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const mine = user ? await myCollections(db, user.id) : new Map();
  const names = await nameMap(db);
  return json({ ...paperPublic(paper, names), kinds: await contentKinds(db, paper.id), my_status: mine.get(paper.id) || null });
}

async function paperContent(db, storage, id, request, user) {
  const kind = oneOf(new URL(request.url).searchParams.get('kind'), CONTENT_KINDS);
  const paper = await getPaperOr404(db, id);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const found = rows(await db.from('attachments').select('object_path,visibility,filename')
    .eq('paper_id', id).eq('kind', kind).eq('status', 'ready').limit(1));
  if (found.length !== 1 || found[0].visibility === 'private') throw new AppError('content_not_found', 404);
  if (String(found[0].object_path).startsWith('db:')) {
    const doc = rows(await db.from('paper_docs').select('html').eq('paper_id', id).eq('kind', kind).limit(1));
    if (doc.length === 1) {
      return new Response(doc[0].html, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'private, max-age=300',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'content-security-policy': CONTENT_CSP,
          'permissions-policy': 'camera=(), microphone=(), geolocation=()',
        },
      });
    }
    throw new AppError('content_not_found', 404);
  }
  let stored = null;
  try { stored = await storage.download(found[0].object_path); } catch (error) {
    if (error?.code !== 'storage_object_not_found') throw new AppError('storage_unavailable', 503);
  }
  if (!stored || !stored.ok || !stored.body) {
    const doc = rows(await db.from('paper_docs').select('html').eq('paper_id', id).eq('kind', kind).limit(1));
    if (doc.length === 1) {
      return new Response(doc[0].html, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'private, max-age=60',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'content-security-policy': CONTENT_CSP,
          'permissions-policy': 'camera=(), microphone=(), geolocation=()',
        },
      });
    }
    if (!stored) throw new AppError('content_not_found', 404);
    throw new AppError('storage_unavailable', 503);
  }
  const type = stored.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  // 精读正文是应用自有的 HTML 文档；存储 MIME 可能为 octet-stream，按文件名判定渲染类型。
  const isHtml = type === 'text/html' || /\.html?$/i.test(found[0].filename || '');
  return new Response(stored.body, {
    status: 200,
    headers: {
      'content-type': isHtml ? 'text/html; charset=utf-8' : 'application/octet-stream',
      'cache-control': 'private, max-age=300',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...(isHtml ? {
        'content-security-policy': CONTENT_CSP,
        'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      } : {}),
    },
  });
}

async function feed(db, user) {
  const shares = rows(await db.from('shares').select(SHARE_COLUMNS).eq('status', 'published')
    .order('created_at', { ascending: false }).limit(50));
  const papers = new Map((await allPapers(db)).map((p) => [p.id, p]));
  const names = await nameMap(db);
  const comments = rows(await db.from('comments').select('share_id,deleted_at').limit(1000));
  const counts = new Map();
  for (const c of comments) {
    if (c.deleted_at != null) continue;
    counts.set(c.share_id, (counts.get(c.share_id) || 0) + 1);
  }
  const out = [];
  for (const s of shares) {
    const paper = papers.get(s.paper_id);
    if (!paper || !canSeePaper(user, paper)) continue;
    out.push({
      id: s.id, paper: paperPublic(paper, names), shared_by: s.shared_by,
      shared_by_name: names.get(s.shared_by) || '未知成员', source: s.source, reason: s.reason,
      created_at: s.created_at, published_at: s.published_at, comment_count: counts.get(s.id) || 0,
    });
  }
  return json(out);
}

async function mine(db, user) {
  const collections = rows(await db.from('collections').select('paper_id,read_status,created_at')
    .eq('user_id', user.id).limit(1000));
  const statuses = await myCollections(db, user.id);
  const collectedAt = new Map(collections.map((c) => [c.paper_id, c.created_at]));
  const noteRows = rows(await db.from('notes').select('paper_id,updated_at,deleted_at').eq('owner_id', user.id).limit(1000));
  for (const n of noteRows) {
    if (n.deleted_at != null) continue;
    const prev = collectedAt.get(n.paper_id);
    if (!prev || String(n.updated_at) > String(prev)) collectedAt.set(n.paper_id, n.updated_at);
  }
  const papers = new Map((await allPapers(db)).map((p) => [p.id, p]));
  const names = await nameMap(db);
  const out = [];
  for (const [paperId, status] of statuses) {
    const paper = papers.get(paperId);
    if (!paper || !canSeePaper(user, paper)) continue;
    out.push({ ...paperPublic(paper, names), read_status: status, collected_at: collectedAt.get(paperId) || null });
  }
  for (const p of papers.values()) {
    if (p.owner_id !== user.id || p.hidden !== true) continue;
    if (out.some((x) => x.id === p.id)) continue;
    out.push({ ...paperPublic(p, names), read_status: 'unread', collected_at: null });
  }
  out.sort((a, b) => String(b.collected_at || '').localeCompare(String(a.collected_at || '')));
  return json(out);
}

async function setCollection(db, request, user, paperId) {
  const paper = await getPaperOr404(db, paperId);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const body = await readJson(request);
  const status = oneOf(body?.read_status, READ_STATUSES);
  const now = new Date().toISOString();
  const updated = rows(await db.from('collections').update({ read_status: status })
    .eq('user_id', user.id).eq('paper_id', paperId).select('paper_id'));
  if (updated.length === 1) return json({ paper_id: paperId, read_status: status });
  const inserted = rows(await db.from('collections').insertIfAbsent({
    user_id: user.id, paper_id: paperId, read_status: status, created_at: now,
  }, { onConflict: 'user_id,paper_id' }).select('paper_id'));
  if (inserted.length === 1) return json({ paper_id: paperId, read_status: status }, 201);
  const retry = rows(await db.from('collections').update({ read_status: status })
    .eq('user_id', user.id).eq('paper_id', paperId).select('paper_id'));
  if (retry.length !== 1) throw new AppError('collection_unconfirmed', 503);
  return json({ paper_id: paperId, read_status: status });
}

async function listNotes(db, request, user) {
  const paperId = new URL(request.url).searchParams.get('paper_id') || '';
  const paper = await getPaperOr404(db, paperId);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  if (!user) return json([]);
  const group = rows(await db.from('notes').select(NOTE_COLUMNS).eq('paper_id', paperId).eq('visibility', 'group').limit(500));
  const own = rows(await db.from('notes').select(NOTE_COLUMNS).eq('paper_id', paperId).eq('owner_id', user.id).eq('visibility', 'private').limit(500));
  const names = await nameMap(db);
  const merged = [...group, ...own].filter((n) => n.deleted_at == null);
  merged.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return json(merged.map((n) => ({
    id: n.id, paper_id: n.paper_id, owner_id: n.owner_id, owner_name: names.get(n.owner_id) || '未知成员',
    mine: n.owner_id === user.id, visibility: n.visibility, body: n.body, anchor: n.anchor, color: n.color || 'amber',
    version: n.version, created_at: n.created_at, updated_at: n.updated_at,
  })));
}

// 阅读台的「我的笔记」：跨所有可见文献聚合，不要求先把文献加入收藏。
async function myNotes(db, user) {
  const found = rows(await db.from('notes').select(NOTE_COLUMNS).eq('owner_id', user.id).limit(1000));
  const papers = new Map((await allPapers(db)).map((p) => [p.id, p]));
  const list = found
    .filter((n) => n.deleted_at == null && papers.get(n.paper_id) && canSeePaper(user, papers.get(n.paper_id)))
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  return json(list.map((n) => ({
    id: n.id, paper_id: n.paper_id, paper_title: papers.get(n.paper_id).title,
    paper_category: papers.get(n.paper_id).category, visibility: n.visibility,
    body: n.body, anchor: n.anchor, created_at: n.created_at, updated_at: n.updated_at,
  })));
}

async function createNote(db, request, user) {
  const body = await readJson(request, NOTE_BODY_LIMIT_BYTES);
  const paper = await getPaperOr404(db, body?.paper_id);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const text = boundedText(body?.body, 20000);
  const visibility = oneOf(body?.visibility ?? 'private', ['private', 'group']);
  const anchor = optionalText(body?.anchor, 500);
  const color = oneOf(body?.color ?? 'amber', ['amber', 'teal', 'green', 'blue', 'pink', 'purple']);
  const id = request.headers.get('idempotency-key');
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const now = new Date().toISOString();
  const ensureCollected = async () => {
    const col = rows(await db.from('collections').select('read_status').eq('user_id', user.id).eq('paper_id', paper.id).limit(1));
    if (!col.length) {
      await db.from('collections').insertIfAbsent({ user_id: user.id, paper_id: paper.id, read_status: 'reading', created_at: now }, { onConflict: 'user_id,paper_id' });
    } else if (col[0].read_status === 'removed') {
      await db.from('collections').update({ read_status: 'reading' }).eq('user_id', user.id).eq('paper_id', paper.id);
    }
  };
  const inserted = rows(await db.from('notes').insertIfAbsent({
    id, paper_id: paper.id, owner_id: user.id, visibility, body: text, anchor, color,
    version: 1, created_at: now, updated_at: now,
  }, { onConflict: 'id' }).select('id'));
  if (inserted.length === 1) { await ensureCollected(); return json({ id, version: 1 }, 201); }
  const existing = rows(await db.from('notes').select('id,owner_id,body,visibility,color,version')
    .eq('id', id).limit(1));
  if (existing.length !== 1) throw new AppError('note_unconfirmed', 503);
  if (existing[0].owner_id !== user.id || existing[0].body !== text || existing[0].visibility !== visibility || (existing[0].color || 'amber') !== color) {
    throw new AppError('idempotency_conflict', 409);
  }
  await ensureCollected();
  return json({ id, version: existing[0].version }, 200);
}

async function patchNote(db, request, user, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const body = await readJson(request, NOTE_BODY_LIMIT_BYTES);
  if (!Number.isInteger(body?.version) || body.version < 1) throw new AppError('invalid_input', 400);
  const found = rows(await db.from('notes').select('id,owner_id,deleted_at').eq('id', id).limit(1));
  if (found.length !== 1 || found[0].owner_id !== user.id || found[0].deleted_at != null) {
    throw new AppError('not_found', 404);
  }
  const patch = { version: body.version + 1, updated_at: new Date().toISOString() };
  if (body.body !== undefined) patch.body = boundedText(body.body, 20000);
  if (body.visibility !== undefined) patch.visibility = oneOf(body.visibility, ['private', 'group']);
  if (body.color !== undefined) patch.color = oneOf(body.color, ['amber', 'teal', 'green', 'blue', 'pink', 'purple']);
  if (body.anchor !== undefined) patch.anchor = optionalText(body.anchor, 500);
  const updated = rows(await db.from('notes').update(patch)
    .eq('id', id).eq('owner_id', user.id).eq('version', body.version).select('id,version'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  return json(updated[0]);
}

async function deleteNote(db, user, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const found = rows(await db.from('notes').select('id,owner_id,deleted_at').eq('id', id).limit(1));
  if (found.length !== 1 || found[0].owner_id !== user.id || found[0].deleted_at != null) {
    throw new AppError('not_found', 404);
  }
  const updated = rows(await db.from('notes').update({ deleted_at: new Date().toISOString() })
    .eq('id', id).eq('owner_id', user.id).select('id'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  return json({ ok: true });
}

async function createShare(db, request, user) {
  const body = await readJson(request);
  const paper = await getPaperOr404(db, body?.paper_id);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const reason = boundedText(body?.reason, 500);
  const id = request.headers.get('idempotency-key');
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const now = new Date().toISOString();
  // 推荐不再走管理员审核：提交即对全组可见，作者/管理员可随时撤回。
  if (paper.hidden === true && (paper.owner_id === user.id || user.role === 'admin')) {
    await db.from('papers').update({ hidden: false }).eq('id', paper.id);
  }
  if (paper.owner_id === user.id) {
    await db.from('collections').update({ read_status: 'read' }).eq('user_id', user.id).eq('paper_id', paper.id);
  }
  const inserted = rows(await db.from('shares').insertIfAbsent({
    id, paper_id: paper.id, shared_by: user.id, source: 'manual', reason,
    status: 'published', created_at: now, published_at: now,
  }, { onConflict: 'id' }).select('id,status'));
  if (inserted.length === 1) return json(inserted[0], 201);
  const existing = rows(await db.from('shares').select('id,paper_id,shared_by,reason,status')
    .eq('id', id).limit(1));
  if (existing.length !== 1) throw new AppError('share_unconfirmed', 503);
  if (existing[0].paper_id !== paper.id || existing[0].shared_by !== user.id || existing[0].reason !== reason) {
    throw new AppError('idempotency_conflict', 409);
  }
  return json({ id: existing[0].id, status: existing[0].status }, 200);
}

async function setPaperTag(db, request, user, paperId) {
  const paper = await getPaperOr404(db, paperId);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const body = await readJson(request);
  const tag = String(body?.tag || '').trim().slice(0, 24);
  if (!tag) throw new AppError('invalid_input', 400);
  const remove = body?.remove === true;
  const found = rows(await db.from('paper_tags').select('id,deleted_at')
    .eq('user_id', user.id).eq('paper_id', paperId).eq('tag', tag).limit(1));
  if (found.length === 1) {
    await db.from('paper_tags').update({ deleted_at: remove ? new Date().toISOString() : null }).eq('id', found[0].id);
    return json({ ok: true, tag, removed: remove });
  }
  if (remove) return json({ ok: true, tag, removed: true });
  await db.from('paper_tags').insertIfAbsent({
    id: crypto.randomUUID(), user_id: user.id, paper_id: paperId, tag,
    created_at: new Date().toISOString(), deleted_at: null,
  }, { onConflict: 'user_id,paper_id,tag' });
  return json({ ok: true, tag, removed: false });
}

async function removeMyTag(db, request, user) {
  const body = await readJson(request);
  const tag = String(body?.tag || '').trim().slice(0, 24);
  if (!tag) throw new AppError('invalid_input', 400);
  const found = rows(await db.from('paper_tags').select('id,deleted_at').eq('user_id', user.id).eq('tag', tag).limit(500));
  const now = new Date().toISOString();
  for (const t of found) if (t.deleted_at == null) await db.from('paper_tags').update({ deleted_at: now }).eq('id', t.id);
  return json({ ok: true, removed: found.length });
}

async function listShares(db, request, user) {
  const paperId = new URL(request.url).searchParams.get('paper_id') || '';
  const paper = await getPaperOr404(db, paperId);
  if (!canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const all = rows(await db.from('shares').select(SHARE_COLUMNS).eq('paper_id', paperId).order('created_at', { ascending: true }).limit(200));
  const names = await nameMap(db);
  const visible = all.filter((s) => {
    if (s.status === 'published') return true;
    if (!user) return false;
    if (s.status === 'pending') return user.role === 'admin' || s.shared_by === user.id;
    return false;
  });
  return json(visible.map((s) => ({
    id: s.id, paper_id: s.paper_id, shared_by: s.shared_by, shared_by_name: names.get(s.shared_by) || '未知成员',
    source: s.source, reason: s.reason, status: s.status, created_at: s.created_at,
    published_at: s.published_at, mine: !!user && s.shared_by === user.id,
  })));
}

async function getShareOr404(db, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const found = rows(await db.from('shares').select(SHARE_COLUMNS).eq('id', id).limit(1));
  if (found.length !== 1) throw new AppError('not_found', 404);
  return found[0];
}

async function publishShare(db, user, id) {
  if (user.role !== 'admin') throw new AppError('forbidden', 403);
  const share = await getShareOr404(db, id);
  if (share.status !== 'pending') throw new AppError('write_conflict', 409);
  const updated = rows(await db.from('shares').update({ status: 'published', published_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'pending').select('id,status'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  return json(updated[0]);
}

async function revokeShare(db, user, id) {
  const share = await getShareOr404(db, id);
  if (user.role !== 'admin' && share.shared_by !== user.id) throw new AppError('forbidden', 403);
  if (!['pending', 'published'].includes(share.status)) throw new AppError('write_conflict', 409);
  const updated = rows(await db.from('shares').update({
    status: 'revoked', revoked_at: new Date().toISOString(), revoked_by: user.id,
  }).eq('id', id).eq('status', share.status).select('id,status'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  const remaining = rows(await db.from('shares').select('id').eq('paper_id', share.paper_id).eq('status', 'published').limit(1));
  const paper = rows(await db.from('papers').select('id,owner_id').eq('id', share.paper_id).limit(1));
  if (!remaining.length && paper.length === 1 && paper[0].owner_id === share.shared_by) {
    await db.from('papers').update({ hidden: true }).eq('id', paper[0].id);
  }
  return json(updated[0]);
}

async function listComments(db, request, user) {
  const shareId = new URL(request.url).searchParams.get('share_id') || '';
  const share = await getShareOr404(db, shareId);
  const paper = await getPaperOr404(db, share.paper_id);
  if (share.status !== 'published' || !canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const found = rows(await db.from('comments').select(COMMENT_COLUMNS).eq('share_id', shareId).order('created_at', { ascending: true }).limit(500));
  const names = await nameMap(db);
  return json(found.filter((c) => c.deleted_at == null).map((c) => ({
    id: c.id, share_id: c.share_id, author_id: c.author_id, author_name: names.get(c.author_id) || '未知成员',
    body: c.body, created_at: c.created_at, mine: !!user && c.author_id === user.id,
  })));
}

async function createComment(db, request, user) {
  const body = await readJson(request, COMMENT_BODY_LIMIT_BYTES);
  const share = await getShareOr404(db, body?.share_id);
  const paper = await getPaperOr404(db, share.paper_id);
  if (share.status !== 'published' || !canSeePaper(user, paper)) throw new AppError('not_found', 404);
  const text = boundedText(body?.body, 4000);
  const id = request.headers.get('idempotency-key');
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const inserted = rows(await db.from('comments').insertIfAbsent({
    id, share_id: share.id, author_id: user.id, body: text, created_at: new Date().toISOString(),
  }, { onConflict: 'id' }).select('id'));
  if (inserted.length === 1) return json({ id }, 201);
  const existing = rows(await db.from('comments').select('id,author_id,body').eq('id', id).limit(1));
  if (existing.length !== 1) throw new AppError('comment_unconfirmed', 503);
  if (existing[0].author_id !== user.id || existing[0].body !== text) throw new AppError('idempotency_conflict', 409);
  return json({ id }, 200);
}

// ---------- 组员投稿 → 精读队列 ----------
// 成员只提交元数据与诉求；精读稿由管理员交给 AI 产出后再上架，成员不能直接写入文献库。

async function listSubmissions(db, user) {
  const query = db.from('submissions').select(SUBMISSION_COLUMNS);
  const scoped = user.role === 'admin' ? query : query.eq('owner_id', user.id);
  const found = rows(await scoped.order('created_at', { ascending: false }).limit(300));
  const visible = user.role === 'admin' ? found.filter((s) => s.status !== 'withdrawn') : found;
  const names = await nameMap(db);
  return json(visible.map((s) => ({ ...s, owner_name: names.get(s.owner_id) || '未知成员' })));
}

async function createSubmission(db, request, user) {
  const body = await readJson(request, 16384);
  const id = request.headers.get('idempotency-key');
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const title = boundedText(body?.title, TITLE_MAX_CHARS);
  const category = oneOf(body?.category, CATEGORIES);
  const doi = optionalText(body?.doi, 300);
  const link = optionalText(body?.link, 500);
  if (link && !/^https?:\/\//i.test(link)) throw new AppError('invalid_input', 400);
  const note = optionalText(body?.note, 2000);
  if (!doi && !link && !note) throw new AppError('invalid_input', 400);
  const doiNorm = normalizeDoi(doi);
  // 幂等重试优先：同 idempotency-key 直接返回既有结果，不被查重挡掉。
  const existingById = rows(await db.from('submissions').select('id,owner_id,title').eq('id', id).limit(1));
  if (existingById.length === 1) {
    if (existingById[0].owner_id !== user.id || existingById[0].title !== title) throw new AppError('idempotency_conflict', 409);
    return json({ id }, 200);
  }
  // 已入库的同一 DOI 直接引导去阅读，不重复占用精读队列。
  if (doiNorm) {
    const inLibrary = (await allPapers(db)).filter((p) => canSeePaper(user, p)).find((p) => normalizeDoi(p.doi) === doiNorm);
    if (inLibrary) return json({ error: 'already_in_library', paper_id: inLibrary.id, title: inLibrary.title }, 409);
    const own = rows(await db.from('submissions').select('id,doi,status,title')
      .eq('owner_id', user.id).limit(300));
    const dup = own.find((s) => normalizeDoi(s.doi) === doiNorm && s.status !== 'withdrawn' && s.status !== 'returned');
    if (dup) return json({ error: 'duplicate_submission', submission_id: dup.id, status: dup.status }, 409);
  }
  let year = null;
  if (body?.year != null && body?.year !== '') {
    year = Number(body.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new AppError('invalid_input', 400);
  }
  const now = new Date().toISOString();
  const row = {
    id, owner_id: user.id, title, title_en: optionalText(body?.title_en, TITLE_MAX_CHARS),
    authors: optionalText(body?.authors, 300), year, venue: optionalText(body?.venue, 300),
    doi, link, category, reason: optionalText(body?.reason, 1200), note,
    status: 'pending', admin_note: '', created_at: now, updated_at: now,
  };
  const inserted = rows(await db.from('submissions').insertIfAbsent(row, { onConflict: 'id' }).select('id'));
  if (inserted.length === 1) return json({ id }, 201);
  const existing = rows(await db.from('submissions').select('id,owner_id,title').eq('id', id).limit(1));
  if (existing.length !== 1) throw new AppError('submission_unconfirmed', 503);
  if (existing[0].owner_id !== user.id || existing[0].title !== title) throw new AppError('idempotency_conflict', 409);
  return json({ id }, 200);
}

// 组员自助：上架前可自行修改诉求/元数据或撤回，不需要管理员审批。
async function updateMySubmission(db, request, user, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const body = await readJson(request);
  const found = rows(await db.from('submissions').select('id,owner_id,status,title').eq('id', id).limit(1));
  if (found.length !== 1 || found[0].owner_id !== user.id) throw new AppError('not_found', 404);
  if (found[0].status === 'published' || found[0].status === 'withdrawn') throw new AppError('write_conflict', 409);
  const patch = { updated_at: new Date().toISOString() };
  if (body?.status !== undefined) {
    if (body.status !== 'withdrawn') throw new AppError('invalid_input', 400);
    patch.status = 'withdrawn';
  } else {
    if (body?.title !== undefined) patch.title = boundedText(body.title, TITLE_MAX_CHARS);
    if (body?.title_en !== undefined) patch.title_en = optionalText(body.title_en, TITLE_MAX_CHARS);
    if (body?.authors !== undefined) patch.authors = optionalText(body.authors, 300);
    if (body?.venue !== undefined) patch.venue = optionalText(body.venue, 300);
    if (body?.doi !== undefined) {
      const doi = optionalText(body.doi, 300);
      if (doi && normalizeDoi(doi)) patch.doi = doi;
    }
    if (body?.category !== undefined) patch.category = oneOf(body.category, CATEGORIES);
    if (body?.reason !== undefined) patch.reason = optionalText(body.reason, 1200);
    if (body?.note !== undefined) patch.note = optionalText(body.note, 2000);
    if (body?.year !== undefined) {
      if (body.year === null || body.year === '') patch.year = null;
      else {
        const year = Number(body.year);
        if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new AppError('invalid_input', 400);
        patch.year = year;
      }
    }
    if (Object.keys(patch).length === 1) throw new AppError('invalid_input', 400);
  }
  const updated = rows(await db.from('submissions').update(patch)
    .eq('id', id).eq('status', found[0].status).select('id,status,updated_at'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  return json({ ok: true, status: updated[0].status });
}

async function adminUpdateSubmission(db, request, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const body = await readJson(request);
  const status = oneOf(body?.status, SUBMISSION_STATUSES.filter((s) => s !== 'withdrawn'));
  const adminNote = optionalText(body?.admin_note, 2000);
  const patch = { status, admin_note: adminNote, updated_at: new Date().toISOString() };
  if (body?.paper_id != null && body?.paper_id !== '') {
    if (!isUuid(body.paper_id)) throw new AppError('invalid_input', 400);
    const paper = rows(await db.from('papers').select('id').eq('id', body.paper_id).limit(1));
    if (paper.length !== 1) throw new AppError('invalid_input', 400);
    patch.paper_id = body.paper_id;
  }
  if (status === 'published') {
    // 「已上架」必须落到真实文献条目，投稿人才能一键打开精读。
    const current = rows(await db.from('submissions').select('id,paper_id').eq('id', id).limit(1));
    const linked = patch.paper_id || current[0]?.paper_id;
    if (!linked) throw new AppError('paper_link_required', 400);
    if (current.length !== 1) throw new AppError('not_found', 404);
    if (!patch.paper_id) patch.paper_id = linked;
  }
  const updated = rows(await db.from('submissions').update(patch)
    .eq('id', id).select('id,status,admin_note,paper_id,updated_at'));
  if (updated.length !== 1) throw new AppError('not_found', 404);
  return json(updated[0]);
}

async function adminHidePaper(db, request, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const body = await readJson(request);
  if (typeof body?.hidden !== 'boolean') throw new AppError('invalid_input', 400);
  const updated = rows(await db.from('papers').update({ hidden: body.hidden }).eq('id', id).select('id,hidden'));
  if (updated.length !== 1) throw new AppError('not_found', 404);
  return json(updated[0]);
}

// 成员上传成品：清洗 HTML 后直接进「我的文献库」，可自选是否同步到公共库。
function sanitizeImportedHtml(html) {
  let out = String(html);
  // 多轮剥离，避免 <scr<script></script>ipt> 之类的拼接重组。
  for (let pass = 0; pass < 5; pass += 1) {
    const before = out;
    out = out
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<\s*script\b[\s\S]*?<\s*\/\s*script\s*>/gi, '')
      .replace(/<\s*\/?\s*script\b[^>]*>/gi, '')
      .replace(/<\s*(?:iframe|frame|frameset|object|embed|applet|base|link|meta)\b[^>]*>/gi, '')
      .replace(/([\s/"'`])on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1data-blocked-event="1"')
      .replace(/(\s)srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1data-blocked-srcdoc="1"');
    if (before === out) break;
  }
  // 没有配对结束标签的残留 script 也降级成文本。
  out = out.replace(/<\s*script/gi, '&lt;script');
  // URL 属性中残留的协议（含常见数字实体编码）直接清空。
  out = out.replace(/\b(href|src|action|formaction|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (full, attr, value) => {
    const compact = String(value).replace(/[\u0000-\u0020]+/g, '').toLowerCase()
      .replace(/&#x([0-9a-f]+);?/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&#(\d+);?/g, (_, d) => String.fromCharCode(Number(d)))
      .replace(/&colon;?/g, ':');
    if (compact.includes('javascript:') || compact.includes('vbscript:') || compact.includes('data:text/html')) {
      return `${attr}="#"`;
    }
    return full;
  });
  return out;
}

async function importPaper(db, request, user) {
  // 演示身份是公开只读体验账号，禁止上传 HTML（避免把演示流量变成存储型内容入口）。
  if (user.is_demo) throw new AppError('forbidden', 403);
  const body = await readJson(request, 6000000);
  const id = request.headers.get('idempotency-key');
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const title = boundedText(body?.title, TITLE_MAX_CHARS);
  const category = oneOf(body?.category, CATEGORIES);
  const docs = [];
  for (const kind of ['explain', 'bilingual']) {
    const d = body?.docs?.[kind];
    if (!d || typeof d.html !== 'string' || !d.html.trim()) continue;
    if ([...d.html].length > 2200000) throw new AppError('payload_too_large', 413);
    docs.push({ kind, html: sanitizeImportedHtml(d.html), filename: optionalText(d.filename, 200) || `${kind}.html` });
  }
  if (!docs.length) throw new AppError('invalid_input', 400);
  const doiNorm = normalizeDoi(body?.doi);
  const keyScoped = user.scope === 'upload';
  const requestedId = isUuid(body?.paper_id) ? body.paper_id : '';
  let attachTo = requestedId || id;
  let createdNow = false;
  let year = null;
  if (body?.year != null && body?.year !== '') {
    year = Number(body.year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new AppError('invalid_input', 400);
  }
  const now = new Date().toISOString();
  const all = await allPapers(db);
  const existing = requestedId
    ? rows(await db.from('papers').select('id,owner_id,hidden,doi').eq('id', requestedId).limit(1))
    : [];
  if (requestedId && existing.length !== 1) throw new AppError('not_found', 404);
  if (existing.length === 1) {
    if (existing[0].owner_id !== user.id && user.role !== 'admin') throw new AppError('forbidden', 403);
    if (keyScoped && (existing[0].owner_id !== user.id || existing[0].hidden !== true)) {
      throw new AppError('forbidden', 403);
    }
  } else if (doiNorm) {
    const sameOwner = all.find((x) => x.owner_id === user.id && normalizeDoi(x.doi) === doiNorm);
    if (sameOwner) {
      attachTo = sameOwner.id;
    } else {
      const elsewhere = all.filter((x) => canSeePaper(user, x)).find((x) => normalizeDoi(x.doi) === doiNorm);
      if (elsewhere) return json({ error: 'already_in_library', paper_id: elsewhere.id, title: elsewhere.title }, 409);
    }
  }
  const sharePublic = body?.sharePublic === true && !keyScoped;
  const target = rows(await db.from('papers').select('id,owner_id,hidden').eq('id', attachTo).limit(1));
  if (target.length === 1) {
    await db.from('papers').update({
      doi: optionalText(body?.doi, 300), title, title_en: optionalText(body?.title_en, 300),
      authors: optionalText(body?.authors, 300), year, venue: optionalText(body?.venue, 300), category,
      fit: optionalText(body?.fit, 300), coverage: optionalText(body?.coverage, 300),
      ...(sharePublic ? { hidden: false } : {}),
      ...(keyScoped ? { hidden: true } : {}),
    }).eq('id', attachTo);
  } else {
    createdNow = true;
    await db.from('papers').insertIfAbsent({
      id: attachTo, slug: `member-${attachTo.slice(0, 8)}`, doi: optionalText(body?.doi, 300), title,
      title_en: optionalText(body?.title_en, 300), authors: optionalText(body?.authors, 300),
      year, venue: optionalText(body?.venue, 300), category, tags: '', topics: '', metrics: '',
      fit: optionalText(body?.fit, 300), coverage: optionalText(body?.coverage, 300),
      owner_id: user.id, hidden: true, visibility: user.is_demo ? 'public_demo' : 'group',
      created_at: now,
    }, { onConflict: 'id' });
    if (sharePublic) await db.from('papers').update({ hidden: false }).eq('id', attachTo);
  }
  for (const d of docs) {
    const old = rows(await db.from('paper_docs').select('id').eq('paper_id', attachTo).eq('kind', d.kind).limit(1));
    if (old.length === 1) {
      await db.from('paper_docs').update({ html: d.html, filename: d.filename, created_at: now }).eq('id', old[0].id);
    } else {
      await db.from('paper_docs').insertIfAbsent({
        id: crypto.randomUUID(), paper_id: attachTo, kind: d.kind, html: d.html, filename: d.filename, created_at: now,
      }, { onConflict: 'paper_id,kind' });
    }
    const att = rows(await db.from('attachments').select('id').eq('object_path', `db:${attachTo}:${d.kind}`).limit(1));
    if (att.length === 1) {
      await db.from('attachments').update({ filename: d.filename, status: 'ready' }).eq('id', att[0].id);
    } else {
      await db.from('attachments').insertIfAbsent({
        id: crypto.randomUUID(), paper_id: attachTo, owner_id: user.id, visibility: 'group',
        kind: d.kind, object_path: `db:${attachTo}:${d.kind}`, filename: d.filename, status: 'ready', created_at: now,
      }, { onConflict: 'object_path' });
    }
  }
  if (createdNow) {
    await db.from('collections').insertIfAbsent({
      user_id: user.id, paper_id: attachTo, read_status: 'unread', created_at: now,
    }, { onConflict: 'user_id,paper_id' });
  }
  // 回读校验：正文必须与刚写入的内容一致，附件必须 ready；否则不报成功。
  for (const d of docs) {
    const check = rows(await db.from('paper_docs').select('html,filename').eq('paper_id', attachTo).eq('kind', d.kind).limit(1));
    const att = rows(await db.from('attachments').select('id').eq('object_path', `db:${attachTo}:${d.kind}`).eq('status', 'ready').limit(1));
    if (check.length !== 1 || check[0].html !== d.html || att.length !== 1) {
      throw new AppError('content_verify_failed', 503);
    }
  }
  if (isUuid(body?.submission_id)) {
    const sub = rows(await db.from('submissions').select('id,owner_id').eq('id', body.submission_id).limit(1));
    if (sub.length === 1 && sub[0].owner_id === user.id) {
      await db.from('submissions').update({ status: 'published', paper_id: attachTo, updated_at: now }).eq('id', body.submission_id);
    }
  }
  return json({ id: attachTo }, createdNow ? 201 : 200);
}

async function listKeys(db, user) {
  const found = rows(await db.from('api_keys').select('id,label,created_at,last_used_at,revoked_at')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(50));
  return json(found);
}

async function createKey(db, request, user) {
  if (user.is_demo) throw new AppError('forbidden', 403);
  const body = await readJson(request).catch(() => ({}));
  const label = optionalText(body?.label, 60) || 'AI 自动上传';
  const raw = `hub_${Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  const id = crypto.randomUUID();
  await db.from('api_keys').insertIfAbsent({
    id, user_id: user.id, key_hash: await sha256Hex(raw), label,
    created_at: new Date().toISOString(), last_used_at: null, revoked_at: null,
  }, { onConflict: 'id' });
  return json({ id, key: raw, label }, 201);
}

async function revokeKey(db, user, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const updated = rows(await db.from('api_keys').update({ revoked_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', user.id).select('id'));
  if (updated.length !== 1) throw new AppError('not_found', 404);
  return json({ ok: true });
}

async function keyUser(db, request) {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const raw = header.slice(7).trim();
  if (!raw) return null;
  const found = rows(await db.from('api_keys').select('id,user_id,revoked_at')
    .eq('key_hash', await sha256Hex(raw)).limit(1));
  if (found.length !== 1 || found[0].revoked_at != null) return null;
  await db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', found[0].id);
  const user = await loadUser(db, found[0].user_id);
  if (user.is_demo) return null;
  user.scope = 'upload';
  return user;
}

async function myUploads(db, user) {
  const papers = rows(await db.from('papers').select(PAPER_COLUMNS)
    .eq('owner_id', user.id).order('created_at', { ascending: false }).limit(200));
  const atts = rows(await db.from('attachments').select('paper_id,kind').eq('status', 'ready').limit(1000));
  const kinds = new Map();
  for (const a of atts) {
    if (!kinds.has(a.paper_id)) kinds.set(a.paper_id, []);
    kinds.get(a.paper_id).push(a.kind);
  }
  const cols = rows(await db.from('collections').select('paper_id,read_status').eq('user_id', user.id).limit(1000));
  const status = new Map(cols.map((c) => [c.paper_id, c.read_status]));
  const names = await nameMap(db);
  return json(papers.map((p) => ({ ...paperPublic(p, names), kinds: kinds.get(p.id) || [], read_status: status.get(p.id) || 'unread' })));
}

// 阅读台一次取齐：把原先 6 个请求合并成一次函数调用，减少冷启动/网络往返。
async function dashboardData(db, request, user) {
  const [mineRes, papersRes, subsRes, notesRes, uploadsRes, keysRes] = await Promise.all([
    mine(db, user), listPapers(db, request, user), listSubmissions(db, user),
    myNotes(db, user), myUploads(db, user), listKeys(db, user),
  ]);
  const [mineData, papers, submissions, notes, uploads, keys] = await Promise.all([
    mineRes.json(), papersRes.json(), subsRes.json(), notesRes.json(), uploadsRes.json(), keysRes.json(),
  ]);
  return json({ mine: mineData, papers, submissions, notes, uploads, keys });
}

async function adminUsers(db) {
  const found = rows(await db.from('users')
    .select('id,username,display_name,role,is_demo,must_change_password,disabled_at,created_at')
    .order('created_at', { ascending: true }).limit(200));
  return json(found);
}

async function adminCreateUser(db, request) {
  const body = await readJson(request);
  const username = canonicalUsername(body?.username);
  const password = validatePassword(body?.password);
  const displayName = validateDisplayName(body?.display_name ?? username);
  const role = oneOf(body?.role ?? 'member', ['admin', 'member']);
  const isDemo = body?.is_demo === true;
  const limit = await consume(db, 'register', username);
  if (!limit.allowed) return errorJson('rate_limited', 429, retryAfter(limit));
  const id = await createUser(db, { username, password, displayName, role, isDemo, mustChange: !isDemo });
  return json({ id, username, display_name: displayName, role, is_demo: isDemo }, 201);
}

async function adminDisable(db, request, user, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  if (id === user.id) throw new AppError('invalid_input', 400);
  const body = await readJson(request);
  if (typeof body?.disabled !== 'boolean') throw new AppError('invalid_input', 400);
  const found = rows(await db.from('users').select('id').eq('id', id).limit(1));
  if (found.length !== 1) throw new AppError('not_found', 404);
  const updated = rows(await db.from('users')
    .update({ disabled_at: body.disabled ? new Date().toISOString() : null })
    .eq('id', id).select('id,disabled_at'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  if (body.disabled) {
    const sessions = rows(await db.from('sessions').select('token_digest').eq('user_id', id).limit(500));
    for (const s of sessions) {
      await db.from('sessions').update({ revoked_at: new Date().toISOString() }).eq('token_digest', s.token_digest);
    }
  }
  return json(updated[0]);
}

async function adminResetPassword(db, request, id) {
  if (!isUuid(id)) throw new AppError('invalid_input', 400);
  const body = await readJson(request);
  const password = validatePassword(body?.password);
  const found = rows(await db.from('users').select('id,is_demo').eq('id', id).limit(1));
  if (found.length !== 1) throw new AppError('not_found', 404);
  const derived = await hashPassword(password);
  const updated = rows(await db.from('users').update({
    password_salt: derived.salt, password_hash: derived.hash, password_iterations: derived.iterations,
    must_change_password: !found[0].is_demo,
  }).eq('id', id).select('id'));
  if (updated.length !== 1) throw new AppError('write_conflict', 409);
  const sessions = rows(await db.from('sessions').select('token_digest').eq('user_id', id).limit(500));
  for (const s of sessions) {
    await db.from('sessions').update({ revoked_at: new Date().toISOString() }).eq('token_digest', s.token_digest);
  }
  return json({ ok: true });
}

async function adminPending(db) {
  const shares = rows(await db.from('shares').select(SHARE_COLUMNS).eq('status', 'pending').order('created_at', { ascending: true }).limit(200));
  const papers = new Map((await allPapers(db)).map((p) => [p.id, p]));
  const names = await nameMap(db);
  return json(shares.map((s) => ({
    id: s.id, paper: papers.get(s.paper_id) ? paperPublic(papers.get(s.paper_id)) : null,
    shared_by_name: names.get(s.shared_by) || '未知成员', source: s.source, reason: s.reason, created_at: s.created_at,
  })));
}

async function adminDemoReset(db) {
  const demos = rows(await db.from('users').select('id').eq('is_demo', true).limit(100));
  const now = new Date().toISOString();
  let cleared = 0;
  for (const u of demos) {
    cleared += rows(await db.from('collections').update({ read_status: 'removed' }).eq('user_id', u.id).select('paper_id')).length;
    cleared += rows(await db.from('notes').update({ deleted_at: now }).eq('owner_id', u.id).select('id')).length;
    cleared += rows(await db.from('comments').update({ deleted_at: now }).eq('author_id', u.id).select('id')).length;
    const shares = rows(await db.from('shares').select('id,status').eq('shared_by', u.id).limit(500));
    for (const s of shares) {
      if (s.status === 'revoked') continue;
      cleared += rows(await db.from('shares').update({ status: 'revoked', revoked_at: now })
        .eq('id', s.id).eq('status', s.status).select('id')).length;
    }
    const subs = rows(await db.from('submissions').select('id,status').eq('owner_id', u.id).limit(500));
    for (const s of subs) {
      if (s.status === 'withdrawn') continue;
      cleared += rows(await db.from('submissions').update({ status: 'withdrawn', updated_at: now })
        .eq('id', s.id).select('id')).length;
    }
  }
  return json({ ok: true, cleared });
}

const MUST_CHANGE_ALLOWLIST = new Set(['/api/me', '/api/me/password', '/api/logout']);

async function route(db, storage, request, origin) {
  requireTrustedOrigin(request, origin);
  const path = applicationPath(request);
  const method = request.method;

  if (path === '/api/health' && method === 'GET') return json({ ok: true });
  if (path === '/api/site' && method === 'GET') {
    const exists = rows(await db.from('users').select('id').limit(1));
    return json({ initialized: exists.length > 0 });
  }
  if (path === '/api/bootstrap' && method === 'POST') return bootstrap(db, request);
  if (path === '/api/login' && method === 'POST') return login(db, request);
  if (path === '/api/logout' && method === 'POST') return logout(db, request);

  if (path === '/api/me' && method === 'GET') {
    const user = await optionalUser(db, request);
    return json({ user: user ? publicUser(user) : null });
  }

  const bearer = request.headers.get('authorization') || '';
  if (bearer.startsWith('Bearer ')) {
    const keyed = await keyUser(db, request);
    if (!keyed) return errorJson('unauthorized', 401);
    if (path === '/api/papers/import' && method === 'POST') return importPaper(db, request, keyed);
    if (path === '/api/me/uploads' && method === 'GET') return myUploads(db, keyed);
    const keyContent = path.match(/^\/api\/papers\/([0-9a-f-]{36})\/content$/);
    if (keyContent && method === 'GET') {
      const owned = rows(await db.from('papers').select('id,owner_id').eq('id', keyContent[1]).limit(1));
      if (owned.length !== 1 || owned[0].owner_id !== keyed.id) return errorJson('not_found', 404);
      return paperContent(db, storage, keyContent[1], request, keyed);
    }
    return errorJson('forbidden', 403);
  }

  const visitor = await optionalUser(db, request);
  if (visitor?.must_change_password && !MUST_CHANGE_ALLOWLIST.has(path)) {
    return errorJson('password_change_required', 403);
  }

  // 匿名可读：演示文献列表 / 详情 / 正文 / 推荐流 / 已发布推荐的讨论。
  if (path === '/api/papers' && method === 'GET') return listPapers(db, request, visitor);
  if (path === '/api/feed' && method === 'GET') return feed(db, visitor);
  const paperMatch = path.match(/^\/api\/papers\/([0-9a-f-]{36})$/);
  if (paperMatch && method === 'GET') return paperDetail(db, paperMatch[1], visitor);
  const contentMatch = path.match(/^\/api\/papers\/([0-9a-f-]{36})\/content$/);
  if (contentMatch && method === 'GET') return paperContent(db, storage, contentMatch[1], request, visitor);
  const sharesMatch = path.match(/^\/api\/shares$/);
  if (sharesMatch && method === 'GET') return listShares(db, request, visitor);
  if (path === '/api/comments' && method === 'GET') return listComments(db, request, visitor);
  if (path === '/api/notes' && method === 'GET') return listNotes(db, request, visitor);

  // 表单里手输/旧链接留下的非 UUID 文献地址：明确返回 404，不能落到登录校验被误报成 401。
  if (path.startsWith('/api/papers/') && method === 'GET') return errorJson('not_found', 404);

  // 以下全部要求有效会话。
  const session = await requireSession(db, request);
  const user = await loadUser(db, session.userId);
  if (user.must_change_password && !MUST_CHANGE_ALLOWLIST.has(path)) {
    return errorJson('password_change_required', 403);
  }

  if (path === '/api/me/password' && method === 'POST') return changePassword(db, request, user);
  if (path === '/api/me/keys' && method === 'GET') return listKeys(db, user);
  if (path === '/api/me/keys' && method === 'POST') return createKey(db, request, user);
  const keyMatch = path.match(/^\/api\/me\/keys\/([0-9a-f-]{36})\/revoke$/);
  if (keyMatch && method === 'POST') return revokeKey(db, user, keyMatch[1]);
  if (path === '/api/me/uploads' && method === 'GET') return myUploads(db, user);
  if (path === '/api/dashboard' && method === 'GET') return dashboardData(db, request, user);
  if (path === '/api/mine' && method === 'GET') return mine(db, user);
  if (path === '/api/my-notes' && method === 'GET') return myNotes(db, user);
  if (path === '/api/papers/import' && method === 'POST') return importPaper(db, request, user);

  const collectionMatch = path.match(/^\/api\/collections\/([0-9a-f-]{36})$/);
  if (collectionMatch && method === 'POST') return setCollection(db, request, user, collectionMatch[1]);

  if (path === '/api/notes' && method === 'POST') return createNote(db, request, user);
  const tagMatch = path.match(/^\/api\/papers\/([0-9a-f-]{36})\/tags$/);
  if (tagMatch && method === 'POST') return setPaperTag(db, request, user, tagMatch[1]);
  if (path === '/api/my-tags/remove' && method === 'POST') return removeMyTag(db, request, user);
  const noteMatch = path.match(/^\/api\/notes\/([0-9a-f-]{36})$/);
  if (noteMatch && method === 'PATCH') return patchNote(db, request, user, noteMatch[1]);
  if (noteMatch && method === 'DELETE') return deleteNote(db, user, noteMatch[1]);

  if (path === '/api/shares' && method === 'POST') return createShare(db, request, user);
  const shareAction = path.match(/^\/api\/shares\/([0-9a-f-]{36})\/(publish|revoke)$/);
  if (shareAction && method === 'POST') {
    return shareAction[2] === 'publish' ? publishShare(db, user, shareAction[1]) : revokeShare(db, user, shareAction[1]);
  }
  if (path === '/api/comments' && method === 'POST') return createComment(db, request, user);

  if (path === '/api/submissions' && method === 'GET') return listSubmissions(db, user);
  if (path === '/api/submissions' && method === 'POST') return createSubmission(db, request, user);
  const submitMatch = path.match(/^\/api\/submissions\/([0-9a-f-]{36})$/);
  if (submitMatch && method === 'PATCH') return updateMySubmission(db, request, user, submitMatch[1]);

  if (path.startsWith('/api/admin/')) {
    if (user.role !== 'admin') throw new AppError('forbidden', 403);
    if (path === '/api/admin/users' && method === 'GET') return adminUsers(db);
    if (path === '/api/admin/users' && method === 'POST') return adminCreateUser(db, request);
    const disableMatch = path.match(/^\/api\/admin\/users\/([0-9a-f-]{36})\/disable$/);
    if (disableMatch && method === 'POST') return adminDisable(db, request, user, disableMatch[1]);
    const resetMatch = path.match(/^\/api\/admin\/users\/([0-9a-f-]{36})\/reset-password$/);
    if (resetMatch && method === 'POST') return adminResetPassword(db, request, resetMatch[1]);
    const subAdminMatch = path.match(/^\/api\/admin\/submissions\/([0-9a-f-]{36})$/);
    if (subAdminMatch && method === 'PATCH') return adminUpdateSubmission(db, request, subAdminMatch[1]);
    const hideMatch = path.match(/^\/api\/admin\/papers\/([0-9a-f-]{36})\/hide$/);
    if (hideMatch && method === 'POST') return adminHidePaper(db, request, hideMatch[1]);
    if (path === '/api/admin/pending' && method === 'GET') return adminPending(db);
    if (path === '/api/admin/demo-reset' && method === 'POST') return adminDemoReset(db);
  }

  throw new AppError('not_found', 404);
}

// 依赖注入只用于本地测试；ctx 只用于取 request，不使用其中的平台身份。
export function createApplication({ db, storage, origin }) {
  return async function handle(ctx) {
    try {
      return await route(db, storage, ctx.request, typeof origin === 'function' ? origin() : origin);
    } catch (error) {
      if (error instanceof SessionRequired) return unauthorized(error.state);
      if (error instanceof AppError) return errorJson(error.code, error.status);
      return errorJson('service_unavailable', 503);
    }
  };
}