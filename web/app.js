// 课题组文献协作库 · 前端逻辑（哈希路由，无框架）。
// 所有用户内容经 esc() 转义后插入；正文 iframe 与外壳同源，增强由 reader.js 负责。
const CATEGORIES = [
  '动物发声与识别对象', '检测、分类与个体识别', '音频表征与预训练', '数据、标注与基准',
  '评估、泛化与校准', '录音系统、信号处理与工程部署', '生态、行为与保护应用', '综述与研究指南',
];
// 分类色：八个可区分色相，用于卡片左轨、徽章、图表与筛选 chip。
const CAT_META = {
  '动物发声与识别对象': { color: '#0E7490', soft: '#E1F2F7' },
  '检测、分类与个体识别': { color: '#185FA5', soft: '#E6F1FB' },
  '音频表征与预训练': { color: '#5B4BC4', soft: '#ECE9FB' },
  '数据、标注与基准': { color: '#B4690E', soft: '#FBF0DC' },
  '评估、泛化与校准': { color: '#1B7F4B', soft: '#E4F3EA' },
  '录音系统、信号处理与工程部署': { color: '#B3452E', soft: '#FBEAE5' },
  '生态、行为与保护应用': { color: '#2F7D32', soft: '#E7F3E7' },
  '综述与研究指南': { color: '#9C36B5', soft: '#F6E9FA' },
};
const CAT_DESC = {
  '动物发声与识别对象': '声学结构、物种/个体发声特征',
  '检测、分类与个体识别': '检测器、分类器、个体 ID 与开放集',
  '音频表征与预训练': '嵌入、自监督、音频基础模型',
  '数据、标注与基准': '数据集、标注协议、评测基准',
  '评估、泛化与校准': '泄漏、交叉验证、分布偏移',
  '录音系统、信号处理与工程部署': '采集硬件、降噪、边缘部署',
  '生态、行为与保护应用': '群落/行为监测与保护应用',
  '综述与研究指南': '综述、方法指南与规范',
};
const STATUS_LABEL = { unread: '待读', reading: '精读中', read: '已读', archived: '归档' };
const STATUS_COLOR = { unread: '#B4690E', reading: '#185FA5', read: '#1B7F4B', archived: '#6B7A8C' };
const KIND_LABEL = { explain: '中文精读', bilingual: '中英对照' };
const SUB_STATUS = {
  pending: { label: '待精读', color: '#B4690E' },
  reading: { label: '精读中', color: '#185FA5' },
  ready: { label: '精读完成', color: '#0E7490' },
  published: { label: '已上架', color: '#1B7F4B' },
  done: { label: '已上架', color: '#1B7F4B' },
  returned: { label: '已退回', color: '#B3452E' },
  withdrawn: { label: '已撤回', color: '#6B7A8C' },
};
const DEMO_ACCOUNTS = [
  { username: 'demo-a', label: '演示身份 A' },
  { username: 'demo-b', label: '演示身份 B' },
];
const DEMO_PASSWORD = 'demo-password-2026';
const LIB_KEY = 'hub_lib_prefs_v1';
const AUTH_RETURN_KEY = 'hub_auth_return_v2';
// 早期版本发出的深链 UUID：映射到稳定的文献 ID，旧链接不再 404。
const LEGACY_PAPER_IDS = {
  '8c839a20-aca3-4fb9-bb3a-fa0c151f1fab': '041e8a24-7d84-569e-86bb-058f03ae91af',
  'dc2a34dd-0aff-4836-9653-3fb414bd46eb': 'af3a9c95-8fd0-5b66-aa18-d1079861eb5b',
  'd3ae9708-9d98-4519-8e13-cd6fa4063f78': '41753c68-8a36-5a4e-a15d-a01d3c311e74',
};
const SORTS = {
  default: '最近收录', 'added-desc': '最近上传', 'added-asc': '最早上传',
  'year-desc': '年份 · 新到旧', 'year-asc': '年份 · 旧到新',
  title: '标题音序', category: '按分类归组',
};

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1.3"/><circle cx="4.5" cy="12" r="1.3"/><circle cx="4.5" cy="18" r="1.3"/>',
  quote: '<path d="M9.5 6.5C6.5 8 5 10.5 5 14v3.5h5V12H7.6c.2-1.7 1-2.9 2.6-3.8Zm9 0C15.5 8 14 10.5 14 14v3.5h5V12h-2.4c.2-1.7 1-2.9 2.6-3.8Z"/>',
  download: '<path d="M12 3.5v11m0 0 4-4m-4 4-4-4"/><path d="M4.5 19.5h15"/>',
  link: '<path d="M10.5 13.5a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11.6 6.7"/><path d="M13.5 10.5a4 4 0 0 0-5.7 0l-2.3 2.3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  focus: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  theme: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4Z" fill="currentColor" stroke="none"/>',
  note: '<path d="M5.5 3.5h9l4 4v13h-13Z"/><path d="M14 3.5v4.5h4.5M8.5 12h7M8.5 16h5"/>',
  pen: '<path d="m4 20 4.2-1.1L20 7.1l-3.1-3.1L5.1 15.8Z"/><path d="m14.8 6 3.2 3.2"/>',
  chart: '<path d="M4.5 20V11M10 20V4.5M15.5 20v-6M20.5 20H3"/>',
  clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 1.9"/>',
  check: '<path d="m5 13 4.2 4.2L19 7.4"/>',
  up: '<path d="M12 19.5V5m0 0-6 6m6-6 6 6"/>',
  down: '<path d="M12 4.5V19m0 0 6-6m-6 6-6-6"/>',
  left: '<path d="M19.5 12H5m0 0 6-6m-6 6 6 6"/>',
  right: '<path d="M4.5 12H19m0 0-6-6m6 6-6 6"/>',
  book: '<path d="M4.5 5.2A2 2 0 0 1 6.5 3.2H19.5v17.6H6.5a2 2 0 0 0-2 2Z"/><path d="M8.5 7.5h7"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.2 20a5.8 5.8 0 0 1 11.6 0"/><path d="M16 5.4a3.2 3.2 0 0 1 0 6.2m1.4 8.4a6 6 0 0 0-2.2-4.4"/>',
  wave: '<path d="M2.5 12h2.2l2-6.4 3 14.2 3-11.4 2.1 6.2 1.9-3.1h4.8"/>',
  filter: '<path d="M3.5 5h17l-6.8 8v6.2l-3.4 1.8V13Z"/>',
  tag: '<path d="M3.5 12.4V4h8.4l8.6 8.6-8.4 8.4Z"/><circle cx="7.6" cy="7.6" r="1.3"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4h5v3m-7.5 0 1 13h8l1-13"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  reset: '<path d="M4.2 12a7.8 7.8 0 1 1 2.3 5.5"/><path d="M4 20.2v-5h5"/>',
  eye: '<path d="M2.5 12S6.4 6.2 12 6.2 21.5 12 21.5 12 17.6 17.8 12 17.8 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>',
  lock: '<rect x="5" y="10.2" width="14" height="9.8" rx="2.2"/><path d="M8.2 10.2V7.4a3.8 3.8 0 0 1 7.6 0v2.8"/>',
  layers: '<path d="m12 3.5 8.5 4.6L12 12.7 3.5 8.1Z"/><path d="m3.5 13 8.5 4.6 8.5-4.6"/>',
  target: '<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="3.4"/><path d="M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4"/>',
  comment: '<path d="M4 5.5h16v11H9l-5 4Z"/><path d="M8 9.5h8M8 12.8h5"/>',
  spark: '<path d="M12 3.2 13.9 9l5.8 1.9-5.8 1.9L12 18.6l-1.9-5.8L4.3 10.9 10.1 9Z"/><path d="M18.6 16.4l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7Z"/>',
  more: '<circle cx="12" cy="5.4" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="18.6" r="1.5" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="8.2"/><path d="M12 11v5.2"/><circle cx="12" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>',
};
const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

let me = null;
let siteInitialized = null;
let libraryFilter = { category: '', q: '', tag: '', status: '', sort: 'default', view: 'list', metrics: false, scope: '' };
let detailKind = 'explain';
let detailPaperId = '';
let currentPaper = null;
let currentNotes = [];
let editingNote = null;
let noteAnchor = '';
let readFind = '';
let citeStyle = 'gbt';
let activityFilter = 'all';
let adminSubs = [];
let activitySort = 'new';
let libraryReasons = new Map();
let libraryShown = 20;
let filterPanelOpen = false;
let libraryScrollMemory = 0;
let libraryViewState = null;
let chapterItems = [];
let lastView = '';
let paperOrigin = '#/library';
let papersCache = null;
let papersCacheAt = 0;
let dashboardCache = null;
let dashboardEpoch = 0;
let dashboardPrefetchPromise = null;
function invalidateDashboard() { dashboardCache = null; dashboardEpoch += 1; }
function prefetchDashboard(delay = 350) {
  if (!me) return;
  if (dashboardCache && dashboardCache.user === me.id && Date.now() - dashboardCache.at < 30000) return;
  if (dashboardPrefetchPromise) return;
  const epoch = dashboardEpoch;
  const userId = me.id;
  dashboardPrefetchPromise = new Promise((resolve) => setTimeout(resolve, delay))
    .then(() => api('GET', '/dashboard'))
    .then((data) => { if (epoch === dashboardEpoch) dashboardCache = { data, at: Date.now(), user: userId }; })
    .catch(() => {})
    .finally(() => { dashboardPrefetchPromise = null; });
}

const withTimeout = (promise, ms, fallback) => Promise.race([
  promise.catch(() => fallback),
  new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
]);
let drawerNoteId = '';
let figureScroll = null;
const expandedShares = new Set();
const feedComments = new Map();
const loadingShares = new Set();
let revealObserver = null;

