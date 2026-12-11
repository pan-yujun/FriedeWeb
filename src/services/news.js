import { config } from '../config.js';
import { getAiNewsFallback, getChillFallback } from '../fallbacks.js';
import { loadFeedPool, pickChillNews, rankAiNews } from '../feeds.js';
import { cleanErrorMessage } from '../utils.js';

function sourceSummary(sources) {
  const ok = sources.filter((source) => source.status === 'ok');
  const failed = sources.filter((source) => source.status === 'error');
  return {
    sources: sources.map((source) => ({
      id: source.id,
      name: source.name,
      status: source.status,
      count: source.count,
      error: source.error ? cleanErrorMessage(source.error, '抓取失败') : null,
    })),
    okCount: ok.length,
    failCount: failed.length,
    totalCount: sources.length,
  };
}

export async function fetchAiNews() {
  let pool;
  try {
    pool = await loadFeedPool();
  } catch (error) {
    const message = cleanErrorMessage(error);
    if (config.demoFallback) {
      return {
        items: getAiNewsFallback(),
        status: 'fallback',
        source: '示例数据',
        note: '公网 RSS 抓取失败，当前展示 AI 官方资讯入口。',
        error: message,
        meta: { returned: 6 },
      };
    }
    return {
      items: [],
      status: 'error',
      source: '公开 RSS 聚合',
      note: 'AI 资讯抓取失败。',
      error: message,
      meta: { returned: 0 },
    };
  }

  const items = rankAiNews(pool.items).map((item) => ({
    id: item.id,
    title: item.title,
    url: item.url,
    source: item.source,
    summary: item.summary,
    publishedAt: item.publishedAt,
    score: item.score,
    demo: false,
  }));

  const summary = sourceSummary(pool.sources);
  const failures = summary.sources.filter((source) => source.status === 'error');
  const note = `从 ${summary.okCount}/${summary.totalCount} 个公开 RSS 源抓取，按来源权重、时效与 AI 相关度综合排序。`;

  if (items.length) {
    return {
      items,
      status: 'live',
      source: '公开 RSS 聚合',
      note,
      error: failures.length
        ? `${failures.map((source) => source.name).join('、')} 暂时不可用`
        : null,
      meta: {
        ...summary,
        returned: items.length,
        fetchedAt: pool.fetchedAt,
        algorithm: 'source_weight + recency + ai_relevance + title_signal',
      },
    };
  }

  const errorMessage = failures.map((source) => `${source.name}：${source.error}`).join('；') || '没有抓取到 AI 资讯';
  if (config.demoFallback) {
    return {
      items: getAiNewsFallback(),
      status: 'fallback',
      source: '示例数据',
      note: '公网资讯源暂时不可用，当前展示 AI 官方资讯入口。',
      error: errorMessage,
      meta: summary,
    };
  }

  return {
    items: [],
    status: 'error',
    source: '公开 RSS 聚合',
    note: 'AI 资讯抓取失败，请稍后重试。',
    error: errorMessage,
    meta: summary,
  };
}

export async function fetchChillNews() {
  let pool;
  try {
    pool = await loadFeedPool();
  } catch (error) {
    const message = cleanErrorMessage(error);
    return {
      items: getChillFallback(),
      status: 'fallback',
      source: '平台聚合',
      note: '资讯流暂时不可用，平台入口仍可正常跳转。',
      error: message,
      meta: { returned: 4 },
    };
  }

  const items = pickChillNews(pool.items, 8).map((item) => ({
    id: item.id,
    title: item.title,
    url: item.url,
    source: item.source,
    summary: item.summary,
    publishedAt: item.publishedAt,
    demo: false,
  }));

  const summary = sourceSummary(pool.sources);
  if (items.length) {
    return {
      items,
      status: 'live',
      source: '资讯平台聚合',
      note: '从公开 RSS 中挑出的轻松读物，点击标题即可跳转原文；下方平台入口可直接去各站热榜。',
      error: null,
      meta: {
        ...summary,
        returned: items.length,
        fetchedAt: pool.fetchedAt,
      },
    };
  }

  return {
    items: getChillFallback(),
    status: 'fallback',
    source: '平台聚合',
    note: '资讯流暂时不可用，平台入口仍可正常跳转。',
    error: '公开 RSS 暂时没有返回内容',
    meta: summary,
  };
}
