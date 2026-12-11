import {
  decodeEntities,
  fetchText,
  normalizeTitle,
  parseDate,
  safeHttpUrl,
  stableId,
  stripHtml,
  truncate,
  uniqueBy,
} from './utils.js';

export const FEED_SOURCES = [
  {
    id: 'qbitai',
    name: '量子位',
    url: 'https://www.qbitai.com/feed',
    weight: 14,
    aiOnly: true,
    language: 'zh',
  },
  {
    id: 'jiqizhixin',
    name: '机器之心',
    url: 'https://www.jiqizhixin.com/rss',
    weight: 14,
    aiOnly: true,
    language: 'zh',
    disabled: true,
  },
  {
    id: 'mit-tr',
    name: 'MIT Tech Review',
    url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed',
    weight: 12,
    aiOnly: true,
    language: 'en',
  },
  {
    id: '36kr',
    name: '36氪',
    url: 'https://www.36kr.com/feed',
    weight: 10,
    aiOnly: false,
    language: 'zh',
  },
  {
    id: 'ithome',
    name: 'IT之家',
    url: 'https://www.ithome.com/rss/',
    weight: 9,
    aiOnly: false,
    language: 'zh',
  },
  {
    id: 'geekpark',
    name: '极客公园',
    url: 'https://www.geekpark.net/rss',
    weight: 9,
    aiOnly: false,
    language: 'zh',
  },
  {
    id: 'ifanr',
    name: '爱范儿',
    url: 'https://www.ifanr.com/feed',
    weight: 8,
    aiOnly: false,
    language: 'zh',
  },
  {
    id: 'hackernews',
    name: 'Hacker News',
    url: 'https://hnrss.org/frontpage?points=100',
    weight: 10,
    aiOnly: false,
    language: 'en',
  },
  {
    id: 'solidot',
    name: 'Solidot',
    url: 'https://www.solidot.org/index.rss',
    weight: 7,
    aiOnly: false,
    language: 'zh',
  },
  {
    id: 'sspai',
    name: '少数派',
    url: 'https://sspai.com/feed',
    weight: 6,
    aiOnly: false,
    language: 'zh',
  },
];

const AI_TERMS = [
  '人工智能',
  '大模型',
  '大语言模型',
  '语言模型',
  '智能体',
  '多模态',
  '机器学习',
  '深度学习',
  '神经网络',
  '生成式',
  '具身智能',
  '人形机器人',
  '算力',
  '推理模型',
  '开源模型',
  '文生图',
  '文生视频',
  'ai编程',
  'ai眼镜',
  'ai手机',
  'ai应用',
  'agi',
  'aigc',
  'llm',
  'agent',
  'agents',
  'openai',
  'chatgpt',
  'gpt',
  'claude',
  'anthropic',
  'gemini',
  'deepmind',
  'deepseek',
  'qwen',
  '通义',
  '豆包',
  '文心',
  '混元',
  'kimi',
  'minimax',
  'mistral',
  'llama',
  'copilot',
  'cursor',
  'hugging face',
  'transformer',
  'stable diffusion',
  'midjourney',
  'sora',
  'nvidia',
  '英伟达',
  '机器学习',
  '大模型',
  '机器人',
  '自动驾驶',
  '智能驾驶',
  'ai',
];

const AI_STRONG_TERMS = [
  '人工智能',
  '大模型',
  '大语言模型',
  'llm',
  'openai',
  'chatgpt',
  'gpt',
  'claude',
  'gemini',
  'deepseek',
  '智能体',
  'aigc',
  '多模态',
  '生成式',
  'hugging face',
  'anthropic',
];

const HOT_TERMS = ['发布', '重磅', '首发', '开源', '突破', '融资', '免费', '实测', '上线', '更新', '首次', '刷新'];

const SOURCE_BY_ID = new Map(FEED_SOURCES.map((source) => [source.id, source]));

const CHILL_BLOCK_TERMS = [
  '抛售',
  '增持',
  '减持',
  '股价',
  '涨停',
  '跌停',
  'A股',
  '港股',
  '美股',
  '券商',
  '基金',
  '收盘',
  '开盘',
  '市值',
  'IPO',
  '招股',
  '财报',
  '净利',
  '营收',
  '上交所',
  '深交所',
  '证监会',
  '证券',
  '股票',
  '股市',
  '异常交易',
  '监管措施',
];

