# 精读上传 · 通用流程（组员 / AI 均可复现）

适用：真实组员用 Qoder 产出「中文精读.html（+ 中英对照.html）」后，**不经过管理员审批**直接进网站的个人文献库。使用 **HUB_KEY** 时固定进私人库；改用 `HUB_USER/HUB_PASS` 会话上传且加 `--share-public` 才同步公共库。演示账号只读，不能上传。

## 0. AI 专用密钥（推荐，组员不再交出密码）
- 阅读台 →「AI 自动上传密钥」→ 生成一次（只显示一次）。密钥只能：上传私人精读、回读自己的上传；不能推荐/编辑/管理。
- 使用：
```bash
HUB_KEY=hub_xxx node scripts/upload-paper.mjs --explain ... --title ... --category ...
```
- 用密钥上传时 `--share-public` 会被服务端忽略，稿件强制留在私人库；上传后自动进「阅读台 → 待查看」（未读），读完由本人决定是否推荐。
- 撤销：同一卡片点「撤销」，立即失效。

## 0.1 前提
- **一次交付两份 HTML**：`中文精读` 必填，`中英对照` 应同时提供。只传 explain 会出现“只有中文精读、没有中英对照”的条目；已有条目可用 `--paper-id <id> --bilingual ...` 只补对照。
- 站点：`https://paper-collab-hub-yo5w5406w0q.qoder.zone`（本地调试用 `--base http://127.0.0.1:8787`）。
- 账号：使用**自己的真实组员账号**（环境变量 `HUB_USER` / `HUB_PASS`），不要用 admin 代传。测试窗口内仍可使用 123456 等初始弱口令；**2027-11-30 23:59 后**服务端会阻断弱口令登录，届时请由管理员在「成员管理」重置为 10 位以上强口令。
- 文件要求：两份 HTML 各自 ≤ 2.2MB，合计 ≤ 5.5MB；必须自包含（样式、图片 data URI，不依赖外部脚本/外链图片）。服务端会清洗 `script/iframe/on* 事件/javascript:` 等危险内容，并对正文下发禁脚本 CSP；正文页不会执行任何脚本。

## 1. 单篇上传（推荐）
```bash
cd 课题组文献协作库
HUB_USER=liyonghao HUB_PASS=****** \
node scripts/upload-paper.mjs \
  --explain "out/2025_Thompson/中文精读.html" \
  --bilingual "out/2025_Thompson/中英对照.html" \
  --title "BirdNET 识别精度与群落组成的后处理框架" \
  --category "评估、泛化与校准" \
  --authors "Thompson, Ducey, Gunn & Rowe" \
  --year 2025 --venue "Ibis 167(2): 530–542" --doi "10.1111/ibi.13357" \
  --coverage "关键段落 + 摘要/图表题注对照"
```
- 默认进**私人文献库**（仅本人与管理员可见）。`HUB_KEY` 上传固定私人；使用 `HUB_USER/HUB_PASS` 时加 `--share-public` 才会同步公共库。
- 如该精读来自某条投稿，加 `--submission <投稿ID>`，上传成功后该投稿自动变「已上架」并关联这篇文献。
- 脚本会做：登录 → 检查 HTML/体积 → 幂等上传（失败自动重试 3 次）→ **回读正文 + 检查列表出现** → 输出 `{id, contentStatus, bytes, listed, ok}`。只有 `ok:true` 才算成功。

## 2. 批量上传（多篇）
`papers.json`：
```json
{
  "papers": [
    {
      "title": "PANNs：大规模预训练音频神经网络",
      "category": "音频表征与预训练",
      "authors": "Kong et al.", "year": 2020,
      "docs": { "explain": "out/panns/中文精读.html", "bilingual": "out/panns/中英对照.html" }
    }
  ]
}
```
```bash
HUB_USER=liyonghao HUB_PASS=****** node scripts/upload-paper.mjs --manifest papers.json
```
- 逐篇串行，单篇失败不影响后续；最终输出 `{ok, failed, results}`，失败条目保留错误原因，修好后可只重跑失败项。
- 每篇都带独立幂等键；网络超时重试不会产生重复条目。

## 3. 给 AI 的固定交接指令（复制给任何组员的 Qoder）
> 1) 按课题组体例产出 `中文精读.html` 与 `中英对照.html`（自包含、≤2.2MB/份，材料范围置顶，h2#secN 锚点）；
> 2) 把文件放到 `out/<论文短名>/`；
> 3) 运行：
> `HUB_USER=<我的账号> HUB_PASS=<我的密码> node scripts/upload-paper.mjs --explain ... --bilingual ... --title ... --category ... --authors ... --year ... --venue ... --doi ... --coverage ...`
> 4) 只有脚本输出 `"ok": true` 才算交付完成；失败按错误信息修正后重跑（同一篇会复用幂等键）。

## 4. 验收清单
- 脚本输出 `ok:true`、`contentStatus:200`、`listed:true`；
- 登录 → 文献库 →「我的文献库」能看到该篇；打开无脚本、图片完整、宽表可横滑；
- 勾选共享的，再切到「公共文献库」确认可见；
- 若来自投稿，检查「我的投稿」状态为「已上架」且能点「打开精读」。

## 5. 常见失败与处理
| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `登录失败` | 密码错 / 账号被禁用 | 用本人账号重登；管理员重置后首登会要求改密 |
| `payload_too_large` / 413 | 单份 >2.2MB 或合计 >5.5MB | 压缩图片/拆分，先只传中文精读 |
| 403 `origin_forbidden` | 直连 API 少了 Origin 或域名不在白名单 | 脚本已带 Origin；新域名需更新 `functions/http.mjs` 并重新发布 |
| `invalid_input` | 缺 title/category/HTML 不是 HTML | 检查参数与文件编码（UTF-8） |
| `ok:false` / 重试失败 | 网络或服务波动 | 保留同一篇文件重跑；不要换标题另建，避免重复 |
| 重复条目 | 同一篇被不同标题上传过 | 目前无“替换正文”，需删条目重传（可后续补 PUT 接口） |

## 6. 安全与容量
- 每个组员用**自己的账号与自己的 Qoder 额度**；脚本不接触他人的凭据。
- 正文存数据库 `paper_docs`，列表接口不加载正文；单篇 0.25–0.55MB，75 篇约 20–40MB，属可控范围。
- 只允许组员上传自己有权使用的原文衍生内容；共享到公共库前先自查版权与材料范围。


## 6. 补齐/更新已有文献的中英对照
```bash
HUB_KEY=hub_xxx node scripts/upload-paper.mjs   --paper-id <文献ID> --explain "中文精读.html" --bilingual "中英对照.html"   --title "论文标题" --category "分类"
```
也可以只传 `--bilingual`（不传 explain）补齐缺失版本。网页上：文献页出现“本条目只有中文精读”时，作者/管理员点“补齐中英对照”。

### 中英对照 HTML 结构约定（AI 生成时遵循）
- 顶部一行列头：`原文 · EN` ｜ `中文译文 · ZH`。
- 标题、正文段落、列表统一用 `<div class="bi-row"><div class="bi-en">…</div><div class="bi-zh">…</div></div>`；不要把译文塞进三列表格。
- 插图/宽表保持全宽，不塞进任一栏；图注可再用 `.bi-row` 对照。
- 术语与背景说明统一放在文末 `<section class="bi-glossary">`，不要每段插“讲解者注”打断正文。
- 旧模板的 `EN：` / `ZH：` 前缀现在由阅读器自动隐藏，新模板不要再用前缀和粗黄竖线。
