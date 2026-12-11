import { getPublicConfig } from './config.js';
import { PLATFORMS, PLATFORM_CATEGORIES } from './platforms.js';
import { refreshingModules } from './refresher.js';
import { getState, MODULE_IDS } from './store.js';
import { nowIso } from './utils.js';

export function buildDashboard() {
  const state = getState();
  const modules = state.modules;
  const moduleList = MODULE_IDS.map((id) => modules[id]);
  const liveModules = moduleList.filter((module) => module.status === 'live');
  const readyModules = moduleList.filter((module) => module.items.length > 0);
  const totalItems = moduleList.reduce((sum, module) => sum + module.items.length, 0);
  const updatedTimes = moduleList
    .map((module) => (module.updatedAt ? Date.parse(module.updatedAt) : 0))
    .filter((time) => Number.isFinite(time) && time > 0);
  const nextTimes = moduleList
    .map((module) => (module.nextUpdateAt ? Date.parse(module.nextUpdateAt) : 0))
    .filter((time) => Number.isFinite(time) && time > 0);

  const inspirations = [...state.inspirations].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  return {
    serverTime: nowIso(),
    stateCreatedAt: state.createdAt,
    config: getPublicConfig(),
    modules,
    inspirations,
    platforms: PLATFORMS,
    platformCategories: PLATFORM_CATEGORIES,
    refreshing: refreshingModules(),
    stats: {
      moduleCount: MODULE_IDS.length,
      liveModules: liveModules.length,
      readyModules: readyModules.length,
      totalItems,
      inspirationCount: inspirations.length,
      lastUpdatedAt: updatedTimes.length ? new Date(Math.max(...updatedTimes)).toISOString() : null,
      nextRefreshAt: nextTimes.length ? new Date(Math.min(...nextTimes)).toISOString() : null,
    },
  };
}
