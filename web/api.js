// 同源 API 客户端。写操作携带 Idempotency-Key；网络失败不自动重放，
// 由界面保留同一键供用户显式重试。
const API_BASE = '/functions/v1/app/api';

class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

async function api(method, path, body, { idem } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (idem) headers['idempotency-key'] = idem;
  let response;
  try {
    response = await fetch(API_BASE + path, {
      method, headers, credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const err = new ApiError(0, 'network_unconfirmed');
    err.idem = idem;
    throw err;
  }
  if (response.status === 204) return null;
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json().catch(() => null) : null;
  if (!response.ok) {
    const err = new ApiError(response.status, payload?.error || 'request_failed');
    err.payload = payload || null;
    err.idem = idem;
    throw err;
  }
  return payload;
}

const newKey = () => crypto.randomUUID();

const ERROR_TEXT = {
  network_unconfirmed: '网络中断，结果未知。请勿重复提交新内容；可用「重试」以同一凭据恢复。',
  login_required: '请先登录。',
  invalid_credentials: '用户名或密码错误。',
  account_disabled: '该账号已被管理员禁用。',
  password_change_required: '首次登录请先修改密码。',
  rate_limited: '尝试次数过多，请稍后再试。',
  weak_password_blocked: '该账号仍在使用初始弱口令，登录已暂停（测试窗口已结束）。请联系管理员在管理台重置密码后再试。',
  origin_forbidden: '请求来源不被允许。',
  username_taken: '用户名已存在。',
  invalid_username: '用户名需 3–32 位小写字母/数字/下划线/连字符。',
  invalid_password: '密码至少 10 个字符。',
  invalid_input: '输入不符合要求。',
  idempotency_conflict: '同一凭据已用于不同内容，请刷新后查看既有记录。',
  submission_unconfirmed: '投稿结果未知，请稍后在「我的投稿」确认，勿重复提交。',
  already_in_library: '这篇文献已在库中，无需重复投稿。',
  duplicate_submission: '这条投稿已在精读队列中。',
  paper_link_required: '标记「已上架」前，请填写已上架文献的深链或 ID。',
  write_conflict: '内容已被更新，请刷新后重试。',
  not_found: '内容不存在或无权访问。',
  forbidden: '没有权限执行该操作。',
  bootstrap_closed: '站点已初始化，请直接登录。',
  content_not_found: '精读正文尚未上传。',
  storage_unavailable: '存储服务暂不可用，请稍后重试。',
  database_unavailable: '数据库暂不可用，请稍后重试。',
  service_unavailable: '服务暂不可用，请稍后重试。',
};

const errorText = (err) => ERROR_TEXT[err?.code] || `操作失败（${err?.code || 'unknown'}）`;