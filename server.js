import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildDashboard } from './src/app.js';
import { config, ensureDataDir, getPublicConfig } from './src/config.js';
import {
  refreshAll,
  refreshDueModules,
  refreshModule,
  refreshingModules,
} from './src/refresher.js';
import {
  addInspiration,
  deleteInspiration,
  initStore,
  MODULE_IDS,
  saveState,
  updateInspiration,
} from './src/store.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const SLUG_TO_MODULE = {
  'ai-news': 'aiNews',
  ainnews: 'aiNews',
  aiNews: 'aiNews',
  douyin: 'douyin',
  github: 'github',
  chill: 'chill',
};

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store, max-age=0',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function sendText(response, status, text, contentType = 'text/plain; charset=utf-8') {
  response.writeHead(status, {
    'content-type': contentType,
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store, max-age=0',
  });
  response.end(text);
}

function applySecurityHeaders(response) {
  response.setHeader(
    'content-security-policy',
    [
      "default-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "img-src 'self' data: https:",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "connect-src 'self'",
    ].join('; '),
  );
  response.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('x-frame-options', 'DENY');
  response.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
}

async function readJsonBody(request, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new ApiError(413, '请求体过大');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, '请求体必须是合法 JSON');
  }
}

function normalizeTags(tags) {
  const list = Array.isArray(tags)
    ? tags
    : typeof tags === 'string'
      ? tags.split(/[,，、\s]+/)
      : [];
  return list
    .map((tag) => String(tag).trim().slice(0, 20))
    .filter(Boolean)
    .slice(0, 6);
}

function validateInspirationPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, '请求体格式不正确');
  }
  const content = body.content == null ? undefined : String(body.content).trim();
  const title = body.title == null ? undefined : String(body.title).trim();

  if (!partial || content !== undefined) {
    if (!content) throw new ApiError(400, '灵感内容不能为空');
    if (content.length > 20_000) throw new ApiError(400, '灵感内容过长（最多 20000 字）');
  }
  if (title !== undefined && title.length > 160) {
    throw new ApiError(400, '标题过长（最多 160 字）');
  }

  const payload = {};
  if (content !== undefined) {
    payload.content = content;
    payload.title = title || content.replace(/\s+/g, ' ').slice(0, 36);
  } else if (title !== undefined) {
    payload.title = title;
  }
  if (body.tags !== undefined) payload.tags = normalizeTags(body.tags);
  if (body.pinned !== undefined) payload.pinned = Boolean(body.pinned);
  return payload;
}

function moduleFromSlug(slug) {
  if (slug === 'all') return 'all';
  return SLUG_TO_MODULE[slug] || (MODULE_IDS.includes(slug) ? slug : null);
}

async function handleApi(request, response, pathname) {
  const method = request.method || 'GET';

  if (pathname === '/api/health' && method === 'GET') {
    const dashboard = buildDashboard();
    sendJson(response, 200, {
      ok: true,
      uptime: Math.round(process.uptime()),
      now: new Date().toISOString(),
      version: '1.0.0',
      modules: Object.fromEntries(
        MODULE_IDS.map((id) => {
          const module = dashboard.modules[id];
          return [id, { status: module.status, items: module.items.length, updatedAt: module.updatedAt }];
        }),
      ),
      refreshing: refreshingModules(),
    });
    return;
  }

  if (pathname === '/api/dashboard' && method === 'GET') {
    sendJson(response, 200, buildDashboard());
    return;
  }

  if (pathname === '/api/config' && method === 'GET') {
    sendJson(response, 200, getPublicConfig());
    return;
  }

  const refreshMatch = pathname.match(/^\/api\/refresh\/([^/]+)$/);
  if (refreshMatch && method === 'POST') {
    const id = moduleFromSlug(refreshMatch[1]);
    if (!id) throw new ApiError(404, '未知的数据模块');
    if (id === 'all') {
      const results = await refreshAll({ force: true });
      const dashboard = buildDashboard();
      const failed = results.filter((result) => result.status === 'rejected').length;
      const fallbackModules = Object.values(dashboard.modules).filter(
        (module) => module.status !== 'live',
      ).length;
      sendJson(response, 200, {
        ok: failed === 0 && fallbackModules === 0,
        failed,
        fallbackModules,
        dashboard,
      });
      return;
    }
    const module = await refreshModule(id, { force: true });
    sendJson(response, 200, {
      ok: module.status === 'live',
      module,
      dashboard: buildDashboard(),
    });
    return;
  }

  if (pathname === '/api/inspirations' && method === 'POST') {
    const body = await readJsonBody(request);
    const payload = validateInspirationPayload(body);
    const item = addInspiration(payload);
    await saveState();
    sendJson(response, 201, { item, dashboard: buildDashboard() });
    return;
  }

  const inspirationMatch = pathname.match(/^\/api\/inspirations\/([A-Za-z0-9_-]+)$/);
  if (inspirationMatch && (method === 'PATCH' || method === 'PUT')) {
    const body = await readJsonBody(request);
    const payload = validateInspirationPayload(body, { partial: true });
    if (!Object.keys(payload).length) throw new ApiError(400, '没有需要更新的字段');
    const item = updateInspiration(inspirationMatch[1], payload);
    if (!item) throw new ApiError(404, '灵感不存在');
    await saveState();
    sendJson(response, 200, { item, dashboard: buildDashboard() });
    return;
  }

  if (inspirationMatch && method === 'DELETE') {
    const deleted = deleteInspiration(inspirationMatch[1]);
    if (!deleted) throw new ApiError(404, '灵感不存在');
    await saveState();
    sendJson(response, 200, { ok: true, dashboard: buildDashboard() });
    return;
  }

  if (pathname.startsWith('/api/')) {
    throw new ApiError(404, '接口不存在');
  }
  throw new ApiError(405, '请求方法不支持');
}

