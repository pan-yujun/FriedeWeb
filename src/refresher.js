import { config } from './config.js';
import { getAiNewsFallback, getChillFallback, getDouyinFallback, getGithubFallback } from './fallbacks.js';
import { fetchDouyinHot } from './services/douyin.js';
import { fetchGithubTrending } from './services/github.js';
import { fetchAiNews, fetchChillNews } from './services/news.js';
import {
  dueModules,
  getModule,
  MODULE_META,
  setModuleStatus,
  updateModuleResult,
  saveState,
} from './store.js';
import { cleanErrorMessage, nowIso } from './utils.js';

const PROVIDERS = {
  douyin: fetchDouyinHot,
  github: fetchGithubTrending,
  aiNews: fetchAiNews,
  chill: fetchChillNews,
};

const FALLBACKS = {
  douyin: getDouyinFallback,
  github: getGithubFallback,
  aiNews: getAiNewsFallback,
  chill: getChillFallback,
};

const inFlight = new Map();

function errorResult(id, error) {
  const message = cleanErrorMessage(error);
  const items = config.demoFallback ? FALLBACKS[id]() : [];
  return {
    items,
    status: config.demoFallback ? 'fallback' : 'error',
    source: config.demoFallback ? '示例数据' : MODULE_META[id].source,
    note: config.demoFallback
      ? '数据源暂时不可用，当前展示示例内容；稍后会自动重试，也可以手动刷新。'
      : '数据源暂时不可用，请稍后重试。',
    error: message,
    meta: { returned: items.length },
  };
}

export function isRefreshing(id) {
  return inFlight.has(id);
}

export function refreshingModules() {
  return [...inFlight.keys()];
}

export async function refreshModule(id, { force = true } = {}) {
  if (!PROVIDERS[id]) throw new Error(`未知模块：${id}`);
  if (inFlight.has(id)) return inFlight.get(id);

  const current = getModule(id);
  if (!force && current?.nextUpdateAt && Date.now() < Date.parse(current.nextUpdateAt)) {
    return current;
  }

  const task = (async () => {
    setModuleStatus(id, 'refreshing');
    const startedAt = nowIso();
    try {
      const result = await PROVIDERS[id]();
      const finishedAt = nowIso();
      updateModuleResult(id, {
        ...result,
        updatedAt: finishedAt,
        refreshedAt: finishedAt,
        durationMs: Date.parse(finishedAt) - Date.parse(startedAt),
      });
    } catch (error) {
      console.error(`[refresh:${id}]`, error);
      const finishedAt = nowIso();
      updateModuleResult(id, {
        ...errorResult(id, error),
        updatedAt: finishedAt,
        refreshedAt: finishedAt,
      });
    } finally {
      inFlight.delete(id);
      await saveState();
    }
    return getModule(id);
  })();

  inFlight.set(id, task);
  return task;
}

export async function refreshDueModules({ reason = 'scheduler' } = {}) {
  const due = dueModules();
  if (!due.length) return [];
  console.log(`[refresh:${reason}] 更新模块：${due.join(', ')}`);
  const results = await Promise.allSettled(due.map((id) => refreshModule(id, { force: false })));
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(`[refresh:${due[index]}]`, result.reason);
    }
  });
  return due;
}

export async function refreshAll({ force = true } = {}) {
  return Promise.allSettled(Object.keys(PROVIDERS).map((id) => refreshModule(id, { force })));
}
