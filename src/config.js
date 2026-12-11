import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Node 20.12+ 内置 .env 读取，避免额外依赖。没有 .env 时静默跳过。
try {
  process.loadEnvFile?.(path.join(rootDir, '.env'));
} catch (error) {
  if (error?.code !== 'ENOENT') {
    console.warn('[config] 读取 .env 失败：', error.message);
  }
}

const toBool = (value, fallback = false) => {
  if (value == null || value === '') return fallback;
  return !['0', 'false', 'no', 'off'].includes(String(value).toLowerCase());
};

const toPositiveNumber = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

export const config = {
  rootDir,
  dataDir: path.join(rootDir, 'data'),
  stateFile: path.join(rootDir, 'data', 'state.json'),
  publicDir: path.join(rootDir, 'public'),
  port: toPositiveNumber(process.env.PORT, 4399),
  refreshIntervalHours: toPositiveNumber(process.env.REFRESH_INTERVAL_HOURS, 24),
  schedulerTickMs: 5 * 60 * 1000,
  retryIntervalMs: 15 * 60 * 1000,
  demoFallback: toBool(process.env.ENABLE_DEMO_FALLBACK, true),
  github: {
    token: process.env.GITHUB_TOKEN?.trim() || '',
    apiBase: 'https://api.github.com',
  },
};

export const refreshIntervalMs = config.refreshIntervalHours * 60 * 60 * 1000;

export function getPublicConfig() {
  return {
    appName: 'Friede Daily',
    version: '1.0.0',
    refreshIntervalHours: config.refreshIntervalHours,
    demoFallback: config.demoFallback,
    tophub: {
      url: 'https://tophub.today/n/3QeLNZwv7k',
      name: '今日热榜 TopHub',
    },
    github: {
      configured: Boolean(config.github.token),
      mode: config.github.token ? 'token' : 'anonymous',
    },
  };
}

export function ensureDataDir() {
  fs.mkdirSync(config.dataDir, { recursive: true });
}
