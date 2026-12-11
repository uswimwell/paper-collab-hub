// HTTP 基础工具：固定来源校验、有界 JSON 读取、稳定的错误对象与响应头。
// 应用身份只来自本应用自己的会话校验；绝不使用 ctx.user 或任何平台身份回退。

// 站点固定公开来源（非密钥的站点常量）。校验时不读取请求的 Host / Forwarded 头。
export const PUBLIC_ORIGIN = 'https://lab-paper-hub-f8lz9l8ldj8.qoder.website';
// 同一份源码部署到其它账号/域名（如 CN 独立站）时追加的受信来源；仍为站点常量、非请求头。
export const EXTRA_TRUSTED_ORIGINS = ['https://paper-collab-hub-p75h2fihmj9.qoder.zone', 'https://paper-collab-hub-yo5w5406w0q.qoder.zone'];

export const BODY_LIMIT_BYTES = 8192;

export class AppError extends Error {
  constructor(code, status) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
  }
}

const NO_STORE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };

export function json(value, status = 200, extra = {}) {
  return Response.json(value, { status, headers: { ...NO_STORE, ...extra } });
}

export function errorJson(code, status, extra = {}) {
  return json({ error: code }, status, extra);
}

// 网关会把 app 段替换成部署的物理函数名，Provider 也可能先剥掉 /functions/v1。
export function applicationPath(request) {
  const match = new URL(request.url).pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
  if (!match) throw new AppError('not_found', 404);
  return match[1] || '/';
}

// 不安全方法必须来自受信来源（SameSite=Lax Cookie 之外的第二道 CSRF 防线）。
// 受信集合 = 配置常量 + 追加常量 + 本次请求自身的公开来源（request.url，非 Host/Forwarded 头）。
// 跨站攻击者浏览器发送的 Origin 不可能等于服务端自身来源或站点常量，故仍被拒绝。
// 部署来源必须 HTTPS；仅本地回环开发允许 http（127.0.0.1 / localhost）。
export function requireTrustedOrigin(request, origin = PUBLIC_ORIGIN) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const sent = request.headers.get('origin');
  if (!sent) throw new AppError('origin_forbidden', 403);
  let selfOrigin = '';
  try { selfOrigin = new URL(request.url).origin; } catch {}
  const candidates = [origin, ...EXTRA_TRUSTED_ORIGINS, selfOrigin];
  const trusted = candidates.some((candidate) => {
    if (!candidate || candidate !== sent) return false;
    try {
      const u = new URL(candidate);
      const loopback = u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname);
      return u.protocol === 'https:' || loopback;
    } catch { return false; }
  });
  if (!trusted) throw new AppError('origin_forbidden', 403);
}

// 按实际流读取的字节数设上限，不信任 Content-Length。
export async function readJson(request, maxBytes = BODY_LIMIT_BYTES) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new AppError('invalid_input', 400);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new AppError('invalid_input', 400);
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new AppError('payload_too_large', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new AppError('invalid_input', 400);
  }
}

// 把数据层结果转换成业务结果：错误保留为稳定的应用错误码，不泄露 Provider 细节。
export function rows(result) {
  if (result?.error || !Array.isArray(result?.data)) throw new AppError('database_unavailable', 503);
  return result.data;
}
