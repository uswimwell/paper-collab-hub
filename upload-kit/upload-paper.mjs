#!/usr/bin/env node
// 组员/AI 通用精读上传器：登录 → 校验 → 幂等上传 → 线上回读验证。
// 用法（单篇）：
//   HUB_USER=liyonghao HUB_PASS=****** node scripts/upload-paper.mjs \
//     --explain "path/中文精读.html" --bilingual "path/中英对照.html" \
//     --title "论文标题" --category "评估、泛化与校准" \
//     [--authors "..."] [--year 2025] [--venue "..."] [--doi "..."] [--coverage "..."] \
//     [--share-public] [--submission <submissionId>] [--base https://...]
// 批量：--manifest papers.json（格式见 dev-log/精读上传SOP.md），其余参数作默认值。
import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const MAX_BYTES = 2_200_000;
const DEFAULT_BASE = 'https://paper-collab-hub-yo5w5406w0q.qoder.zone';

function parseArgs(argv) {
  const out = { docs: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--explain') out.docs.explain = next();
    else if (a === '--bilingual') out.docs.bilingual = next();
    else if (a === '--title') out.title = next();
    else if (a === '--category') out.category = next();
    else if (a === '--authors') out.authors = next();
    else if (a === '--year') out.year = Number(next());
    else if (a === '--venue') out.venue = next();
    else if (a === '--doi') out.doi = next();
    else if (a === '--coverage') out.coverage = next();
    else if (a === '--submission') out.submission = next();
    else if (a === '--paper-id') out.paperId = next();
    else if (a === '--share-public') out.sharePublic = true;
    else if (a === '--base') out.base = next();
    else if (a === '--manifest') out.manifest = next();
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--')) throw new Error(`未知参数 ${a}`);
  }
  return out;
}

