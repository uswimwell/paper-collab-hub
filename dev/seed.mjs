// 本地开发种子：凭据无关假库 + 三篇真实样例精读页。不进 Function 包。
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { hashPassword } from '../functions/passwords.mjs';

// 论文 ID 由 slug 派生：重启后深链仍指向同一篇，本地验收与分享链接不会失效。
function stablePaperId(slug) {
  const h = createHash('sha1').update(`paper-collab-hub:${slug}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const LIB = 'G:/论文文献/文献库';
const ROOT = path.resolve(import.meta.dirname, '..');
const SAMPLES = [
  {
    dir: '10_BirdNET/2017_Roberts_含时空层级结构数据的交叉验证策略_【评估方法学】【数据划分】',
    slug: '2017_Roberts_交叉验证策略', doi: '10.1111/ecog.02881',
    title: '含时间、空间、层级或系统发育结构数据的交叉验证策略',
    title_en: 'Cross-validation strategies for data with temporal, spatial, hierarchical, or phylogenetic structure',
    authors: 'Roberts et al.', year: 2017, venue: 'Ecography 40: 913–929',
    category: '评估、泛化与校准', tags: '数据划分,交叉验证,泄漏', topics: 'BirdNET',
    metrics: 'Ecography｜SJR 2.295，Q1｜h-index 169（Scimago 2025）',
    fit: '判断交叉验证误差能否代表新数据：时空/层级结构数据该怎么分块。',
    coverage: '正文 17 页 + Box 1–4；Supplement 附录 2–6 未获取',
  },
  {
    dir: '06_数据集与评测基准/2025_Thompson_BirdNET识别精度与群落组成的后处理框架_【评估方法学】【方法选型·阈值后处理】',
    slug: '2025_Thompson_后处理框架', doi: '10.1111/ibi.13357',
    title: 'BirdNET 识别精度与群落组成的后处理框架',
    title_en: 'A post-processing framework for assessing BirdNET identification accuracy and community composition',
    authors: 'Thompson, Ducey, Gunn & Rowe', year: 2025, venue: 'Ibis 167(2): 530–542',
    category: '评估、泛化与校准', tags: 'BirdNET,阈值,后处理,GLMM', topics: 'BirdNET',
    metrics: 'JIF 2.9（2025 年度，JCR 2026-06 发布）｜JCR Q1 鸟类学 1/29｜中科院大类生物学 3 区／小类鸟类学 1 区',
    fit: '把 BirdNET 原始输出转成可比的群落指标，并按物种设定阈值。',
    coverage: '关键段落精读 + 摘要/图表题注对照（选段）',
  },
  {
    dir: '01_识别方法与模型/2026_Lapp_鸟类歌曲自动个体识别实现多年声学重捕_【方法选型·开放集个体发现】',
    slug: '2026_Lapp_声学重捕', doi: '10.1038/s41592-026-03303-7',
    title: '鸟类歌曲自动个体识别实现多年声学重捕',
    title_en: 'Automated individual identification of bird songs enables multi-year acoustic recapture',
    authors: 'Lapp et al.', year: 2026, venue: 'Nature Methods',
    category: '检测、分类与个体识别', tags: '个体识别,开放集,声学重捕', topics: '',
    metrics: 'Nature Methods｜OpenAlex 近两年篇均被引 28.67｜h-index 507（官方 JIF 以 JCR 为准）',
    fit: '从长时录音做开放集个体发现与多年声学重捕。',
    coverage: '关键段落精读 + 摘要/图表题注对照（选段）',
  },
  {
    dir: '99_测试样例/Kahl_2021_BirdNET', slug: '2021_Kahl_BirdNET', doi: '10.1016/j.ecoinf.2021.107236',
    title: 'BirdNET：鸟类多样性监测的深度学习方案', title_en: 'BirdNET: A deep learning solution for avian diversity monitoring',
    authors: 'Kahl, Wood, Eibl & Klinck', year: 2021, venue: 'Ecological Informatics 61: 107236',
    category: '检测、分类与个体识别', tags: 'BirdNET,声学监测,深度学习', topics: 'BirdNET',
    metrics: '', fit: 'BirdNET 的原始方法与标签体系，适合作为识别器选择的基准阅读。', coverage: '仅书目占位：精读正文待补',
  },
  {
    dir: '99_测试样例/测试占位_评估指南', slug: '2024_Sample_评估指南', doi: '',
    title: '（测试样例）被动声学监测评估指南', title_en: '',
    authors: '课题组测试样例', year: 2024, venue: '内部样例',
    category: '综述与研究指南', tags: '测试样例,评估', topics: '',
    metrics: '', fit: '用于测试文献增多后的列表、筛选、分页与个人库。', coverage: '仅书目占位：精读正文待补',
  },
];

const ACCOUNTS = [
  { username: 'admin', display_name: '管理员', password: 'admin-password-2026', role: 'admin', is_demo: false, must_change_password: false },
  { username: 'demo-a', display_name: '演示身份 A', password: 'demo-password-2026', role: 'member', is_demo: true, must_change_password: false },
  { username: 'demo-b', display_name: '演示身份 B', password: 'demo-password-2026', role: 'member', is_demo: true, must_change_password: false },
];

// 两个演示身份从同一批样例里各取不同文献、不同标注，进入后立刻能看出区别。
const DEMO_PERSONAS = {
  'demo-a': {
    collections: [['2017_Roberts_交叉验证策略', 'reading'], ['2025_Thompson_后处理框架', 'read'], ['2026_Lapp_声学重捕', 'unread']],
    notes: [
      ['A-roberts-1', '2017_Roberts_交叉验证策略', '相邻样点、相邻时刻、同一个个体的重复观测', '私有摘记：分块交叉验证的核心是让相似样本落在同一侧，评估的是「换一批地点/时间还准不准」。'],
      ['A-roberts-2', '2017_Roberts_交叉验证策略', '当数据存在这种结构时，用交叉验证估出来的误差', '私有笔记：随机划分会把同一地点的样本分到两侧，误差被低估；这跟我们跨录音期的评估直接相关。'],
      ['A-thompson-1', '2025_Thompson_后处理框架', '同时容纳全部物种', '私有摘记：物种特异阈值比统一切 0.95 更稳，群落组成才不至于系统性偏差。'],
    ],
  },
  'demo-b': {
    collections: [['2026_Lapp_声学重捕', 'reading'], ['2021_Kahl_BirdNET', 'unread'], ['2024_Sample_评估指南', 'reading']],
    notes: [
      ['B-lapp-1', '2026_Lapp_声学重捕', '让同一个个体的歌声在嵌入空间里自动抱团', '私有摘记：开放集个体发现 + 多年重捕，正是我们猴王声纹想走的路线。'],
    ],
  },
};

export async function ensureDemoPersonas(db) {
  const users = new Map(db.dump('users').map((u) => [u.username, u]));
  const papers = new Map(db.dump('papers').map((p) => [p.slug, p]));
  const now = new Date().toISOString();
  // 「99_测试样例」只属于 demo-b 的私人文献库，不出现在公共库。
  const bUser = users.get('demo-b');
  if (bUser) {
    for (const p of papers.values()) {
      if (!['2021_Kahl_BirdNET', '2024_Sample_评估指南'].includes(p.slug)) continue;
      if (p.hidden === true && p.owner_id === bUser.id) continue;
      await db.from('papers').update({ hidden: true, owner_id: bUser.id }).eq('id', p.id);
    }
  }
  for (const [username, persona] of Object.entries(DEMO_PERSONAS)) {
    const user = users.get(username);
    if (!user) continue;
    for (const [slug, status] of persona.collections) {
      const paper = papers.get(slug);
      if (!paper) continue;
      await db.from('collections').insertIfAbsent({
        user_id: user.id, paper_id: paper.id, read_status: status, created_at: now,
      }, { onConflict: 'user_id,paper_id' });
    }
    for (const [key, slug, anchor, body] of persona.notes) {
      const paper = papers.get(slug);
      if (!paper) continue;
      const id = stablePaperId('demo-note:' + key);
      await db.from('notes').insertIfAbsent({
        id, paper_id: paper.id, owner_id: user.id, visibility: 'private', body, anchor,
        version: 1, created_at: now, updated_at: now, deleted_at: null,
      }, { onConflict: 'id' });
    }
  }
  // demo-b 的推荐：与 demo-a 推荐的 Roberts 不同篇。
  const b = users.get('demo-b');
  const lapp = papers.get('2026_Lapp_声学重捕');
  if (b && lapp) {
    const shareId = stablePaperId('demo-share:b-lapp');
    await db.from('shares').insertIfAbsent({
      id: shareId, paper_id: lapp.id, shared_by: b.id, source: 'manual',
      reason: '推荐理由：开放集个体发现与多年重捕，和我们想做的猴王声纹长期监测同路。',
      status: 'published', created_at: now, published_at: now, revoked_at: null, revoked_by: null,
    }, { onConflict: 'id' });
  }
  return true;
}

export async function seed(db, storage) {
  const now = new Date().toISOString();
  const users = [];
  for (const account of ACCOUNTS) {
    const derived = await hashPassword(account.password);
    users.push({
      id: crypto.randomUUID(), username: account.username, display_name: account.display_name,
      role: account.role, password_salt: derived.salt, password_hash: derived.hash,
      password_iterations: derived.iterations, must_change_password: account.must_change_password,
      is_demo: account.is_demo, created_at: now,
    });
  }
  db.seed('users', users);
  const adminId = users[0].id;

  const papers = [];
  const attachments = [];
  for (const sample of SAMPLES) {
    const paperId = stablePaperId(sample.slug);
    papers.push({
      id: paperId, slug: sample.slug, doi: sample.doi, title: sample.title, title_en: sample.title_en,
      authors: sample.authors, year: sample.year, venue: sample.venue, category: sample.category,
      tags: sample.tags, topics: sample.topics, metrics: sample.metrics, fit: sample.fit, coverage: sample.coverage,
      visibility: 'public_demo', created_at: now,
    });
    for (const [kind, file] of [['explain', '讲解.html'], ['bilingual', '中英对照.html']]) {
      // 优先云端变体（seed-assets，已清理站内死链）；缺失时回退源站 HTML。
      const cloud = path.join(ROOT, 'seed-assets', `${sample.slug}__${kind}.html`);
      const full = existsSync(cloud) ? cloud : path.join(LIB, sample.dir, file);
      if (!existsSync(full)) continue;
      const objectPath = `papers/${paperId}/${kind}.html`;
      storage.put(objectPath, await readFile(full), 'text/html');
      attachments.push({
        id: crypto.randomUUID(), paper_id: paperId, owner_id: adminId, visibility: 'public',
        kind, object_path: objectPath, filename: file, status: 'ready', created_at: now,
      });
    }
  }
  db.seed('papers', papers);
  db.seed('attachments', attachments);
  // 与线上一致的演示讨论样例（演示账号产生，界面会明确标注）。
  const shareId = crypto.randomUUID();
  db.seed('shares', [{
    id: shareId, paper_id: papers[0].id, shared_by: users[1].id, source: 'manual',
    reason: '推荐组员精读：分层交叉验证是声纹识别评估的关键。', status: 'published',
    created_at: now, published_at: now, revoked_at: null, revoked_by: null,
  }]);
  db.seed('comments', [{
    id: crypto.randomUUID(), share_id: shareId, author_id: users[2].id,
    body: 'B 回复：已收藏，计划按站点分层重跑评估。', created_at: now, deleted_at: null,
  }]);
  await ensureDemoPersonas(db);
  return { users: ACCOUNTS.map((a) => `${a.username} / ${a.password}`), papers: papers.length };
}

// 状态文件只持久化数据库；存储是内存的，恢复后把种子 HTML 重新放回存储。
export async function loadSeedAssets(db, storage) {
  const papers = new Map(db.dump('papers').map((p) => [p.id, p]));
  const sampleBySlug = new Map(SAMPLES.map((s) => [s.slug, s]));
  let loaded = 0;
  for (const a of db.dump('attachments')) {
    const paper = papers.get(a.paper_id);
    const sample = paper ? sampleBySlug.get(paper.slug) : null;
    if (!sample || a.status !== 'ready') continue;
    const cloud = path.join(ROOT, 'seed-assets', `${sample.slug}__${a.kind}.html`);
    const full = existsSync(cloud) ? cloud : path.join(LIB, sample.dir, a.kind === 'explain' ? '讲解.html' : '中英对照.html');
    if (!existsSync(full)) continue;
    storage.put(a.object_path, await readFile(full), 'text/html');
    loaded += 1;
  }
  return loaded;
}
// 旧状态文件缺 fit/coverage 等新字段时按 slug 补齐（只补元数据，不重写正文）。
export async function backfillPaperMeta(db) {
  const bySlug = new Map(SAMPLES.map((s) => [s.slug, s]));
  let patched = 0;
  // 新增的样例书目（含仅书目的测试条目）在旧状态里补齐。
  const existingSlugs = new Set(db.dump('papers').map((p) => p.slug));
  for (const sample of SAMPLES) {
    if (existingSlugs.has(sample.slug)) continue;
    await db.from('papers').insertIfAbsent({
      id: stablePaperId(sample.slug), slug: sample.slug, doi: sample.doi, title: sample.title, title_en: sample.title_en,
      authors: sample.authors, year: sample.year, venue: sample.venue, category: sample.category,
      tags: sample.tags, topics: sample.topics, metrics: sample.metrics, fit: sample.fit || '', coverage: sample.coverage || '',
      visibility: 'public_demo', created_at: new Date().toISOString(),
    }, { onConflict: 'slug' });
    patched += 1;
  }
  for (const p of db.dump('papers')) {
    const sample = bySlug.get(p.slug);
    if (!sample) continue;
    const patch = {};
    if (!p.fit) patch.fit = sample.fit;
    if (!p.coverage) patch.coverage = sample.coverage;
    if (!p.metrics && sample.metrics) patch.metrics = sample.metrics;
    if (!Object.keys(patch).length) continue;
    await db.from('papers').update(patch).eq('id', p.id);
    patched += 1;
  }
  return patched;
}
