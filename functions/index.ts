import { createSiteContext, createDatabaseClient, errorResponse } from './_qoder/backend.mjs';
import { createStorageClient } from './_qoder/storage.mjs';
import { createApplication } from './router.mjs';
import { PUBLIC_ORIGIN } from './http.mjs';

// forwardApplicationCredentials 保留应用自己的会话 Cookie：
// 注册/登录/会话完全自持，不使用平台身份，也没有任何身份回退。
// PUBLIC_ORIGIN 是站点固定公开来源（非密钥），用于不安全方法的 CSRF 校验。
const handle = createApplication({
  db: createDatabaseClient(),
  storage: createStorageClient(),
  origin: PUBLIC_ORIGIN,
});

Deno.serve(async (request) => {
  let context;
  try {
    context = createSiteContext(request, { forwardApplicationCredentials: true });
    return await handle(context);
  } catch (error) {
    return errorResponse(error, context?.requestId);
  }
});