function normalizedChars(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function bigramSet(input) {
  const value = normalizedChars(input);
  const set = new Set();
  for (let index = 0; index < value.length - 1; index += 1) {
    set.add(value.slice(index, index + 2));
  }
  return set;
}

function isSimilarTitle(left, right) {
  const a = normalizedChars(left);
  const b = normalizedChars(right);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length > 8 && b.length > 8 && (a.includes(b) || b.includes(a))) return true;
  if (a.length < 8 || b.length < 8) return false;
  const setA = bigramSet(a);
  const setB = bigramSet(b);
  if (!setA.size || !setB.size) return false;
  let overlap = 0;
  for (const gram of setA) {
    if (setB.has(gram)) overlap += 1;
  }
  return overlap / Math.min(setA.size, setB.size) >= 0.58;
}

function tagValue(block, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
    if (match) {
      const raw = match[1];
      const cdata = raw.match(/<!\[CDATA\[([\s\S]*?)\]\]>/);
      return (cdata ? cdata[1] : raw).trim();
    }
  }
  return '';
}

function extractLink(block) {
  const atomLink = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i);
  if (atomLink) return atomLink[1];
  const rssLink = tagValue(block, ['link']);
  if (rssLink) return rssLink;
  return tagValue(block, ['guid', 'id']);
}

function cleanText(input) {
  return stripHtml(decodeEntities(String(input || ''))).trim();
}

export function parseFeed(xml, source, fetchedAt = new Date().toISOString()) {
  const blocks = [
    ...String(xml || '').matchAll(/<item\b[\s\S]*?<\/item>/gi),
    ...String(xml || '').matchAll(/<entry\b[\s\S]*?<\/entry>/gi),
  ].map((match) => match[0]);

  return blocks
    .map((block, index) => {
      const title = cleanText(tagValue(block, ['title']));
      if (!title) return null;
      const url = safeHttpUrl(extractLink(block), source.url);
      if (!url) return null;
      const rawSummary = tagValue(block, ['description', 'summary', 'content:encoded', 'content']);
      const summary = truncate(cleanText(rawSummary), source.language === 'zh' ? 180 : 240);
      const publishedAt =
        parseDate(tagValue(block, ['pubDate', 'published', 'updated', 'dc:date'])) ||
        (index === 0 ? fetchedAt : null);
      return {
        id: stableId(`${source.id}:${title}:${url}`),
        title,
        url,
        source: source.name,
        sourceId: source.id,
        language: source.language,
        summary,
        publishedAt,
        fetchedAt,
        order: index,
      };
    })
    .filter(Boolean)
    .filter((item) => item.title.length >= 3);
}

function relevanceScore(item, source) {
  const title = item.title.toLowerCase();
  const summary = item.summary.toLowerCase();
  let score = source.aiOnly ? 32 : 0;
  let titleHits = 0;
  let summaryHits = 0;

  for (const term of AI_TERMS) {
    const needle = term.toLowerCase();
    const inTitle = needle.length <= 3
      ? new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(title)
      : title.includes(needle);
    const inSummary = needle.length <= 3
      ? new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(summary)
      : summary.includes(needle);
    if (inTitle) titleHits += 1;
    if (inSummary) summaryHits += 1;
  }

  for (const term of AI_STRONG_TERMS) {
    if (title.includes(term.toLowerCase())) score += 5;
  }

  score += Math.min(titleHits, 5) * 7 + Math.min(summaryHits, 5) * 2;
  return { score, titleHits, summaryHits };
}

function recencyScore(item, index, now) {
  if (!item.publishedAt) return Math.max(0, 18 - index);
  const ageHours = (now - Date.parse(item.publishedAt)) / 3_600_000;
  if (!Number.isFinite(ageHours)) return 8;
  if (ageHours <= 0) return 36;
  if (ageHours <= 6) return 36 - ageHours * 1.5;
  if (ageHours <= 24) return 27 - (ageHours - 6) * 0.6;
  if (ageHours <= 72) return 16 - (ageHours - 24) * 0.15;
  return Math.max(0, 8 - (ageHours - 72) / 24);
}