async function login(base, username, password) {
  const res = await fetch(`${base}/functions/v1/app/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ username, password }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`登录失败：${body?.error || res.status}`);
  const cookie = (res.headers.getSetCookie?.() || [])[0]?.split(';')[0];
  if (!cookie) throw new Error('登录成功但未拿到会话 Cookie');
  return cookie;
}

async function api(base, auth, method, path, body, headers = {}) {
  const res = await fetch(`${base}/functions/v1/app/api${path}`, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), origin: base, ...auth, ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await res.json().catch(() => null) : null;
  return { status: res.status, payload, text: type.includes('text/html') ? await res.text().catch(() => '') : '' };
}

async function readDoc(file, kind) {
  const bytes = await readFile(file);
  if (bytes.length > MAX_BYTES) throw new Error(`${kind} 超过 2.2MB（${(bytes.length / 1048576).toFixed(2)}MB）`);
  const html = bytes.toString('utf8');
  if (!/<\/?[a-z][\s\S]*>/i.test(html)) throw new Error(`${kind} 不是 HTML 文件`);
  return { filename: file.split(/[\\/]/).pop(), html };
}

async function uploadOne(cfg, base, auth) {
  if (!cfg.title || !cfg.category) throw new Error('缺少 --title 或 --category');
  if (!cfg.docs?.explain) throw new Error('缺少 --explain（中文精读 HTML 必填）');
  const docs = { explain: await readDoc(cfg.docs.explain, 'explain') };
  if (cfg.docs.bilingual) docs.bilingual = await readDoc(cfg.docs.bilingual, 'bilingual');
  if (!cfg.docs.bilingual) {
    console.warn('提示：本次没有 --bilingual，条目将只有中文精读；需要中英对照可补传同一 --paper-id 的 bilingual。');
  }
  const total = docs.explain.html.length + (docs.bilingual?.html.length || 0);
  if (total > 5_500_000) throw new Error(`两份 HTML 合计 ${(total / 1048576).toFixed(2)}MB，超过单次请求安全线 5.5MB，请先只传中文精读`);

  const idem = crypto.randomUUID();
  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await api(base, auth, 'POST', '/papers/import', {
        title: cfg.title, category: cfg.category, authors: cfg.authors || '', year: cfg.year || null,
        venue: cfg.venue || '', doi: cfg.doi || '', coverage: cfg.coverage || '',
        sharePublic: cfg.sharePublic === true, submission_id: cfg.submission || undefined, paper_id: cfg.paperId || undefined, docs,
      }, { 'idempotency-key': idem });
      if (res.status === 201 || res.status === 200) {
        const id = res.payload?.id;
        // 回读验证：能取到正文，且条目出现在我的可见列表里。
        const content = await api(base, auth, 'GET', `/papers/${id}/content?kind=explain`);
        const list = await api(base, auth, 'GET', auth.authorization ? '/me/uploads' : '/papers');
        const listed = Array.isArray(list.payload) && list.payload.some((p) => p.id === id);
        let bilingualStatus = null;
        let bilingualBytes = 0;
        let ok = content.status === 200 && content.text.length > 50 && listed;
        if (cfg.docs?.bilingual) {
          const bi = await api(base, auth, 'GET', `/papers/${id}/content?kind=bilingual`);
          bilingualStatus = bi.status;
          bilingualBytes = bi.text.length;
          ok = ok && bi.status === 200 && bi.text.length > 50;
        }
        return { id, contentStatus: content.status, bytes: content.text.length, bilingualStatus, bilingualBytes, listed, ok };
      }
      lastError = `${res.status} ${res.payload?.error || ''}`;
      if (res.status >= 400 && res.status < 500) break; // 参数/权限错误不重试
    } catch (error) {
      lastError = error.message;
    }
    await new Promise((r) => setTimeout(r, 1200 * attempt));
  }
  throw new Error(`上传失败（已重试）：${lastError}`);
}

async function interactive() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q, d = '') => rl.question(q).then((v) => (v || '').trim() || d);
  console.log('=== 精读上传向导（只上传到你自己的私人文献库）===');
  const base = (process.env.HUB_BASE || await ask('站点地址 [https://paper-collab-hub-yo5w5406w0q.qoder.zone]: ', DEFAULT_BASE)).replace(/\/$/, '');
  const key = (process.env.HUB_KEY || await ask('粘贴阅读台生成的 HUB_KEY: ')).trim();
  if (!key) throw new Error('缺少 HUB_KEY（阅读台 → AI 自动上传密钥 → 生成）');
  const clean = (v) => v.replace(/^["']|["']$/g, '').trim();
  const explain = clean(await ask('中文精读 HTML 路径（可把文件拖进终端）: '));
  const bilingual = clean(await ask('中英对照 HTML 路径（可留空）: '));
  if (!explain) throw new Error('必须提供中文精读 HTML');
  const title = await ask('论文标题: ');
  console.log('分类：' + CATEGORIES.join(' / '));
  const category = await ask('分类（填写上面之一）: ');
  const authors = await ask('作者（可留空）: ');
  const yearRaw = await ask('年份（可留空）: ');
  const venue = await ask('期刊/会议（可留空）: ');
  const doi = await ask('DOI（可留空）: ');
  const coverage = await ask('覆盖范围（如：正文 17 页；附录未获取）: ');
  // HUB_KEY 上传固定进私人库；共享请在网页阅读台打开后点「推荐给组内」。
  const sharePublic = false;
  rl.close();
  const docs = { explain };
  if (bilingual) docs.bilingual = bilingual;
  if (!title || !category) throw new Error('标题和分类必填');
  const result = await uploadOne({ docs, title, category, authors, year: yearRaw ? Number(yearRaw) : null, venue, doi, coverage, sharePublic }, base, { authorization: `Bearer ${key}` });
  console.log('\n上传结果：');
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) throw new Error('回读校验未通过，不要宣称上传成功');
}

const CATEGORIES = [
  '动物发声与识别对象', '检测、分类与个体识别', '音频表征与预训练', '数据、标注与基准',
  '评估、泛化与校准', '录音系统、信号处理与工程部署', '生态、行为与保护应用', '综述与研究指南',
];

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('见 使用说明.md；直接运行 node upload-paper.mjs 可进入问答向导。');
    return;
  }
  if (!args.explain && !args.manifest && process.stdin.isTTY) return interactive();
  const base = (args.base || process.env.HUB_BASE || DEFAULT_BASE).replace(/\/$/, '');
  const apiKey = process.env.HUB_KEY;
  if (apiKey && args.sharePublic) {
    console.error('注意：HUB_KEY 上传固定进入私人库，--share-public 不会生效；共享请在阅读台打开后点「推荐给组内」。');
    args.sharePublic = false;
  }
  let auth;
  if (apiKey) auth = { authorization: `Bearer ${apiKey}` };
  else {
    const user = process.env.HUB_USER;
    const pass = process.env.HUB_PASS;
    if (!user || !pass) throw new Error('请用 HUB_KEY，或用 HUB_USER / HUB_PASS 提供组员自己的账号（不要用管理员）');
    auth = { cookie: await login(base, user, pass) };
  }

  if (args.manifest) {
    const manifest = JSON.parse(await readFile(args.manifest, 'utf8'));
    const list = Array.isArray(manifest) ? manifest : manifest.papers;
    if (!Array.isArray(list) || !list.length) throw new Error('manifest 需要非空数组或 { papers: [] }');
    const summary = { ok: 0, failed: 0, results: [] };
    for (const item of list) {
      const cfg = { ...args, ...item, docs: { ...(args.docs || {}), ...(item.docs || {}) } };
      try {
        const result = await uploadOne(cfg, base, auth);
        if (!result.ok) throw new Error('回读校验未通过（正文/对照/列表）');
        summary.ok += 1;
        summary.results.push({ title: cfg.title, ...result });
        console.log(`OK  ${result.id}  ${result.bytes}B  ${cfg.title}`);
      } catch (error) {
        summary.failed += 1;
        summary.results.push({ title: cfg.title, error: error.message });
        console.error(`ERR ${cfg.title}  ${error.message}`);
      }
    }
    console.log(JSON.stringify(summary, null, 2));
    if (summary.failed) process.exitCode = 1;
    return;
  }

  const result = await uploadOne(args, base, auth);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

main().catch((error) => { console.error(`FATAL ${error.message}`); process.exit(1); });
