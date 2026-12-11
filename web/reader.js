// 课题组文献协作库 · 阅读引擎（同源正文 iframe 增强）。
// 职责：阅读偏好注入（主题 / 正文宽度 / 行距）、字号与正文页缩放控件同步、
//       阅读进度与位置记忆、目录抽取与当前章节跟踪、正文查找高亮、
//       选区浮动标注气泡、锚定笔记高亮与原文定位。
// 正文与外壳同源，可直接访问 contentDocument；注入只做只读增强，不改写正文语义。
const Reader = (() => {
  const PREF_KEY = 'hub_read_prefs_v1';
  const ZOOM_KEY = 'lyh_zoom_v1'; // 与正文页共用，保证两侧字号一致
  let userScope = 'anon';
  // 续读位置按账号隔离，避免同一浏览器切换账号串位置；偏好仍按设备共享。
  const posKey = (id, kind) => `hub_pos_${userScope}_${id}_${kind}`;
  const legacyPosKey = (id, kind) => `hub_pos_${id}_${kind}`;
  function setUserScope(id) { userScope = id || 'anon'; }
  const DEFAULTS = { theme: 'paper', width: 'normal', leading: 'normal' };
  const THEMES = { paper: '白纸', sepia: '护眼', night: '夜间' };
  const WIDTHS = { normal: '标准', wide: '宽栏', full: '通栏' };
  const LEADINGS = { compact: '紧凑', normal: '标准', loose: '宽松' };

  let prefs = { ...DEFAULTS };
  let frame = null;
  let ctx = null;
  let bubble = null;
  let pendingAnchor = '';
  let findMarks = [];
  let findIndex = -1;
  let findQuery = '';
  let annoMarks = [];
  let flashMark = null;
  let flashTimer = 0;
  let posTimer = 0;
  let selTimer = 0;
  let scrollRaf = 0;
  let outlineItems = [];
  let activeSection = '';
  let zoomFactor = null;
  let boundDoc = null;
  const docListeners = [];

  try {
    const saved = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      if (THEMES[saved.theme]) prefs.theme = saved.theme;
      if (WIDTHS[saved.width]) prefs.width = saved.width;
      if (LEADINGS[saved.leading]) prefs.leading = saved.leading;
    }
  } catch { /* 隐私模式下忽略 */ }

  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} };
  const doc = () => { try { return frame && frame.contentDocument; } catch { return null; } };
  const mainEl = () => { const d = doc(); return d ? d.querySelector('main') || d.body : null; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---------- 偏好样式注入 ----------

  const MARK_CSS = `
    mark.hub-find{background:#ffe08a;color:#1f2328;border-radius:2px;padding:0 1px}
    mark.hub-find.current{background:#f5a623;color:#1f2328;outline:2px solid #185FA5;outline-offset:2px;
      box-shadow:0 0 0 4px rgba(24,95,165,.18)}
    mark.hub-anno{background:linear-gradient(transparent 52%,rgba(24,95,165,.26) 52%);color:inherit;
      padding:0 1px;border-radius:2px;cursor:pointer}
    mark.hub-anno[data-vis="private"]{background:linear-gradient(transparent 52%,rgba(214,158,46,.42) 52%)}
    mark.hub-anno:hover{background:rgba(24,95,165,.2)}
    mark.hub-anno[data-vis="private"]:hover{background:rgba(214,158,46,.3)}
    mark.hub-anno[data-color="teal"]{background:linear-gradient(transparent 52%,rgba(14,116,144,.38) 52%)}
    mark.hub-anno[data-color="green"]{background:linear-gradient(transparent 52%,rgba(27,127,75,.32) 52%)}
    mark.hub-anno[data-color="blue"]{background:linear-gradient(transparent 52%,rgba(24,95,165,.30) 52%)}
    mark.hub-anno[data-color="pink"]{background:linear-gradient(transparent 52%,rgba(194,24,91,.26) 52%)}
    mark.hub-anno[data-color="purple"]{background:linear-gradient(transparent 52%,rgba(109,40,217,.26) 52%)}
    mark.hub-anno.pulse{animation:hubPulse 1.2s ease 2}
    mark.hub-anno mark.hub-anno{background:linear-gradient(transparent 44%,rgba(14,116,144,.38) 44%);padding:0}
    mark.hub-anno mark.hub-anno[data-vis="private"]{background:linear-gradient(transparent 44%,rgba(214,158,46,.52) 44%)}
    mark.hub-anno mark.hub-find,mark.hub-find mark.hub-anno{padding:0}
    mark.hub-flash{background:rgba(24,95,165,.16);outline:2px solid #185FA5;border-radius:3px;
      animation:hubPulse 1.6s ease}
    @keyframes hubPulse{0%{box-shadow:0 0 0 0 rgba(24,95,165,.5)}70%{box-shadow:0 0 0 10px rgba(24,95,165,0)}100%{box-shadow:0 0 0 0 rgba(24,95,165,0)}}
  `;

  const SEPIA_CSS = `
    :root{--bg:#fbf3e2;--fg:#3b3226;--muted:#7a6a52;--line:#e4d7bc;--soft:#f6ebd5;
      --code:#f3e7ce;--accent:#8a5a18;--accent-l:#f3e3c3}
    body{background:#fbf3e2 !important;color:#3b3226 !important}
    h1,h2,h3,h4{color:#33291d !important}
    h1{border-bottom-color:#e0d0ae !important}
    h2{border-left-color:#b07a2a !important}
    a{color:#8a5a18 !important}
    blockquote{background:#f5e7cb !important;border-left-color:#c79a4b !important;color:#4a3b22 !important}
    th{background:#f0e2c4 !important}
    th,td{border-color:#e0d0ae !important}
    tr:nth-child(even) td{background:#f8efdc !important}
    code,pre{background:#f1e4c8 !important;color:#4a3b22 !important}
    pre code{background:none !important}
    img{border-color:#e0d0ae !important;filter:sepia(.16) saturate(.92)}
    hr{border-top-color:#e0d0ae !important}
    .topbar{background:rgba(251,243,226,.95) !important;border-bottom-color:#e4d7bc !important}
    .topbar a,.topbar button{background:#fbf3e2 !important;color:#8a5a18 !important;border-color:#e0d0ae !important}
    .topbar .doc-title,.zoomctl #zoomval{color:#7a6a52 !important}
    .tocbox{background:#f6ebd5 !important;border-color:#e4d7bc !important}
    .tocbox .tochd{color:#7a6a52 !important}
    .tocbox a{color:#5c4b31 !important}
    .tocbox li.l3 a{color:#7d6b4f !important}
    .tocbox a:hover{background:#f0e2c4 !important;color:#8a5a18 !important}
    .tocbox a.active{background:#f0dfbb !important;color:#7a4e12 !important;border-left-color:#b07a2a !important}
    .qa-fab{background:#fbf3e2 !important;color:#7a4e12 !important;border-color:#d9c39a !important}
    .qa-panel{background:#fbf3e2 !important;border-left-color:#e4d7bc !important;color:#3b3226 !important}
    .qa-head{background:#f6ebd5 !important;border-bottom-color:#e4d7bc !important}
    .qa-tools{border-bottom-color:#e4d7bc !important}
    .qa-tools button,.qaform-acts button,.qameta button{background:#f8efdc !important;color:#4a3b22 !important;border-color:#e0d0ae !important}
    .qaform{background:#f6ebd5 !important;border-color:#e0d0ae !important}
    .qa-ctx,.qactx{background:#f0dfbb !important;color:#7a4e12 !important}
    .qaform textarea{background:#fdf8ec !important;color:#3b3226 !important;border-color:#e0d0ae !important}
    .qaitem{background:#f8efdc !important;border-color:#e4d7bc !important;border-left-color:#c79a4b !important}
    .qaitem.done{background:#f4f0dc !important;border-left-color:#6b8f3a !important}
    .qaa{color:#4a3b22 !important}
    .qaa th{background:#f0e2c4 !important}
    .qaa th,.qaa td{border-color:#e0d0ae !important}
    .qaa code,.qaa pre{background:#f1e4c8 !important}
    .qa-x{color:#7a6a52 !important}
    ::selection{background:#e8d3a5}
    mark.hub-find{background:#f2c94c;color:#3b3226}
    mark.hub-find.current{background:#e0a020;color:#2f2618;outline-color:#8a5a18}
    mark.hub-anno{background:linear-gradient(transparent 52%,rgba(138,90,24,.3) 52%)}
    mark.hub-flash{outline-color:#8a5a18;background:rgba(138,90,24,.16)}
  `;

  const NIGHT_CSS = `
    :root{--bg:#0f1720;--fg:#d8e2ec;--muted:#93a4b5;--line:#26333f;--soft:#16212c;
      --code:#182430;--accent:#6fb2f2;--accent-l:#17324a}
    body{background:#0f1720 !important;color:#d8e2ec !important}
    h1,h2,h3,h4{color:#e8f0f8 !important}
    h1{border-bottom-color:#26333f !important}
    h2{border-left-color:#6fb2f2 !important}
    a{color:#7fbbf7 !important}
    blockquote{background:#152431 !important;border-left-color:#3e7fb8 !important;color:#c7d8e8 !important}
    th{background:#18242f !important}
    th,td{border-color:#26333f !important;color:#d8e2ec !important}
    tr:nth-child(even) td{background:#131e28 !important}
    code,pre{background:#18242f !important;color:#d8e2ec !important}
    pre code{background:none !important}
    img{border-color:#26333f !important;filter:brightness(.86) contrast(1.04)}
    hr{border-top-color:#26333f !important}
    .topbar{background:rgba(15,23,32,.95) !important;border-bottom-color:#26333f !important}
    .topbar a,.topbar button{background:#16212c !important;color:#8cc0f5 !important;border-color:#2a3947 !important}
    .topbar .doc-title,.zoomctl #zoomval{color:#93a4b5 !important}
    .tocbox{background:#141f29 !important;border-color:#26333f !important}
    .tocbox .tochd{color:#93a4b5 !important}
    .tocbox a{color:#b9c7d4 !important}
    .tocbox li.l3 a{color:#8c9cac !important}
    .tocbox a:hover{background:#1b2a37 !important;color:#8cc0f5 !important}
    .tocbox a.active{background:#17324a !important;color:#8cc0f5 !important;border-left-color:#6fb2f2 !important}
    .qa-fab{background:#16212c !important;color:#b9a7f5 !important;border-color:#3a3358 !important}
    .qa-fab .n{background:#2a2440 !important;color:#c9b8ff !important}
    .qa-mask.on{background:rgba(0,0,0,.6) !important}
    .qa-panel{background:#111a23 !important;border-left-color:#26333f !important;color:#d8e2ec !important}
    .qa-head{background:#16212c !important;border-bottom-color:#26333f !important}
    .qa-head .sub,.qa-x,.qameta{color:#93a4b5 !important}
    .qa-tools{border-bottom-color:#26333f !important}
    .qa-tools button,.qaform-acts button,.qameta button{background:#18242f !important;color:#d8e2ec !important;border-color:#2a3947 !important}
    .qaform{background:#16212c !important;border-color:#332c50 !important}
    .qa-ctx,.qactx{background:#241f3a !important;color:#c9b8ff !important}
    .qaform textarea{background:#101a24 !important;color:#d8e2ec !important;border-color:#2a3947 !important}
    .qaitem{background:#141f29 !important;border-color:#26333f !important;border-left-color:#7c6bd6 !important}
    .qaitem.done{background:#132220 !important;border-left-color:#2f9e6e !important}
    .qaq{color:#e8f0f8 !important}
    .qaa{color:#c3ceda !important}
    .qaa th{background:#18242f !important}
    .qaa th,.qaa td{border-color:#2a3947 !important}
    .qaa code,.qaa pre{background:#18242f !important;color:#d8e2ec !important}
    .qast{background:#3a2f14 !important;color:#f0c674 !important}
    .qast.done{background:#123326 !important;color:#6ee7b7 !important}
    ::selection{background:#2b4a6b}
    mark.hub-find{background:#7a5c12;color:#ffe9b0}
    mark.hub-find.current{background:#b8860b;color:#fff6e0;outline-color:#6fb2f2}
    mark.hub-anno{background:linear-gradient(transparent 52%,rgba(111,178,242,.34) 52%)}
    mark.hub-anno[data-vis="private"]{background:linear-gradient(transparent 52%,rgba(240,198,116,.34) 52%)}
    mark.hub-flash{outline-color:#6fb2f2;background:rgba(111,178,242,.2)}
  `;

  function layoutCSS() {
    const bilingual = ctx?.kind === 'bilingual';
    const widths = bilingual
      ? { normal: '1180px', wide: '1360px', full: 'none' }
      : { normal: '860px', wide: '1080px', full: 'none' };
    const width = widths[prefs.width] || widths.normal;
    const leading = { compact: '1.5', normal: '1.62', loose: '1.92' }[prefs.leading] || '1.62';
    return `main{max-width:${width} !important}body{line-height:${leading} !important}
      p,li,td,th,blockquote{line-height:${leading} !important}`;
  }

  // 站内嵌入模式：外壳已提供字号/顶部/章节/查找，正文页自带的重复控件隐藏，
  // 把固定条让出的高度还给阅读窗口；独立打开下载的 HTML 时不受影响。
  const EMBED_CSS = `
    .topbar{display:none !important}
    .qa-fab,.qa-panel,.qa-mask{display:none !important}
    [data-embed-hide]{display:none !important}
    main{padding-top:18px !important}
    html{scroll-padding-top:20px !important}
    .tocbox{top:12px !important;max-height:calc(100vh - 28px) !important}
    main > p.hub-entitle{font-size:15px !important;color:var(--muted) !important;margin:0 0 6px !important}
    main > p.hub-entitle strong{font-weight:600 !important}
    main > p.hub-scope{font-size:12px !important;line-height:1.6 !important;color:var(--muted) !important;
      margin:0 0 10px !important;padding:7px 10px !important;border-left:3px solid #E0A33E !important;
      background:var(--soft) !important;border-radius:0 8px 8px 0 !important}
    .bi-row,.bi-pair{display:grid;grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);gap:0 28px;align-items:start;
      margin:0;padding:10px 12px;border-bottom:1px solid #EEF2F6;border-radius:8px}
    .bi-row:hover,.bi-pair:hover{background:#F8FAFC}
    .bi-row>p,.bi-pair>p,.bi-row>.bi-en,.bi-row>.bi-zh{margin:0 !important;padding-top:0 !important;padding-bottom:0 !important;min-width:0}
    .bi-pair .bi-en,.bi-row .bi-en{color:inherit;font-size:14.5px}
    .bi-pair .bi-zh,.bi-row .bi-zh{border-left:1px solid #EEF2F6;padding-left:24px !important;font-size:15px}
    .bi-pair .bi-zh strong,.bi-row .bi-zh strong{color:inherit}
    .hub-bi-head{display:grid;grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);gap:0 28px;
      padding:6px 12px;margin:8px 0 2px;color:var(--muted,#6b7280);font-size:11.5px;letter-spacing:.04em;
      border-bottom:1px solid #EEF2F6}
    .hub-bi-head span:last-child{padding-left:24px}
    .bi-row.bi-heading,.bi-heading{grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);gap:0 28px}
    .bi-row.bi-heading h2,.bi-row.bi-heading h3{margin-top:0 !important}
    .bi-figure,.bi-glossary figure{max-width:100% !important;margin:18px 0 !important}
    .bi-figure figcaption{max-width:100% !important}
    .bi-glossary{margin-top:26px;padding-top:10px;border-top:1px solid #EEF2F6}
    .bi-glossary table{width:100%}
    @media (max-width:860px){
      .bi-row,.bi-pair,.bi-row.bi-heading,.bi-heading{grid-template-columns:1fr;gap:6px;padding:10px 0;border-radius:0}
      .bi-row .bi-zh,.bi-pair .bi-zh{border-left:0;padding-left:0 !important;padding-top:6px !important}
      .hub-bi-head{display:none}
    }
    /* 上传页自带固定目录/为右侧预留 margin；嵌入后统一居中并隐藏重复目录 */
    body.hub-embed-upload .toc{display:none !important}
    body.hub-embed-upload .topbar{display:none !important}
    @media (min-width:1000px){
      body.hub-embed-upload main{margin-left:auto !important;margin-right:auto !important;transform:none !important}
    }
    h2,h3{scroll-margin-top:14px !important}
    img.hub-zoomable{cursor:zoom-in}
    .hub-tbl{overflow-x:auto;max-width:100%;margin:10px 0;border-radius:8px;
      scrollbar-width:thin;scrollbar-color:var(--accent) var(--soft)}
    .hub-tbl::-webkit-scrollbar{height:6px}
    .hub-tbl::-webkit-scrollbar-track{background:var(--soft);border-radius:4px}
    .hub-tbl::-webkit-scrollbar-thumb{background:var(--accent);border-radius:4px}
    .hub-tbl table{margin:0 !important;min-width:520px}
    .hub-tbl-hint{display:flex;align-items:center;gap:7px;margin:-2px 0 10px !important;
      font-size:11px !important;color:var(--muted) !important;letter-spacing:.02em}
    .hub-tbl-hint::before,.hub-tbl-hint::after{content:"";flex:0 0 16px;height:1px;background:currentColor;opacity:.45}
    .hub-tbl-hint[hidden]{display:none !important}
    @media (max-width:600px){
      main{padding:12px 13px 40px !important}
      main > p.hub-entitle{font-size:13px !important;margin-bottom:5px !important}
      main > p.hub-scope{font-size:11.5px !important;padding:6px 8px !important;margin-bottom:8px !important}
      h2{font-size:17px !important;margin-top:18px !important}
      h3{font-size:15px !important}
      .hub-tbl table{min-width:480px}
    }
  `;

  function inject() {
    const d = doc();
    if (!d || !d.head) return false;
    let style = d.getElementById('hub-reader-prefs');
    if (!style) {
      style = d.createElement('style');
      style.id = 'hub-reader-prefs';
      d.head.appendChild(style);
    }
    const theme = prefs.theme === 'sepia' ? SEPIA_CSS : prefs.theme === 'night' ? NIGHT_CSS : '';
    style.textContent = `${MARK_CSS}\n${EMBED_CSS}\n${layoutCSS()}\n${theme}`;
    syncTblHints();
    return true;
  }

  // ---------- 嵌入首屏减法与图表增强 ----------
  // 重复标题 / 作者行 / 死链让位给外壳头；材料范围抄送外壳「文献信息」；
  // 宽表包进独立横滑区；插图可点开原尺寸。只加属性与包装、不改文本顺序，锚点不偏移。

  let frontMatter = { scope: '' };

  function prepEmbed() {
    const root = mainEl();
    if (!root) return frontMatter;
    frontMatter = { scope: '' };
    const h1 = root.querySelector('h1');
    if (h1) h1.setAttribute('data-embed-hide', '1');
    const firstH2 = root.querySelector('h2');
    Array.from(root.children).forEach((el) => {
      if (firstH2 && el === firstH2) return;
      if (el.tagName === 'P') {
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (/^材料范围/.test(text)) { frontMatter.scope = text; el.classList.add('hub-scope'); return; }
        if (/打开原文\s*PDF/.test(text)) { el.setAttribute('data-embed-hide', '1'); return; }
        if (/·\s*(19|20)\d{2}\s*·/.test(text) && text.length < 160) { el.setAttribute('data-embed-hide', '1'); return; }
        if (!root.querySelector('p.hub-entitle') && el.children.length === 1
          && el.firstElementChild.tagName === 'STRONG' && text.length > 24) el.classList.add('hub-entitle');
      }
      if (el.tagName === 'HR' && firstH2 && el.nextElementSibling === firstH2) el.setAttribute('data-embed-hide', '1');
    });
    const d = doc();
    root.querySelectorAll('table').forEach((t) => {
      if (t.parentElement && t.parentElement.classList.contains('hub-tbl')) return;
      const wrap = d.createElement('div');
      wrap.className = 'hub-tbl';
      t.parentNode.insertBefore(wrap, t);
      wrap.appendChild(t);
      const hint = d.createElement('div');
      hint.className = 'hub-tbl-hint';
      hint.setAttribute('data-hub-ui', '1');
      hint.textContent = '⇄ 表格较宽 · 左右滑动查看完整内容';
      wrap.parentNode.insertBefore(hint, wrap.nextSibling);
    });
    root.querySelectorAll('img').forEach((img) => {
      img.classList.add('hub-zoomable');
      if (!img.title) img.title = '点开查看原尺寸与图注';
      // 弱 alt（只有「图 1」）用图注补足，读屏至少能听到比较对象与主要现象。
      const alt = (img.getAttribute('alt') || '').trim();
      if (alt.length < 12) {
        const caption = figureInfo(img).caption;
        if (caption) img.setAttribute('alt', caption.slice(0, 180));
      }
    });
    // 英文段落补 lang="en"，读屏按语言切换发音。
    root.querySelectorAll('p, li, blockquote, td, th').forEach((el) => {
      if (el.hasAttribute('lang')) return;
      const text = (el.textContent || '').trim();
      if (text.length < 40) return;
      const cjk = (text.match(/[一-鿿]/g) || []).length;
      if (cjk / text.length < 0.08 && /[A-Za-z]{4,}/.test(text)) el.setAttribute('lang', 'en');
    });
    // 中英对照：仅把紧邻的 EN/ZH 段落并排；夹在中间的图注/讲解框保持全宽。
    const stripBiPrefix = (el) => {
      // 旧样板把标签写成 <strong>EN</strong>：…，先移除标签节点，再清掉紧随的冒号。
      const firstEl = el.firstElementChild;
      if (firstEl && firstEl.tagName === 'STRONG' && /^(EN|ZH)$/i.test((firstEl.textContent || '').trim())) {
        firstEl.remove();
        for (const n of Array.from(el.childNodes || [])) {
          if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
          n.nodeValue = n.nodeValue.replace(/^\s*[：:]\s*/, '');
          break;
        }
        return;
      }
      for (const n of Array.from(el.childNodes || [])) {
        if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
        n.nodeValue = n.nodeValue.replace(/^\s*(EN|ZH)\s*[：:]\s*/i, '');
        break;
      }
    };
    const paragraphs = Array.from(root.querySelectorAll('p'));
    const d2 = doc();
    for (const pEl of paragraphs) {
      if (!pEl.isConnected || !d2) continue;
      const text = (pEl.textContent || '').trim();
      if (!/^EN\s*[：:]/.test(text)) continue;
      const twin = pEl.nextElementSibling;
      if (!twin || twin.tagName !== 'P' || !/^ZH\s*[：:]/.test((twin.textContent || '').trim())) continue;
      const wrap = d2.createElement('div');
      wrap.className = 'bi-pair';
      pEl.parentNode.insertBefore(wrap, pEl);
      wrap.appendChild(pEl);
      wrap.appendChild(twin);
      pEl.classList.add('bi-en');
      twin.classList.add('bi-zh');
    }
    // 无论是否成功配对，都去掉旧的 EN/ZH 标签，避免正文噪音。
    root.querySelectorAll('p').forEach((el) => {
      if (/^(EN|ZH)\s*[：:]/i.test((el.textContent || '').trim()) ||
          (el.firstElementChild && el.firstElementChild.tagName === 'STRONG' &&
           /^(EN|ZH)$/i.test((el.firstElementChild.textContent || '').trim()))) {
        stripBiPrefix(el);
      }
    });
    // 新的语义化双栏格式（.bi-row）不需要改写正文，只补轻量列头。
    const firstBi = root.querySelector('.bi-row, .bi-pair');
    if (firstBi && !root.querySelector('.hub-bi-head')) {
      const head = d2.createElement('div');
      head.className = 'hub-bi-head';
      head.setAttribute('data-hub-ui', '1');
      head.innerHTML = '<span>原文 · EN</span><span>中文译文 · ZH</span>';
      firstBi.parentNode.insertBefore(head, firstBi);
    }
    syncTblHints();
    return frontMatter;
  }

  // 触屏设备的横滑滚动条会自动隐去：仅在真的溢出时给出滑动提示，避免空提示噪音。
  function syncTblHints() {
    const root = mainEl();
    if (!root) return;
    root.querySelectorAll('.hub-tbl').forEach((wrap) => {
      const hint = wrap.nextElementSibling;
      if (!hint || !hint.classList.contains('hub-tbl-hint')) return;
      hint.hidden = wrap.scrollWidth <= wrap.clientWidth + 2;
    });
  }

  function figureInfo(img) {
    let caption = '';
    let prev = (img.closest('p') || img).previousElementSibling;
    while (prev) {
      if (/^H[23]$/.test(prev.tagName)) { caption = (prev.textContent || '').replace(/\s+/g, ' ').trim(); break; }
      prev = prev.previousElementSibling;
    }
    if (!caption) {
      let next = (img.closest('p') || img).nextElementSibling;
      while (next) {
        const t = (next.textContent || '').replace(/\s+/g, ' ').trim();
        if (/^(图\s*\d|Fig)/.test(t)) { caption = t; break; }
        next = next.nextElementSibling;
      }
    }
    return { src: img.currentSrc || img.src, caption: caption || img.getAttribute('alt') || '' };
  }

  // ---------- 文本索引与范围包装 ----------

  function buildIndex(root) {
    const d = root.ownerDocument;
    const nodes = [];
    let raw = '';
    const walker = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!n.nodeValue) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        // 保留空白节点（跨 inline 元素的词边界）与已有 mark 内的文字，
        // 否则落在标注内部的锚文本 / 查找词会被漏掉。
        if (!p || p.closest('script,style,noscript,[data-embed-hide],[data-hub-ui]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let node;
    while ((node = walker.nextNode())) {
      nodes.push({ node, start: raw.length, end: raw.length + node.nodeValue.length });
      raw += node.nodeValue;
    }
    let norm = '';
    const map = [];
    let spaceStart = -1;
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      if (/\s/.test(ch)) { if (spaceStart < 0) spaceStart = i; continue; }
      if (spaceStart >= 0 && norm.length) { norm += ' '; map.push(spaceStart); spaceStart = -1; }
      norm += ch;
      map.push(i);
    }
    return { nodes, raw, norm, map, lower: norm.toLowerCase() };
  }

  const normQuery = (q) => String(q || '').replace(/\s+/g, ' ').trim().toLowerCase();

  function findRanges(index, query, limit = 400) {
    const needle = normQuery(query);
    if (!needle) return [];
    const out = [];
    let at = index.lower.indexOf(needle);
    while (at >= 0 && out.length < limit) {
      const start = index.map[at];
      const end = index.map[at + needle.length - 1] + 1;
      if (end > start) out.push({ start, end });
      at = index.lower.indexOf(needle, at + needle.length);
    }
    return out;
  }

  function wrapRange(index, range, makeMark) {
    const parts = index.nodes.filter((e) => e.end > range.start && e.start < range.end);
    const made = [];
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const entry = parts[i];
      const s = Math.max(0, range.start - entry.start);
      const e = Math.min(entry.node.nodeValue.length, range.end - entry.start);
      if (e <= s || !entry.node.parentNode) continue;
      let target = entry.node;
      if (s > 0) target = entry.node.splitText(s);
      if (e - s < target.nodeValue.length) target.splitText(e - s);
      const mark = makeMark();
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
      made.push(mark);
    }
    return made;
  }

  function unwrap(mark) {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }

  // ---------- 查找 ----------

  function clearFind() {
    const d = doc();
    if (d) d.querySelectorAll('mark.hub-find').forEach(unwrap);
    findMarks = [];
    findIndex = -1;
    findQuery = '';
  }

  function focusMark(mark) {
    if (!mark) return;
    mark.classList.add('current');
    try { mark.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { mark.scrollIntoView(); }
  }

  function find(query) {
    clearFind();
    const root = mainEl();
    if (!root || !String(query || '').trim()) return { count: 0, index: -1 };
    const index = buildIndex(root);
    const ranges = findRanges(index, query);
    for (let i = ranges.length - 1; i >= 0; i -= 1) {
      wrapRange(index, ranges[i], () => {
        const m = doc().createElement('mark');
        m.className = 'hub-find';
        return m;
      });
    }
    findMarks = Array.from(root.querySelectorAll('mark.hub-find'));
    findQuery = query;
    findIndex = findMarks.length ? 0 : -1;
    if (findIndex >= 0) focusMark(findMarks[0]);
    return { count: findMarks.length, index: findIndex };
  }

  function findStep(dir) {
    if (!findMarks.length) return { count: 0, index: -1 };
    findMarks.forEach((m) => m.classList.remove('current'));
    findIndex = (findIndex + dir + findMarks.length) % findMarks.length;
    focusMark(findMarks[findIndex]);
    return { count: findMarks.length, index: findIndex };
  }

  // ---------- 锚定笔记高亮与定位 ----------

  function clearAnnos() {
    const d = doc();
    if (d) d.querySelectorAll('mark.hub-anno').forEach(unwrap);
    annoMarks = [];
  }

  function highlightNotes(notes) {
    clearAnnos();
    const root = mainEl();
    if (!root || !Array.isArray(notes)) return 0;
    const anchored = notes.filter((n) => n && n.anchor && String(n.anchor).trim());
    if (!anchored.length) return 0;
    // 逐条独立建索引再包装：锚文本可能整段落在已有标注内部（嵌套 mark），
    // 共用一份旧索引会因 splitText 偏移失效而漏标，导致「定位原文」找不到。
    let wrapped = 0;
    anchored.forEach((n) => {
      const index = buildIndex(root);
      const ranges = findRanges(index, n.anchor, 1);
      if (!ranges.length) return;
      wrapRange(index, ranges[0], () => {
        const m = doc().createElement('mark');
        m.className = 'hub-anno';
        m.dataset.noteId = n.id;
        m.dataset.vis = n.visibility === 'private' ? 'private' : 'group';
        if (n.color) m.dataset.color = n.color;
        m.title = `${n.owner_name || '组员'} 的标注：点击查看笔记`;
        return m;
      });
      wrapped += 1;
    });
    annoMarks = Array.from(root.querySelectorAll('mark.hub-anno'));
    // 计数按「成功锚定的笔记条数」而非 mark 元素数：嵌套标注不会把数字翻倍。
    return wrapped;
  }

  function pulse(mark) {
    if (!mark) return;
    mark.classList.remove('pulse');
    void mark.offsetWidth;
    mark.classList.add('pulse');
    // 长距离平滑滚动可能超过 1.5s，提示保留到滚动落位之后。
    setTimeout(() => mark.classList.remove('pulse'), 2600);
  }

  function locateNote(id) {
    // 一条摘记可能因跨粗体/斜体被拆成多个 mark；定位时整组一起脉冲。
    const marks = annoMarks.filter((m) => m.dataset.noteId === id);
    if (marks.length) {
      const mark = marks[0];
      try { mark.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { mark.scrollIntoView(); }
      marks.forEach(pulse);
      return true;
    }
    const note = (ctx?.notes || []).find((n) => n.id === id);
    return note ? locateAnchor(note.anchor) : false;
  }

  function locateAnchor(anchor) {
    const root = mainEl();
    const text = String(anchor || '').trim();
    if (!root || !text) return false;
    if (flashMark) { unwrap(flashMark); flashMark = null; }
    clearTimeout(flashTimer);
    const index = buildIndex(root);
    const ranges = findRanges(index, text, 1);
    if (!ranges.length) return false;
    const made = wrapRange(index, ranges[0], () => {
      const m = doc().createElement('mark');
      m.className = 'hub-flash';
      return m;
    });
    flashMark = made[0] || null;
    if (flashMark) {
      try { flashMark.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { flashMark.scrollIntoView(); }
      flashTimer = setTimeout(() => { if (flashMark) { unwrap(flashMark); flashMark = null; } }, 4200);
    }
    return true;
  }

  // ---------- 目录与进度 ----------

  function readOutline() {
    const root = mainEl();
    if (!root) return [];
    return Array.from(root.querySelectorAll('h2[id],h3[id]')).map((h) => ({
      id: h.id,
      text: (h.textContent || '').replace(/\s+/g, ' ').trim(),
      level: h.tagName === 'H3' ? 3 : 2,
    })).filter((i) => i.text);
  }

  function scrollState() {
    const d = doc();
    if (!d) return { pct: 0, top: 0 };
    const el = d.scrollingElement || d.documentElement;
    const max = el.scrollHeight - el.clientHeight;
    return { pct: max > 0 ? clamp(el.scrollTop / max, 0, 1) : 0, top: el.scrollTop };
  }

  function updateActive() {
    const root = mainEl();
    if (!root) return;
    // 与正文页目录的 IntersectionObserver 观察带一致（顶部 60px 到视口 30%），
    // 保证外壳「当前章节」与右侧目录高亮同一节。
    const vh = doc()?.defaultView?.innerHeight || 800;
    const limit = Math.max(96, Math.min(240, Math.round(vh * 0.3)));
    let current = '';
    root.querySelectorAll('h2[id],h3[id]').forEach((h) => {
      if (h.getBoundingClientRect().top <= limit) current = h.id;
    });
    // 正文脚本被 CSP/沙箱禁用后，右侧目录高亮改由外壳同步，保持与「当前章节」一致。
    const toc = doc()?.getElementById('tocbox') || doc()?.querySelector('.tocbox, .toc');
    if (toc) {
      toc.querySelectorAll('a[href^="#"]').forEach((a) => {
        a.classList.toggle('active', !!current && a.getAttribute('href') === `#${current}`);
      });
    }
    if (current !== activeSection) {
      activeSection = current;
      ctx?.onActiveSection?.(current);
    }
  }

  function onScroll() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      const { pct } = scrollState();
      ctx?.onProgress?.(pct);
      updateActive();
      hideBubble();
      clearTimeout(posTimer);
      posTimer = setTimeout(() => {
        if (!ctx) return;
        try { localStorage.setItem(posKey(ctx.paperId, ctx.kind), JSON.stringify({ pct, t: Date.now() })); } catch {}
      }, 500);
    });
  }

  function seek(pct, instant = false) {
    const d = doc();
    if (!d) return;
    const el = d.scrollingElement || d.documentElement;
    const max = el.scrollHeight - el.clientHeight;
    const top = clamp(pct, 0, 1) * max;
    // 正文页 html 带 scroll-behavior:smooth；恢复位置要一步到位，不做长动画。
    try { el.scrollTo({ top, behavior: instant ? 'instant' : 'smooth' }); } catch { el.scrollTop = top; }
  }

  function toTop() {
    const d = doc();
    if (!d) return;
    try { (d.scrollingElement || d.documentElement).scrollTo({ top: 0, behavior: 'smooth' }); } catch { d.documentElement.scrollTop = 0; }
  }

  function gotoSection(id) {
    const d = doc();
    const target = d && d.getElementById(id);
    if (!target) return false;
    try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { target.scrollIntoView(); }
    return true;
  }

  function lastPosition(paperId, kind) {
    try {
      const raw = localStorage.getItem(posKey(paperId, kind)) || localStorage.getItem(legacyPosKey(paperId, kind));
      const saved = JSON.parse(raw || 'null');
      return saved && typeof saved.pct === 'number' ? saved : null;
    } catch { return null; }
  }

  function restorePosition() {
    const saved = lastPosition(ctx.paperId, ctx.kind);
    if (!saved || saved.pct < 0.03) return 0;
    seek(saved.pct, true);
    return saved.pct;
  }

  // ---------- 字号（正文脚本禁用后由外壳直接控制） ----------

  function currentZoom() {
    if (zoomFactor == null) {
      const saved = parseFloat((() => { try { return localStorage.getItem(ZOOM_KEY); } catch { return ''; } })() || '1');
      zoomFactor = Number.isFinite(saved) ? Math.min(1.8, Math.max(0.6, saved)) : 1;
    }
    return zoomFactor;
  }

  function applyZoom() {
    const d = doc();
    if (!d) return;
    const main = d.querySelector('main');
    if (main) main.style.zoom = String(currentZoom());
    const label = d.getElementById('zoomval');
    if (label) label.textContent = `${Math.round(currentZoom() * 100)}%`;
  }

  function zoomLabel() {
    return `${Math.round(currentZoom() * 100)}%`;
  }

  function resetZoom() {
    zoomFactor = 1;
    try { localStorage.setItem(ZOOM_KEY, '1'); } catch {}
    applyZoom();
    return zoomLabel();
  }

  function zoom(delta) {
    zoomFactor = Math.round(Math.min(1.8, Math.max(0.6, currentZoom() + (delta > 0 ? 0.1 : -0.1))) * 100) / 100;
    try { localStorage.setItem(ZOOM_KEY, String(zoomFactor)); } catch {}
    applyZoom();
    return zoomLabel();
  }

  function zoomValue() {
    return currentZoom();
  }

  // ---------- 选区标注气泡 ----------

  function ensureBubble() {
    const wrap = frame && frame.parentElement;
    if (!wrap) return null;
    if (bubble && bubble.isConnected && bubble.parentElement === wrap) return bubble;
    bubble = document.createElement('div');
    bubble.className = 'anno-bubble';
    bubble.setAttribute('role', 'toolbar');
    bubble.setAttribute('aria-label', '选区标注');
    wrap.appendChild(bubble);
    return bubble;
  }

  function hideBubble() {
    if (bubble) bubble.classList.remove('show');
  }

  function selectionInfo() {
    const d = doc();
    if (!d) return null;
    const sel = d.getSelection ? d.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = String(sel.toString() || '').replace(/\s+/g, ' ').trim();
    if (text.length < 2) return null;
    const root = mainEl();
    const range = sel.getRangeAt(0);
    if (root && !root.contains(range.commonAncestorContainer)) return null;
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;
    return { text, rect };
  }

  function showBubble() {
    const info = selectionInfo();
    if (!info) { hideBubble(); return; }
    const node = ensureBubble();
    if (!node) return;
    pendingAnchor = [...info.text].slice(0, 480).join('');
    node.innerHTML = ctx?.me
      ? `<button type="button" data-action="anno-note" title="把选区作为引文写进笔记">＋ 摘记</button>
         <button type="button" data-action="anno-highlight" title="仅高亮，稍后再写想法">🖍 高亮</button>
         <span class="anno-colors" role="group" aria-label="高亮颜色">
           ${[['teal','青色'],['green','绿色'],['blue','蓝色'],['pink','粉色'],['purple','紫色']].map(([c, l]) => `<button type="button" class="anno-color color-${c}" data-action="anno-highlight" data-color="${c}" title="高亮：${l}"></button>`).join('')}
         </span>
         <span class="anno-len">${[...info.text].length} 字</span>`
      : `<button type="button" data-action="anno-login">登录后标注这段</button>`;
    const wrap = frame.parentElement;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    node.classList.add('show');
    const bw = node.offsetWidth || 190;
    const bh = node.offsetHeight || 40;
    const left = clamp(info.rect.left + info.rect.width / 2 - bw / 2, 8, Math.max(8, w - bw - 8));
    let top = info.rect.bottom + 10;
    if (top + bh > h - 8) top = Math.max(8, info.rect.top - bh - 10);
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(top)}px`;
  }

  function takeAnchor() {
    const value = pendingAnchor;
    return value;
  }

  function clearAnchor() { pendingAnchor = ''; hideBubble(); }

  function onSelectionChange() {
    clearTimeout(selTimer);
    selTimer = setTimeout(showBubble, 160);
  }

  // ---------- 绑定 ----------

  function addDocListener(type, handler, options) {
    boundDoc.addEventListener(type, handler, options);
    docListeners.push([type, handler, options]);
  }

  function onDocClick(event) {
    const img = event.target.closest && event.target.closest('img.hub-zoomable');
    if (img) {
      event.preventDefault();
      hideBubble();
      ctx?.onFigure?.(figureInfo(img));
      return;
    }
    const mark = event.target.closest && event.target.closest('mark.hub-anno');
    if (mark) {
      event.preventDefault();
      pulse(mark);
      ctx?.onAnnoClick?.(mark.dataset.noteId);
      return;
    }
    setTimeout(() => { if (!selectionInfo()) hideBubble(); }, 0);
  }

  function onDocKeydown(event) {
    const tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target.isContentEditable) return;
    if (event.key === 'Escape') {
      if (findMarks.length) { clearFind(); ctx?.onFindCleared?.(); }
      hideBubble();
      ctx?.onEscape?.();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '/' || event.key === 'f' || event.key === 'F' || event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      ctx?.onShortcut?.(event.key.toLowerCase());
    }
  }

  function onLoad() {
    const d = doc();
    if (!d || !d.body || !d.querySelector('main')) return false;
    boundDoc = d;
    inject();
    prepEmbed();
    applyZoom();
    outlineItems = readOutline();
    ctx?.onOutline?.(outlineItems);
    const wrapped = highlightNotes(ctx?.notes || []);
    addDocListener('scroll', onScroll, { passive: true });
    addDocListener('wheel', (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1 : -1);
      ctx?.onZoom?.(zoomLabel());
    }, { passive: false });
    addDocListener('click', onDocClick);
    addDocListener('mouseup', onSelectionChange);
    addDocListener('keyup', onSelectionChange);
    addDocListener('keydown', onDocKeydown);
    const restored = restorePosition();
    const { pct } = scrollState();
    ctx?.onProgress?.(pct);
    updateActive();
    ctx?.onReady?.({ zoom: zoomLabel(), restored, annotations: wrapped });
    return true;
  }

  function attach(frameEl, context) {
    dispose();
    frame = frameEl;
    ctx = context;
    if (!frame) return;
    frame.addEventListener('load', () => { onLoad(); });
    const d = doc();
    if (d && d.readyState === 'complete' && d.querySelector('main')) onLoad();
  }

  function dispose() {
    clearTimeout(posTimer);
    clearTimeout(selTimer);
    clearTimeout(flashTimer);
    if (scrollRaf) { cancelAnimationFrame(scrollRaf); scrollRaf = 0; }
    if (boundDoc) {
      docListeners.forEach(([type, handler, options]) => {
        try { boundDoc.removeEventListener(type, handler, options); } catch {}
      });
    }
    docListeners.length = 0;
    boundDoc = null;
    if (bubble && bubble.parentElement) bubble.parentElement.removeChild(bubble);
    bubble = null;
    findMarks = [];
    findIndex = -1;
    findQuery = '';
    annoMarks = [];
    flashMark = null;
    outlineItems = [];
    activeSection = '';
    pendingAnchor = '';
    frame = null;
    ctx = null;
  }

  // 偏好切换会重排正文：先记住视口顶部所在的块，注入后把它放回同一偏移，
  // 保证「换主题 / 换版心 / 换行距」都停在当前段落。
  function captureAnchor() {
    const d = doc();
    const root = mainEl();
    if (!d || !root) return null;
    const el = d.scrollingElement || d.documentElement;
    if (el.scrollTop <= 2) return { top: 0 };
    const nodes = root.querySelectorAll('h2,h3,h4,p,li,blockquote,pre,.hub-tbl,img');
    for (const n of nodes) {
      const r = n.getBoundingClientRect();
      if (!r.height) continue;
      if (r.bottom <= 6) continue;
      return { el: n, offset: r.top };
    }
    return { top: el.scrollTop };
  }

  function restoreAnchor(anchor) {
    if (!anchor) return;
    const d = doc();
    if (!d) return;
    const el = d.scrollingElement || d.documentElement;
    if (anchor.top != null) { el.scrollTop = anchor.top; return; }
    if (!anchor.el || !anchor.el.isConnected) return;
    const r = anchor.el.getBoundingClientRect();
    el.scrollTop += r.top - anchor.offset;
  }

  function setPref(key, value) {
    if (key === 'theme' && THEMES[value]) prefs.theme = value;
    else if (key === 'width' && WIDTHS[value]) prefs.width = value;
    else if (key === 'leading' && LEADINGS[value]) prefs.leading = value;
    else return prefs;
    savePrefs();
    const anchor = captureAnchor();
    inject();
    restoreAnchor(anchor);
    return prefs;
  }

  function cycleTheme() {
    const order = ['paper', 'sepia', 'night'];
    const next = order[(order.indexOf(prefs.theme) + 1) % order.length];
    return setPref('theme', next);
  }

  function setNotes(notes) {
    if (ctx) ctx.notes = notes;
    return highlightNotes(notes);
  }

  function refreshOutline() {
    outlineItems = readOutline();
    ctx?.onOutline?.(outlineItems);
    return outlineItems;
  }

  window.addEventListener('resize', () => { hideBubble(); syncTblHints(); });

  return {
    THEMES, WIDTHS, LEADINGS,
    get prefs() { return { ...prefs }; },
    get findQuery() { return findQuery; },
    get findState() { return { count: findMarks.length, index: findIndex }; },
    get outline() { return outlineItems.slice(); },
    get activeSection() { return activeSection; },
    get frontMatter() { return { ...frontMatter }; },
    attach, dispose, setPref, cycleTheme, setNotes, refreshOutline, setUserScope,
    find, findStep, clearFind, locateNote, locateAnchor,
    zoom, resetZoom, zoomLabel, zoomValue, applyZoom, seek, toTop, gotoSection, lastPosition,
    takeAnchor, clearAnchor, hideBubble, showBubble,
    progress: () => scrollState().pct,
  };
})();