try {
  const saved = JSON.parse(localStorage.getItem(LIB_KEY) || '{}');
  if (saved && typeof saved === 'object') {
    ['category', 'q', 'tag', 'status'].forEach((k) => { if (typeof saved[k] === 'string') libraryFilter[k] = saved[k]; });
    if (SORTS[saved.sort]) libraryFilter.sort = saved.sort;
    if (['grid', 'list'].includes(saved.view)) libraryFilter.view = saved.view;
    libraryFilter.metrics = saved.metrics === true;
    if (['all', 'mine'].includes(saved.scope)) libraryFilter.scope = saved.scope;
  }
} catch { /* 隐私模式下忽略 */ }
const saveLib = () => { try { localStorage.setItem(LIB_KEY, JSON.stringify(libraryFilter)); } catch {} };
function resetLibraryScope() { if (libraryFilter.scope) { libraryFilter.scope = ''; saveLib(); } }

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const catMeta = (category) => CAT_META[category] || { color: '#185FA5', soft: '#E6F1FB' };
const searchHay = (p) => [p.title,p.title_en,p.authors,p.tags,p.doi,p.venue,p.category,p.fit,String(p.year||'')].filter(Boolean).join(' ').toLowerCase().replace(/https?:\/\/(dx\.)?doi\.org\//g,'').replace(/\s+/g,' ');
const tagList = (paper) => [...new Set([...String(paper.tags || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean), ...((paper.my_tags || []))])];
const pad2 = (n) => String(n).padStart(2, '0');
const fmtDay = (value) => {
  const t = Date.parse(value || '');
  if (!Number.isFinite(t)) return String(value || '').slice(0, 10);
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
const fmtTime = (value) => {
  const t = Date.parse(value || '');
  if (!Number.isFinite(t)) return String(value || '').slice(0, 16).replace('T', ' ');
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

function relTime(value) {
  const t = Date.parse(value || '');
  if (!Number.isFinite(t)) return fmtDay(value);
  const diff = Date.now() - t;
  const day = Math.floor(diff / 86400000);
  if (day <= 0) {
    const hour = Math.floor(diff / 3600000);
    if (hour <= 0) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前`;
    return `${hour} 小时前`;
  }
  if (day === 1) return '昨天';
  if (day < 30) return `${day} 天前`;
  return fmtDay(value);
}

function toast(message, isError = false) {
  const node = $('#toast');
  node.textContent = message;
  node.className = `toast show${isError ? ' error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { node.className = 'toast'; }, 4200);
}
function hideToast(match = '') {
  const node = $('#toast');
  if (!node || (match && !String(node.textContent || '').includes(match))) return;
  clearTimeout(toast.timer);
  node.className = 'toast';
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  // query 可能紧跟任意一段（#/library?q=…、#/paper/<id>?note=…），先从整条 hash 剥离。
  const qAt = raw.indexOf('?');
  const pathPart = qAt >= 0 ? raw.slice(0, qAt) : raw;
  const queryString = qAt >= 0 ? raw.slice(qAt + 1) : '';
  const [head, arg, sub] = pathPart.split('/');
  return { view: head || 'home', arg: arg || '', sub: sub || '', query: new URLSearchParams(queryString) };
}

const VIEWS = new Set(['home', 'library', 'paper', 'mine', 'login', 'init', 'password', 'about', 'admin']);
const initEntry = (label = '首次使用？初始化管理员') => siteInitialized === false ? `<a href="#/init">${label}</a> · ` : '';


function avatar(name, color) {
  const text = String(name || '?').trim();
  const initial = /[A-Za-z]/.test(text[0] || '') ? text[0].toUpperCase() : (text.slice(-2) || '?');
  return `<span class="avatar" style="--av:${esc(color || '#185FA5')}">${esc(initial)}</span>`;
}

function badges(paper, { linked = true } = {}) {
  const meta = catMeta(paper.category);
  const kinds = (paper.kinds || []).map((k) => (linked
    ? `<a class="badge kind" href="#/paper/${esc(paper.id)}/${esc(k)}">${icon('book')}${esc(KIND_LABEL[k] || k)}</a>`
    : `<span class="badge kind">${icon('book')}${esc(KIND_LABEL[k] || k)}</span>`)).join('');
  const tags = tagList(paper).slice(0, 4)
    .map((t) => `<button class="badge tag" data-action="filter-tag" data-tag="${esc(t)}" title="按标签筛选">${esc(t)}</button>`).join('');
  return `<div class="badges"><span class="badge cat" style="--cat:${meta.color};--cat-soft:${meta.soft}">${esc(paper.category)}</span>${kinds}${tags}</div>`;
}

function statusPill(status) {
  if (!status) return '';
  const color = STATUS_COLOR[status] || '#6B7A8C';
  return `<span class="status-pill" style="--st:${color}">${esc(STATUS_LABEL[status] || status)}</span>`;
}

function paperOriginLine(paper) {
  if (!paper.owner_id) return '';
  const missingBi = (paper.kinds || []).includes('explain') && !(paper.kinds || []).includes('bilingual');
  return `<div class="upload-line">${icon('up')}上传者 ${esc(paper.owner_name || '组员')}${paper.created_at ? ` · ${esc(fmtDay(paper.created_at))}` : ''}${missingBi ? ' · <span class="missing-bi">缺中英对照</span>' : ''}</div>`;
}

function paperCard(paper, extra = '', index = 0) {
  const meta = catMeta(paper.category);
  const pos = Reader.lastPosition(paper.id, 'explain') || Reader.lastPosition(paper.id, 'bilingual');
  return `<article class="card paper-card reveal" data-search="${esc(searchHay(paper))}" style="--cat:${meta.color};--cat-soft:${meta.soft};--d:${Math.min(index, 8) * 45}ms">
    <div class="paper-card-top">
      <span class="year-chip">${esc(paper.year || '—')}</span>
      ${statusPill(paper.my_status || paper.read_status)}
      ${me ? `<button class="ghost-btn tiny" data-action="collect" data-paper="${esc(paper.id)}" data-status="${paper.my_status ? 'removed' : 'unread'}" title="${paper.my_status ? '移出我的收藏' : '加入我的收藏'}">${icon(paper.my_status ? 'check' : 'plus')}${paper.my_status ? '已收藏' : '收藏'}</button>` : ''}
      ${paper.visibility === 'group' ? `<span class="badge group-only">${icon('lock')}组内</span>` : ''}
    </div>
    <h3><a href="#/paper/${esc(paper.id)}">${esc(paper.title)}</a></h3>
    ${paper.title_en ? `<div class="en-title">${esc(paper.title_en)}</div>` : ''}
    ${(paper.authors || paper.venue) ? `<div class="muted small byline">${esc([paper.authors, paper.venue].filter(Boolean).join(' · '))}</div>` : ''}
    ${paperOriginLine(paper)}
    ${badges(paper)}
    ${paper.fit ? `<div class="fit-line">${icon('spark')}${esc(paper.fit)}</div>` : ''}
    ${paper.metrics ? `<div class="metrics-line">${icon('chart')}${esc(paper.metrics)}</div>` : ''}
    ${pos && pos.pct > 0.03 ? `<div class="resume-line">${icon('clock')}上次读到 ${Math.round(pos.pct * 100)}%<a href="#/paper/${esc(paper.id)}">继续${icon('right')}</a></div>` : ''}
    ${extra}
  </article>`;
}

const shortCoverage = (text = '') => {
  if (/仅书目/.test(text)) return '仅书目';
  if (/选段|关键段落/.test(text)) return '选段对照';
  if (/全文/.test(text)) return '全文精读';
  return '覆盖范围';
};

function paperRow(paper, index = 0) {
  const meta = catMeta(paper.category);
  const kinds = (paper.kinds || []).map((k) => `<a class="badge kind" href="#/paper/${esc(paper.id)}/${esc(k)}" title="覆盖范围：${esc(paper.coverage || '见文献信息')}">${esc(KIND_LABEL[k] || k)}</a>`).join('');
  const reason = libraryReasons.get(paper.id);
  return `<article class="paper-row reveal" data-search="${esc(searchHay(paper))}" style="--cat:${meta.color};--cat-soft:${meta.soft};--d:${Math.min(index, 10) * 30}ms">
    <span class="row-year">${esc(paper.year || '—')}</span>
    <div class="row-main">
      <h3><a href="#/paper/${esc(paper.id)}">${esc(paper.title)}</a></h3>
      ${(paper.authors || paper.venue) ? `<div class="muted small">${esc([paper.authors, paper.venue].filter(Boolean).join(' · '))}</div>` : ''}
      ${paperOriginLine(paper)}
      ${reason ? `<div class="row-reason">${icon('quote')}<span>${esc(reason)}</span></div>` : (paper.fit ? `<div class="row-fit">${icon('spark')}<span>${esc(paper.fit)}</span></div>` : '')}
      ${libraryFilter.metrics && paper.metrics ? `<div class="row-metrics" title="${esc(paper.metrics)}">${icon('chart')}<span>${esc(paper.metrics)}</span></div>` : ''}
      <div class="row-tags">${tagList(paper).slice(0, 3).map((t) => `${(paper.my_tags || []).includes(t)
          ? `<span class="badge tag mine-tag"><button type="button" data-action="filter-tag" data-tag="${esc(t)}" title="我的标签 · 点击筛选">${esc(t)}</button><button type="button" class="tag-x" data-action="tag-remove" data-paper="${esc(paper.id)}" data-tag="${esc(t)}" title="从这篇文献删除我的标签">×</button></span>`
          : `<button class="badge tag" data-action="filter-tag" data-tag="${esc(t)}" title="点击筛选">${esc(t)}</button>`}`).join('')}
        ${me ? `<button class="badge tag tag-add" data-action="tag-add" data-paper="${esc(paper.id)}" title="添加我的标签">＋ 标签</button>` : ''}</div>
    </div>
    <div class="row-side">
      <span class="badge cat" style="--cat:${meta.color};--cat-soft:${meta.soft}">${esc(paper.category)}</span>
      ${statusPill(paper.my_status || paper.read_status)}
      ${me ? `<button class="ghost-btn tiny row-collect" data-action="collect" data-paper="${esc(paper.id)}" data-status="${paper.my_status ? 'removed' : 'unread'}" title="${paper.my_status ? '移出我的收藏' : '加入我的收藏'}">${icon(paper.my_status ? 'check' : 'plus')}${paper.my_status ? '已收藏' : '收藏'}</button>` : ''}
      <div class="row-kinds">${kinds}</div>
    </div>
  </article>`;
}

function renderNav() {
  const { view } = parseHash();
  const links = me
    ? [['home', '动态', 'wave'], ['library', '文献库', 'book'], ['mine', '阅读台', 'chart']]
    : [['home', '样例文献', 'book'], ['about', '关于', 'eye'], ['login', '登录', 'users']];
  if (me?.role === 'admin') links.push(['admin', '管理台', 'users']);
  $('#nav').innerHTML = links.map(([id, label, ic]) =>
    `<a href="#/${id}" class="${view === id ? 'active' : ''}">${icon(ic)}<span>${label}</span></a>`).join('');
  $('#userchip').innerHTML = me
    ? `${avatar(me.display_name, me.role === 'admin' ? '#B4690E' : '#185FA5')}
       <span class="who">${esc(me.display_name)}<small>${me.role === 'admin' ? '管理员' : me.is_demo ? '演示身份' : '组员'}</small></span>
       <button data-action="logout" class="ghost-btn" title="退出登录">${icon('close')}退出</button>`
    : `<a class="chip-login" href="#/login">${icon('users')}登录协作</a>`;
  const foot = $('.site-footer .inner');
  if (foot) foot.innerHTML = `<span class="foot-brand">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12h2.2l2-6.4 3 14.2 3-11.4 2.1 6.2 1.9-3.1h4.8"/></svg>
      课题组文献协作库 · 把精读变成课题组的共同资产
    </span>
    <span><a href="#/about">关于与使用说明</a> · <a href="#/about/demo">演示账号</a> · ${me ? `<a href="#/mine">阅读台</a> · <button type="button" class="foot-link" data-action="logout">退出登录</button>` : '<a href="#/login">登录</a>'}</span>
    <span>v2026-11-19 · 阅读增强版 · 由 Qoder 构建</span>`;
}

function viewMissingPaper(id) {
  return `<div class="auth-wrap"><div class="card login-panel">
    <div class="auth-mark">${icon('search')}</div>
    <h1>文献不存在或未公开</h1>
    <p class="muted small">地址里的文献编号 <code>${esc(String(id || '').slice(0, 64))}</code> 没有对应文献，可能是旧链接、手输地址或内容已下架。</p>
    <div class="error-help"><a class="btn primary" href="#/library">${icon('book')}返回文献库</a><a class="btn" href="#/library">${icon('search')}按标题或 DOI 查找</a></div>
  </div></div>`;
}

function viewNotFound(view) {
  return `<div class="auth-wrap"><div class="card login-panel">
    <div class="auth-mark">${icon('search')}</div>
    <h1>页面不存在</h1>
    <p class="muted small">没有与 <code>#/${esc(String(view || '').slice(0, 64))}</code> 对应的页面。</p>
    <div class="error-help"><a class="btn primary" href="#/">${icon('wave')}回到首页</a><a class="btn" href="#/library">${icon('book')}浏览文献库</a></div>
  </div></div>`;
}

function errorBox(err) {
  const retry = err?.idem
    ? ` <button data-action="retry" data-key="${esc(err.idem)}">${icon('reset')}重试（同一凭据）</button>` : '';
  const help = err?.code === 'not_found'
    ? `<div class="error-help">${!me ? `<button class="btn primary" data-action="login-return">${icon('users')}登录后查看</button>` : ''}<a class="btn${!me ? '' : ' primary'}" href="#/library">${icon('book')}返回文献库</a><a class="btn" href="#/library">${icon('search')}按标题或 DOI 查找</a></div>`
    : '';
  return `<div class="error-box">${esc(errorText(err))}${retry}${help}</div>`;
}

// ---------- 文献库工具栏（落地页与文献库共用） ----------

function sortPapers(list, recentFirst = false) {
  const arr = list.slice();
  const byTitle = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN');
  const byAddedDesc = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || byTitle(a, b);
  const byAddedAsc = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || byTitle(a, b);
  if (libraryFilter.sort === 'added-desc') arr.sort(byAddedDesc);
  else if (libraryFilter.sort === 'added-asc') arr.sort(byAddedAsc);
  else if (libraryFilter.sort === 'year-desc') arr.sort((a, b) => (b.year || 0) - (a.year || 0) || byTitle(a, b));
  else if (libraryFilter.sort === 'year-asc') arr.sort((a, b) => (a.year || 9999) - (b.year || 9999) || byTitle(a, b));
  else if (libraryFilter.sort === 'title') arr.sort(byTitle);
  else if (libraryFilter.sort === 'category') arr.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || (b.year || 0) - (a.year || 0));
  else if (recentFirst) arr.sort(byAddedDesc);
  return arr;
}

function searchTokens(raw = '') {
  return String(raw).trim().toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
    .replace(/\s+/g, ' ').split(' ').filter(Boolean);
}
function applyLocalFilters(list, { recentFirst = false } = {}) {
  let arr = list;
  if (libraryFilter.category) arr = arr.filter((p) => p.category === libraryFilter.category);
  const tokens = searchTokens(libraryFilter.q);
  if (tokens.length) arr = arr.filter((p) => { const hay = searchHay(p); return tokens.every((t) => hay.includes(t)); });
  if (libraryFilter.tag) arr = arr.filter((p) => tagList(p).includes(libraryFilter.tag) || String(p.topics || '').split(/[,，]/).map((t) => t.trim()).includes(libraryFilter.tag));
  if (libraryFilter.status) {
    arr = libraryFilter.status === 'none'
      ? arr.filter((p) => !p.my_status)
      : arr.filter((p) => p.my_status === libraryFilter.status);
  }
  return sortPapers(arr, recentFirst);
}


function activeFilterConds() {
  return [
    libraryFilter.category && { key: 'category', label: libraryFilter.category },
    libraryFilter.q && { key: 'q', label: `搜索：${libraryFilter.q}` },
    libraryFilter.tag && { key: 'tag', label: `标签：${libraryFilter.tag}` },
    libraryFilter.status && { key: 'status', label: libraryFilter.status === 'none' ? '未收藏' : STATUS_LABEL[libraryFilter.status] },
  ].filter(Boolean);
}

function activeCondsMarkup(conds) {
  if (!conds.length) return '';
  return `${conds.map((c) => `<button class="chip active" data-action="unset-filter" data-key="${esc(c.key)}" title="移除该条件">${esc(c.label)}${icon('close')}</button>`).join('')}
    <button class="ghost-btn tiny" data-action="clear-filters">${icon('reset')}清除全部</button>`;
}

// 输入时只更新当前列表和条件外露，不重建工具栏（保持焦点与滚动位置）。
function syncActiveCondsDom() {
  const conds = activeFilterConds();
  const wrap = $('#active-conds');
  if (wrap) {
    wrap.hidden = !conds.length;
    wrap.innerHTML = activeCondsMarkup(conds);
  }
  const filterBtn = $('.filter-btn');
  if (filterBtn) {
    let badge = filterBtn.querySelector('i');
    if (conds.length) {
      if (!badge) { badge = document.createElement('i'); filterBtn.appendChild(badge); }
      badge.textContent = String(conds.length);
    } else if (badge) badge.remove();
  }
  const hint = $('.lib-summary .small');
  if (hint) hint.textContent = conds.length ? '已选条件见上方，点 × 可单独移除' : '点「筛选」按分类 / 标签 / 阅读状态组合';
}

function libraryResultsMarkup(papers, scope) {
  const visible = papers.slice(0, libraryShown);
  const emptyText = scope === 'mine'
    ? '当前范围（我的文献库）下没有结果。可到组内共享库搜索，或在共享库里点每行「收藏」加入。'
    : '组内共享库下没有匹配的文献。';
  const emptyAction = scope === 'mine' ? `<button class="btn" data-action="lib-scope" data-scope="all">${icon('search')}到组内共享库搜索</button>` : '';
  const more = papers.length > libraryShown
    ? `<div class="load-more"><button class="btn" data-action="lib-more">加载更多（剩余 ${papers.length - libraryShown} 篇）</button><span class="small muted">已显示 ${visible.length} / ${papers.length}</span></div>`
    : '';
  return `<div id="library-results">${paperList(visible, { emptyText, emptyAction })}${more}</div>`;
}

function libraryToolbar(all, shown, opts = {}) {
  const myTagSet = new Set();
  all.forEach((p) => (p.my_tags || []).forEach((t) => myTagSet.add(t)));
  const myTagList = Array.from(myTagSet);
  const tagCount = new Map();
  all.forEach((p) => tagList(p).forEach((t) => tagCount.set(t, (tagCount.get(t) || 0) + 1)));
  const tags = Array.from(tagCount.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh')).slice(0, 14);
  // 零结果分类不展示：样例阶段避免空分类盖过文献结果。
  const chips = ['', ...CATEGORIES].map((c) => {
    const meta = catMeta(c);
    const n = c ? all.filter((p) => p.category === c).length : all.length;
    if (c && !n) return '';
    return `<button class="chip ${libraryFilter.category === c ? 'active' : ''}" data-action="filter-cat" data-cat="${esc(c)}"
      title="${esc(c ? (CAT_DESC[c] || '') : '全部文献')}" style="--cat:${meta.color};--cat-soft:${meta.soft}">${esc(c || '全部分类')}<i>${n}</i></button>`;
  }).join('');
  const tagChips = tags.map(([t, n]) =>
    `<button class="chip tag-chip ${libraryFilter.tag === t ? 'active' : ''}" data-action="filter-tag" data-tag="${esc(t)}">${icon('tag')}${esc(t)}<i>${n}</i></button>`).join('');
  const activeConditions = activeFilterConds();
  const statusOptions = me ? `<label class="field"><span>${icon('filter')}阅读状态</span>
      <select data-change="status">
        <option value="">全部状态</option>
        ${Object.entries(STATUS_LABEL).map(([v, l]) => `<option value="${v}" ${libraryFilter.status === v ? 'selected' : ''}>${l}</option>`).join('')}
        <option value="none" ${libraryFilter.status === 'none' ? 'selected' : ''}>未收藏</option>
      </select></label>` : '';
  return `<div class="lib-toolbar">
    <div class="lib-row">
      <div class="search-box">${icon('search')}<input type="search" id="library-q" placeholder="搜索标题 / 作者 / DOI 或组合关键词" title="可粘贴 doi.org 链接，或输入多个关键词" value="${esc(libraryFilter.q)}" aria-label="搜索文献"></div>
      <label class="field"><span>${icon('layers')}排序</span>
        <select data-change="sort">${Object.entries(SORTS).map(([v, l]) => `<option value="${v}" ${libraryFilter.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <div class="view-toggle" role="group" aria-label="视图切换">
        <button data-action="lib-view" data-view="list" class="${libraryFilter.view === 'list' ? 'active' : ''}" aria-pressed="${libraryFilter.view === 'list'}" title="紧凑列表">${icon('list')}列表</button>
        <button data-action="lib-view" data-view="grid" class="${libraryFilter.view === 'grid' ? 'active' : ''}" aria-pressed="${libraryFilter.view === 'grid'}" title="卡片视图">${icon('grid')}卡片</button>
      </div>
      <button class="ghost-btn filter-btn" data-action="toggle-filter-panel" aria-expanded="${filterPanelOpen}" aria-controls="filter-panel">${icon('filter')}筛选${activeConditions.length ? `<i>${activeConditions.length}</i>` : ''}</button>
      ${me && !me.is_demo ? `<button class="ghost-btn" data-action="open-import" title="上传 Qoder 产出的精读 HTML">${icon('up')}上传精读</button>` : ''}${me ? `<button class="ghost-btn submit-btn" data-action="open-submit">${icon('plus')}投稿精读</button>` : `<a class="ghost-btn submit-btn" href="#/login" title="登录后把自己的文献交给组里精读">${icon('plus')}投稿精读</a>`}
    </div>
    <div class="chip-row active-conds" id="active-conds" role="group" aria-label="已选筛选条件"${activeConditions.length ? '' : ' hidden'}>${activeCondsMarkup(activeConditions)}</div>
    <div class="filter-panel" id="filter-panel"${filterPanelOpen ? '' : ' hidden'}>
      <div class="chip-row" role="group" aria-label="分类筛选">${chips}</div>
      ${tagChips ? `<div class="chip-row tags" role="group" aria-label="标签筛选">${tagChips}</div>` : ''}
      ${statusOptions}
      <details class="cat-guide"><summary>分类细则（按研究任务划分，标签可自由组合）</summary>
        <ul>${Object.entries(CAT_DESC).map(([c, d]) => `<li><b>${esc(c)}</b><span>${esc(d)}</span></li>`).join('')}</ul>
      </details>
      <label class="small check-line lib-metrics-toggle" title="仅控制紧凑列表行；卡片视图固定显示指标"><input type="checkbox" data-change="metrics" ${libraryFilter.metrics ? 'checked' : ''}> 列表行显示期刊指标（JIF / SJR / 分区，来源随行提示）</label>
      <div class="panel-acts">
        <span class="small muted">分类与标签可组合；条件会保留到下次访问。</span>
        <button class="ghost-btn" data-action="toggle-filter-panel">${icon('up')}收起筛选</button>
      </div>
    </div>
    <div class="lib-summary">
      <span class="count">${icon('book')}<b>${shown}</b> / ${all.length} 篇文献</span>
      ${activeConditions.length ? '<span class="small muted">已选条件见上方，点 × 可单独移除</span>' : '<span class="small muted">点「筛选」按分类 / 标签 / 阅读状态组合</span>'}
    </div>
  </div>`;
}

function paperList(papers, { emptyText = '没有匹配的文献。', extra = null, emptyAction = '' } = {}) {
  if (!papers.length) return `<div class="empty">${icon('search')}<p>${esc(emptyText)}</p>${emptyAction}</div>`;
  return libraryFilter.view === 'list'
    ? `<div class="rows">${papers.map((p, i) => paperRow(p, i)).join('')}</div>`
    : `<div class="grid">${papers.map((p, i) => paperCard(p, extra ? extra(p) : '', i)).join('')}</div>`;
}

// ---------- 视图 ----------

async function viewLanding() {
  const params = new URLSearchParams();
  if (libraryFilter.category) params.set('category', libraryFilter.category);
  if (libraryFilter.q) params.set('q', libraryFilter.q);
  const hasServerQuery = params.toString().length > 0;
  const [all, fetched, feed] = await Promise.all([
    api('GET', '/papers'), hasServerQuery ? api('GET', `/papers?${params}`) : Promise.resolve(null), api('GET', '/feed').catch(() => []),
  ]);
  papersCache = all; papersCacheAt = Date.now();
  prefetchDashboard();
  const papers = applyLocalFilters(fetched || all);
  const explainCount = all.filter((p) => (p.kinds || []).includes('explain')).length;
  const bilingualCount = all.filter((p) => (p.kinds || []).includes('bilingual')).length;
  const cats = new Set(all.map((p) => p.category)).size;
  const years = all.map((p) => p.year).filter(Boolean);
  const span = years.length ? `${Math.min(...years)}–${Math.max(...years)}` : '—';
  const first = papers[0] || all[0];
  const rest = papers.filter((p) => p.id !== first?.id);
  const reason = (feed || []).find((s) => s.paper?.id === first?.id && s.reason)?.reason || '';
  const firstMeta = first ? catMeta(first.category) : catMeta('');
  return `<section class="hero compact">
    <div class="hero-bg" aria-hidden="true"><span class="band b1"></span><span class="band b2"></span><span class="band b3"></span><span class="grain"></span></div>
    <div class="hero-inner">
      <div class="hero-copy">
        <p class="eyebrow">${icon('wave')}生物声学 · 课题组精读协作</p>
        <h1>把每篇精读，变成<em>课题组的共同资产</em></h1>
        <p class="lede">中文精读与中英对照并排收藏；阅读中查找、标注、记笔记，再一键推荐给组员。匿名可读全部演示文献（Roberts 全文；Thompson / Lapp 选段）。</p>
        <p class="hero-metrics"><b>${all.length}</b> 篇样例文献<span>·</span><b>${explainCount}</b> 篇中文精读<span>·</span><b>${bilingualCount}</b> 份中英对照<span>·</span><b>${cats}</b> 个主题分类<span>·</span><b>${span}</b> 年份跨度</p>
        <div class="hero-cta">
          <a class="btn primary" href="#/paper/${esc(first?.id || '')}/explain">${icon('book')}开始阅读第一篇</a>
          <a class="btn" href="#/library">${icon('list')}浏览文献库</a>
        </div>
        <p class="hero-flow">读 → 记 → 荐：大窗口精读 · 选中即摘记锚定原文 · 推荐发布后全组讨论</p>
      </div>
      <div class="hero-side" aria-hidden="true">
        <div class="hs-card">
          <div class="hs-head"><span class="hs-dot"></span>研究问题 · Roberts 2017<span class="hs-kind">中文精读</span></div>
          <p class="hs-line">生态数据几乎总有「邻近即相似」的结构——</p>
          <p class="hs-line"><mark>相邻样点、相邻时刻、同一个个体</mark>的重复观测。</p>
          <p class="hs-line dim">作者要回答的不是「怎么建模」，而是更前置的一问。</p>
          <div class="hs-note"><b>私有笔记</b>这里的划分需要按站点分组，避免时空泄漏。<span class="hs-anchor">⌖ 已锚定到原文第 2 段</span></div>
        </div>
        <div class="hs-rec">${icon('check')}已推荐给组员 · 2 条回复</div>
      </div>
    </div>
  </section>
  ${first ? `<article class="card featured reveal" style="--cat:${firstMeta.color};--cat-soft:${firstMeta.soft}">
    <div class="featured-top">
      <span class="year-chip">${esc(first.year || '—')}</span>
      <span class="badge cat" style="--cat:${firstMeta.color};--cat-soft:${firstMeta.soft}">${esc(first.category)}</span>
      <span class="featured-tag">${icon('spark')}今日首读</span>
    </div>
    <h2><a href="#/paper/${esc(first.id)}/explain">${esc(first.title)}</a></h2>
    <div class="muted small byline">${esc(first.authors || '')}${first.venue ? ` · ${esc(first.venue)}` : ''}${first.year ? ` · ${esc(first.year)}` : ''}</div>
    ${reason ? `<div class="feed-reason">${esc(reason)}</div>` : ''}
    ${first.metrics ? `<div class="metrics-line">${icon('chart')}${esc(first.metrics)}</div>` : ''}
    <div class="featured-cta">
      <a class="btn primary" href="#/paper/${esc(first.id)}/explain">${icon('book')}进入精读</a>
      ${(first.kinds || []).filter((k) => k !== 'explain').map((k) => `<a class="btn" href="#/paper/${esc(first.id)}/${esc(k)}">${icon('layers')}${esc(KIND_LABEL[k] || k)}</a>`).join('')}
    </div>
  </article>` : ''}
  ${rest.length ? `<div class="landing-rest">
    <div class="landing-rest-head"><h2>${icon('book')}其余样例</h2><a class="ghost-btn" href="#/library">全部文献与筛选${icon('right')}</a></div>
    <div class="rows">${rest.map((p, i) => paperRow(p, i)).join('')}</div>
  </div>` : ''}
  <div class="card collab-band reveal">
    <div class="collab-intro">
      <h3>${icon('users')}登录参与协作</h3>
      <p class="small muted">收藏 · 私有/组内笔记 · 锚定标注 · 推荐 · 讨论；演示身份可体验全流程，数据可由管理员一键重置。</p>
    </div>
    <form data-form="login" class="collab-form">
      <input name="username" placeholder="用户名" autocomplete="username" required>
      <input name="password" type="password" placeholder="密码" autocomplete="current-password" required>
      <button class="primary" type="submit">登录</button>
    </form>
    <div class="collab-demo">
      <div class="demo-row">
        ${DEMO_ACCOUNTS.map((d) => `<button data-action="demo-login" data-user="${esc(d.username)}">${icon('spark')}${esc(d.label)}一键进入</button>`).join('')}
      </div>
      <p class="small">${initEntry()}<a href="#/about">关于与使用说明</a></p>
    </div>
  </div>`;
}

async function viewHome() {
  if (!me) return viewLanding();
  const [feed, mine] = await Promise.all([api('GET', '/feed'), api('GET', '/mine').catch(() => [])]);
  // 已展开的讨论：缓存缺失时（例如刚回复后）重新拉取，避免线程显示为空。
  const openIds = feed.filter((s) => expandedShares.has(s.id) && !feedComments.has(s.id) && !loadingShares.has(s.id)).map((s) => s.id);
  if (openIds.length) {
    await Promise.all(openIds.map(async (id) => {
      feedComments.set(id, await api('GET', `/comments?share_id=${id}`).catch(() => []));
    }));
  }
  const paperIds = Array.from(new Set(feed.map((s) => s.paper.id))).slice(0, 10);
  const noteLists = await Promise.all(paperIds.map((id) => api('GET', `/notes?paper_id=${id}`).catch(() => [])));
  const groupNotes = noteLists.flat().filter((n) => n.visibility === 'group')
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 5);
  const paperById = new Map(feed.map((s) => [s.paper.id, s.paper]));
  const totalComments = feed.reduce((n, s) => n + (s.comment_count || 0), 0);
  const resumable = mine.map((p) => {
    const pos = Reader.lastPosition(p.id, 'explain') || Reader.lastPosition(p.id, 'bilingual');
    return pos && pos.pct > 0.03 ? { paper: p, pct: pos.pct } : null;
  }).filter(Boolean).sort((a, b) => b.pct - a.pct).slice(0, 3);

  let items = feed.slice();
  if (activityFilter === 'discussed') items = items.filter((s) => s.comment_count > 0);
  if (activityFilter === 'mine') items = items.filter((s) => s.shared_by === me.id);
  if (activitySort === 'comments') items.sort((a, b) => (b.comment_count || 0) - (a.comment_count || 0));

  const filters = [['all', '全部推荐'], ['discussed', '有讨论'], ['mine', '我推荐的']];
  const timeline = items.map((s, i) => {
    const meta = catMeta(s.paper.category);
    const open = expandedShares.has(s.id);
    const comments = feedComments.get(s.id) || [];
    const loadingThread = loadingShares.has(s.id);
    return `<article class="feed-card reveal" style="--cat:${meta.color};--cat-soft:${meta.soft};--d:${Math.min(i, 8) * 50}ms">
      <div class="feed-head">
        ${avatar(s.shared_by_name, meta.color)}
        <div class="feed-who"><b>${esc(s.shared_by_name)}</b><small>${s.source === 'auto' ? '每日推送' : '手动推荐'} · ${esc(relTime(s.published_at || s.created_at))}</small></div>
        <span class="feed-count">${icon('comment')}${s.comment_count || 0}</span>
      </div>
      <h3><a href="#/paper/${esc(s.paper.id)}">${esc(s.paper.title)}</a></h3>
      ${s.reason ? `<div class="feed-reason">${esc(s.reason)}</div>` : ''}
      ${badges(s.paper)}
      <div class="feed-actions">
        <a class="btn small" href="#/paper/${esc(s.paper.id)}/explain">${icon('book')}阅读精读</a>
        ${me && (me.role === 'admin' || s.shared_by === me.id) ? `<button class="ghost-btn danger" data-action="revoke-share" data-id="${esc(s.id)}">${icon('reset')}撤回推荐</button>` : ''}
        <button class="ghost-btn" data-action="feed-expand" data-id="${esc(s.id)}" aria-expanded="${open}">
          ${icon(open ? 'up' : 'comment')}${open ? '收起讨论' : `展开讨论${s.comment_count ? `（${s.comment_count}）` : ''}`}
        </button>
      </div>
      ${open ? `<div class="feed-thread">
        ${loadingThread ? '<p class="small muted" role="status">正在加载讨论…</p>' : comments.length ? comments.map((c) => `<div class="comment-item">
          <div class="comment-head"><span>${avatar(c.author_name, '#5B4BC4')}${esc(c.author_name)}${c.mine ? '<i class="me-tag">我</i>' : ''}</span><span class="muted small">${esc(fmtTime(c.created_at))}</span></div>
          <div class="comment-body">${esc(c.body)}</div>
        </div>`).join('') : '<p class="small muted">还没有讨论，来说第一句。</p>'}
        <form data-form="comment" data-share="${esc(s.id)}" class="inline-reply">
          <textarea name="body" placeholder="写下你的看法或疑问…（Enter 发送，Shift+Enter 换行）" required></textarea>
          <button class="primary" type="submit">${icon('comment')}回复</button>
        </form>
      </div>` : ''}
    </article>`;
  }).join('');

  return `<div class="page-head">
      <h1>${icon('wave')}组内动态</h1>
      <p class="muted">组员推荐即时发布，附推荐理由与讨论；组内笔记与阅读进度在右侧汇总。</p>
    </div>
    <div class="activity-layout">
      <section class="activity-main">
        <div class="feed-toolbar">
          <div class="chip-row">${filters.map(([v, l]) => `<button class="chip ${activityFilter === v ? 'active' : ''}" data-action="feed-filter" data-filter="${v}">${l}</button>`).join('')}</div>
          <label class="field"><span>${icon('layers')}排序</span>
            <select data-change="feed-sort">
              <option value="new" ${activitySort === 'new' ? 'selected' : ''}>最新发布</option>
              <option value="comments" ${activitySort === 'comments' ? 'selected' : ''}>讨论最多</option>
            </select>
          </label>
        </div>
        ${timeline || `<div class="empty">${icon('wave')}<p>${feed.length ? '当前筛选下没有推荐。' : '还没有已发布的推荐。去文献库收藏一篇，写下笔记，再推荐给组员。'}</p><a class="btn primary" href="#/library">${icon('book')}前往文献库</a></div>`}
        ${items.length < 2 ? `<div class="card feed-how">
          <h3>${icon('spark')}动态从哪里来</h3>
          <ol class="how-list">
            <li><b>读</b>在文献库挑一篇，大窗口精读；选中句子即可摘记或高亮，锚定原文。</li>
            <li><b>荐</b>在详情页写下推荐理由提交，立即进入全组动态；不满意可一键撤回。</li>
            <li><b>论</b>组员在这里展开讨论与回复；笔记设为「组内可见」即共享给全组。</li>
          </ol>
          <div class="how-cta">
            <a class="btn primary" href="#/library">${icon('book')}去文献库挑一篇</a>
            <a class="btn" href="#/mine">${icon('chart')}查看我的阅读台</a>
          </div>
        </div>` : ''}
      </section>
      <aside class="activity-side">
        <div class="card side-section overview-card">
          <h3>${icon('chart')}组内速览</h3>
          <div class="mini-stats">
            <button class="qs" data-action="quick-feed" data-mode="all" title="跳到组内推荐列表"><b>${feed.length}</b><span>已发布推荐</span></button>
            <button class="qs" data-action="quick-feed" data-mode="comments" title="按讨论最多查看"><b>${totalComments}</b><span>条讨论</span></button>
            <a class="qs" href="#/mine" title="打开阅读台"><b>${mine.length}</b><span>我的收藏</span></a>
            <button class="qs" data-action="quick-jump" data-target="group-notes-card" title="跳到最新组内笔记"><b>${groupNotes.length}</b><span>条组内笔记</span></button>
          </div>
        </div>
        ${resumable.length ? `<div class="card side-section">
          <h3>${icon('clock')}继续阅读</h3>
          ${resumable.map(({ paper, pct }) => `<a class="resume-item" href="#/paper/${esc(paper.id)}/explain">
            <span class="resume-bar"><i style="width:${Math.round(pct * 100)}%"></i></span>
            <span class="resume-title">${esc(paper.title)}</span>
            <span class="resume-pct">${Math.round(pct * 100)}%</span>
          </a>`).join('')}
        </div>` : `<div class="card side-section">
          <h3>${icon('clock')}继续阅读</h3>
          <p class="small muted">还没有阅读进度。打开一篇精读并滚动正文，进度会自动保存在本机，下次从这里接着读。</p>
          <a class="btn primary" href="#/library">${icon('book')}开始阅读</a>
        </div>`}
        <div class="card side-section" id="group-notes-card">
          <h3>${icon('note')}最新组内笔记</h3>
          ${groupNotes.length ? groupNotes.map((n) => {
            const paper = paperById.get(n.paper_id);
            return `<div class="mini-note">
              <div class="mini-note-head">${avatar(n.owner_name, '#0E7490')}<span>${esc(n.owner_name)}<small>${esc(relTime(n.updated_at))}</small></span></div>
              ${n.anchor ? `<div class="mini-anchor">${esc(n.anchor.slice(0, 90))}${n.anchor.length > 90 ? '…' : ''}</div>` : ''}
              <div class="mini-body">${esc(n.body.slice(0, 120))}${n.body.length > 120 ? '…' : ''}</div>
              ${paper ? `<a class="small" href="#/paper/${esc(paper.id)}/explain?note=${esc(n.id)}">${icon('target')}定位到《${esc(paper.title.slice(0, 18))}${paper.title.length > 18 ? '…' : ''}》</a>` : ''}
            </div>`;
          }).join('') : '<p class="small muted">还没有组内可见的笔记。写笔记时把可见性设为「组内可见」即可分享。</p>'}
        </div>
        ${me.role === 'admin' ? `<div class="card side-section cta-card">
          <h3>${icon('check')}审核与成员</h3>
          <p class="small muted">推荐免审核：提交即发布，可自行撤回；管理员只处理遗留推荐与异常下架。</p>
          <a class="btn primary" href="#/admin">${icon('users')}打开管理台</a>
        </div>` : ''}
      </aside>
    </div>`;
}

async function viewLogin() {
  return `<div class="auth-wrap"><div class="card login-panel">
    <div class="auth-mark">${icon('wave')}</div>
    <h1>登录协作</h1>
    <p class="muted small">登录后可收藏、写私有或组内笔记、锚定标注、推荐与讨论。</p>
    <form data-form="login">
      <label class="field-block"><span>用户名</span><input name="username" placeholder="组内账号用户名" autocomplete="username" required></label>
      <label class="field-block"><span>密码</span><input name="password" type="password" placeholder="登录密码" autocomplete="current-password" required></label>
      <button class="primary" type="submit">${icon('users')}登录</button>
    </form>
    <div class="auth-sep"><span>或体验演示身份</span></div>
    <div class="demo-row">
      ${DEMO_ACCOUNTS.map((d) => `<button data-action="demo-login" data-user="${esc(d.username)}">${icon('spark')}${esc(d.label)}一键进入</button>`).join('')}
    </div>
    <p class="small">${initEntry('首次使用？初始化管理员账号')}<a href="#/about/demo">演示账号与说明</a></p>
  </div></div>`;
}

async function viewInit() {
  const site = siteInitialized === null ? await api('GET', '/site').catch(() => null) : { initialized: siteInitialized };
  if (!site) {
    return `<div class="auth-wrap"><div class="card login-panel">
      <div class="auth-mark">${icon('lock')}</div>
      <h1>无法确认站点状态</h1>
      <p class="muted small">暂时连不上服务器。请稍后刷新，或直接使用组内账号登录。</p>
      <div class="error-help"><a class="btn primary" href="#/login">${icon('users')}去登录</a><a class="btn" href="#/">${icon('wave')}回首页</a></div>
    </div></div>`;
  }
  if (site.initialized) {
    return `<div class="auth-wrap"><div class="card login-panel">
      <div class="auth-mark">${icon('check')}</div>
      <h1>站点已完成初始化</h1>
      <p class="muted small">已有管理员账号，不再开放重复初始化。请直接登录，或回首页浏览演示文献。</p>
      <div class="error-help"><a class="btn primary" href="#/login">${icon('users')}去登录</a><a class="btn" href="#/">${icon('wave')}回首页</a></div>
    </div></div>`;
  }
  return `<div class="auth-wrap"><div class="card login-panel">
    <div class="auth-mark">${icon('spark')}</div>
    <h1>初始化站点</h1>
    <p class="muted small">仅在站点还没有任何账号时可用；创建第一个管理员。</p>
    <form data-form="init">
      <label class="field-block"><span>管理员用户名</span><input name="username" placeholder="小写字母/数字，如 admin" required></label>
      <label class="field-block"><span>显示名</span><input name="display_name" placeholder="如：刘阳"></label>
      <label class="field-block"><span>密码</span><input name="password" type="password" placeholder="至少 10 位" required></label>
      <button class="primary" type="submit">${icon('check')}创建管理员并登录</button>
    </form>
    <p class="small"><a href="#/login">已有账号？去登录</a> · <a href="#/">回首页</a></p>
  </div></div>`;
}

async function viewPassword() {
  return `<div class="auth-wrap"><div class="card login-panel">
    <div class="auth-mark">${icon('lock')}</div>
    <h1>修改密码</h1>
    <p class="muted small">首次登录或管理员重置后必须修改密码。口令仅以 PBKDF2 派生值保存。</p>
    <form data-form="password">
      <label class="field-block"><span>当前密码</span><input name="current_password" type="password" placeholder="当前密码" required></label>
      <label class="field-block"><span>新密码</span><input name="new_password" type="password" placeholder="至少 10 位" required></label>
      <button class="primary" type="submit">${icon('check')}确认修改</button>
    </form>
  </div></div>`;
}

async function viewLibrary(query = new URLSearchParams()) {
  const urlQ = query.get('q');
  if (urlQ !== null) {
    libraryFilter.q = urlQ;
    saveLib();
    // 查询只消费一次，去掉 hash 里的 ?q=，避免之后清空搜索又被参数覆盖。
    try { history.replaceState(null, '', `${location.pathname}${location.search}#/library`); } catch {}
  }
  prefetchDashboard();
  // 一次取全量可见元数据，分页和即时搜索都在本地完成；83 篇元数据量很小，
  // 这样第 21 篇以后也能被搜到，且输入时不需要整页刷新。
  const [all, feed, mySubs] = await Promise.all([
    api('GET', '/papers'),
    api('GET', '/feed').catch(() => []),
    me ? api('GET', '/submissions').catch(() => []) : [],
  ]);
  papersCache = all; papersCacheAt = Date.now();
  libraryReasons = new Map();
  (feed || []).forEach((s) => {
    if (s.paper?.id && s.reason && !libraryReasons.has(s.paper.id)) libraryReasons.set(s.paper.id, s.reason);
  });
  const submPaperIds = new Set((mySubs || []).map((s) => s.paper_id).filter(Boolean));
  const allMine = all.filter((p) => p.my_status || submPaperIds.has(p.id) || (p.personal && p.owner_id === me?.id));
  const allPublic = all.filter((p) => !p.personal);
  // 演示账号默认「我的」以突显 A/B 差异；真实成员默认组内共享库，避免新账号首次进入为空。
  const scope = !me ? 'all' : (libraryFilter.scope || ((me.is_demo || allMine.length > 0) ? 'mine' : 'all'));
  const scopeAll = scope === 'mine' ? allMine : allPublic;
  const base = applyLocalFilters(scopeAll, { recentFirst: true });
  libraryViewState = { scope, pool: scopeAll };
  const tabs = me ? `<div class="lib-tabs" role="tablist" aria-label="文献库范围">
    <button role="tab" data-action="lib-scope" data-scope="all" aria-selected="${scope === 'all'}" class="${scope === 'all' ? 'active' : ''}">
      <b>${icon('users')}组内共享库</b><span>组内共享 · ${allPublic.length} 篇</span></button>
    <button role="tab" data-action="lib-scope" data-scope="mine" aria-selected="${scope === 'mine'}" class="${scope === 'mine' ? 'active' : ''}">
      <b>${icon('book')}我的文献库</b><span>收藏 / 标注 / 投稿 · ${allMine.length} 篇</span></button>
  </div>` : '';
  const scopeHint = scope === 'mine'
    ? '仅显示你收藏、标注或投稿过的文献。'
    : (me ? '组内共享文献；可在每行「收藏」加入自己的文献库。' : '组内共享文献；登录后可收藏与标注。');
  return `<div class="page-head">
      <h1>${icon('book')}${scope === 'mine' ? '我的文献库' : '组内共享库'}</h1>
      <p class="muted">${scopeHint}${me?.is_demo ? ' 演示 A/B 数据不同。' : ''} 搜索按标题、作者或 DOI。</p>
    </div>
    ${tabs}
    ${libraryToolbar(scopeAll, base.length, { scope })}
    ${libraryResultsMarkup(base, scope)}`;
}
function viewMineSkeleton() {
  const cards = Array.from({ length: 5 }, () => '<div class="sk sk-stat"></div>').join('');
  return `<div class="page-head"><h1>阅读工作台</h1><p class="muted">正在载入你的收藏、笔记与投稿…</p></div>
    <div class="stat-grid sk-grid">${cards}</div>
    <div class="sk sk-panel"></div>
    <div class="sk sk-panel"></div>`;
}

async function viewMine() {
  let data = null;
  if (dashboardCache && dashboardCache.user === me?.id && Date.now() - dashboardCache.at < 60000) {
    data = dashboardCache.data;
  }
  if (!data && dashboardPrefetchPromise) {
    await Promise.race([dashboardPrefetchPromise, new Promise((r) => setTimeout(r, 9000))]);
    if (dashboardCache && dashboardCache.user === me?.id) data = dashboardCache.data;
  }
  if (!data) {
    const epoch = dashboardEpoch;
    data = await withTimeout(api('GET', '/dashboard'), 9000, null);
    if (data && epoch === dashboardEpoch) dashboardCache = { data, at: Date.now(), user: me?.id };
  }
  if (!data) {
    const [papers, library, mySubs, myNoteList, myUploadsList, myKeys] = await Promise.all([
      withTimeout(api('GET', '/mine'), 8000, []),
      papersCache && Date.now() - papersCacheAt < 120000 ? Promise.resolve(papersCache) : withTimeout(api('GET', '/papers'), 4000, []),
      withTimeout(api('GET', '/submissions'), 3000, []),
      withTimeout(api('GET', '/my-notes'), 3500, []),
      withTimeout(api('GET', '/me/uploads'), 3500, []),
      withTimeout(api('GET', '/me/keys'), 3000, []),
    ]);
    data = { mine: papers, papers: library, submissions: mySubs, notes: myNoteList, uploads: myUploadsList, keys: myKeys };
  }
  const papers = data.mine || [];
  const library = data.papers || [];
  const mySubs = data.submissions || [];
  const myNoteList = data.notes || [];
  const myUploadsList = data.uploads || [];
  const myKeys = data.keys || [];
  mySubmissionList = mySubs;
  const pendingUploads = (myUploadsList || []).filter((p) => p.read_status === 'unread');
  // 阅读台的笔记聚合跨全部可见文献：没加入收藏的文献里做的摘记/高亮也会出现在这里。
  const myNotes = (myNoteList || []).map((n) => ({
    ...n,
    mine: true,
    paper: { id: n.paper_id, title: n.paper_title || '未知文献', category: n.paper_category || '' },
  }));
  const counts = { unread: 0, reading: 0, read: 0, archived: 0 };
  papers.forEach((p) => { if (counts[p.read_status] !== undefined) counts[p.read_status] += 1; });
  const total = papers.length;
  // 完成率只按「已读」计算；归档表示暂时不读，不并入已读率。
  const pct = total ? Math.round((counts.read / total) * 100) : 0;
  const catCount = new Map();
  papers.forEach((p) => catCount.set(p.category, (catCount.get(p.category) || 0) + 1));
  const catRows = Array.from(catCount.entries()).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...catRows.map(([, n]) => n));
  const anchored = myNotes.filter((n) => n.anchor).length;
  // 续读位置按本机记录，跨全部文献计算，而不只看收藏。
  const resumePool = new Map([...papers, ...(Array.isArray(library) ? library : [])].map((p) => [p.id, p]));
  const resumable = Array.from(resumePool.values()).map((p) => {
    const pos = Reader.lastPosition(p.id, 'explain') || Reader.lastPosition(p.id, 'bilingual');
    return pos && pos.pct > 0.03 ? { paper: p, pct: pos.pct } : null;
  }).filter(Boolean).sort((a, b) => b.pct - a.pct);

  const statCards = [
    ['收藏总数', total, '#185FA5', 'book'],
    ['已读', counts.read, '#1B7F4B', 'check'],
    ['精读中', counts.reading, '#0E7490', 'eye'],
    ['待读', counts.unread, '#B4690E', 'clock'],
    ['归档', counts.archived, '#6B7A8C', 'layers'],
  ].map(([label, value, color, ic], i) => `<div class="stat-card reveal" style="--st:${color};--d:${i * 50}ms">
      ${icon(ic)}<b>${value}</b><span>${label}</span>
    </div>`).join('');

  const statusBar = total ? Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) =>
    `<i style="width:${(n / total) * 100}%;--st:${STATUS_COLOR[k]}" title="${STATUS_LABEL[k]} ${n} 篇"></i>`).join('') : '';

  return `<div class="page-head">
      <h1>${icon('chart')}阅读工作台</h1>
      <p class="muted">收藏与阅读状态只属于你；私有笔记仅自己可见，管理员也无法读取。</p>
    </div>
    ${me?.is_demo ? '<div class="banner">演示身份：你的改动可由管理员在管理台一键重置。</div>' : ''}
    <div class="stat-grid">${statCards}</div>
    <div class="dash-grid">
      <section class="card dash-progress reveal">
        <h3>${icon('target')}阅读完成率</h3>
        <div class="progress-big"><b>${pct}%</b><span>${counts.read} / ${total} 篇已读（归档 ${counts.archived} 篇不计入）</span></div>
        <div class="stack-bar">${statusBar || '<i class="none"></i>'}</div>
        <div class="legend">${Object.entries(STATUS_LABEL).map(([k, l]) =>
          `<span><i style="--st:${STATUS_COLOR[k]}"></i>${l} · ${counts[k]}</span>`).join('')}</div>
        <div class="dash-sub">
          <span>${icon('pen')}我的笔记 <b>${myNotes.length}</b> 条</span>
          <span>${icon('target')}锚定原文 <b>${anchored}</b> 条</span>
          <span>${icon('clock')}有阅读进度 <b>${resumable.length}</b> 篇</span>
        </div>
      </section>
      <section class="card dash-cats reveal">
        <h3>${icon('layers')}收藏的分类分布</h3>
        ${catRows.length ? catRows.map(([c, n]) => {
          const meta = catMeta(c);
          return `<div class="cat-bar" style="--cat:${meta.color}">
            <span class="cat-name">${esc(c)}</span>
            <span class="cat-track"><i style="width:${(n / maxCat) * 100}%"></i></span>
            <b>${n}</b>
          </div>`;
        }).join('') : '<p class="small muted">还没有收藏，分类分布会在收藏后出现。</p>'}
      </section>
    </div>
    ${pendingUploads.length ? `<section class="card dash-subs reveal">
      <div class="dash-subs-head"><h3>${icon('eye')}待查看 · AI 新交付 <small class="muted">${pendingUploads.length} 篇</small></h3></div>
      <div class="sub-list">${pendingUploads.map((p) => `<div class="sub-item">
        <span class="sub-state">待查看</span>
        <div class="sub-main"><b>${esc(p.title)}</b><small>${esc(p.category)} · ${esc((p.kinds || []).map((k) => KIND_LABEL[k] || k).join(' / '))}</small></div>
        <a class="ghost-btn tiny" href="#/paper/${esc(p.id)}/explain">打开精读</a>
        <button class="ghost-btn tiny" data-action="inbox-share" data-id="${esc(p.id)}">${icon('users')}推荐给组内</button>
        <button class="ghost-btn tiny" data-action="inbox-keep" data-id="${esc(p.id)}">仅自己保留</button>
      </div>`).join('')}</div>
    </section>` : ''}
    ${me?.is_demo ? `<section class="card dash-subs reveal">
      <div class="dash-subs-head"><h3>${icon('lock')}上传与密钥</h3></div>
      <p class="small muted">演示身份只读，不开放 HTML 上传或 AI 上传密钥。请使用真实组员账号交付精读。</p>
    </section>` : `<section class="card dash-subs reveal">
      <div class="dash-subs-head"><h3>${icon('lock')}AI 自动上传密钥</h3>
        <button class="ghost-btn" data-action="gen-upload-key">${icon('plus')}生成密钥</button></div>
      <p class="small muted">交给你的 Qoder 自动化使用：只能上传私人精读与回读自己的正文，不能推荐、编辑或管理；撤销立即失效。</p>
      ${myKeys.length ? `<div class="sub-list">${myKeys.map((k) => `<div class="sub-item">
        <span class="sub-state">${k.revoked_at ? '已撤销' : '有效'}</span>
        <div class="sub-main"><b>${esc(k.label || 'AI 自动上传')}</b><small>创建 ${esc(fmtDay(k.created_at))}${k.last_used_at ? ` · 最近使用 ${esc(fmtDay(k.last_used_at))}` : ''}</small></div>
        ${k.revoked_at ? '' : `<button class="ghost-btn tiny" data-action="revoke-upload-key" data-id="${esc(k.id)}">撤销</button>`}
      </div>`).join('')}</div>` : ''}
    </section>`}
    <section class="card dash-subs reveal">
      <div class="dash-subs-head">
        <h3>${icon('up')}我的投稿</h3>
        <button class="ghost-btn" data-action="open-submit">${icon('plus')}投稿精读</button>
      </div>
      ${mySubs.length ? `<div class="sub-list">${mySubs.map((s) => {
        const st = SUB_STATUS[s.status] || SUB_STATUS.pending;
        return `<div class="sub-item" style="--st:${st.color}">
          <span class="sub-state">${st.label}</span>
          <div class="sub-main">
            <b>${esc(s.title)}</b>
            <small>${esc(s.category)} · ${esc(fmtDay(s.created_at))}${s.admin_note ? ` · 管理员：${esc(s.admin_note.slice(0, 60))}` : ''}</small>
          </div>
          ${s.paper_id ? `<a class="ghost-btn tiny" href="#/paper/${esc(s.paper_id)}/explain">${icon('book')}打开精读</a>` : ''}
          ${!['published', 'withdrawn'].includes(s.status) ? `<button class="ghost-btn tiny" data-action="copy-my-task" data-id="${esc(s.id)}">${icon('quote')}复制 Qoder 任务单</button>` : ''}
          ${!['published', 'withdrawn'].includes(s.status) ? `<button class="ghost-btn tiny" data-action="deliver-sub" data-id="${esc(s.id)}">${icon('up')}交付精读</button>` : ''}
          ${!['published', 'withdrawn'].includes(s.status) ? `<button class="ghost-btn tiny" data-action="edit-sub" data-id="${esc(s.id)}">${icon('pen')}编辑</button>` : ''}
          ${!['published', 'withdrawn'].includes(s.status) ? `<button class="ghost-btn tiny" data-action="withdraw-sub" data-id="${esc(s.id)}">撤回</button>` : ''}
        </div>`;
      }).join('')}</div>`
        : `<p class="small muted">还没有投稿。文献库右上角「投稿精读」可以把自己的文献交给组里精读：管理员排期交给 AI，产出中文精读与中英对照后上架。</p>`}
    </section>
    <div class="dash-grid">
      <section class="dash-collect">
        <h2>${icon('book')}我的收藏</h2>
        ${papers.length ? `<div class="rows">${papers.map((p, i) => {
          const meta = catMeta(p.category);
          const pos = Reader.lastPosition(p.id, 'explain') || Reader.lastPosition(p.id, 'bilingual');
          return `<article class="paper-row collect-row reveal" style="--cat:${meta.color};--cat-soft:${meta.soft};--d:${Math.min(i, 10) * 30}ms">
            <span class="row-year">${esc(p.year || '—')}</span>
            <div class="row-main">
              <h3><a href="#/paper/${esc(p.id)}">${esc(p.title)}</a></h3>
              <div class="muted small">${esc(p.authors || '')} · ${esc(p.venue || '')}</div>
              ${pos && pos.pct > 0.03 ? `<div class="resume-line">${icon('clock')}上次读到 ${Math.round(pos.pct * 100)}%<a href="#/paper/${esc(p.id)}/explain">继续${icon('right')}</a></div>` : ''}
            </div>
            <div class="row-side">
              <span class="badge cat" style="--cat:${meta.color};--cat-soft:${meta.soft}">${esc(p.category)}</span>
              <label class="field"><span>阅读状态</span>
                <select data-change="read-status" data-paper="${esc(p.id)}">
                  ${Object.entries(STATUS_LABEL).map(([v, l]) => `<option value="${v}" ${p.read_status === v ? 'selected' : ''}>${l}</option>`).join('')}
                  <option value="removed">移出我的收藏</option>
                </select>
              </label>
            </div>
          </article>`;
        }).join('')}</div>` : `<div class="empty">${icon('book')}<p>还没有收藏。在文献库每行点「收藏」或打开文献后点「待读」即可加入；做过摘记/高亮的文献会自动算作精读中。</p><a class="btn primary" href="#/library">${icon('book')}前往文献库</a></div>`}
      </section>
      <aside class="dash-notes">
        <div class="card side-section">
          <h3>${icon('note')}我的最近笔记</h3>
          ${myNotes.length ? myNotes.slice(0, 8).map((n) => `<div class="mini-note">
            <div class="mini-note-head">
              <span class="badge ${n.visibility === 'private' ? 'private' : ''}">${n.visibility === 'private' ? '私有' : '组内'}</span>
              <small class="muted">${esc(fmtDay(n.updated_at))}</small>
            </div>
            ${n.anchor ? `<div class="mini-anchor">${esc(n.anchor.slice(0, 100))}${n.anchor.length > 100 ? '…' : ''}</div>` : ''}
            <div class="mini-body">${esc(n.body.slice(0, 140))}${n.body.length > 140 ? '…' : ''}</div>
            <a class="small" href="#/paper/${esc(n.paper.id)}/explain?note=${esc(n.id)}">${icon('target')}《${esc(n.paper.title.slice(0, 16))}${n.paper.title.length > 16 ? '…' : ''}》中定位</a>
          </div>`).join('') : '<p class="small muted">还没有笔记。阅读时选中正文即可摘记或高亮。</p>'}
        </div>
        <div class="card side-section cta-card">
          <h3>${icon('spark')}下一步</h3>
          <ul class="guide-list">
            <li>把读过的文献标记为「已读」，完成率会自动更新。</li>
            <li>在正文里选中句子 → 摘记，笔记会锚定原文并高亮。</li>
            <li>觉得值得全组读，就在文献页推荐给组员。</li>
          </ul>
          <a class="btn" href="#/home">${icon('wave')}查看组内动态</a>
        </div>
      </aside>
    </div>`;
}

// ---------- 引用与导出 ----------

function venueParts(venue) {
  const text = String(venue || '').trim();
  const m = text.match(/^(.*?)[,\s]*(\d+)?\s*(?:\(([^)]+)\))?\s*(?::\s*([\d–—-]+))?\s*$/);
  if (!m || !(m[1] || '').trim()) return { journal: text, volume: '', number: '', pages: '' };
  return {
    journal: (m[1] || text).trim().replace(/[,，]\s*$/, ''),
    volume: m[2] || '',
    number: m[3] || '',
    pages: (m[4] || '').replace(/[–—]/g, '--'),
  };
}

function gbtCitation(paper) {
  const title = paper.title_en || paper.title;
  // 作者字段本身可能以句点收尾（Roberts et al.），先去掉再补分隔句点，避免「et al..」。
  const authors = String(paper.authors || '佚名').trim().replace(/\.+$/, '');
  const parts = [
    `${authors}. ${title}[J]`,
    paper.venue ? `${paper.venue}` : '',
    paper.year ? `${paper.year}` : '',
  ].filter(Boolean);
  let text = `${parts[0]}. ${parts.slice(1).join(', ')}.`;
  if (paper.doi) text += ` DOI:${paper.doi}.`;
  return text;
}

function bibtexCitation(paper) {
  const { journal, volume, number, pages } = venueParts(paper.venue);
  const first = String(paper.authors || 'unknown').split(/[\s,]+/)[0].replace(/[^A-Za-z0-9]/g, '') || 'paper';
  const key = `${first}${paper.year || ''}${(paper.doi || '').split('/').pop().replace(/[^A-Za-z0-9]/g, '')}`;
  const author = String(paper.authors || '').replace(/\s*&\s*/g, ' and ').replace(/\bet al\.?/gi, 'and others');
  const lines = [
    `@article{${key},`,
    `  title   = {${paper.title_en || paper.title}},`,
    `  author  = {${author}},`,
    journal ? `  journal = {${journal}},` : '',
    paper.year ? `  year    = {${paper.year}},` : '',
    volume ? `  volume  = {${volume}},` : '',
    number ? `  number  = {${number}},` : '',
    pages ? `  pages   = {${pages}},` : '',
    paper.doi ? `  doi     = {${paper.doi}},` : '',
    `  note    = {中文精读与中英对照见课题组文献协作库}`,
    '}',
  ].filter(Boolean);
  return lines.join('\n');
}

function citationText(paper, style) {
  return style === 'bibtex' ? bibtexCitation(paper) : gbtCitation(paper);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label}已复制到剪贴板`);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    if (ok) { toast(`${label}已复制到剪贴板`); return true; }
    showCopySheet(text, label);
    return false;
  }
}

function showCopySheet(text, label) {
  $('.copy-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.className = 'copy-sheet';
  sheet.innerHTML = `<div class="copy-sheet-card" role="dialog" aria-label="${esc(label)}">
    <div class="copy-sheet-head"><b>${esc(label)}</b><button data-action="close-copy" class="ghost-btn">${icon('close')}关闭</button></div>
    <p class="small muted">浏览器拒绝了自动复制，请手动全选下面的文本复制。</p>
    <textarea readonly rows="7">${esc(text)}</textarea>
  </div>`;
  document.body.appendChild(sheet);
  const ta = sheet.querySelector('textarea');
  ta.focus();
  ta.select();
}

// ---------- 投稿精读：组员窗口 → 管理员的精读队列 → 交给 AI ----------

let modalReturnFocus = null;

function closeSheet() {
  const sheet = $('.copy-sheet');
  if (!sheet) return;
  sheet.remove();
  if (modalReturnFocus && modalReturnFocus.isConnected) {
    try { modalReturnFocus.focus(); } catch {}
  }
  modalReturnFocus = null;
}

let mySubmissionList = [];
let batchState = [];

function openSubmitSheet(edit = null) {
  modalReturnFocus = document.activeElement;
  $('.copy-sheet')?.remove();
  batchState = [];
  const s = edit || null;
  const sheet = document.createElement('div');
  sheet.className = 'copy-sheet';
  sheet.innerHTML = `<div class="copy-sheet-card submit-card" role="dialog" aria-modal="true" aria-label="${s ? '编辑投稿' : '投稿精读'}">
    <div class="copy-sheet-head"><b>${icon('plus')}${s ? '编辑投稿' : '投稿精读'}</b><button data-action="close-copy" class="ghost-btn">${icon('close')}关闭</button></div>
    <div class="submit-scroll">
      <p class="small muted">${s ? '上架前你可以自行修改诉求与元数据，无需管理员审批；也可以随时撤回。' : '投稿不需要管理员审批：提交后进入精读队列，由 AI 产出中文精读与中英对照，上架后可在「我的投稿」直接打开。标 * 为必填；DOI 或原文链接至少填一项（PDF 私下发给管理员即可）。'}</p>
      ${s ? '' : `<div class="submit-modes" role="group" aria-label="投稿方式">
        <button type="button" data-action="submit-mode" data-mode="single" class="active">单篇</button>
        <button type="button" data-action="submit-mode" data-mode="batch">批量 DOI</button>
      </div>`}
      <form id="submit-form" class="form-grid submit-form" data-form="submission" data-mode="single" ${s ? `data-sub="${esc(s.id)}"` : ''}>
        <div class="full submit-panel" data-panel="single">
          <div class="submit-more-grid">
            <label class="field-block"><span>DOI</span><input name="doi" value="${esc(s?.doi || '')}" placeholder="10.xxxx/xxxxx"></label>
            <label class="field-block"><span>原文链接</span><input name="link" value="${esc(s?.link || '')}" placeholder="https://… 或 doi.org 链接"></label>
          </div>
          <label class="field-block"><span>标题 *</span><input name="title" maxlength="300" required value="${esc(s?.title || '')}" placeholder="论文标题"></label>
          <details class="submit-more"><summary>更多元数据（作者 / 年份 / 期刊 / 英文标题，可稍后补）</summary>
            <div class="submit-more-grid">
              <label class="field-block"><span>作者</span><input name="authors" value="${esc(s?.authors || '')}" placeholder="如 Roberts et al."></label>
              <label class="field-block"><span>年份</span><input name="year" type="number" min="1900" max="2100" value="${s?.year != null ? esc(String(s.year)) : ''}" placeholder="2025"></label>
              <label class="field-block"><span>期刊 / 会议</span><input name="venue" value="${esc(s?.venue || '')}" placeholder="如 Ecography 40: 913–929"></label>
              <label class="field-block"><span>英文标题</span><input name="title_en" maxlength="300" value="${esc(s?.title_en || '')}" placeholder="可留空"></label>
            </div>
          </details>
        </div>
        ${s ? '' : `<div class="full submit-panel" data-panel="batch" hidden>
          <label class="field-block full"><span>DOI 列表（每行一个，最多 10 篇）</span>
            <textarea name="dois" rows="4" maxlength="3000" placeholder="10.1111/ecog.02881&#10;https://doi.org/10.1111/ibi.13357"></textarea></label>
          <div class="batch-row"><button type="button" class="ghost-btn" data-action="resolve-dois">${icon('search')}解析元数据</button>
            <span class="small muted" id="doi-hint">自动从 Crossref 取标题/作者/年份/期刊；已入库或已投稿的会标出。</span></div>
          <div class="doi-preview" id="doi-preview"></div>
        </div>`}
        <label class="field-block full"><span>希望精读聚焦什么 *</span><textarea name="reason" rows="2" maxlength="1200" required placeholder="例如：关注它的数据划分与泄漏控制。">${esc(s?.reason || '')}</textarea></label>
        <label class="field-block full"><span>分类 *</span><select name="category" required>${CATEGORIES.map((c) => `<option value="${esc(c)}" ${s?.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <small class="muted">不确定时选最接近的一项，管理员可调整。</small></label>
        <label class="field-block full"><span>补充说明</span><textarea name="note" rows="2" maxlength="2000" placeholder="PDF 文件名 / 获取方式 / 版权备注">${esc(s?.note || '')}</textarea></label>
      </form>
    </div>
    <div class="submit-acts">
      <button class="primary" type="submit" form="submit-form">${icon(s ? 'check' : 'up')}${s ? '保存修改' : '提交到精读队列'}</button>
      <span class="small muted">${s ? '修改立即生效，无需审批' : '提交后可在「阅读台 → 我的投稿」查看进度'}</span>
    </div>
  </div>`;
  document.body.appendChild(sheet);
  (sheet.querySelector('input[name="doi"]') || sheet.querySelector('textarea[name="dois"]'))?.focus();
}

const normalizeDoiLoose = (raw) => String(raw || '').trim().toLowerCase()
  .replace(/^https?:\/\/(dx\.)?doi\.org\//, '').replace(/^doi:\s*/, '');

async function resolveDoiMeta(doi) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { accept: 'application/json' }, signal: controller.signal });
    if (!res.ok) return null;
    const m = (await res.json()).message || {};
    const authors = (m.author || []).map((a) => [a.family, a.given].filter(Boolean).join(' ')).slice(0, 6).join(', ');
    const year = m.issued?.['date-parts']?.[0]?.[0] || null;
    const venue = [m['container-title']?.[0], m.volume, m.issue ? `(${m.issue})` : '', m.page ? `: ${m.page}` : ''].filter(Boolean).join(' ');
    const title = String(m.title?.[0] || '').replace(/\s+/g, ' ').trim();
    if (!title) return null;
    return { title: title.slice(0, 300), title_en: title.slice(0, 300), authors: authors.slice(0, 300), year, venue: venue.slice(0, 300) };
  } catch { return null; } finally { clearTimeout(timer); }
}