async function serveStatic(request, response, pathname) {
  let relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  try {
    relative = decodeURIComponent(relative);
  } catch {
    sendText(response, 400, 'Bad Request');
    return;
  }
  if (relative === 'favicon.ico') relative = 'favicon.svg';

  const filePath = path.resolve(config.publicDir, relative);
  const publicRoot = path.resolve(config.publicDir);
  if (filePath !== publicRoot && !filePath.startsWith(`${publicRoot}${path.sep}`)) {
    sendText(response, 403, 'Forbidden');
    return;
  }

  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    sendText(response, 404, '页面不存在');
    return;
  }
  if (!stat.isFile()) {
    sendText(response, 404, '页面不存在');
    return;
  }

  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] || 'application/octet-stream';
  const cacheControl = extension === '.html' ? 'no-cache' : 'public, max-age=0, must-revalidate';
  const headers = {
    'content-type': contentType,
    'content-length': stat.size,
    'cache-control': cacheControl,
    'x-content-type-options': 'nosniff',
  };
  response.writeHead(200, headers);
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const data = await fs.readFile(filePath);
  response.end(data);
}

const server = http.createServer(async (request, response) => {
  applySecurityHeaders(response);
  let pathname = '/';
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    pathname = url.pathname;
    if (pathname.startsWith('/api/')) {
      await handleApi(request, response, pathname);
    } else if (request.method === 'GET' || request.method === 'HEAD') {
      await serveStatic(request, response, pathname);
    } else {
      sendText(response, 405, 'Method Not Allowed');
    }
  } catch (error) {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const status = error instanceof ApiError ? error.status : 500;
    if (status >= 500) {
      console.error(`[http] ${request.method} ${pathname}`, error);
    }
    sendJson(response, status, {
      error: status >= 500 ? 'internal_error' : 'request_error',
      message: status >= 500 ? '服务器开小差了，请稍后再试' : error.message,
    });
  }
});

let scheduler = null;
let shuttingDown = false;

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`[server] 端口 ${config.port} 已被占用，请修改 .env 中的 PORT 后重试。`);
  } else {
    console.error('[server]', error);
  }
  process.exit(1);
});

async function start() {
  ensureDataDir();
  await initStore();
  server.listen(config.port, () => {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : config.port;
    console.log('');
    console.log('  Friede Daily · 信息聚合站');
    console.log(`  http://localhost:${port}`);
    console.log(`  每 ${config.refreshIntervalHours} 小时自动更新 · 支持手动刷新`);
    console.log(`  抖音开放平台：${getPublicConfig().douyin.configured ? '已配置' : '未配置（将展示示例数据）'}`);
    console.log('');
  });

  refreshDueModules({ reason: 'startup' }).catch((error) => {
    console.error('[startup refresh]', error);
  });

  scheduler = setInterval(() => {
    refreshDueModules({ reason: 'scheduler' }).catch((error) => {
      console.error('[scheduler]', error);
    });
  }, config.schedulerTickMs);
  scheduler.unref?.();
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[server] 收到 ${signal}，正在保存数据并退出…`);
  if (scheduler) clearInterval(scheduler);
  try {
    await saveState();
  } catch (error) {
    console.error('[shutdown] 保存失败', error);
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => {
  console.error('[unhandledRejection]', error);
});

start().catch((error) => {
  console.error('启动失败：', error);
  process.exit(1);
});