export function rankAiNews(items, now = Date.now()) {
  const scored = items
    .map((item) => {
      const source = SOURCE_BY_ID.get(item.sourceId) || { weight: 6, aiOnly: false };
      const relevance = relevanceScore(item, source);
      const hasTitleSignal = HOT_TERMS.some((term) => item.title.includes(term));
      const score =
        relevance.score +
        source.weight +
        recencyScore(item, item.order || 0, now) +
        (hasTitleSignal ? 5 : 0);
      return { ...item, score: Math.round(score * 10) / 10, relevance: relevance.score };
    })
    .filter((item) => {
      const source = SOURCE_BY_ID.get(item.sourceId);
      if (source?.aiOnly) return true;
      return item.relevance >= 8 && item.score >= 22;
    })
    .sort((a, b) => b.score - a.score);

  const picked = [];
  const countBySource = new Map();
  const maxPerSource = 3;

  for (const item of scored) {
    const count = countBySource.get(item.sourceId) || 0;
    if (count >= maxPerSource) continue;
    if (picked.some((existing) => isSimilarTitle(existing.title, item.title))) continue;
    picked.push(item);
    countBySource.set(item.sourceId, count + 1);
    if (picked.length >= 12) break;
  }

  // 如果来源过于集中导致不足 12 条，放宽来源上限，但仍避免近似重复。
  if (picked.length < 12) {
    for (const item of scored) {
      if (picked.includes(item)) continue;
      if (picked.some((existing) => isSimilarTitle(existing.title, item.title))) continue;
      picked.push(item);
      if (picked.length >= 12) break;
    }
  }

  return picked;
}

export function pickChillNews(items, limit = 8) {
  const filtered = items.filter(
    (item) => !CHILL_BLOCK_TERMS.some((term) => String(item.title || '').includes(term)),
  );
  const sorted = [...filtered].sort((a, b) => {
    const aTime = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const bTime = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return bTime - aTime || a.order - b.order;
  });
  const deduped = uniqueBy(sorted, (item) => normalizeTitle(item.title));
  const maxPerSource = 2;
  const countBySource = new Map();
  const picked = [];
  for (const item of deduped) {
    if (picked.some((existing) => isSimilarTitle(existing.title, item.title))) continue;
    const count = countBySource.get(item.sourceId) || 0;
    if (count >= maxPerSource) continue;
    countBySource.set(item.sourceId, count + 1);
    picked.push(item);
    if (picked.length >= limit) break;
  }
  if (picked.length < limit) {
    for (const item of deduped) {
      if (picked.some((pickedItem) => pickedItem.id === item.id)) continue;
      picked.push(item);
      if (picked.length >= limit) break;
    }
  }
  return picked;
}

async function fetchOneSource(source, timeoutMs) {
  try {
    const xml = await fetchText(
      source.url,
      {
        headers: {
          accept: 'application/rss+xml, application/xml, text/xml, */*',
          'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
      },
      timeoutMs,
    );
    const items = parseFeed(xml, source);
    if (!items.length) throw new Error('未解析到文章');
    return { source, items, error: null };
  } catch (error) {
    return { source, items: [], error: error.message || '抓取失败' };
  }
}

let poolCache = null;
let poolPromise = null;

export async function loadFeedPool({ force = false, maxAgeMs = 5 * 60 * 1000 } = {}) {
  if (!force && poolCache && Date.now() - poolCache.timestamp < maxAgeMs) {
    return poolCache.value;
  }
  if (poolPromise) return poolPromise;

  poolPromise = (async () => {
    const activeSources = FEED_SOURCES.filter((source) => !source.disabled);
    const settled = await Promise.all(activeSources.map((source) => fetchOneSource(source, 12_000)));
    const items = settled.flatMap((result) => result.items);
    const sources = settled.map((result) => ({
      id: result.source.id,
      name: result.source.name,
      status: result.error ? 'error' : 'ok',
      count: result.items.length,
      error: result.error,
    }));
    const value = {
      items,
      sources,
      fetchedAt: new Date().toISOString(),
      okCount: sources.filter((source) => source.status === 'ok').length,
      totalCount: sources.length,
    };
    poolCache = { timestamp: Date.now(), value };
    return value;
  })().finally(() => {
    poolPromise = null;
  });

  return poolPromise;
}

export function _resetFeedCacheForTests() {
  poolCache = null;
  poolPromise = null;
}