function renderBatchPreview() {
  const host = $('#doi-preview');
  if (!host) return;
  const label = { ok: '可提交', inlib: '已入库', dup: '已投稿', fail: '解析失败', loading: '解析中…' };
  host.innerHTML = batchState.map((r) => `<div class="doi-row doi-${r.status}">
    <span class="doi-state">${label[r.status] || r.status}</span>
    <div class="doi-main"><b>${esc(r.meta?.title || r.doi)}</b>
      <small>${esc([r.meta?.authors, r.meta?.year, r.meta?.venue].filter(Boolean).join(' · ') || r.doi)}</small></div>
  </div>`).join('');
}

async function resolveDoisFromForm(form) {
  const raw = form?.querySelector('[name="dois"]')?.value || '';
  const seen = new Set();
  const dois = raw.split(/\n+/).map(normalizeDoiLoose).filter((d) => d && !seen.has(d) && seen.add(d)).slice(0, 10);
  if (!dois.length) { toast('请先粘贴至少一个 DOI', true); return; }
  batchState = dois.map((doi) => ({ doi, status: 'loading', meta: null }));
  renderBatchPreview();
  const subs = await api('GET', '/submissions').catch(() => []);
  for (const row of batchState) {
    const lib = await api('GET', `/papers?q=${encodeURIComponent(row.doi)}`).catch(() => []);
    if (lib.length) { row.status = 'inlib'; row.meta = { title: lib[0].title, authors: lib[0].authors, year: lib[0].year, venue: lib[0].venue }; renderBatchPreview(); continue; }
    const dup = subs.find((x) => normalizeDoiLoose(x.doi) === row.doi && !['withdrawn', 'returned'].includes(x.status));
    if (dup) { row.status = 'dup'; row.meta = { title: dup.title }; renderBatchPreview(); continue; }
    const meta = await resolveDoiMeta(row.doi);
    row.status = meta ? 'ok' : 'fail';
    row.meta = meta;
    renderBatchPreview();
  }
  const ok = batchState.filter((r) => r.status === 'ok').length;
  const hint = $('#doi-hint');
  if (hint) hint.textContent = `解析完成：${ok} 篇可提交；已入库/已投稿的会自动跳过，解析失败的请改用单篇提交。`;
}
function openImportSheet(prefill = null) {
  modalReturnFocus = document.activeElement;
  $('.copy-sheet')?.remove();
  const s = prefill || {};
  const sheet = document.createElement('div');
  sheet.className = 'copy-sheet';
  sheet.innerHTML = `<div class="copy-sheet-card submit-card" role="dialog" aria-modal="true" aria-label="上传精读成品">
    <div class="copy-sheet-head"><b>${icon('up')}${s.paper_id ? '补齐 / 更新正文' : '上传精读成品'}</b><button data-action="close-copy" class="ghost-btn">${icon('close')}关闭</button></div>
    <div class="submit-scroll">
      <p class="small muted">${s.paper_id ? '为已有文献补齐中英对照，或替换中文精读。' : '上传 Qoder 产出的「中文精读」与可选「中英对照」两个 HTML。'}系统会清洗脚本/事件后入库；默认进入你的私人文献库，可勾选同步到公共库（组内共享）。</p>
      <form id="import-form" class="form-grid submit-form" data-form="paper-import" ${s.id ? `data-sub="${esc(s.id)}"` : ''} ${s.paper_id ? `data-paper="${esc(s.paper_id)}"` : ''}>
        <label class="field-block full"><span>标题 *</span><input name="title" required maxlength="300" value="${esc(s.title || '')}" placeholder="论文标题"></label>
        <label class="field-block"><span>DOI</span><input name="doi" value="${esc(s.doi || '')}" placeholder="10.xxxx/xxxxx"></label>
        <label class="field-block"><span>分类 *</span><select name="category" required>${CATEGORIES.map((c) => `<option value="${esc(c)}" ${s.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label class="field-block"><span>作者</span><input name="authors" value="${esc(s.authors || '')}" placeholder="如 Roberts et al."></label>
        <label class="field-block"><span>年份</span><input name="year" type="number" min="1900" max="2100" value="${s.year || ''}" placeholder="2025"></label>
        <label class="field-block full"><span>期刊 / 会议</span><input name="venue" value="${esc(s.venue || '')}" placeholder="如 Ecography 40: 913–929"></label>
        <label class="field-block full"><span>中文精读 HTML${s.paper_id ? '（已有可只补对照）' : ' *'}</span><input name="explain" type="file" accept=".html,.htm,text/html" ${s.paper_id ? '' : 'required'}></label>
        <label class="field-block full"><span>中英对照 HTML${s.paper_id ? ' *' : '（可选）'}</span><input name="bilingual" type="file" accept=".html,.htm,text/html"></label>
        <label class="field-block full"><span>覆盖范围</span><input name="coverage" value="${esc(s.coverage || '')}" placeholder="如：正文 17 页 + Box 1–4；附录未获取"></label>
        <label class="small full check-line"><input type="checkbox" name="sharePublic"> 同步放入公共文献库（组内共享；不勾选则只在我的文献库）</label>
      </form>
    </div>
    <div class="submit-acts">
      <button class="primary" type="submit" form="import-form">${icon('up')}上传并入库</button>
      <span class="small muted">单份 HTML ≤ 2.2MB；可直接打开</span>
    </div>
  </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('input[name="title"]')?.focus();
}

function openSubmitNotice({ title, body, primary = '' }) {
  $('.copy-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.className = 'copy-sheet';
  sheet.innerHTML = `<div class="copy-sheet-card submit-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="copy-sheet-head"><b>${icon('check')}${esc(title)}</b><button data-action="close-copy" class="ghost-btn">${icon('close')}关闭</button></div>
    <p>${body}</p>
    <div class="submit-acts">${primary ? `<a class="btn primary" data-action="close-copy" href="${primary.href}">${primary.label}</a>` : ''}<button class="ghost-btn" data-action="close-copy">继续浏览</button></div>
  </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('.submit-acts .btn, .submit-acts button')?.focus();
}

function submissionTaskText(s) {
  const lines = [
    '【文献精读任务单】',
    `标题：${s.title}`,
    s.title_en ? `英文标题：${s.title_en}` : '',
    `作者：${s.authors || '待补'}${s.year ? `（${s.year}）` : ''}`,
    s.venue ? `期刊/会议：${s.venue}` : '',
    s.doi ? `DOI：${s.doi}` : '',
    s.link ? `原文链接：${s.link}` : '',
    `分类：${s.category}`,
    `投稿人：${s.owner_name || '组员'}`,
    s.reason ? `精读诉求：${s.reason}` : '',
    s.note ? `补充说明：${s.note}` : '',
    '任务：按课题组既有体例产出「中文精读」与「中英对照」两份 HTML（沿用站内样式与锚点）。',
    '交付：完成后把两个 HTML 文件回传（当前由管理员导入；成员自助上传即将开放），无需逐篇审批。',
  ];
  return lines.filter(Boolean).join('\n');
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function downloadContent(paper, kind) {
  const response = await fetch(`${API_BASE}/papers/${paper.id}/content?kind=${kind}`, { credentials: 'same-origin' });
  if (!response.ok) throw new ApiError(response.status, 'content_not_found');
  const blob = await response.blob();
  downloadBlob(blob, `${paper.slug || 'paper'}__${kind}.html`);
  toast(`已下载${KIND_LABEL[kind] || kind} HTML（${Math.round(blob.size / 1024)} KB）`);
}

// ---------- 文献详情（阅读优先） ----------

function noteItemHtml(n) {
  const isHighlight = n.body === '高亮' && n.anchor;
  if (editingNote === n.id) {
    return `<form class="note-item editing" data-form="note-edit" data-id="${esc(n.id)}" data-version="${n.version}">
      ${n.anchor ? `<div class="note-anchor static">${icon('quote')}<span>${esc(n.anchor)}</span></div>` : ''}
      <textarea name="body" required>${esc(n.body)}</textarea>
      <div class="note-form-row">
        <select name="visibility">
          <option value="private" ${n.visibility === 'private' ? 'selected' : ''}>私有</option>
          <option value="group" ${n.visibility === 'group' ? 'selected' : ''}>组内可见</option>
        </select>
        <button class="primary" type="submit">${icon('check')}保存</button>
        <button type="button" data-action="cancel-edit">取消</button>
      </div>
    </form>`;
  }
  return `<div class="note-item${isHighlight ? ' highlight' : ''}" data-note="${esc(n.id)}">
    <div class="note-head">
      <span>${avatar(n.owner_name, n.visibility === 'private' ? '#B4690E' : '#0E7490')}${esc(n.owner_name)}${n.mine ? '<i class="me-tag">我</i>' : ''}<small>${esc(fmtDay(n.updated_at))}</small></span>
      <span class="badge ${n.visibility === 'private' ? 'private' : ''}">${n.visibility === 'private' ? icon('lock') + '私有' : icon('users') + '组内'}</span>
      ${n.anchor ? '' : '<span class="badge" title="没有选区引文，不计入工具栏「标注」计数">未锚定</span>'}
    </div>
    ${n.anchor ? `<button class="note-anchor" data-action="locate-note" data-id="${esc(n.id)}" title="在正文中定位这段原文">${icon('quote')}<span>${esc(n.anchor)}</span><em>${icon('target')}定位原文</em></button>` : ''}
    ${isHighlight ? '' : `<div class="note-body">${esc(n.body)}</div>`}
    ${n.mine ? `<div class="note-actions">
      ${isHighlight ? `<button data-action="edit-note" data-id="${esc(n.id)}">${icon('pen')}写想法</button>` : `<button data-action="edit-note" data-id="${esc(n.id)}">${icon('pen')}编辑</button>`}
      <button class="danger" data-action="delete-note" data-id="${esc(n.id)}">${icon('trash')}删除</button>
    </div>` : ''}
  </div>`;
}

function noteFormHtml(paperId, formId = 'note-form') {
  if (!me) return `<p class="small muted">${icon('lock')}登录后可写笔记与锚定标注。</p>`;
  const anchorChip = noteAnchor
    ? `<div class="anchor-chip">${icon('quote')}<span>${esc(noteAnchor.slice(0, 160))}${noteAnchor.length > 160 ? '…' : ''}</span>
       <button type="button" class="ghost-btn" data-action="clear-anchor" title="取消引文">${icon('close')}</button></div>`
    : '';
  return `<form data-form="note" data-paper="${esc(paperId)}" class="note-form" id="${formId}">
    ${anchorChip}
    <textarea name="body" placeholder="${noteAnchor ? '写下对这段原文的想法…' : '写一条阅读笔记…（也可在正文中选中句子后点「摘记」）'}" required></textarea>
    <div class="note-form-row">
      <select name="visibility">
        <option value="private">私有（仅自己）</option>
        <option value="group">组内可见</option>
      </select>
      <button class="primary" type="submit">${icon('plus')}保存笔记</button>
    </div>
  </form>`;
}

async function viewPaper(id, routeKind = '', query = new URLSearchParams()) {
  const paper = await api('GET', `/papers/${id}`);
  const kinds = paper.kinds || [];
  detailPaperId = id;
  currentPaper = paper;
  if (routeKind && kinds.includes(routeKind)) detailKind = routeKind;
  if (!kinds.includes(detailKind)) detailKind = kinds[0] || '';
  const [notes, shares] = await Promise.all([
    api('GET', `/notes?paper_id=${id}`),
    api('GET', `/shares?paper_id=${id}`),
  ]);
  currentNotes = notes;
  const published = shares.filter((s) => s.status === 'published');
  const commentLists = await Promise.all(published.map((s) =>
    api('GET', `/comments?share_id=${s.id}`).catch(() => [])));

  const meta = catMeta(paper.category);
  const metaRows = [
    ['作者', esc(paper.authors)],
    ['发表', esc(`${paper.venue || ''} ${paper.year || ''}`.trim())],
    ['DOI', paper.doi ? `<a href="https://doi.org/${esc(paper.doi)}" target="_blank" rel="noopener">${esc(paper.doi)}</a>` : ''],
    ['期刊影响力', esc(paper.metrics)],
    ['分类', esc(paper.category)],
    ['标签', esc([paper.tags, paper.topics].filter(Boolean).join(' · '))],
    ['英文标题', esc(paper.title_en)],
    ['上传者', paper.owner_id ? esc([paper.owner_name || '组员', paper.created_at ? fmtDay(paper.created_at) : ''].filter(Boolean).join(' · ')) : ''],
  ].filter(([, v]) => v).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');

  const kindButtons = kinds.map((k) =>
    `<button class="${detailKind === k ? 'primary' : ''}" aria-pressed="${detailKind === k}" data-action="kind" data-kind="${esc(k)}">${icon('book')}${esc(KIND_LABEL[k] || k)}</button>`).join('');

  const prefs = Reader.prefs;
  const canvas = kinds.length
    ? `<div class="content-wrap read-canvas" data-theme="${esc(prefs.theme)}">
         <div class="content-status"><span class="spinner"></span>正文加载中…</div>
         <iframe class="content-frame" title="精读正文" sandbox="allow-same-origin"
           src="${API_BASE}/papers/${esc(id)}/content?kind=${esc(detailKind)}"></iframe>
       </div>`
    : `<div class="empty">${icon('book')}<p>精读正文尚未上传。</p></div>`;

  const collectButtons = me ? `<div class="collect-row-btns">${Object.entries(STATUS_LABEL).map(([v, l]) =>
    `<button class="${paper.my_status === v ? 'primary' : ''}" data-action="collect" data-paper="${esc(id)}" data-status="${v}" style="--st:${STATUS_COLOR[v]}">${paper.my_status === v ? icon('check') : ''}${l}</button>`).join('')}
    ${paper.my_status ? `<button class="ghost-btn" data-action="collect" data-paper="${esc(id)}" data-status="removed">${icon('trash')}移出</button>` : ''}</div>` : '';

  const notesHtml = notes.map(noteItemHtml).join('');
  const noteForm = noteFormHtml(id);

  const sharesHtml = shares.map((s) => {
    const idx = published.indexOf(s);
    const comments = idx >= 0 ? commentLists[idx] : [];
    return `<div class="note-item share-item">
      <div class="note-head">
        <span>${avatar(s.shared_by_name, meta.color)}${esc(s.shared_by_name)}${s.mine ? '<i class="me-tag">我</i>' : ''}<small>${esc(fmtDay(s.created_at))}</small></span>
        <span class="badge ${s.status === 'pending' ? 'pending' : s.status === 'published' ? 'published' : ''}">${s.status === 'published' ? icon('check') + '已发布' : s.status === 'pending' ? icon('clock') + '待审核' : '已撤回'}</span>
      </div>
      ${s.reason ? `<div class="feed-reason">${esc(s.reason)}</div>` : ''}
      ${me && (me.role === 'admin' || s.mine) && s.status !== 'revoked' ? `<div class="note-actions">
        ${me.role === 'admin' && s.status === 'pending' ? `<button class="primary" data-action="publish-share" data-id="${esc(s.id)}">${icon('check')}发布到组内</button>` : ''}
        <button class="danger" data-action="revoke-share" data-id="${esc(s.id)}">${icon('reset')}撤回</button>
      </div>` : ''}
      ${s.status === 'published' ? `
        <div class="thread">${comments.map((c) => `<div class="comment-item">
          <div class="comment-head"><span>${avatar(c.author_name, '#5B4BC4')}${esc(c.author_name)}${c.mine ? '<i class="me-tag">我</i>' : ''}</span><span class="muted small">${esc(fmtTime(c.created_at))}</span></div>
          <div class="comment-body">${esc(c.body)}</div>
        </div>`).join('') || '<p class="small muted">还没有讨论。</p>'}</div>
        ${me ? `<form data-form="comment" data-share="${esc(s.id)}" class="inline-reply">
          <textarea name="body" placeholder="参与讨论…" required></textarea>
          <button class="primary" type="submit">${icon('comment')}回复</button>
        </form>` : ''}` : ''}
    </div>`;
  }).join('');

  const myShare = shares.find((s) => s.mine && s.status !== 'revoked');
  const shareForm = !me ? '' : myShare?.status === 'published'
    ? `<p class="small muted share-existing">${icon('check')}你已推荐过这篇文献。如需修改推荐理由，请先撤回上方的推荐，再重新提交。</p>`
    : myShare?.status === 'pending'
      ? `<p class="small muted share-existing">${icon('clock')}你的推荐正在等待发布。</p>`
      : `<form data-form="share" data-paper="${esc(id)}" class="share-form">
    <textarea name="reason" placeholder="推荐理由：为什么值得全组读？（必填，一两句即可）" required></textarea>
    <div class="note-form-row">
      <button class="primary" type="submit">${icon('users')}推荐给组员</button>
      <span class="small muted">推荐立即对全组可见，可随时撤回。</span>
    </div>
  </form>`;

  const cite = citationText(paper, citeStyle);
  const focusOn = document.body.classList.contains('focus-read');
  const anchoredCount = notes.filter((n) => n.anchor).length;

  return `<div class="paper-head">
      <div class="paper-title-row">
        <a class="crumb-back" href="${paperOrigin}" aria-label="返回上一处：${paperOrigin === '#/home' ? '组内动态' : paperOrigin === '#/mine' ? '阅读台' : paperOrigin === '#/admin' ? '管理台' : '文献库（保留筛选与滚动位置）'}" title="返回上一处：${paperOrigin === '#/home' ? '组内动态' : paperOrigin === '#/mine' ? '阅读台' : paperOrigin === '#/admin' ? '管理台' : '文献库（保留筛选与滚动位置）'}">${icon('left')}</a>
        <h1>${esc(paper.title)}</h1>
        <div class="paper-quick">
          <button class="ghost-btn" data-action="toggle-info" aria-expanded="false" aria-controls="info-pop">${icon('info')}<span>文献信息</span></button>
          <div class="more-wrap">
            <button class="ghost-btn" data-action="toggle-more" aria-expanded="false" aria-controls="more-menu" title="下载与分享">${icon('more')}</button>
            <div class="more-menu pop" id="more-menu" hidden>
              <button data-action="copy-link">${icon('link')}复制深链</button>
              ${kinds.length ? `<button data-action="download-html">${icon('download')}下载精读 HTML</button>` : ''}
              <button data-action="goto-cite">${icon('quote')}引用与导出</button>
              ${me?.role === 'admin' ? `<button data-action="toggle-hidden">${paper.hidden ? icon('eye') + '恢复到公共库' : icon('lock') + '从公共库下架'}</button>` : ''}
              ${paper.doi ? `<button data-action="copy-doi">${icon('link')}复制 DOI</button>` : ''}
            </div>
          </div>
        </div>
      </div>
      <p class="paper-byline">
        <span class="byline-text">${esc(paper.authors || '')}${paper.venue ? ' · ' + esc(paper.venue) : ''}${paper.year ? ' · ' + esc(paper.year) : ''}</span>
        ${paper.doi ? `<a href="https://doi.org/${esc(paper.doi)}" target="_blank" rel="noopener" title="DOI: ${esc(paper.doi)}">查看原文${icon('link')}</a>` : `<a class="badge" href="https://www.bing.com/search?q=${encodeURIComponent((paper.title || '') + ' ' + (paper.authors || ''))}" target="_blank" rel="noopener" title="未记录 DOI；按题名检索原文">查看原文（检索）${icon('link')}</a><span class="badge" title="原文来源：${esc(paper.venue || '未注明')}">原文：${esc((paper.venue || '来源未注明').slice(0, 16))}</span>`}
        <span class="badge cat" style="--cat:${meta.color};--cat-soft:${meta.soft}">${esc(paper.category)}</span>
        ${paper.coverage ? `<span class="badge" title="材料范围：${esc(paper.coverage)}">${esc(shortCoverage(paper.coverage))}</span>` : ''}
        ${paper.visibility === 'group' ? `<span class="badge group-only">${icon('lock')}组内</span>` : ''}
      </p>
      <div class="info-pop pop" id="info-pop" hidden>
        <table class="meta-table">${metaRows}
          ${paper.coverage ? `<tr><td>覆盖范围</td><td>${esc(paper.coverage)}</td></tr>` : ''}
          <tr id="info-scope-row" hidden><td>材料范围</td><td id="info-scope"></td></tr>
        </table>
        <p class="small muted">期刊影响力按来源标注：JIF 附年度与发布批次，SJR / h-index 标注 Scimago 年度，OpenAlex 指标明确为替代指标。</p>
      </div>
    </div>
    <div class="read-bar" id="read-bar">
      <div class="read-row main">
        <div class="kind-toggle">${kindButtons || '<span class="small muted">暂无正文</span>'}</div>
        <button class="tool-btn bar-btn" data-action="toggle-find" id="find-btn" aria-pressed="false" aria-controls="find-row" title="在正文中查找（/）">${icon('search')}<span class="tb-label">查找</span></button>
        <button class="tool-btn bar-btn" data-action="toggle-settings" id="settings-btn" aria-expanded="false" aria-controls="settings-pop" title="阅读设置：主题 / 字号 / 版心 / 行距"><b class="aa">Aa</b><span class="tb-label">设置</span></button>
        <button class="tool-btn bar-btn chapter-btn" data-action="toggle-chapters" id="chapter-btn" aria-expanded="false" aria-controls="chapter-pop" title="章节目录与当前章节">${icon('layers')}<span id="chapter-label">章节</span>${icon('down')}</button>
        <button class="anno-count" id="anno-count" data-action="open-notes" title="本页已锚定的标注数（摘记与高亮）；点开查看与定位">${icon('target')}<b>${anchoredCount}</b><span class="tb-label">处标注</span></button>
        <span class="read-pct" id="read-pct">0%</span>
        <button data-action="focus-read" class="focus-btn" aria-pressed="${focusOn}" title="专注阅读（F）">${icon('focus')}<span class="tb-label">${focusOn ? '退出' : '专注'}</span></button>
      </div>
      <div class="read-find-row" id="find-row" hidden>
        <div class="tool-group find-group">
          ${icon('search')}
          <input type="search" id="read-find" placeholder="在正文中查找…" value="${esc(readFind)}" aria-label="在正文中查找">
          <span class="find-count" id="find-count"></span>
          <button class="tool-btn" data-action="find-prev" title="上一处（Shift+Enter）">${icon('up')}</button>
          <button class="tool-btn" data-action="find-next" title="下一处（Enter）">${icon('down')}</button>
          <button class="tool-btn" data-action="find-clear" title="清除查找（Esc）">${icon('close')}</button>
        </div>
      </div>
      <div class="settings-pop pop" id="settings-pop" hidden>
        <div class="set-row"><span class="set-label">主题</span>
          <div class="seg" role="group" aria-label="阅读主题">
            ${Object.entries(Reader.THEMES).map(([v, l]) => `<button data-action="theme-set" data-theme="${v}" class="${prefs.theme === v ? 'active' : ''}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="set-row"><span class="set-label">字号</span>
          <div class="tool-group zoom-group">
            <button class="tool-btn" data-action="zoom-out" title="缩小字号">A−</button>
            <span class="zoom-val" id="zoom-val">100%</span>
            <button class="tool-btn" data-action="zoom-in" title="放大字号">A+</button>
          </div>
        </div>
        <div class="set-row"><span class="set-label">版心</span>
          <select data-change="width" id="width-select">
            ${Object.entries(Reader.WIDTHS).map(([v, l]) => `<option value="${v}" ${prefs.width === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="set-row"><span class="set-label">行距</span>
          <select data-change="leading" id="leading-select">
            ${Object.entries(Reader.LEADINGS).map(([v, l]) => `<option value="${v}" ${prefs.leading === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <p class="small muted set-note">阅读偏好与续读位置仅保存在此设备${me ? '，续读位置按账号区分' : ''}。</p>
        <div class="set-row acts">
          <button class="ghost-btn" data-action="to-top">${icon('up')}回到顶部</button>
          <button class="ghost-btn" data-action="prefs-reset">${icon('reset')}恢复默认</button>
        </div>
      </div>
      <div class="chapter-pop pop" id="chapter-pop" hidden>
        <div class="chapter-list" id="chapter-list" role="list"></div>
      </div>
      <div class="read-progress" data-action="seek" role="slider" aria-label="阅读进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><i id="read-progress-fill"></i></div>
    </div>
    ${canvas}
    ${(kinds.includes('explain') && !kinds.includes('bilingual')) ? `<div class="banner missing-bi-banner">${icon('layers')}本条目只有中文精读，还没有中英对照版本。${me && (me.role === 'admin' || paper.owner_id === me.id) ? `<button class="ghost-btn" data-action="fill-bilingual" data-paper="${esc(id)}">${icon('up')}补齐中英对照</button>` : ''}</div>` : ''}
    <div class="paper-below">
      <div class="paper-thread">
        <section class="discussion">
          <h2>${icon('comment')}推荐与讨论</h2>
          ${!me && shares.length ? '<p class="small muted">以下推荐与讨论由演示账号产生，仅作样例；登录后可参与真实讨论。</p>' : ''}
          ${sharesHtml || '<p class="small muted">还没有推荐。</p>'}
          ${shareForm}
        </section>
        ${me ? `
        <div class="card notes-card" id="paper-notes-card">
          <h3>${icon('note')}阅读笔记 <small class="muted" id="paper-notes-count">${notes.length} 条 · ${anchoredCount} 处锚定</small></h3>
          <p class="small muted tip">${icon('pen')}在正文中选中句子，会弹出「摘记 / 高亮」；高亮与摘记都会锚定原文。</p>
          <div id="paper-notes-list">${notesHtml || '<p class="small muted">还没有笔记。</p>'}</div>
          ${noteForm}
        </div>` : `
        <div class="card">
          <h3>${icon('eye')}阅读导引</h3>
          <ul class="guide-list">
            <li>「Aa 设置」调主题（白纸 / 护眼 / 夜间）、字号、版心与行距；「章节」直达任意小节。</li>
            <li>「查找」在整篇正文中高亮匹配，Enter 下一处、Shift+Enter 上一处、Esc 清除。</li>
            <li>「专注」让正文铺满整屏（快捷键 F），按 Esc 退出。</li>
            <li>登录后选中句子即可摘记 / 高亮；点正文高亮或工具栏「标注」就近查看笔记。</li>
          </ul>
        </div>
        <div class="card cta-card">
          <h3>${icon('users')}参与协作</h3>
          <p class="small muted">登录后可收藏、选中正文摘记与高亮、写私有或组内笔记、推荐给组员并参与讨论。</p>
          <div class="demo-row">
            ${DEMO_ACCOUNTS.map((d) => `<button data-action="demo-login" data-user="${esc(d.username)}">${icon('spark')}${esc(d.label)}一键进入</button>`).join('')}
          </div>
          <p class="small" style="margin-top:10px"><a href="#/login">使用组内账号登录</a> · <a href="#/about">关于与使用说明</a></p>
        </div>`}
      </div>
      <aside class="paper-side">
        ${me?.is_demo ? '<div class="banner">演示账号：改动可在管理台一键重置。</div>' : ''}
        ${me ? `
        <div class="side-section card">
          <h3>${icon('book')}我的收藏</h3>${collectButtons}
        </div>` : ''}
        <div class="side-section card cite-card" id="cite-card">
          <h3>${icon('quote')}引用与导出</h3>
          <div class="cite-tabs" role="group" aria-label="引用格式">
            <button data-action="cite-style" data-style="gbt" class="${citeStyle === 'gbt' ? 'active' : ''}">GB/T 7714</button>
            <button data-action="cite-style" data-style="bibtex" class="${citeStyle === 'bibtex' ? 'active' : ''}">BibTeX</button>
          </div>
          <pre class="cite-text" id="cite-text">${esc(cite)}</pre>
          <div class="cite-actions">
            <button class="primary" data-action="copy-cite">${icon('quote')}复制引用</button>
            <button data-action="download-bib">${icon('download')}下载 .bib</button>
            ${kinds.length ? `<button data-action="download-html">${icon('download')}下载精读 HTML</button>` : ''}
            <button data-action="copy-link">${icon('link')}复制深链</button>
            ${paper.doi ? `<button data-action="copy-doi">${icon('link')}复制 DOI</button>` : ''}
          </div>
          <p class="small muted">引用由本站元数据自动生成；投稿前请核对完整作者列表与卷期页码。</p>
        </div>
        <div class="side-section card shortcuts-card">
          <h3>${icon('spark')}快捷键</h3>
          <ul class="keys">
            <li><kbd>F</kbd>专注阅读 / 退出</li>
            <li><kbd>/</kbd>聚焦正文查找</li>
            <li><kbd>N</kbd>新建笔记</li>
            <li><kbd>Esc</kbd>退出专注 / 清除查找</li>
            <li><kbd>Enter</kbd>查找下一处</li>
          </ul>
        </div>
      </aside>
    </div>`;
}

async function viewAdmin() {
  const [users, pending, subs] = await Promise.all([api('GET', '/admin/users'), api('GET', '/admin/pending'), api('GET', '/submissions')]);
  adminSubs = subs;
  const rows = users.map((u) => `<tr>
    <td><div class="admin-who">${avatar(u.display_name, u.role === 'admin' ? '#B4690E' : '#185FA5')}<span>${esc(u.display_name)}<small>${esc(u.username)}</small></span></div></td>
    <td>${u.role === 'admin' ? '管理员' : '组员'}${u.is_demo ? ' · 演示' : ''}</td>
    <td>${u.disabled_at ? '<span class="badge pending">已禁用</span>' : u.must_change_password ? '<span class="badge pending">待改密</span>' : '<span class="badge published">正常</span>'}</td>
    <td class="admin-ops">
      <button data-action="toggle-disable" data-id="${esc(u.id)}" data-disabled="${u.disabled_at ? '0' : '1'}">${u.disabled_at ? '启用' : '禁用'}</button>
      <button data-action="reset-password" data-id="${esc(u.id)}">重置密码</button>
    </td>
  </tr>`).join('');
  const pendingHtml = pending.map((s) => `<div class="note-item">
    <div class="note-head"><span>${esc(s.paper?.title || '未知文献')}<small>${esc(s.shared_by_name)} 推荐 · ${esc(fmtDay(s.created_at))}</small></span>
    <span class="badge pending">${s.source === 'auto' ? '自动推送' : '组员推荐'}</span></div>
    ${s.reason ? `<div class="feed-reason">${esc(s.reason)}</div>` : ''}
    <div class="note-actions">
      <button class="primary" data-action="publish-share" data-id="${esc(s.id)}">${icon('check')}发布到组内</button>
      <button class="danger" data-action="revoke-share" data-id="${esc(s.id)}">${icon('reset')}退回</button>
    </div>
  </div>`).join('');
  const queueHtml = subs.map((s) => {
    const st = SUB_STATUS[s.status] || SUB_STATUS.pending;
    return `<div class="note-item sub-queue" data-sub="${esc(s.id)}" style="--st:${st.color}">
      <div class="note-head"><span>${esc(s.title)}<small>${esc(s.owner_name)} 投稿 · ${esc(s.category)} · ${esc(fmtDay(s.created_at))}</small></span>
        <span class="sub-state">${st.label}</span></div>
      ${s.reason ? `<div class="feed-reason">${esc(s.reason)}</div>` : ''}
      <div class="small muted sub-src">${[s.authors && esc(s.authors), s.year && String(s.year), s.venue && esc(s.venue), s.doi && `DOI ${esc(s.doi)}`].filter(Boolean).join(' · ')}${s.link ? ` · <a href="${esc(s.link)}" target="_blank" rel="noopener">原文链接</a>` : ''}${s.note ? ` · ${esc(s.note)}` : ''}${s.paper_id ? ` · <a href="#/paper/${esc(s.paper_id)}/explain">${icon('book')}已关联文献</a>` : ''}</div>
      <div class="sub-ops">
        <label class="field"><span>状态</span><select data-sub-status="${esc(s.id)}">
          ${['pending', 'reading', 'ready', 'published', 'returned'].map((v) => `<option value="${v}" ${s.status === v ? 'selected' : ''}>${SUB_STATUS[v].label}</option>`).join('')}
        </select></label>
        <input class="sub-admin-note" data-sub-note="${esc(s.id)}" maxlength="2000" placeholder="备注：交给 AI 的时间 / 退回原因" value="${esc(s.admin_note || '')}">
        <input class="sub-paper-link" data-sub-paper="${esc(s.id)}" placeholder="已上架文献深链或 ID（选「已上架」时必填）" value="${s.paper_id ? `#/paper/${esc(s.paper_id)}/explain` : ''}">
        <button class="ghost-btn" data-action="sub-save" data-id="${esc(s.id)}">${icon('check')}保存</button>
        <button class="ghost-btn" data-action="sub-copy" data-id="${esc(s.id)}">${icon('quote')}复制 AI 任务单</button>
      </div>
    </div>`;
  }).join('');
  return `<div class="page-head"><h1>${icon('users')}管理台</h1>
      <p class="muted">管理成员账号、处理组员投稿精读队列与遗留推荐、演示数据复位。</p></div>
    <div class="banner">安全提示：真实成员目前仍可使用弱口令登录（测试窗口至 2027-11-30 23:59）；正式使用前请在「成员管理」逐项重置为 10 位以上密码。</div>
    <div class="admin-stats">
      <div class="stat-card" style="--st:#0E7490">${icon('up')}<b>${subs.filter((s) => s.status === 'pending').length}</b><span>待精读投稿</span></div>
      <div class="stat-card" style="--st:#B4690E">${icon('clock')}<b>${pending.length}</b><span>待审核推荐</span></div>
      <div class="stat-card" style="--st:#185FA5">${icon('users')}<b>${users.length}</b><span>成员账号</span></div>
      <div class="stat-card" style="--st:#1B7F4B">${icon('check')}<b>${users.filter((u) => !u.disabled_at).length}</b><span>启用中</span></div>
      <div class="stat-card" style="--st:#9C36B5">${icon('spark')}<b>${users.filter((u) => u.is_demo).length}</b><span>演示身份</span></div>
    </div>
    <h2>${icon('up')}精读队列（组员投稿）</h2>
    <div class="card queue-card">
      <p class="small muted">组员把自己的文献提交到这里。点「复制 AI 任务单」把结构化需求交给 AI；产出精读与中英对照 HTML 后回传上架。流程：待精读 → 精读中 → 精读完成 → 已上架（必须填上架后的文献深链），组员可在「我的投稿」直接打开精读。</p>
      ${queueHtml || '<div class="empty">还没有组员投稿。组员可在文献库右上角「投稿精读」提交。</div>'}
    </div>
    <h2>${icon('clock')}历史待审推荐</h2><p class="small muted">推荐已改为免审核、提交即发布；这里只保留旧数据，可人工发布或退回。</p>${pendingHtml || '<div class="empty">没有遗留的待审推荐。</div>'}
    <h2>${icon('users')}成员管理</h2>
    <div class="card table-card"><table class="admin">
      <thead><tr><th>成员</th><th>角色</th><th>状态</th><th>操作</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <h2>${icon('plus')}添加成员</h2>
    <form class="card form-grid" data-form="create-user">
      <label class="field-block"><span>用户名</span><input name="username" placeholder="小写字母/数字，如 zhangsan" required></label>
      <label class="field-block"><span>显示名</span><input name="display_name" placeholder="如：张三"></label>
      <label class="field-block"><span>初始密码</span><span class="pw-row"><input name="password" type="password" placeholder="至少 10 位，私下发给本人" required><button type="button" class="ghost-btn tiny" data-action="gen-password">生成</button></span></label>
      <label class="field-block"><span>角色</span><select name="role"><option value="member">组员</option><option value="admin">管理员</option></select></label>
      <label class="small full check-line"><input type="checkbox" name="is_demo"> 演示账号（免强制改密，仅可见演示文献）</label>
      <div class="full"><button class="primary" type="submit">${icon('plus')}创建账号</button></div>
    </form>
    <h2>${icon('reset')}演示数据</h2>
    <div class="card"><p class="small muted">清空全部演示账号的收藏、笔记、讨论与推荐，用于比赛演示前复位。</p>
      <button class="danger" data-action="demo-reset">${icon('reset')}一键重置演示数据</button></div>`;
}


function viewAbout() {
  return `<div class="page-head"><h1>${icon('eye')}关于与使用说明</h1>
    <p class="muted">课题组文献协作库的功能、权限与演示账号。</p></div>
    <div class="split">
      <section>
        <div class="card side-section">
          <h3>${icon('book')}这是什么</h3>
          <p>把每篇文献的「中文精读 + 中英对照」沉淀为组内共享资产。匿名访客可阅读公共演示文献；组内成员登录后可收藏、标注、写私有/组内笔记、推荐并讨论。推荐即时发布、可随时撤回；管理员只做成员管理、精读队列加工与异常下架。</p>
        </div>
        <div class="card side-section">
          <h3>${icon('spark')}阅读与标注</h3>
          <ul class="guide-list">
            <li><b>大窗口精读</b>：正文占据主视口，「专注阅读」（F）铺满整屏，Esc 退出。</li>
            <li><b>阅读偏好</b>：白纸 / 护眼 / 夜间三种主题，字号、正文宽度、行距即时生效并记忆。</li>
            <li><b>全文查找</b>：工具栏输入关键词，正文高亮全部匹配，Enter / Shift+Enter 上下跳转。</li>
            <li><b>锚定标注</b>：选中正文句子 → 「摘记」写入笔记并附引文，或「高亮」先标记；笔记可一键定位回原文。</li>
            <li><b>章节跳转与进度</b>：按目录章节跳转，进度条可点击定位，阅读位置自动记忆。</li>
            <li><b>引用与导出</b>：GB/T 7714 与 BibTeX 一键复制，下载 .bib、精读 HTML、深链与 DOI。</li>
          </ul>
        </div>
        <div class="card side-section">
          <h3>${icon('users')}怎么用（5 步）</h3>
          <ol class="guide-list">
            <li>在首页或文献库中搜索、按分类与标签筛选、排序，点开一篇文献；列表行内直接标注影响因子与分区。</li>
            <li>详情页直接阅读正文，切换「中文精读 / 中英对照」；地址栏即深链，可分享给同组。</li>
            <li>点击「演示身份一键进入」或用自己的组内账号登录。</li>
            <li>登录后：收藏并标记阅读状态、选中正文摘记或高亮、写私有/组内笔记、推荐给组员。</li>
            <li>在「动态」查看组内推荐并展开讨论；在「阅读台」看完成率、我的投稿与最近笔记；管理员在管理台处理精读队列与异常下架，不经审核推荐。</li>
          </ol>
        </div>
        <div class="card side-section">
          <h3>${icon('up')}投稿与 AI 精读</h3>
          <p>组员用自己的账号与自己的 Qoder：在「阅读台 → AI 自动上传密钥」生成密钥 → 让 Qoder 产出中文精读/中英对照 HTML → 用上传脚本或文献库「上传精读」交付。默认进<b>私人文献库</b>，在「阅读台 → 待查看」验收；读完后本人选择「推荐给组内 / 仅自己保留」。推荐即时发布、无需管理员审核，可随时撤回；管理员只查看、加工与异常下架。</p>
          <p class="small muted">管理员在管理台「添加成员」可开通组员账号：可一键生成初始密码并在创建后自动复制邀请信息（站点地址 + 用户名 + 初始密码），成员首次登录须改密。</p>
        </div>
        <div class="card side-section">
          <h3>${icon('comment')}反馈与联系</h3>
          <p>使用问题或内容纠错，请登录后在对应文献的讨论区留言，或直接联系课题组管理员。本站由 Qoder 构建，用于 2026 高校创造力大赛演示。</p>
        </div>
      </section>
      <aside>
        <div class="card side-section" id="demo-accounts">
          <h3>${icon('users')}演示账号</h3>
          <table class="meta-table">
            <tr><td>演示 A</td><td>demo-a / demo-password-2026</td></tr>
            <tr><td>演示 B</td><td>demo-b / demo-password-2026</td></tr>
          </table>
          <p class="small muted">演示账号为比赛公开体验凭据，其改动可由管理员一键重置。管理员账号由部署者私下保管，不在公开页展示。</p>
        </div>
        <div class="card side-section">
          <h3>${icon('lock')}隐私与权限</h3>
          <ul class="guide-list">
            <li>私有笔记仅作者本人可见，管理员也不可读取。</li>
            <li>演示账号与匿名访客仅可见公开演示文献，看不到组内私有内容。</li>
            <li>组内推荐即时对全组可见，作者或管理员可撤回。</li>
            <li>口令以 PBKDF2-HMAC-SHA256（60 万次迭代）派生保存，不记录明文。</li>
            <li>阅读偏好、阅读位置与正文页「我的问答」保存在本机浏览器。</li>
          </ul>
        </div>
        <div class="card side-section">
          <h3>${icon('chart')}内容口径</h3>
          <p class="small muted">期刊影响力一栏按来源标注：JIF 附年度与发布批次，SJR / h-index 标注 Scimago 年度，OpenAlex 指标明确标注为替代指标，不冒充影响因子。</p>
        </div>
      </aside>
    </div>`;
}

// ---------- 渲染与事件 ----------

function syncFocusMetrics() {
  const topbar = $('.topbar');
  if (topbar) document.body.style.setProperty('--topbar-h', `${topbar.offsetHeight}px`);
  const bar = $('#read-bar');
  if (bar) document.body.style.setProperty('--readbar-h', `${bar.offsetHeight}px`);
  const canvas = $('.read-canvas');
  if (canvas && !document.body.classList.contains('focus-read')) {
    const top = Math.round(canvas.getBoundingClientRect().top + window.scrollY);
    document.body.style.setProperty('--canvas-top', `${top}px`);
  }
}

function updateFindUI(state) {
  const node = $('#find-count');
  if (!node) return;
  if (!state || !state.count) {
    node.textContent = readFind ? '0 / 0' : '';
    node.classList.toggle('none', !!readFind && !state?.count);
    return;
  }
  node.textContent = `${state.index + 1} / ${state.count}`;
  node.classList.remove('none');
}

function updateProgressUI(pct) {
  const fill = $('#read-progress-fill');
  const label = $('#read-pct');
  const rail = $('.read-progress');
  const value = Math.round(pct * 100);
  if (fill) fill.style.width = `${value}%`;
  if (label) label.textContent = `${value}%`;
  if (rail) rail.setAttribute('aria-valuenow', String(value));
}

function fillSections(items) {
  chapterItems = items;
  const list = $('#chapter-list');
  if (list) {
    list.innerHTML = items.map((i) => `<button role="listitem" class="chapter-item l${i.level}${Reader.activeSection === i.id ? ' active' : ''}" data-action="goto-section" data-id="${esc(i.id)}">${esc(i.text)}</button>`).join('')
      || '<p class="small muted">正文暂无章节标题。</p>';
  }
  updateChapterLabel(Reader.activeSection || (items[0] && items[0].id) || '');
}

function updateChapterLabel(id) {
  const item = chapterItems.find((i) => i.id === id);
  const label = $('#chapter-label');
  if (label) label.textContent = item ? (item.text.length > 10 ? `${item.text.slice(0, 10)}…` : item.text) : '章节';
  $$('#chapter-list .chapter-item').forEach((b) => b.classList.toggle('active', b.dataset.id === id));
}

function flashNote(id) {
  const node = $(`[data-note="${CSS.escape(id)}"]`);
  if (!node) return false;
  node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  node.classList.remove('flash');
  void node.offsetWidth;
  node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 2000);
  return true;
}

function observeReveals() {
  const nodes = $$('.reveal');
  if (!('IntersectionObserver' in window)) { nodes.forEach((n) => n.classList.add('in')); return; }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('in'); revealObserver.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.04 });
  }
  nodes.forEach((n) => { if (!n.classList.contains('in')) revealObserver.observe(n); });
}

function applyThemeChrome() {
  const theme = Reader.prefs.theme;
  document.body.dataset.readTheme = theme;
  $$('#settings-pop [data-action="theme-set"]').forEach((b) => b.classList.toggle('active', b.dataset.theme === theme));
  const canvas = $('.read-canvas');
  if (canvas) canvas.dataset.theme = theme;
}

// ---------- 弹层 / 笔记侧栏 / 插图灯箱 ----------

const POPS = ['info-pop', 'more-menu', 'settings-pop', 'chapter-pop'];
const POP_TRIGGERS = [['toggle-info', 'info-pop'], ['toggle-more', 'more-menu'], ['toggle-settings', 'settings-pop'], ['toggle-chapters', 'chapter-pop']];

function syncPopTriggers() {
  POP_TRIGGERS.forEach(([act, id]) => {
    const btn = document.querySelector(`[data-action="${act}"]`);
    const el = document.getElementById(id);
    if (btn && el) btn.setAttribute('aria-expanded', String(!el.hidden));
  });
}

function closePops(except = '') {
  POPS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && id !== except) el.hidden = true;
  });
  syncPopTriggers();
}

function togglePop(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const willOpen = el.hidden;
  closePops();
  el.hidden = !willOpen;
  syncPopTriggers();
  if (willOpen && id === 'chapter-pop') {
    const act = $('#chapter-list .chapter-item.active');
    if (act) act.scrollIntoView({ block: 'nearest' });
  }
}

function drawerHtml() {
  const notes = currentNotes;
  return `<div class="drawer-scrim" data-action="close-drawer"></div>
  <aside class="note-drawer" role="dialog" aria-label="阅读笔记">
    <div class="drawer-head"><b>${icon('note')}阅读笔记 <small>${notes.length} 条 · ${notes.filter((n) => n.anchor).length} 处锚定</small></b>
      <button class="ghost-btn" data-action="close-drawer">${icon('close')}关闭</button></div>
    <div class="drawer-body">
      ${notes.map(noteItemHtml).join('') || '<p class="small muted">还没有笔记。在正文中选中句子即可摘记或高亮。</p>'}
      ${noteFormHtml(detailPaperId, 'drawer-note-form')}
    </div>
  </aside>`;
}

function openNotesDrawer(id = '') {
  closePops();
  if (id) drawerNoteId = id;
  let host = $('#note-drawer-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'note-drawer-host';
    document.body.appendChild(host);
  }
  host.innerHTML = drawerHtml();
  document.body.classList.add('drawer-open');
  if (drawerNoteId) {
    const node = host.querySelector(`[data-note="${CSS.escape(drawerNoteId)}"]`);
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
      node.classList.add('flash');
      setTimeout(() => node.classList.remove('flash'), 2000);
    }
  }
}

function refreshDrawer() {
  const host = $('#note-drawer-host');
  if (!host) return;
  // 抽屉已打开时只换内容：不重播滑入/上滑动画、不跳回顶部，避免每次保存标注都闪一下。
  const bodyScroll = host.querySelector('.drawer-body')?.scrollTop || 0;
  host.innerHTML = drawerHtml();
  const aside = host.querySelector('.note-drawer');
  if (aside) aside.style.animation = 'none';
  const body = host.querySelector('.drawer-body');
  if (body) body.scrollTop = bodyScroll;
}

// 标注写入成功后原地同步：重包高亮、刷新计数与抽屉，绝不重建页面/重载 iframe（否则整页频闪）。
function syncNotesInPlace() {
  const marks = Reader.setNotes(currentNotes);
  const el = $('#anno-count');
  if (el) el.innerHTML = `${icon('target')}<b>${marks}</b><span class="tb-label">处标注</span>`;
  const list = $('#paper-notes-list');
  if (list) list.innerHTML = currentNotes.map(noteItemHtml).join('') || '<p class="small muted">还没有笔记。</p>';
  const count = $('#paper-notes-count');
  if (count) count.textContent = `${currentNotes.length} 条 · ${currentNotes.filter((n) => n.anchor).length} 处锚定`;
  $$('#paper-notes-card .anchor-chip').forEach((chip) => chip.remove());
  refreshDrawer();
  return marks;
}

function closeDrawer() {
  $('#note-drawer-host')?.remove();
  document.body.classList.remove('drawer-open');
  drawerNoteId = '';
}

function openFigure(info) {
  closeFigure();
  figureScroll = Reader.progress();
  const host = document.createElement('div');
  host.className = 'fig-lightbox';
  host.innerHTML = `<div class="fig-scrim" data-action="close-figure"></div>
    <figure class="fig-card" role="dialog" aria-label="插图原尺寸">
      <div class="fig-head"><b>${icon('eye')}插图 · 原尺寸</b><button class="ghost-btn" data-action="close-figure">${icon('close')}回到阅读</button></div>
      <div class="fig-scroll"><img src="${esc(info.src)}" alt="${esc(info.caption || '插图')}"></div>
      ${info.caption ? `<figcaption>${esc(info.caption)}</figcaption>` : ''}
    </figure>`;
  document.body.appendChild(host);
}

function closeFigure() {
  const host = $('.fig-lightbox');
  if (!host) return;
  host.remove();
  if (figureScroll != null) { Reader.seek(figureScroll, true); figureScroll = null; }
}

async function render() {
  clearTimeout(render.busyTimer);
  render.busyTimer = setTimeout(() => document.body.classList.add('route-busy'), 180);
  renderNav();
  const { view, arg, sub, query } = parseHash();
  if (view === 'paper' && LEGACY_PAPER_IDS[arg]) {
    const qs = query.toString();
    location.hash = `#/paper/${LEGACY_PAPER_IDS[arg]}/${sub || 'explain'}${qs ? `?${qs}` : ''}`;
    return;
  }
  Reader.setUserScope(me?.id || 'anon');
  const prevView = lastView;
  lastView = view;
  // 筛选面板在文献库内的局部重绘与「文献库→精读→返回」时保持展开；从其他页面进入文献库才回到默认收起。
  if (view === 'library' && prevView !== 'library' && !(prevView === 'paper' && paperOrigin === '#/library')) filterPanelOpen = false;
  if (view === 'paper' && prevView && prevView !== 'paper' && ['home', 'library', 'mine', 'admin'].includes(prevView)) paperOrigin = `#/${prevView}`;
  if (prevView === 'library' && view === 'paper') {
    try { sessionStorage.setItem('hub_lib_scroll', String(Math.round(Math.max(libraryScrollMemory, window.scrollY)))); } catch {}
  }
  const app = $('#app');
  app.classList.toggle('paper-mode', view === 'paper');
  document.body.classList.toggle('paper-nav-hide', view === 'paper');
  if (view !== 'paper') {
    if (document.body.classList.contains('focus-read')) hideToast('专注阅读');
    document.body.classList.remove('focus-read');
    Reader.dispose();
    currentPaper = null;
    noteAnchor = '';
    closeDrawer();
    closeFigure();
    closePops();
  }
  try {
    if (me?.must_change_password && view !== 'password') { location.hash = '#/password'; return; }
    if (view === 'init' && me) { location.hash = '#/'; return; }
    if (!VIEWS.has(view) && view !== 'paper') { app.innerHTML = viewNotFound(view); return; }
    if (view === 'mine' && me && !(dashboardCache && dashboardCache.user === me.id && Date.now() - dashboardCache.at < 60000)) {
      app.innerHTML = viewMineSkeleton();
    }
    let html;
    if (view === 'paper') html = arg ? await viewPaper(arg, sub, query) : viewMissingPaper('');
    else if (view === 'library') html = await viewLibrary(query);
    else if (view === 'mine') html = me ? await viewMine() : await viewLogin();
    else if (view === 'admin') html = me?.role === 'admin' ? await viewAdmin() : '<div class="error-box">需要管理员权限。</div>';
    else if (view === 'login') html = me ? (location.hash = '#/', '') : await viewLogin();
    else if (view === 'init') html = await viewInit();
    else if (view === 'password') html = me ? await viewPassword() : await viewLogin();
    else if (view === 'about') html = viewAbout();
    else html = await viewHome();
    const active = document.activeElement;
    const keepQ = active && active.id === 'library-q';
    const qStart = keepQ ? active.selectionStart : null;
    const qEnd = keepQ ? active.selectionEnd : null;
    app.innerHTML = html;
    if (view === 'about' && arg === 'demo') setTimeout(() => document.getElementById('demo-accounts')?.scrollIntoView({ block: 'start', behavior: 'instant' }), 0);
    const q = $('#library-q');
    if (q && keepQ) { q.focus(); q.setSelectionRange(qStart, qEnd); }
    if (q) {
      const applySearch = () => {
        if (!q.isConnected) return;
        libraryFilter.q = q.value;
        saveLib();
        if (!libraryViewState) return;
        libraryShown = 20;
        const matched = applyLocalFilters(libraryViewState.pool, { recentFirst: true });
        const holder = $('#library-results');
        if (holder) {
          holder.outerHTML = libraryResultsMarkup(matched, libraryViewState.scope);
          // 重建的 .reveal 必须立即标记为进场，否则 IntersectionObserver 尚未接管时会保持 opacity:0。
          $('#library-results')?.querySelectorAll('.reveal').forEach((node) => node.classList.add('in'));
        }
        const cnt = $('.lib-summary .count b');
        if (cnt) cnt.textContent = String(matched.length);
        syncActiveCondsDom();
      };
      q.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          clearTimeout(render.qTimer);
          libraryFilter.q = q.value;
          libraryShown = 20;
          saveLib();
          render();
        }
      });
      q.addEventListener('input', () => {
        clearTimeout(render.qTimer);
        render.qTimer = setTimeout(applySearch, 120);
      });
      // 某些浏览器/自动填充只在 change/search 提交时通知，补一次同步应用。
      q.addEventListener('change', () => { clearTimeout(render.qTimer); applySearch(); });
      q.addEventListener('search', () => { clearTimeout(render.qTimer); applySearch(); });
    }
    observeReveals();
    const frame = $('.content-frame');
    if (frame) {
      const wrap = frame.parentElement;
      const status = wrap.querySelector('.content-status');
      const fail = (msg) => {
        wrap.classList.add('failed');
        status.innerHTML = `${esc(msg)} <button data-action="reload-content">${icon('reset')}重试</button>`;
      };
      frame.addEventListener('load', () => {
        let head = '';
        try { head = (frame.contentDocument?.body?.innerText || '').slice(0, 20); } catch {}
        if (head.startsWith('{"error"')) fail('正文接口返回错误。');
        else wrap.classList.add('loaded');
      });
      frame.addEventListener('error', () => fail('正文加载失败。'));
      setTimeout(() => {
        if (!wrap.classList.contains('loaded') && !wrap.classList.contains('failed')) fail('正文加载超时。');
      }, 12000);

      const noteParam = query.get('note') || '';
      Reader.attach(frame, {
        paperId: arg,
        kind: detailKind,
        notes: currentNotes,
        me,
        onProgress: updateProgressUI,
        onOutline: fillSections,
        onActiveSection: (id) => { updateChapterLabel(id); },
        onZoom: (label) => { const z = $('#zoom-val'); if (z) z.textContent = label; },
        onAnnoClick: (id) => { openNotesDrawer(id); },
        onFigure: (info) => { openFigure(info); },
        onFindCleared: () => { readFind = ''; const input = $('#read-find'); if (input) input.value = ''; updateFindUI(null); },
        onEscape: () => { if (document.body.classList.contains('focus-read')) toggleFocus(false); },
        onShortcut: (key) => {
          if (key === 'f') toggleFocus();
          else if (key === '/') focusFind();
          else if (key === 'n') focusNoteForm();
        },
        onReady: ({ zoom, restored, annotations }) => {
          const zoomNode = $('#zoom-val');
          if (zoomNode) zoomNode.textContent = zoom;
          const annoNode = $('#anno-count');
          if (annoNode) annoNode.innerHTML = `${icon('target')}<b>${annotations}</b><span class="tb-label">处标注</span>`;
          const scope = Reader.frontMatter.scope;
          const scopeRow = $('#info-scope-row');
          if (scopeRow && scope) { scopeRow.hidden = false; $('#info-scope').textContent = scope; }
          applyThemeChrome();
          syncFocusMetrics();
          if (readFind) {
            const state = Reader.find(readFind);
            updateFindUI(state);
          }
          if (restored > 0.03 && !$('#toast')?.classList.contains('show')) toast(`已回到上次阅读位置（${Math.round(restored * 100)}%）`);
          if (noteParam) {
            setTimeout(() => {
              Reader.locateNote(noteParam);
              flashNote(noteParam);
            }, 260);
          }
        },
      });
      applyThemeChrome();
      syncFocusMetrics();
      const findInput = $('#read-find');
      if (findInput) {
        findInput.addEventListener('input', () => {
          clearTimeout(render.findTimer);
          render.findTimer = setTimeout(() => {
            readFind = findInput.value;
            updateFindUI(Reader.find(readFind));
          }, 220);
        });
        findInput.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            readFind = findInput.value;
            if (!Reader.findState.count) updateFindUI(Reader.find(readFind));
            else updateFindUI(Reader.findStep(event.shiftKey ? -1 : 1));
          }
          if (event.key === 'Escape') { event.preventDefault(); clearFindUI(); }
        });
      }
    }
    syncFocusMetrics();
    if (view === 'library') {
      if (prevView === 'paper') {
        let saved = 0;
        try { saved = parseInt(sessionStorage.getItem('hub_lib_scroll') || '0', 10) || 0; } catch {}
        if (saved > 0) window.scrollTo({ top: saved, behavior: 'instant' });
        libraryScrollMemory = Math.round(window.scrollY);
      } else if (prevView !== 'library') {
        window.scrollTo({ top: 0, behavior: 'instant' });
        libraryScrollMemory = 0;
      }
    }
    refreshDrawer();
    updateSiteProgress();
  } catch (err) {
    if (err?.code === 'login_required') { me = null; resetLibraryScope(); invalidateDashboard(); renderNav(); app.innerHTML = await viewLogin(); return; }
    if (err?.code === 'password_change_required') { location.hash = '#/password'; return; }
    app.innerHTML = err?.code === 'not_found' && view === 'paper' ? viewMissingPaper(arg) : errorBox(err);
  } finally {
    clearTimeout(render.busyTimer);
    document.body.classList.remove('route-busy');
  }
}

function toggleFocus(force) {
  const on = force === undefined ? !document.body.classList.contains('focus-read') : force;
  document.body.classList.toggle('focus-read', on);
  const btn = $('[data-action="focus-read"]');
  if (btn) {
    btn.setAttribute('aria-pressed', String(on));
    btn.innerHTML = `${icon('focus')}<span class="tb-label">${on ? '退出' : '专注'}</span>`;
  }
  syncFocusMetrics();
  if (on) toast('专注阅读：正文铺满整屏，按 Esc 或 F 退出');
  else hideToast('专注阅读');
}

function focusFind() {
  const row = $('#find-row');
  const btn = $('#find-btn');
  if (row && row.hidden) {
    row.hidden = false;
    if (btn) btn.setAttribute('aria-pressed', 'true');
    syncFocusMetrics();
  }
  const input = $('#read-find');
  if (!input) return;
  input.focus();
  input.select();
}

function clearFindUI() {
  readFind = '';
  Reader.clearFind();
  const input = $('#read-find');
  if (input) input.value = '';
  updateFindUI(null);
}

function syncAnchorChipToForms() {
  $$('form[data-form="note"]').forEach((form) => {
    form.querySelector(':scope > .anchor-chip')?.remove();
    if (!noteAnchor) return;
    const chip = document.createElement('div');
    chip.className = 'anchor-chip';
    chip.innerHTML = `${icon('quote')}<span>${esc(noteAnchor.slice(0, 160))}${noteAnchor.length > 160 ? '…' : ''}</span><button type="button" class="ghost-btn" data-action="clear-anchor" title="取消引文">${icon('close')}</button>`;
    form.prepend(chip);
  });
}

function focusNoteForm() {
  if (!me) { toast('登录后可写笔记', true); return; }
  syncAnchorChipToForms();
  if ($('#note-drawer-host')) refreshDrawer(); else openNotesDrawer();
  const ta = $('#drawer-note-form textarea');
  if (ta) setTimeout(() => ta.focus(), 60);
}

async function refreshMe() {
  try { me = (await api('GET', '/me'))?.user || null; } catch { me = null; }
}
async function refreshSite() {
  try { siteInitialized = !!(await api('GET', '/site'))?.initialized; } catch { siteInitialized = null; }
}

function formValue(form, name) {
  const node = form.elements[name];
  return node ? node.value : '';
}

async function handleSubmit(form) {
  const kind = form.dataset.form;
  const reuseKey = form.dataset.retryKey || null;
  const key = reuseKey || newKey();
  try {
    if (kind === 'login' || kind === 'init') {
      const body = { username: formValue(form, 'username'), password: formValue(form, 'password') };
      if (kind === 'init') body.display_name = formValue(form, 'display_name') || body.username;
      const result = await api('POST', kind === 'init' ? '/bootstrap' : '/login', body);
      me = result.user;
      siteInitialized = true;
      resetLibraryScope();
      invalidateDashboard();
      toast(kind === 'init' ? '站点已初始化，欢迎！' : `欢迎，${me.display_name}`);
      let target = '';
      try { target = sessionStorage.getItem(AUTH_RETURN_KEY) || ''; } catch {}
      if (!me.must_change_password) { try { sessionStorage.removeItem(AUTH_RETURN_KEY); } catch {} }
      location.hash = me.must_change_password ? '#/password' : (target || '#/');
      await render();
      return;
    }
    if (kind === 'password') {
      await api('POST', '/me/password', {
        current_password: formValue(form, 'current_password'),
        new_password: formValue(form, 'new_password'),
      });
      me.must_change_password = false;
      toast('密码已修改');
      let target = '';
      try { target = sessionStorage.getItem(AUTH_RETURN_KEY) || ''; } catch {}
      try { sessionStorage.removeItem(AUTH_RETURN_KEY); } catch {}
      location.hash = target || '#/';
      await render();
      return;
    }
    if (kind === 'note') {
      const anchor = noteAnchor || '';
      const bodyText = formValue(form, 'body');
      const visibility = formValue(form, 'visibility');
      const res = await api('POST', '/notes', {
        paper_id: form.dataset.paper,
        body: bodyText,
        visibility,
        anchor,
      }, { idem: key });
      form.reset();
      noteAnchor = '';
      invalidateDashboard();
      Reader.clearAnchor();
      const now = new Date().toISOString();
      currentNotes = [{
        id: res.id, paper_id: form.dataset.paper, owner_id: me?.id || '', owner_name: me?.display_name || '我',
        visibility, body: bodyText, anchor, version: res.version || 1,
        created_at: now, updated_at: now, mine: true,
      }, ...currentNotes];
      syncNotesInPlace();
      if (anchor) Reader.locateNote(res.id);
      toast(anchor ? '摘记已保存，并锚定到原文' : '笔记已保存（未锚定，不计入标注数）');
      delete form.dataset.retryKey;
      return;
    }
    if (kind === 'note-edit') {
      const id = form.dataset.id;
      const bodyText = formValue(form, 'body');
      const visibility = formValue(form, 'visibility');
      const res = await api('PATCH', `/notes/${id}`, {
        body: bodyText,
        visibility,
        version: Number(form.dataset.version),
      });
      invalidateDashboard();
      const target = currentNotes.find((n) => n.id === id);
      if (target) {
        target.body = bodyText;
        target.visibility = visibility;
        target.version = res?.version || target.version + 1;
        target.updated_at = new Date().toISOString();
      }
      editingNote = null;
      syncNotesInPlace();
      toast('笔记已更新');
      delete form.dataset.retryKey;
      return;
    }
    if (kind === 'share') {
      const result = await api('POST', '/shares', {
        paper_id: form.dataset.paper, reason: formValue(form, 'reason'),
      }, { idem: key });
      form.reset();
      toast('推荐已发布到组内，可随时撤回');
    }
    if (kind === 'comment') {
      await api('POST', '/comments', { share_id: form.dataset.share, body: formValue(form, 'body') }, { idem: key });
      form.reset();
      feedComments.delete(form.dataset.share);
      toast('回复已发布');
    }
    if (kind === 'paper-import') {
      const isExisting = !!form.dataset.paper;
      const explainFile = form.elements.explain?.files?.[0];
      const biFile = form.elements.bilingual?.files?.[0];
      if (!isExisting && !explainFile) { toast('请选择中文精读 HTML', true); return; }
      if (!explainFile && !biFile) { toast('请至少选择一个要补齐的 HTML', true); return; }
      const docs = {};
      if (explainFile) docs.explain = { filename: explainFile.name, html: await explainFile.text() };
      if (biFile) docs.bilingual = { filename: biFile.name, html: await biFile.text() };
      const yearRaw = formValue(form, 'year');
      const res = await api('POST', '/papers/import', {
        title: formValue(form, 'title'), authors: formValue(form, 'authors'),
        year: yearRaw ? Number(yearRaw) : null, venue: formValue(form, 'venue'),
        doi: formValue(form, 'doi'), category: formValue(form, 'category'),
        coverage: formValue(form, 'coverage'), docs,
        sharePublic: form.elements.sharePublic?.checked === true,
        paper_id: form.dataset.paper || undefined,
        submission_id: form.dataset.sub || undefined,
      }, { idem: newKey() });
      invalidateDashboard();
      if (!isExisting) {
        libraryFilter.scope = 'mine';
        libraryShown = 20;
        saveLib();
      }
      closeSheet();
      toast(isExisting ? '文献正文已更新' : '精读已上传并入库');
      const nextKind = isExisting && !explainFile && biFile ? 'bilingual' : 'explain';
      location.hash = `#/paper/${res.id}/${nextKind}`;
      return;
    }
    if (kind === 'submission' && form.dataset.sub) {
      const yearRaw = formValue(form, 'year');
      await api('PATCH', `/submissions/${form.dataset.sub}`, {
        title: formValue(form, 'title'),
        title_en: formValue(form, 'title_en'),
        authors: formValue(form, 'authors'),
        year: yearRaw ? Number(yearRaw) : null,
        venue: formValue(form, 'venue'),
        doi: formValue(form, 'doi'),
        category: formValue(form, 'category'),
        reason: formValue(form, 'reason'),
        note: formValue(form, 'note'),
      });
      closeSheet();
      invalidateDashboard();
      toast('投稿已更新（无需审批）');
      await render();
      return;
    }
    if (kind === 'submission' && form.dataset.mode === 'batch') {
      const okRows = batchState.filter((r) => r.status === 'ok');
      if (!batchState.length) { toast('请先点「解析元数据」再提交', true); return; }
      if (!okRows.length) { toast('没有可提交的新文献（已入库/已投稿的已跳过）', true); return; }
      const reason = formValue(form, 'reason');
      const category = formValue(form, 'category');
      const note = formValue(form, 'note');
      let created = 0; let skipped = batchState.length - okRows.length; let failed = 0;
      for (const row of okRows) {
        try {
          await api('POST', '/submissions', {
            title: row.meta.title, title_en: row.meta.title_en || '', authors: row.meta.authors || '',
            year: row.meta.year || null, venue: row.meta.venue || '', doi: row.doi, link: '',
            category, reason, note,
          }, { idem: newKey() });
          created += 1;
        } catch (err) {
          if (['already_in_library', 'duplicate_submission'].includes(err?.code)) skipped += 1;
          else failed += 1;
        }
      }
      invalidateDashboard();
      openSubmitNotice({
        title: '批量投稿已处理',
        body: `成功进入精读队列 ${created} 篇；跳过 ${skipped} 篇（已入库或已投稿）；失败 ${failed} 篇。可由「我的投稿」查看进度。`,
        primary: { href: '#/mine', label: '查看我的投稿' },
      });
      toast(`批量投稿：${created} 篇进入队列`);
      return;
    }
    if (kind === 'submission') {
      const yearRaw = formValue(form, 'year');
      await api('POST', '/submissions', {
        title: formValue(form, 'title'),
        title_en: formValue(form, 'title_en'),
        authors: formValue(form, 'authors'),
        year: yearRaw ? Number(yearRaw) : null,
        venue: formValue(form, 'venue'),
        doi: formValue(form, 'doi'),
        link: formValue(form, 'link'),
        category: formValue(form, 'category'),
        reason: formValue(form, 'reason'),
        note: formValue(form, 'note'),
      }, { idem: key });
      invalidateDashboard();
      openSubmitNotice({
        title: '已提交到精读队列',
        body: '管理员会把它排期交给 AI 精读；产出并上架后，可在「我的投稿」里直接打开精读页。',
        primary: { href: '#/mine', label: '查看这条投稿' },
      });
      toast('已提交到精读队列');
    }
    if (kind === 'create-user') {
      const username = formValue(form, 'username');
      const password = formValue(form, 'password');
      const displayName = formValue(form, 'display_name') || username;
      await api('POST', '/admin/users', {
        username,
        display_name: displayName,
        password,
        role: formValue(form, 'role'),
        is_demo: form.elements.is_demo?.checked === true,
      });
      const invite = `课题组文献协作库 · 账号开通\n地址：${location.origin}\n用户名：${username}\n初始密码：${password}\n首次登录会要求修改密码；忘记密码可请管理员重置。`;
      await copyText(invite, '账号邀请信息');
      toast('账号已创建，邀请信息已复制，可直接发给组员');
    }
    delete form.dataset.retryKey;
    await render();
  } catch (err) {
    if (err?.idem && ['network_unconfirmed', 'note_unconfirmed', 'share_unconfirmed', 'comment_unconfirmed', 'user_unconfirmed', 'submission_unconfirmed'].includes(err.code)) {
      form.dataset.retryKey = err.idem;
    }
    if (err?.code === 'password_change_required') { location.hash = '#/password'; return; }
    if (err?.code === 'already_in_library') {
      const pid = err.payload?.paper_id || '';
      openSubmitNotice({
        title: '这篇已在文献库',
        body: '库里已有同一 DOI 的文献，不用重复投稿；可以直接打开精读。',
        primary: pid ? { href: `#/paper/${pid}/explain`, label: '打开这篇文献' } : { href: '#/library', label: '去文献库' },
      });
      return;
    }
    if (err?.code === 'duplicate_submission') {
      openSubmitNotice({
        title: '这条投稿已在队列中',
        body: '同一位组员已用这个 DOI 提交过；可以在「我的投稿」查看状态或补充精读诉求。',
        primary: { href: '#/mine', label: '查看我的投稿' },
      });
      return;
    }
    if (err?.code === 'login_required') {
      me = null;
      resetLibraryScope(); renderNav();
      toast('登录已过期，请重新登录后再标注', true);
      location.hash = '#/login';
      return;
    }
    toast(errorText(err), true);
    const box = form.querySelector('.error-box');
    if (box) box.remove();
    form.insertAdjacentHTML('beforeend', errorBox(err));
  }
}

document.addEventListener('submit', (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  handleSubmit(form);
});

document.addEventListener('pointerover', (event) => {
  if (event.target.closest('a[href="#/mine"], a[href="#/dashboard"]')) prefetchDashboard(0);
}, { passive: true });
document.addEventListener('pointerdown', (event) => {
  if (event.target.closest('a[href="#/mine"], a[href="#/dashboard"]')) prefetchDashboard(0);
}, { passive: true });

document.addEventListener('click', async (event) => {
  const node = event.target.closest('[data-action]');
  // 点到弹层与触发器之外：收起所有弹层，避免遮住正文。
  if (!event.target.closest('.pop, .more-wrap, [data-action="toggle-info"], [data-action="toggle-more"], [data-action="toggle-settings"], [data-action="toggle-chapters"]')) closePops();
  if (!node) return;
  const action = node.dataset.action;
  try {
    if (action === 'login-return') {
      try { sessionStorage.setItem(AUTH_RETURN_KEY, location.hash); } catch {}
      location.hash = '#/login';
    }
    if (action === 'logout') {
      await api('POST', '/logout');
      me = null;
      resetLibraryScope();
      invalidateDashboard();
      location.hash = '#/';
      await render();
      toast('已退出');
    }
    if (action === 'demo-login') {
      const result = await api('POST', '/login', { username: node.dataset.user, password: DEMO_PASSWORD });
      me = result.user;
      resetLibraryScope();
      invalidateDashboard();
      location.hash = '#/';
      await render();
      toast(`已进入${me.display_name}`);
    }
    if (action === 'filter-cat') { libraryFilter.category = node.dataset.cat; libraryShown = 20; saveLib(); await render(); }
    if (action === 'filter-tag') {
      const tag = node.dataset.tag;
      const onLibrary = parseHash().view === 'library';
      libraryShown = 20;
      if (onLibrary) {
        libraryFilter.tag = libraryFilter.tag === tag ? '' : tag;
      } else {
        // 从动态/正文点标签：直接以该标签打开组内共享库，不沿用旧的「我的」范围与其他筛选
        libraryFilter.category = '';
        libraryFilter.q = '';
        libraryFilter.status = '';
        libraryFilter.scope = 'all';
        libraryFilter.tag = tag;
      }
      saveLib();
      if (!onLibrary) location.hash = '#/library';
      else await render();
    }
    if (action === 'lib-view') { libraryFilter.view = node.dataset.view; saveLib(); await render(); }
    if (action === 'tag-add') {
      const tag = (prompt('给这篇文献加一个自己的标签（最多 24 字）：') || '').trim();
      if (!tag) return;
      const keepY = window.scrollY;
      await api('POST', `/papers/${node.dataset.paper}/tags`, { tag });
      invalidateDashboard();
      toast(`已添加我的标签「${tag}」`);
      await render();
      window.scrollTo({ top: keepY, behavior: 'instant' });
    }
    if (action === 'tag-remove') {
      event.stopPropagation();
      const tag = node.dataset.tag;
      await api('POST', `/papers/${node.dataset.paper}/tags`, { tag, remove: true });
      invalidateDashboard();
      toast(`已删除我的标签「${tag}」`);
      await render();
    }
    if (action === 'lib-scope') { libraryFilter.scope = node.dataset.scope; libraryShown = 20; saveLib(); await render(); }
    if (action === 'clear-filters') {
      libraryShown = 20;
      libraryFilter = { ...libraryFilter, category: '', q: '', tag: '', status: '', sort: 'default' };
      saveLib();
      await render();
      toast('已清除全部筛选');
    }
    if (action === 'feed-filter') { activityFilter = node.dataset.filter; await render(); }
    if (action === 'feed-expand') {
      const id = node.dataset.id;
      if (expandedShares.has(id)) {
        expandedShares.delete(id);
        loadingShares.delete(id);
        await render();
      } else {
        expandedShares.add(id);
        if (feedComments.has(id)) {
          await render();
        } else {
          loadingShares.add(id);
          await render();
          const list = await api('GET', `/comments?share_id=${id}`).catch(() => []);
          feedComments.set(id, list);
          loadingShares.delete(id);
          await render();
        }
      }
    }
    if (action === 'kind') {
      const target = `#/paper/${detailPaperId}/${node.dataset.kind}`;
      if (location.hash !== target) location.hash = target;
    }
    if (action === 'focus-read') toggleFocus();
    if (action === 'zoom-in' || action === 'zoom-out') {
      const label = Reader.zoom(action === 'zoom-in' ? 1 : -1);
      const node2 = $('#zoom-val');
      if (node2) node2.textContent = label;
    }
    if (action === 'theme-set') {
      Reader.setPref('theme', node.dataset.theme);
      applyThemeChrome();
      toast(`阅读主题：${Reader.THEMES[Reader.prefs.theme]}`);
    }
    if (action === 'prefs-reset') {
      Reader.setPref('theme', 'paper');
      Reader.setPref('width', 'normal');
      Reader.setPref('leading', 'normal');
      const zoomLabel = Reader.resetZoom();
      const zoomEl = $('#zoom-val');
      if (zoomEl) zoomEl.textContent = zoomLabel;
      applyThemeChrome();
      const w = $('#width-select'); if (w) w.value = 'normal';
      const l = $('#leading-select'); if (l) l.value = 'normal';
      toast('阅读偏好已恢复默认');
    }
    if (action === 'toggle-find') {
      const row = $('#find-row');
      if (row) {
        row.hidden = !row.hidden;
        node.setAttribute('aria-pressed', String(!row.hidden));
        syncFocusMetrics();
        if (!row.hidden) { const input = $('#read-find'); if (input) { input.focus(); input.select(); } }
      }
    }
    if (action === 'toggle-settings') togglePop('settings-pop');
    if (action === 'toggle-chapters') togglePop('chapter-pop');
    if (action === 'toggle-info') togglePop('info-pop');
    if (action === 'toggle-more') togglePop('more-menu');
    if (action === 'goto-section') { Reader.gotoSection(node.dataset.id); closePops(); }
    if (action === 'open-notes') openNotesDrawer();
    if (action === 'open-submit') openSubmitSheet();
    if (action === 'gen-upload-key') {
      const res = await api('POST', '/me/keys', { label: 'AI 自动上传' });
      const cmd = `HUB_KEY=${res.key}
node scripts/upload-paper.mjs --explain <中文精读.html> [--bilingual <中英对照.html>] --title <标题> --category <分类>`;
      showCopySheet(cmd, 'AI 上传密钥（只显示一次）');
      toast('已生成上传密钥；请立即保存');
      await render();
    }
    if (action === 'inbox-share') {
      const reason = (prompt('写一句推荐理由（会立即出现在组内动态）：') || '').trim();
      if (!reason) return;
      await api('POST', '/shares', { paper_id: node.dataset.id, reason }, { idem: newKey() });
      invalidateDashboard();
      toast('已推荐给组内');
      await render();
    }
    if (action === 'inbox-keep') {
      await api('POST', `/collections/${node.dataset.id}`, { read_status: 'read' });
      invalidateDashboard();
      toast('已保留在个人库（不推荐）');
      await render();
    }
    if (action === 'revoke-upload-key') {
      await api('POST', `/me/keys/${node.dataset.id}/revoke`);
      invalidateDashboard();
      toast('上传密钥已撤销');
      await render();
    }
    if (action === 'open-import') openImportSheet();
    if (action === 'fill-bilingual') {
      const p = currentPaper || {};
      openImportSheet({
        paper_id: node.dataset.paper, title: p.title || '', authors: p.authors || '',
        year: p.year || '', venue: p.venue || '', doi: p.doi || '', category: p.category || '',
        coverage: p.coverage || '',
      });
    }
    if (action === 'deliver-sub') {
      const sub = mySubmissionList.find((x) => x.id === node.dataset.id);
      if (sub) openImportSheet({ ...sub, id: sub.id });
    }
    if (action === 'copy-my-task') {
      const sub = mySubmissionList.find((x) => x.id === node.dataset.id);
      if (sub) await copyText(submissionTaskText(sub), 'Qoder 精读任务单');
    }
    if (action === 'edit-sub') {
      const sub = mySubmissionList.find((x) => x.id === node.dataset.id);
      if (sub) openSubmitSheet(sub);
    }
    if (action === 'submit-mode') {
      const form = $('#submit-form');
      if (!form) return;
      const mode = node.dataset.mode;
      form.dataset.mode = mode;
      $$('.submit-modes button').forEach((b) => b.classList.toggle('active', b === node));
      const single = form.querySelector('[data-panel="single"]');
      const batch = form.querySelector('[data-panel="batch"]');
      if (single) single.hidden = mode !== 'single';
      if (batch) batch.hidden = mode !== 'batch';
      const title = form.querySelector('[name="title"]');
      if (title) title.required = mode === 'single';
      (mode === 'single' ? form.querySelector('input[name="doi"]') : form.querySelector('textarea[name="dois"]'))?.focus();
    }
    if (action === 'resolve-dois') await resolveDoisFromForm($('#submit-form'));
    if (action === 'gen-password') {
      const form = node.closest('form');
      const input = form?.elements.password;
      if (input) {
        const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
        input.value = Array.from(crypto.getRandomValues(new Uint8Array(14)), (b) => alphabet[b % alphabet.length]).join('');
        input.type = 'text';
        toast('已生成初始密码，创建后会自动复制邀请信息');
      }
    }
    if (action === 'quick-feed') {
      if (node.dataset.mode === 'comments') activitySort = 'comments';
      activityFilter = 'all';
      await render();
      ($('.timeline') || $('.activity-main'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (action === 'quick-jump') {
      const target = document.getElementById(node.dataset.target);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.remove('flash');
        void target.offsetWidth;
        target.classList.add('flash');
        setTimeout(() => target.classList.remove('flash'), 2000);
      }
    }
    if (action === 'withdraw-sub') {
      await api('PATCH', `/submissions/${node.dataset.id}`, { status: 'withdrawn' });
      invalidateDashboard();
      toast('投稿已撤回');
      await render();
    }
    if (action === 'sub-save') {
      const row = node.closest('.sub-queue');
      const linkRaw = (row.querySelector('[data-sub-paper]')?.value || '').trim();
      const paperId = (linkRaw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || [''])[0];
      await api('PATCH', `/admin/submissions/${node.dataset.id}`, {
        status: row.querySelector('[data-sub-status]').value,
        admin_note: row.querySelector('[data-sub-note]').value,
        ...(paperId ? { paper_id: paperId } : {}),
      });
      invalidateDashboard();
      toast('精读队列已更新');
      await render();
    }
    if (action === 'sub-copy') {
      const sub = adminSubs.find((s) => s.id === node.dataset.id);
      if (sub) await copyText(submissionTaskText(sub), '精读任务单');
    }
    if (action === 'close-drawer') closeDrawer();
    if (action === 'close-figure') closeFigure();
    if (action === 'toggle-filter-panel') {
      const panel = $('#filter-panel');
      if (panel) {
        filterPanelOpen = !filterPanelOpen;
        panel.hidden = !filterPanelOpen;
        $$('[data-action="toggle-filter-panel"]').forEach((b) => b.setAttribute('aria-expanded', String(filterPanelOpen)));
      }
    }
    if (action === 'unset-filter') {
      libraryShown = 20;
      const key = node.dataset.key;
      if (key === 'sort') libraryFilter.sort = 'default';
      else libraryFilter[key] = '';
      saveLib();
      await render();
    }
    if (action === 'to-top') { Reader.toTop(); }
    if (action === 'seek') {
      const rect = node.getBoundingClientRect();
      const ratio = rect.width ? (event.clientX - rect.left) / rect.width : 0;
      Reader.seek(ratio);
    }
    if (action === 'find-prev' || action === 'find-next') {
      if (!Reader.findState.count && readFind) updateFindUI(Reader.find(readFind));
      else updateFindUI(Reader.findStep(action === 'find-next' ? 1 : -1));
    }
    if (action === 'find-clear') clearFindUI();
    if (action === 'reload-content') {
      const frame = $('.content-frame');
      const wrap = frame?.parentElement;
      if (wrap) {
        wrap.classList.remove('loaded', 'failed');
        wrap.querySelector('.content-status').innerHTML = '<span class="spinner"></span>正文加载中…';
        try { frame.contentWindow.location.reload(); } catch { frame.src = frame.src; }
      }
    }
    if (action === 'collect') {
      invalidateDashboard();
      const keepY = window.scrollY;
      await api('POST', `/collections/${node.dataset.paper}`, { read_status: node.dataset.status });
      toast(node.dataset.status === 'removed' ? '已移出收藏' : `已加入收藏（${STATUS_LABEL[node.dataset.status]}）`);
      await render();
      if (parseHash().view === 'library') window.scrollTo({ top: keepY, behavior: 'instant' });
    }
    if (action === 'lib-more') {
      const keepY = window.scrollY;
      libraryShown += 20;
      await render();
      window.scrollTo({ top: keepY, behavior: 'instant' });
    }
    if (action === 'anno-note') {
      noteAnchor = Reader.takeAnchor();
      Reader.hideBubble();
      // 只刷新笔记面板/表单，不重建页面：整页重载会让正文与 iframe 频闪。
      focusNoteForm();
      toast('已把选区作为引文，写下你的想法后保存');
    }
    if (action === 'anno-highlight') {
      const anchor = Reader.takeAnchor();
      if (!anchor) { toast('请先在正文中选中一段文字', true); return; }
      const color = node.dataset.color || 'amber';
      const res = await api('POST', '/notes', {
        paper_id: detailPaperId, body: '高亮', visibility: 'private', anchor, color,
      }, { idem: newKey() });
      invalidateDashboard();
      Reader.clearAnchor();
      const now = new Date().toISOString();
      currentNotes = [{
        id: res.id, paper_id: detailPaperId, owner_id: me?.id || '', owner_name: me?.display_name || '我',
        visibility: 'private', body: '高亮', anchor, color, version: res.version || 1,
        created_at: now, updated_at: now, mine: true,
      }, ...currentNotes];
      syncNotesInPlace();
      Reader.locateNote(res.id);
      toast(`已高亮这段原文（${color === 'amber' ? '琥珀' : color === 'teal' ? '青色' : color === 'green' ? '绿色' : color === 'blue' ? '蓝色' : color === 'pink' ? '粉色' : '紫色'}）`);
    }
    if (action === 'anno-login') { Reader.hideBubble(); location.hash = '#/login'; }
    if (action === 'clear-anchor') {
      noteAnchor = '';
      Reader.clearAnchor();
      syncAnchorChipToForms();
    }
    if (action === 'locate-note') {
      const ok = Reader.locateNote(node.dataset.id);
      if (ok && window.innerWidth < 960) closeDrawer();
      toast(ok ? '已在正文中定位这段原文' : '未能在当前正文中找到这段原文（可能在中英对照的另一版本）', !ok);
    }
    if (action === 'edit-note') { editingNote = node.dataset.id; await render(); }
    if (action === 'cancel-edit') { editingNote = null; await render(); }
    if (action === 'delete-note') {
      const id = node.dataset.id;
      await api('DELETE', `/notes/${id}`);
      invalidateDashboard();
      currentNotes = currentNotes.filter((n) => n.id !== id);
      syncNotesInPlace();
      toast('笔记已删除');
    }
    if (action === 'publish-share') {
      await api('POST', `/shares/${node.dataset.id}/publish`);
      invalidateDashboard();
      toast('推荐已发布');
      await render();
    }
    if (action === 'revoke-share') {
      await api('POST', `/shares/${node.dataset.id}/revoke`);
      invalidateDashboard();
      toast('已撤回推荐：动态已移除；文献本身仍在公共文献库，如需下架请用管理员「更多 → 从公共库下架」');
      await render();
    }
    if (action === 'cite-style') {
      citeStyle = node.dataset.style;
      $$('.cite-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.style === citeStyle));
      const pre = $('#cite-text');
      if (pre && currentPaper) pre.textContent = citationText(currentPaper, citeStyle);
    }
    if (action === 'copy-cite' && currentPaper) await copyText(citationText(currentPaper, citeStyle), citeStyle === 'bibtex' ? 'BibTeX' : 'GB/T 7714 引用');
    if (action === 'download-bib' && currentPaper) {
      downloadBlob(new Blob([bibtexCitation(currentPaper)], { type: 'application/x-bibtex;charset=utf-8' }), `${currentPaper.slug || 'paper'}.bib`);
      toast('已下载 .bib 文件');
    }
    if (action === 'download-html' && currentPaper) await downloadContent(currentPaper, detailKind);
    if (action === 'toggle-hidden') {
      await api('POST', `/admin/papers/${detailPaperId}/hide`, { hidden: !currentPaper?.hidden });
      toast(currentPaper?.hidden ? '已恢复到组内共享库' : '已从组内共享库下架（原文仍可由管理员链接访问）');
      await render();
    }
    if (action === 'copy-link') {
      const url = `${location.origin}${location.pathname}#/paper/${detailPaperId}/${detailKind}`;
      await copyText(url, '深链');
    }
    if (action === 'copy-doi' && currentPaper?.doi) await copyText(currentPaper.doi, 'DOI');
    if (action === 'goto-cite') {
      closePops();
      const card = $('#cite-card');
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('flash');
        void card.offsetWidth;
        card.classList.add('flash');
        setTimeout(() => card.classList.remove('flash'), 2000);
      }
    }
    if (action === 'close-copy') closeSheet();
    if (action === 'toggle-disable') {
      await api('POST', `/admin/users/${node.dataset.id}/disable`, { disabled: node.dataset.disabled === '1' });
      toast(node.dataset.disabled === '1' ? '账号已禁用' : '账号已启用');
      await render();
    }
    if (action === 'reset-password') {
      const password = prompt('输入该成员的新初始密码（至少 10 位）：');
      if (!password) return;
      await api('POST', `/admin/users/${node.dataset.id}/reset-password`, { password });
      toast('密码已重置，成员下次登录需改密');
      await render();
    }
    if (action === 'demo-reset') {
      await api('POST', '/admin/demo-reset');
      toast('演示数据已重置');
      await render();
    }
    if (action === 'retry') {
      const form = node.closest('form');
      if (form) { form.dataset.retryKey = node.dataset.key; await handleSubmit(form); }
    }
  } catch (err) {
    if (err?.code === 'login_required') {
      me = null;
      resetLibraryScope(); invalidateDashboard(); renderNav();
      toast('登录已过期，请重新登录后再操作', true);
      location.hash = '#/login';
      return;
    }
    toast(errorText(err), true);
  }
});

document.addEventListener('change', async (event) => {
  const node = event.target.closest('[data-change]');
  if (!node) return;
  const action = node.dataset.change;
  try {
    if (action === 'read-status') {
      invalidateDashboard();
      await api('POST', `/collections/${node.dataset.paper}`, { read_status: node.value });
      toast(node.value === 'removed' ? '已移出收藏' : `已标记为「${STATUS_LABEL[node.value]}」`);
      await render();
      return;
    }
    if (action === 'sort') { libraryFilter.sort = node.value; libraryShown = 20; saveLib(); await render(); return; }
    if (action === 'status') { libraryFilter.status = node.value; libraryShown = 20; saveLib(); await render(); return; }
    if (action === 'feed-sort') { activitySort = node.value; await render(); return; }
    if (action === 'metrics') { libraryFilter.metrics = node.checked; saveLib(); await render(); return; }
    if (action === 'width' || action === 'leading') {
      Reader.setPref(action, node.value);
      toast(`${action === 'width' ? '正文宽度' : '行距'}：${action === 'width' ? Reader.WIDTHS[node.value] : Reader.LEADINGS[node.value]}`);
      return;
    }
  } catch (err) { toast(errorText(err), true); }
});

window.addEventListener('hashchange', () => { editingNote = null; render(); });

document.addEventListener('keydown', (event) => {
  const tag = (event.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || event.target.isContentEditable;
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.target.matches('form[data-form="comment"] textarea')) {
    event.preventDefault();
    event.target.closest('form').requestSubmit();
    return;
  }
  if (event.key === 'Tab' && $('.copy-sheet')) {
    const sheet = $('.copy-sheet');
    const nodes = Array.from(sheet.querySelectorAll('button, a[href], input, select, textarea, summary')).filter((el) => el.offsetParent !== null);
    if (nodes.length) {
      const first = nodes[0]; const last = nodes[nodes.length - 1];
      if (event.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) { event.preventDefault(); last.focus(); return; }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); return; }
    }
  }
  if (event.key === 'Escape') {
    if ($('.copy-sheet')) { closeSheet(); return; }
    if ($('.fig-lightbox')) { closeFigure(); return; }
    if ($('#note-drawer-host')) { closeDrawer(); return; }
    if (POPS.some((id) => { const el = document.getElementById(id); return el && !el.hidden; })) { closePops(); return; }
    if (document.body.classList.contains('focus-read')) { toggleFocus(false); return; }
    if (readFind) { clearFindUI(); return; }
  }
  if (event.target.classList && event.target.classList.contains('read-progress')) {
    const step = event.shiftKey ? 0.1 : 0.02;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); Reader.seek(Reader.progress() + step); return; }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); Reader.seek(Reader.progress() - step); return; }
    if (event.key === 'Home') { event.preventDefault(); Reader.toTop(); return; }
    if (event.key === 'End') { event.preventDefault(); Reader.seek(1); return; }
  }
  if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (parseHash().view !== 'paper') return;
  if (event.key === 'f' || event.key === 'F') { event.preventDefault(); toggleFocus(); }
  if (event.key === '/') { event.preventDefault(); focusFind(); }
  if (event.key === 'n' || event.key === 'N') { event.preventDefault(); focusNoteForm(); }
});

function updateSiteProgress() {
  const bar = $('#scroll-progress');
  if (!bar) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
  bar.style.width = `${pct}%`;
}

window.addEventListener('scroll', () => {
  if (parseHash().view === 'library') libraryScrollMemory = Math.round(window.scrollY);
  if (window.requestAnimationFrame) requestAnimationFrame(updateSiteProgress);
  else updateSiteProgress();
}, { passive: true });

window.addEventListener('resize', () => { syncFocusMetrics(); updateSiteProgress(); });

(async () => {
  await Promise.all([refreshMe(), refreshSite()]);
  await render();
})();