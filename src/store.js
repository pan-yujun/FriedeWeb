import fs from 'node:fs/promises';
import path from 'node:path';
import { config, ensureDataDir, refreshIntervalMs } from './config.js';
import { nowIso } from './utils.js';

const SCHEMA_VERSION = 1;

export const MODULE_IDS = ['douyin', 'github', 'aiNews', 'chill'];

export const MODULE_META = {
  douyin: { title: '抖音热点视频', source: '抖音开放平台' },
  github: { title: 'GitHub 热门 AI 项目', source: 'GitHub Search API' },
  aiNews: { title: 'AI 热点资讯', source: '公开 RSS 聚合' },
  chill: { title: '摸摸鱼资讯', source: '资讯平台聚合' },
};

function emptyModule(id) {
  return {
    id,
    title: MODULE_META[id].title,
    source: MODULE_META[id].source,
    status: 'idle',
    updatedAt: null,
    nextUpdateAt: null,
    note: '',
    error: null,
    items: [],
    meta: {},
  };
}

function seedArticle() {
  const timestamp = nowIso();
  return {
    id: 'seed-inspiration-001',
    title: '在信息洪流里，给自己留一盏小灯',
    content:
      '每天醒来，世界都会多出几百条“重要消息”。我们害怕错过，于是不断刷新，最后却只记得手指滑动的动作。\n\n这个小小的聚合站，是我给自己搭的一间信息小屋：灵感放在手边，热榜扫一眼就好，项目与资讯只留下真正值得点开的链接。不是拒绝世界，而是重新决定，让什么进入注意力。\n\n如果今天只能记住一句话，我希望是：先照顾好自己的好奇，再照顾世界的喧哗。',
    tags: ['随想', '产品'],
    pinned: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createInitialState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    inspirations: [seedArticle()],
    modules: Object.fromEntries(MODULE_IDS.map((id) => [id, emptyModule(id)])),
  };
}

function normalizeModule(id, incoming) {
  const base = emptyModule(id);
  if (!incoming || typeof incoming !== 'object') return base;
  return {
    ...base,
    ...incoming,
    id,
    status: incoming.status === 'refreshing' ? 'idle' : incoming.status || 'idle',
    items: Array.isArray(incoming.items) ? incoming.items : [],
    meta: incoming.meta && typeof incoming.meta === 'object' ? incoming.meta : {},
  };
}

function normalizeState(incoming) {
  const base = createInitialState();
  if (!incoming || typeof incoming !== 'object') return base;
  const modules = {};
  for (const id of MODULE_IDS) {
    modules[id] = normalizeModule(id, incoming.modules?.[id]);
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: incoming.createdAt || base.createdAt,
    updatedAt: incoming.updatedAt || base.updatedAt,
    inspirations: Array.isArray(incoming.inspirations)
      ? incoming.inspirations.filter((item) => item && item.id && item.content)
      : base.inspirations,
    modules,
  };
}

let state = createInitialState();
let writeQueue = Promise.resolve();

export async function initStore() {
  ensureDataDir();
  try {
    const raw = await fs.readFile(config.stateFile, 'utf8');
    state = normalizeState(JSON.parse(raw));
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      console.warn('[store] 状态文件读取失败，将使用初始数据：', error.message);
      try {
        await fs.rename(config.stateFile, path.join(config.dataDir, `state.corrupt-${Date.now()}.json`));
      } catch {
        // 备份失败不影响启动。
      }
    }
    state = createInitialState();
    await saveState();
  }
  return state;
}

export function getState() {
  return state;
}

export function getModule(id) {
  return state.modules[id];
}

export function setModule(id, module) {
  state.modules[id] = normalizeModule(id, module);
  state.updatedAt = nowIso();
}

export function setModuleStatus(id, status) {
  const module = state.modules[id];
  if (!module) return;
  module.status = status;
  if (status === 'refreshing') module.error = null;
}

export function dueModules(now = Date.now()) {
  return MODULE_IDS.filter((id) => {
    const module = state.modules[id];
    if (!module) return true;
    if (!module.updatedAt || !module.nextUpdateAt) return true;
    return now >= Date.parse(module.nextUpdateAt);
  });
}

export function nextUpdateFrom(now, status = 'live') {
  const base = status === 'live' ? refreshIntervalMs : config.retryIntervalMs;
  return new Date(now + base).toISOString();
}

export function updateModuleResult(id, payload) {
  const current = state.modules[id];
  const updatedAt = payload.updatedAt || nowIso();
  state.modules[id] = normalizeModule(id, {
    ...current,
    ...payload,
    id,
    updatedAt,
    nextUpdateAt: payload.nextUpdateAt || nextUpdateFrom(Date.parse(updatedAt), payload.status),
  });
  state.updatedAt = nowIso();
}

export function addInspiration({ title, content, tags = [], pinned = false }) {
  const timestamp = nowIso();
  const item = {
    id: `insp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title: title?.trim() || '',
    content: content.trim(),
    tags: Array.isArray(tags) ? tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 6) : [],
    pinned: Boolean(pinned),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  state.inspirations.unshift(item);
  state.updatedAt = timestamp;
  return item;
}

export function updateInspiration(id, patch) {
  const index = state.inspirations.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const current = state.inspirations[index];
  state.inspirations[index] = {
    ...current,
    ...('title' in patch ? { title: String(patch.title || '').trim() } : {}),
    ...('content' in patch ? { content: String(patch.content || '').trim() } : {}),
    ...('tags' in patch ? { tags: patch.tags } : {}),
    ...('pinned' in patch ? { pinned: Boolean(patch.pinned) } : {}),
    updatedAt: nowIso(),
  };
  state.updatedAt = nowIso();
  return state.inspirations[index];
}

export function deleteInspiration(id) {
  const index = state.inspirations.findIndex((item) => item.id === id);
  if (index === -1) return false;
  state.inspirations.splice(index, 1);
  state.updatedAt = nowIso();
  return true;
}

export function saveState() {
  const snapshot = JSON.stringify(state, null, 2);
  writeQueue = writeQueue
    .catch(() => {})
    .then(async () => {
      ensureDataDir();
      const tempFile = `${config.stateFile}.tmp`;
      await fs.writeFile(tempFile, snapshot, 'utf8');
      await fs.rename(tempFile, config.stateFile);
    });
  return writeQueue;
}
