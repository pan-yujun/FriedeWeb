import { config } from '../config.js';
import { getGithubFallback } from '../fallbacks.js';
import { cleanErrorMessage, fetchJson, safeHttpUrl, truncate } from '../utils.js';

const QUERIES = ['topic:ai stars:>1000', 'topic:artificial-intelligence stars:>1000'];

function headers() {
  const value = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'FriedeDaily/1.0',
  };
  if (config.github.token) value.authorization = `Bearer ${config.github.token}`;
  return value;
}

function normalizeRepo(repo, index) {
  return {
    rank: index + 1,
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    description: truncate(repo.description || '暂无项目简介', 150),
    url: safeHttpUrl(repo.html_url) || `https://github.com/${repo.full_name}`,
    homepage: safeHttpUrl(repo.homepage),
    stars: Number(repo.stargazers_count) || 0,
    forks: Number(repo.forks_count) || 0,
    language: repo.language || '',
    topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 4) : [],
    owner: repo.owner?.login || repo.full_name?.split('/')[0] || '',
    ownerAvatar: safeHttpUrl(repo.owner?.avatar_url),
    updatedAt: repo.pushed_at || repo.updated_at || null,
    demo: false,
  };
}

function isUsefulProject(repo) {
  if (!repo || repo.fork || repo.archived) return false;
  if (/^awesome[-_]/i.test(repo.name || '')) return false;
  const description = String(repo.description || '').toLowerCase();
  if (description.includes('curated list') || description.includes('collection of resources')) return false;
  return true;
}

async function search(query, perPage = 30) {
  const url = new URL(`${config.github.apiBase}/search/repositories`);
  url.searchParams.set('q', query);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('per_page', String(perPage));
  const payload = await fetchJson(url, { headers: headers() }, 15_000);
  const items = Array.isArray(payload?.items) ? payload.items : [];
  return {
    items,
    total: Number(payload?.total_count) || 0,
  };
}

export async function fetchGithubTrending() {
  const errors = [];
  const batches = await Promise.all(
    QUERIES.map(async (query) => {
      try {
        const result = await search(query);
        return { query, ...result };
      } catch (error) {
        errors.push(`${query}：${cleanErrorMessage(error)}`);
        return { query, items: [], total: 0 };
      }
    }),
  );

  const merged = [];
  const seen = new Set();
  for (const batch of batches) {
    for (const repo of batch.items) {
      if (!isUsefulProject(repo)) continue;
      const key = String(repo.full_name || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(repo);
    }
  }

  const items = merged
    .sort((a, b) => (Number(b.stargazers_count) || 0) - (Number(a.stargazers_count) || 0))
    .slice(0, 10)
    .map(normalizeRepo);

  const liveBatches = batches.filter((batch) => batch.items.length);
  if (items.length) {
    return {
      items,
      status: 'live',
      source: 'GitHub Search API',
      note: '按 Topic「ai / artificial-intelligence」筛选，以 Star 数降序取前 10；Star 为拉取时快照。',
      error: errors.length ? errors.join('；') : null,
      meta: {
        queries: QUERIES,
        batches: liveBatches.map((batch) => ({ query: batch.query, total: batch.total })),
        authenticated: Boolean(config.github.token),
        returned: items.length,
      },
    };
  }

  const errorMessage = errors.join('；') || 'GitHub 未返回可用项目';
  if (config.demoFallback) {
    return {
      items: getGithubFallback(),
      status: 'fallback',
      source: '示例数据',
      note: 'GitHub API 暂时不可用，当前展示一组经典 AI 开源项目。点击刷新或稍后重试即可恢复实时趋势。',
      error: errorMessage,
      meta: { authenticated: Boolean(config.github.token), returned: 10 },
    };
  }

  return {
    items: [],
    status: 'error',
    source: 'GitHub Search API',
    note: 'GitHub 趋势获取失败，请稍后重试。',
    error: errorMessage,
    meta: { authenticated: Boolean(config.github.token) },
  };
}
