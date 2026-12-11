import { config } from '../config.js';
import { getDouyinFallback } from '../fallbacks.js';
import { cleanErrorMessage, fetchJson, safeHttpUrl } from '../utils.js';

let tokenCache = null;

function configured() {
  return Boolean(
    config.douyin.accessToken ||
      (config.douyin.clientKey && config.douyin.clientSecret),
  );
}

async function getAccessToken() {
  if (config.douyin.accessToken) {
    return { token: config.douyin.accessToken, mode: 'access_token' };
  }
  if (!config.douyin.clientKey || !config.douyin.clientSecret) {
    throw new Error('尚未配置 DOUYIN_CLIENT_KEY / DOUYIN_CLIENT_SECRET');
  }
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) {
    return { token: tokenCache.token, mode: 'client_credentials' };
  }

  const payload = await fetchJson(
    `${config.douyin.apiBase}/oauth/client_token/`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_key: config.douyin.clientKey,
        client_secret: config.douyin.clientSecret,
        grant_type: 'client_credential',
      }),
    },
    15_000,
  );

  const data = payload?.data || payload;
  if (data?.error_code && data.error_code !== 0) {
    throw new Error(`获取 client_token 失败（${data.error_code}）：${data.description || '未知错误'}`);
  }
  const token = data?.access_token;
  if (!token) throw new Error('抖音开放平台未返回 access_token');
  const expiresIn = Number(data.expires_in) || 7200;
  tokenCache = {
    token,
    expiresAt: Date.now() + Math.max(300, expiresIn - 120) * 1000,
  };
  return { token, mode: 'client_credentials' };
}

function normalizeOfficialItem(item, index) {
  if (!item || typeof item !== 'object') return null;
  const url = safeHttpUrl(item.share_url);
  const cover = safeHttpUrl(item.item_cover);
  return {
    rank: Number(item.rank) || index + 1,
    title: String(item.title || '').trim() || `抖音热门视频 #${index + 1}`,
    author: String(item.author || '').trim() || '抖音创作者',
    cover,
    url: url || 'https://www.douyin.com/hot',
    playCount: Number(item.play_count) || 0,
    diggCount: Number(item.digg_count) || 0,
    commentCount: Number(item.comment_count) || 0,
    hotWords: String(item.hot_words || '').trim(),
    hotValue: Number(item.hot_value) || 0,
    demo: false,
  };
}

async function fetchOfficial() {
  const { token, mode } = await getAccessToken();
  const url = new URL(`${config.douyin.apiBase}/data/extern/billboard/hot_video/`);
  url.searchParams.set('access_token', token);
  const payload = await fetchJson(
    url,
    {
      headers: {
        'access-token': token,
      },
    },
    15_000,
  );

  const data = payload?.data;
  if (!data) throw new Error('开放平台响应缺少 data 字段');
  if (data.error_code && data.error_code !== 0) {
    throw new Error(`开放平台错误 ${data.error_code}：${data.description || '接口调用失败'}`);
  }
  const list = Array.isArray(data.list) ? data.list : [];
  const items = list.map(normalizeOfficialItem).filter(Boolean);
  if (!items.length) throw new Error('开放平台返回的榜单为空');

  return {
    items: items.sort((a, b) => a.rank - b.rank).slice(0, 10),
    source: '抖音开放平台 · 热门视频榜',
    mode,
    note: '榜单为最近 24 小时离线数据，平台每天 10:00 前更新。',
    meta: {
      mode,
      returned: list.length,
      scope: 'data.external.billboard_hot_video',
    },
  };
}

function normalizePublicItem(item, index) {
  if (!item || typeof item !== 'object') return null;
  const stats = item.statistics || {};
  const awemeId = item.aweme_id || item.awemeId;
  const rawUrl = item.share_url || (awemeId ? `https://www.douyin.com/video/${awemeId}` : '');
  const cover =
    item.video?.cover?.url_list?.[0] ||
    item.video?.dynamic_cover?.url_list?.[0] ||
    item.cover ||
    '';
  return {
    rank: index + 1,
    title: String(item.desc || item.title || '').trim() || `抖音热门视频 #${index + 1}`,
    author: String(item.author?.nickname || item.author || '').trim() || '抖音创作者',
    cover: safeHttpUrl(cover),
    url: safeHttpUrl(rawUrl) || 'https://www.douyin.com/hot',
    playCount: Number(stats.play_count || item.play_count) || 0,
    diggCount: Number(stats.digg_count || item.digg_count) || 0,
    commentCount: Number(stats.comment_count || item.comment_count) || 0,
    hotWords: String(item.hot_words || '').trim(),
    hotValue: Number(item.hot_value) || 0,
    demo: false,
  };
}

async function fetchPublicBillboard() {
  const payload = await fetchJson(
    config.douyin.publicBillboardUrl,
    {
      headers: {
        referer: 'https://www.douyin.com/',
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    },
    12_000,
  );
  const list = payload?.aweme_list;
  if (!Array.isArray(list) || !list.length) throw new Error('公网榜单当前没有返回视频');
  const items = list.map(normalizePublicItem).filter(Boolean).slice(0, 10);
  if (!items.length) throw new Error('公网榜单数据无法解析');
  return {
    items,
    source: '抖音公网榜单（开放平台备用）',
    mode: 'public',
    note: '开放平台不可用，已切换公网榜单备用源；建议配置开放平台凭证以获得稳定数据。',
    meta: { mode: 'public', returned: list.length },
  };
}

export async function fetchDouyinHot() {
  const errors = [];

  if (configured()) {
    try {
      const result = await fetchOfficial();
      return {
        ...result,
        status: 'live',
        error: null,
      };
    } catch (error) {
      errors.push(`开放平台：${cleanErrorMessage(error)}`);
    }
  } else {
    errors.push('尚未配置抖音开放平台凭证');
  }

  try {
    const result = await fetchPublicBillboard();
    return {
      ...result,
      status: 'live',
      error: errors[0] || null,
      note: errors.length
        ? `${result.note}（${errors[0]}）`
        : result.note,
    };
  } catch (error) {
    errors.push(`公网接口：${cleanErrorMessage(error)}`);
  }

  const errorMessage = errors.join('；');
  if (config.demoFallback) {
    return {
      items: getDouyinFallback(),
      status: 'fallback',
      source: '示例数据',
      mode: 'demo',
      note: '还没有拿到真实抖音榜单。配置抖音开放平台凭证并申请「热门视频榜」能力后，即可每 24 小时自动更新。',
      error: errorMessage,
      meta: { mode: 'demo', returned: 10 },
    };
  }

  return {
    items: [],
    status: 'error',
    source: '抖音开放平台',
    mode: 'error',
    note: '抖音榜单获取失败，请稍后重试或检查开放平台配置。',
    error: errorMessage,
    meta: { mode: 'error' },
  };
}

export function _resetDouyinTokenForTests() {
  tokenCache = null;
}
