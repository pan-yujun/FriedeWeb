const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const app = {
  data: null,
  loadingDashboard: false,
  manualBusy: new Set(),
  platformCategory: '全部',
  pollTimer: null,
  pollAttempts: 0,
  composer: { title: '', content: '' },
  confirmHandler: null,
  modalOpen: false,
};

const MODULE_LABELS = {
  douyin: '抖音热点',
  github: 'GitHub 趋势',
  aiNews: 'AI 资讯',
  chill: '摸鱼资讯',
  all: '全部模块',
};

const SLUG_TO_MODULE = {
  douyin: 'douyin',
  github: 'github',
  'ai-news': 'aiNews',
  chill: 'chill',
  all: 'all',
};

const STATUS_LABELS = {
  live: '实时',
  fallback: '示例',
  error: '异常',
  idle: '等待同步',
  refreshing: '同步中',
};

const LANGUAGE_COLORS = {
  Python: '#3572A5',
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  Svelte: '#ff3e00',
  Vue: '#41b883',
  Ruby: '#701516',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Shell: '#89e051',
  HTML: '#e34c26',
  CSS: '#563d7c',
};

const escapeMap = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => escapeMap[character]);
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ''), window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.toString();
  } catch {
    return '';
  }
}

function safeColor(value) {
  return /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : '#6b6b62';
}

function icon(name, extra = '') {
  return `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function truncateText(value, max = 180) {
  const text = String(value || '').trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function searchText(...parts) {
  return parts
    .flat()
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return '0';
  if (number >= 100_000_000) return `${(number / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿`;
  if (number >= 10_000) return `${(number / 10_000).toFixed(1).replace(/\.0$/, '')}万`;
  if (number >= 1_000) return `${(number / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(number));
}

function relTime(iso) {
  if (!iso) return '等待同步';
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '等待同步';
  const diff = Math.max(0, Date.now() - time);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 2 * day) return '昨天';
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(time);
}

function untilTime(iso) {
  if (!iso) return '';
  const diff = Date.parse(iso) - Date.now();
  if (!Number.isFinite(diff)) return '';
  if (diff <= 0) return '即将刷新';
  const minute = 60 * 1000;
  const hour = 60 * minute;
  if (diff < hour) return `${Math.max(1, Math.round(diff / minute))} 分钟后`;
  if (diff < 24 * hour) return `${Math.round(diff / hour)} 小时后`;
  return `${Math.round(diff / (24 * hour))} 天后`;
}

function formatDate(iso) {
  if (!iso) return '未标注日期';
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '未标注日期';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(time)
    .replaceAll('/', '.');
}

function formatToday(date = new Date()) {
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 · ${weekday}`;
}

function dayOfYear(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date - start) / 86_400_000);
}

function moduleById(id) {
  return app.data?.modules?.[id] || null;
}

function statusLabel(module) {
  if (!module) return '等待同步';
  if (app.data?.refreshing?.includes(module.id) || app.manualBusy.has(module.id)) return '同步中';
  return STATUS_LABELS[module.status] || '等待同步';
}

function setUpdated(element, module) {
  if (!element) return;
  const prefix = app.data?.refreshing?.includes(module.id) || app.manualBusy.has(module.id)
    ? '同步中'
    : STATUS_LABELS[module.status] || '等待同步';
  element.dataset.relPrefix = prefix;
  element.dataset.relTime = module.updatedAt || '';
  element.textContent = module.updatedAt ? `${prefix} · ${relTime(module.updatedAt)}` : '等待同步';
}

function updateRelativeLabels() {
  $$('[data-rel-time]').forEach((element) => {
    const prefix = element.dataset.relPrefix || '';
    const time = element.dataset.relTime;
    element.textContent = time ? `${prefix}${prefix ? ' · ' : ''}${relTime(time)}` : prefix || '等待同步';
  });
}

function emptyState(title, description, hint = '') {
  return `
    <div class="empty-state">
      <strong>${esc(title)}</strong>
      <p>${esc(description)}</p>
      ${hint ? `<p>${esc(hint)}</p>` : ''}
    </div>`;
}

function noticeFor(module, { douyin = false } = {}) {
  if (!module) return '';
  const isPublicFallback = douyin && module.mode === 'public';
  const show = module.status === 'fallback' || module.status === 'error' || isPublicFallback;
  if (!show) return '';
  const tone = module.status === 'error' ? 'error' : 'warn';
  const title =
    module.status === 'fallback'
      ? '当前展示备用内容'
      : module.status === 'error'
        ? '这个数据源暂时不可用'
        : '已切换到备用数据源';
  const docsLink =
    douyin && !app.data?.config?.douyin?.configured
      ? ` <a href="${esc(app.data.config.douyin.docsUrl)}" target="_blank" rel="noopener noreferrer">配置抖音开放平台 →</a>`
      : '';
  return `
    <div class="module-notice" data-tone="${tone}">
      ${icon('alert')}
      <div>
        <strong>${esc(title)}</strong>
        ${module.note ? ` ${esc(module.note)}` : ''}${docsLink}
        ${module.error ? `<span class="notice-detail">${esc(truncateText(module.error, 180))}</span>` : ''}
      </div>
    </div>`;
}

function renderNotice(containerId, module, options) {
  const container = $(`#${containerId}`);
  if (!container) return;
  const html = noticeFor(module, options);
  container.innerHTML = html;
  container.hidden = !html;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
    cache: 'no-store',
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(payload?.message || `请求失败（HTTP ${response.status}）`);
  }
  return payload;
}

function toast(message, { tone = 'default', duration = 3600 } = {}) {
  const region = $('#toast-region');
  if (!region) return;
  const node = document.createElement('div');
  const iconName = tone === 'success' ? 'check' : tone === 'error' ? 'alert' : tone === 'warn' ? 'clock' : 'spark';
  node.className = 'toast';
  node.dataset.tone = tone;
  node.innerHTML = `${icon(iconName)}<span></span>`;
  node.querySelector('span').textContent = message;
  region.append(node);
  const remove = () => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 260);
  };
  node.addEventListener('click', remove);
  setTimeout(remove, duration);
}

/* ============================================================
   Theme / date / navigation
   ============================================================ */

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('friede-theme', theme);
  } catch {
    // 忽略隐私模式下的存储错误。
  }
  const toggle = $('[data-action="toggle-theme"]');
  if (toggle) {
    toggle.setAttribute('aria-label', theme === 'dark' ? '切换到明亮主题' : '切换到暗色主题');
  }
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem('friede-theme');
  } catch {
    saved = null;
  }
  const preferred = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  setTheme(saved || preferred);
}

function initDates() {
  const now = new Date();
  const heroDate = $('#hero-date');
  if (heroDate) heroDate.textContent = formatToday(now);
  const issue = $('#hero-issue');
  if (issue) issue.textContent = String(dayOfYear(now)).padStart(3, '0');
  $$('#footer-year, #footer-year-2').forEach((element) => {
    element.textContent = String(now.getFullYear());
  });
}

function initNavigation() {
  const sections = [$('#overview'), ...$$('.section')].filter(Boolean);
  const navLinks = $$('[data-nav]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (!visible.length) return;
        const id = visible[0].target.id;
        navLinks.forEach((link) => {
          link.classList.toggle('active', link.dataset.nav === id);
        });
      },
      { rootMargin: '-18% 0px -62% 0px', threshold: [0, 0.05, 0.2] },
    );
    sections.forEach((section) => observer.observe(section));
  }

  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      const search = $('#global-search');
      if (search?.value) {
        search.value = '';
        applySearch();
      }
      document.body.classList.remove('nav-open');
    });
  });
}

/* ============================================================
   Dashboard loading / polling
   ============================================================ */

function applyDashboard(dashboard) {
  if (!dashboard) return;
  app.data = dashboard;
  renderAll();
}

async function loadDashboard({ quiet = false } = {}) {
  if (app.loadingDashboard) return;
  app.loadingDashboard = true;
  try {
    const dashboard = await api('/api/dashboard');
    app.data = dashboard;
    renderAll();
  } catch (error) {
    if (!quiet) toast(`加载失败：${error.message}`, { tone: 'error', duration: 5000 });
  } finally {
    app.loadingDashboard = false;
    schedulePoll();
  }
}

function schedulePoll() {
  clearTimeout(app.pollTimer);
  if (!app.data) return;
  const busy = app.data.refreshing?.length > 0;
  const idle = Object.values(app.data.modules || {}).some(
    (module) => module.status === 'idle' && !module.items.length,
  );
  if ((busy || idle) && app.pollAttempts < 35) {
    app.pollAttempts += 1;
    app.pollTimer = setTimeout(() => loadDashboard({ quiet: true }), 1500);
  } else {
    app.pollAttempts = 0;
  }
}

/* ============================================================
   Render: shell / stats
   ============================================================ */

function renderStats() {
  const { stats, modules } = app.data;
  const total = (stats.totalItems || 0) + (stats.inspirationCount || 0);
  const totalElement = $('#stat-items');
  const liveElement = $('#stat-live');
  const updatedElement = $('#stat-updated');
  if (totalElement) totalElement.textContent = total ? total.toLocaleString('zh-CN') : '—';
  if (liveElement) liveElement.textContent = `${stats.liveModules || 0}/4`;
  if (updatedElement) {
    updatedElement.textContent = stats.lastUpdatedAt ? relTime(stats.lastUpdatedAt) : '同步中';
    updatedElement.dataset.relTime = stats.lastUpdatedAt || '';
    updatedElement.dataset.relPrefix = '';
  }

  const navCounts = {
    'nav-count-inspiration': stats.inspirationCount,
    'nav-count-douyin': modules.douyin?.items?.length,
    'nav-count-github': modules.github?.items?.length,
    'nav-count-ai': modules.aiNews?.items?.length,
    'nav-count-chill': app.data.platforms?.length,
  };
  for (const [id, count] of Object.entries(navCounts)) {
    const element = document.getElementById(id);
    if (element) element.textContent = count == null ? '—' : String(count).padStart(2, '0');
  }

  renderSidebarStatus();
}

function renderSidebarStatus() {
  const dot = $('#side-dot');
  const status = $('#side-status');
  const next = $('#side-next');
  if (!dot || !status || !next) return;

  const { stats } = app.data;
  const modules = Object.values(app.data.modules || {});
  const busy = app.data.refreshing?.length > 0 || app.manualBusy.size > 0;
  const hasError = modules.some((module) => module.status === 'error');
  const hasFallback = modules.some((module) => module.status === 'fallback');

  if (busy && stats.liveModules < 4) {
    dot.dataset.state = 'loading';
    status.textContent = '正在同步数据源';
  } else if (stats.liveModules === 4) {
    dot.dataset.state = 'live';
    status.textContent = '全部数据源在线';
  } else if (hasError && !stats.liveModules) {
    dot.dataset.state = 'error';
    status.textContent = '数据源连接异常';
  } else if (hasFallback || stats.liveModules < 4) {
    dot.dataset.state = hasError ? 'error' : 'fallback';
    status.textContent = `${stats.liveModules} 个实时源 · ${4 - stats.liveModules} 个备用`;
  } else {
    dot.dataset.state = 'loading';
    status.textContent = '正在连接数据源';
  }

  next.textContent = stats.nextRefreshAt
    ? `下次自动更新 ${untilTime(stats.nextRefreshAt)}`
    : `每 ${app.data.config?.refreshIntervalHours || 24} 小时自动更新`;
}

function syncBusyStates() {
  const busy = new Set([...(app.data?.refreshing || []), ...app.manualBusy]);
  $$('[data-action="refresh"][data-module]').forEach((button) => {
    const moduleId = SLUG_TO_MODULE[button.dataset.module] || button.dataset.module;
    const isBusy = busy.has(moduleId);
    button.classList.toggle('is-busy', isBusy);
    button.disabled = isBusy;
    button.setAttribute('aria-busy', String(isBusy));
  });
  $$('[data-action="refresh-all"]').forEach((button) => {
    const isBusy = app.manualBusy.has('all');
    button.classList.toggle('is-busy', isBusy);
    button.disabled = isBusy;
    button.setAttribute('aria-busy', String(isBusy));
  });
}

/* ============================================================
   Render: inspirations
   ============================================================ */

function inspirationCard(item) {
  const tags = Array.isArray(item.tags) ? item.tags : [];
  const query = searchText(item.title, item.content, tags);
  return `
    <article class="feature-card" data-search="${esc(query)}">
      <span class="feature-quote" aria-hidden="true">${icon('quote')}</span>
      <div class="feature-topline">
        ${item.pinned ? `<span class="pin-badge">${icon('pin')} PINNED</span>` : ''}
        <span class="feature-date">${esc(formatDate(item.createdAt))}</span>
        <div class="feature-tags">
          ${tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}
        </div>
      </div>
      <h3 class="feature-title">${esc(item.title || truncateText(item.content, 36))}</h3>
      <div class="feature-body">${esc(truncateText(item.content, 900))}</div>
      <div class="feature-foot">
        <button type="button" class="read-more" data-action="read-inspiration" data-id="${esc(item.id)}">
          阅读全文 ${icon('arrow')}
        </button>
        <div class="card-actions">
          <button type="button" class="icon-action" data-action="edit-inspiration" data-id="${esc(item.id)}" aria-label="编辑这条灵感">${icon('edit')}</button>
          <button type="button" class="icon-action danger" data-action="delete-inspiration" data-id="${esc(item.id)}" aria-label="删除这条灵感">${icon('trash')}</button>
        </div>
      </div>
    </article>`;
}

function renderInspirations() {
  const container = $('#inspiration-layout');
  if (!container) return;
  const inspirations = app.data.inspirations || [];
  const featured = inspirations[0];
  const others = inspirations.slice(1, 5);

  const featureHtml = featured
    ? inspirationCard(featured)
    : emptyState('还没有灵感', '在右边写下一句话，它就会成为这间小屋的第一盏灯。');

  const sideHtml = `
    <div class="inspiration-side">
      <form class="quick-note" id="quick-note-form" data-form="quick-note">
        <div class="quick-note-head">
          <strong>随手记一笔</strong>
          <span>QUICK CAPTURE</span>
        </div>
        <label class="sr-only" for="quick-title">灵感标题（可选）</label>
        <input class="quick-title" id="quick-title" name="title" type="text" maxlength="160" placeholder="给灵感一个标题（可选）" value="${esc(app.composer.title)}" autocomplete="off" />
        <label class="sr-only" for="quick-content">灵感内容</label>
        <textarea class="quick-content" id="quick-content" name="content" maxlength="20000" placeholder="此刻在想什么？写下来，别让它溜走。" required>${esc(app.composer.content)}</textarea>
        <div class="quick-foot">
          <span class="quick-hint">Ctrl / ⌘ + Enter 保存<br />内容只保存在本地</span>
          <button class="quick-submit" type="submit">${icon('plus')} 存入灵感</button>
        </div>
      </form>
      <div class="inspiration-list">
        ${others.length
          ? others
              .map(
                (item, index) => `
                  <button class="mini-note" type="button" data-action="read-inspiration" data-id="${esc(item.id)}" data-search="${esc(searchText(item.title, item.content))}">
                    <span class="mini-note-index">${String(index + 2).padStart(2, '0')}</span>
                    <span class="mini-note-body">
                      <strong>${esc(item.title || truncateText(item.content, 26))}</strong>
                      <span>${esc(formatDate(item.createdAt))} · ${esc(truncateText(item.content, 42))}</span>
                    </span>
                    ${icon('arrow')}
                  </button>`,
              )
              .join('')
          : '<div class="empty-mini">更多灵感会在这里排成一小列。<br />先写下今天的第一个念头吧。</div>'}
      </div>
    </div>`;

  container.innerHTML = featureHtml + sideHtml;
  const updated = $('#inspiration-updated');
  if (updated) updated.textContent = `${inspirations.length} 条 · 本地保存`;
}

/* ============================================================
   Render: Douyin
   ============================================================ */

function renderDouyin() {
  const module = moduleById('douyin');
  const grid = $('#douyin-grid');
  if (!module || !grid) return;
  setUpdated($('#douyin-updated'), module);
  renderNotice('douyin-notice', module, { douyin: true });

  if (!module.items?.length) {
    grid.innerHTML = emptyState('还没有抖音榜单', '数据源正在准备中，稍候刷新一下。');
    return;
  }

  grid.innerHTML = module.items
    .map((item, index) => {
      const url = safeUrl(item.url);
      const cover = safeUrl(item.cover);
      const hotWord = String(item.hotWords || '').split(',')[0];
      const stats = [
        Number(item.playCount) > 0 ? `播放 ${formatCount(item.playCount)}` : '',
        Number(item.diggCount) > 0 ? `赞 ${formatCount(item.diggCount)}` : '',
      ].filter(Boolean);
      const title = item.title || '抖音热门视频';
      return `
        <a class="douyin-card" href="${esc(url || 'https://www.douyin.com/hot')}" target="_blank" rel="noopener noreferrer"
          data-search="${esc(searchText(title, item.author, item.hotWords))}" title="${esc(title)}">
          <div class="cover-fallback cover-${index % 6}" data-glyph="${esc(String(title).slice(0, 1))}"></div>
          ${cover ? `<img class="douyin-cover" src="${esc(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-remove-on-error="true" />` : ''}
          <div class="douyin-shade"></div>
          <div class="douyin-top">
            <span class="rank-badge">NO.${String(item.rank || index + 1).padStart(2, '0')}</span>
            <span class="card-play">${icon('play')}</span>
          </div>
          ${item.demo ? '<span class="demo-badge">示例</span>' : ''}
          <div class="douyin-content">
            ${hotWord ? `<span class="douyin-hotword"># ${esc(hotWord)}</span>` : ''}
            <h3 class="douyin-title">${esc(title)}</h3>
            <p class="douyin-author">${esc(item.author || '抖音创作者')}</p>
            ${stats.length ? `<div class="douyin-stats">${stats.map((stat) => `<span>${esc(stat)}</span>`).join('')}</div>` : ''}
          </div>
        </a>`;
    })
    .join('');
}

/* ============================================================
   Render: GitHub
   ============================================================ */

function renderGithub() {
  const module = moduleById('github');
  const grid = $('#github-grid');
  if (!module || !grid) return;
  setUpdated($('#github-updated'), module);
  renderNotice('github-notice', module);

  if (!module.items?.length) {
    grid.innerHTML = emptyState('还没有项目数据', 'GitHub 趋势正在路上，稍后刷新看看。');
    return;
  }

  grid.innerHTML = module.items
    .map((item, index) => {
      const [owner, name] = String(item.fullName || item.name || '').split('/');
      const language = item.language || '';
      const color = LANGUAGE_COLORS[language] || '#8c8c83';
      const initial = (name || owner || 'G').slice(0, 1).toUpperCase();
      const avatar = safeUrl(item.ownerAvatar);
      const topics = Array.isArray(item.topics) ? item.topics.slice(0, 2) : [];
      return `
        <a class="repo-card" href="${esc(safeUrl(item.url) || '#')}" target="_blank" rel="noopener noreferrer"
          data-search="${esc(searchText(item.fullName, item.description, language, topics))}">
          <span class="repo-rank">${String(item.rank || index + 1).padStart(2, '0')}</span>
          <span class="repo-avatar">
            <span>${esc(initial)}</span>
            ${avatar ? `<img src="${esc(avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-remove-on-error="true" />` : ''}
          </span>
          <span class="repo-main">
            <span class="repo-name-row">
              <span class="repo-name"><span>${esc(owner)}/</span>${esc(name)}</span>
              ${icon('external', 'repo-ext')}
            </span>
            <span class="repo-desc">${esc(item.description || '暂无项目简介')}</span>
            <span class="repo-meta">
              <span>${icon('star')} ${esc(formatCount(item.stars))}</span>
              <span>${icon('fork')} ${esc(formatCount(item.forks))}</span>
              ${language ? `<span class="repo-lang"><i class="lang-dot" style="background:${safeColor(color)}"></i>${esc(language)}</span>` : ''}
              <span class="repo-topics">${topics.map((topic) => `<span class="repo-topic">#${esc(topic)}</span>`).join('')}</span>
            </span>
          </span>
          ${item.demo ? '<span class="demo-badge" style="top:12px;right:12px;background:var(--surface-2);color:var(--muted)">示例</span>' : ''}
        </a>`;
    })
    .join('');
}

/* ============================================================
   Render: AI news
   ============================================================ */

function renderAiNews() {
  const module = moduleById('aiNews');
  const grid = $('#ai-news-grid');
  if (!module || !grid) return;
  setUpdated($('#ai-updated'), module);
  renderNotice('ai-notice', module);

  if (!module.items?.length) {
    grid.innerHTML = emptyState('还没有 AI 资讯', '公开资讯源暂时没有可展示的内容，稍后刷新看看。');
    return;
  }

  const [lead, ...rest] = module.items;
  const leadUrl = safeUrl(lead.url);
  const leadMeta = lead.publishedAt ? relTime(lead.publishedAt) : '官方入口';
  const leadHtml = `
    <a class="ai-lead" href="${esc(leadUrl || '#')}" target="_blank" rel="noopener noreferrer"
      data-search="${esc(searchText(lead.title, lead.summary, lead.source))}">
      <div class="ai-lead-copy">
        <div class="lead-topline">
          <span class="ai-badge">${icon('spark')} TOP SIGNAL</span>
          <span class="lead-source">${esc(lead.source || '未知来源')}</span>
          <span class="lead-date">${esc(leadMeta)}</span>
        </div>
        <h3 class="lead-title">${esc(lead.title)}</h3>
        ${lead.summary ? `<p class="lead-summary">${esc(lead.summary)}</p>` : ''}
      </div>
      <div class="ai-lead-side">
        <span class="lead-arrow">${icon('arrow')}</span>
        <span class="lead-score">RANK 01<br />CURATED SIGNAL</span>
      </div>
    </a>`;

  const restHtml = rest
    .map((item, index) => {
      const url = safeUrl(item.url);
      return `
        <a class="ai-item" href="${esc(url || '#')}" target="_blank" rel="noopener noreferrer"
          data-search="${esc(searchText(item.title, item.summary, item.source))}">
          <span class="ai-item-index">${String(index + 2).padStart(2, '0')}</span>
          <span class="ai-item-body">
            <span class="ai-item-meta"><b>${esc(item.source || '资讯')}</b><span>·</span><span>${esc(item.publishedAt ? relTime(item.publishedAt) : '官方入口')}</span></span>
            <span class="ai-item-title">${esc(item.title)}</span>
            ${item.summary ? `<span class="ai-item-summary">${esc(item.summary)}</span>` : ''}
          </span>
          ${icon('arrow', 'ai-item-arrow')}
        </a>`;
    })
    .join('');

  grid.innerHTML = leadHtml + restHtml;
}

/* ============================================================
   Render: Chill
   ============================================================ */

function renderChill() {
  const module = moduleById('chill');
  const grid = $('#platform-grid');
  const tabs = $('#platform-tabs');
  const news = $('#chill-news');
  if (!module || !grid || !tabs || !news) return;
  setUpdated($('#chill-updated'), module);
  renderNotice('chill-notice', module);

  const categories = app.data.platformCategories || ['全部'];
  if (!categories.includes(app.platformCategory)) app.platformCategory = '全部';

  tabs.innerHTML = categories
    .map(
      (category) => `<button class="chip${category === app.platformCategory ? ' active' : ''}" type="button"
        role="tab" aria-selected="${category === app.platformCategory}" data-action="filter-platform" data-category="${esc(category)}">${esc(category)}</button>`,
    )
    .join('');

  grid.innerHTML =
    (app.data.platforms || [])
      .map(
        (platform) => `
          <a class="platform-card" href="${esc(safeUrl(platform.url) || '#')}" target="_blank" rel="noopener noreferrer"
            data-platform-category="${esc(platform.category)}" data-search="${esc(searchText(platform.name, platform.tagline, platform.category))}"
            style="--platform-color:${safeColor(platform.color)}">
            <span class="platform-mark">${esc(platform.mark || platform.name.slice(0, 1))}</span>
            <span class="platform-body">
              <strong class="platform-name">${esc(platform.name)}</strong>
              <span class="platform-tagline">${esc(platform.tagline)}</span>
            </span>
            ${icon('external', 'platform-ext')}
          </a>`,
      )
      .join('') + '<div class="filter-empty" id="platform-empty" hidden>这个分类下暂时没有平台。</div>';

  if (module.items?.length) {
    news.innerHTML = module.items
      .map(
        (item, index) => `
          <a class="chill-article" href="${esc(safeUrl(item.url) || '#')}" target="_blank" rel="noopener noreferrer"
            data-search="${esc(searchText(item.title, item.summary, item.source))}">
            <span class="chill-article-num">${String(index + 1).padStart(2, '0')}</span>
            <span class="chill-article-title">${esc(item.title)}</span>
            <span class="chill-article-source">${esc(item.source || '')}</span>
          </a>`,
      )
      .join('');
  } else {
    news.innerHTML = emptyState('暂时没有摸鱼读物', '平台入口还在，先去别处逛逛。');
  }

  applyPlatformFilter();
}

function applyPlatformFilter() {
  const cards = $$('#platform-grid [data-platform-category]');
  let visible = 0;
  cards.forEach((card) => {
    const matched = app.platformCategory === '全部' || card.dataset.platformCategory === app.platformCategory;
    card.classList.toggle('category-hidden', !matched);
    card.style.display = matched ? '' : 'none';
    if (matched) visible += 1;
  });
  const empty = $('#platform-empty');
  if (empty) empty.hidden = visible !== 0;
  $$('#platform-tabs .chip').forEach((tab) => {
    const active = tab.dataset.category === app.platformCategory;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
}

/* ============================================================
   Search
   ============================================================ */

function applySearch() {
  const input = $('#global-search');
  const query = String(input?.value || '').trim().toLowerCase();
  const searchable = $$('[data-search]');
  searchable.forEach((element) => {
    const matched = !query || String(element.dataset.search || '').includes(query);
    element.classList.toggle('search-hidden', !matched);
  });

  const sections = $$('[data-section]');
  sections.forEach((section) => {
    const cards = $$('[data-search]', section).filter((element) => !element.classList.contains('category-hidden'));
    if (!query || !cards.length) {
      section.classList.remove('search-hidden');
      return;
    }
    const visible = cards.some((element) => !element.classList.contains('search-hidden'));
    section.classList.toggle('search-hidden', !visible);
  });

  const summary = $('#search-summary');
  if (!summary) return;
  if (!query) {
    summary.hidden = true;
    summary.textContent = '';
    return;
  }

  const visibleCards = searchable.filter(
    (element) =>
      !element.classList.contains('search-hidden') &&
      !element.classList.contains('category-hidden'),
  );
  const visibleSections = sections.filter((section) => !section.classList.contains('search-hidden'));
  summary.hidden = false;
  if (!visibleCards.length) {
    summary.innerHTML = `没有找到与 <strong>“${esc(query)}”</strong> 相关的内容，试试更短的关键词，或按 Esc 清除搜索。`;
  } else {
    summary.innerHTML = `<strong>“${esc(query)}”</strong> 找到 ${visibleCards.length} 条结果，分布在 ${visibleSections.length} 个模块。按 Esc 清除搜索。`;
  }
}

/* ============================================================
   Full render
   ============================================================ */

function renderAll() {
  if (!app.data) return;
  renderStats();
  renderInspirations();
  renderDouyin();
  renderGithub();
  renderAiNews();
  renderChill();
  updateRelativeLabels();
  syncBusyStates();
  applySearch();
}

/* ============================================================
   Modals
   ============================================================ */

function openModal(content, { wide = false, narrow = false, label = '对话框' } = {}) {
  closeModal();
  const root = $('#modal-root');
  if (!root) return;
  const widthClass = wide ? 'modal-wide' : narrow ? 'modal-narrow' : '';
  root.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <section class="modal ${widthClass}" role="dialog" aria-modal="true" aria-label="${esc(label)}">
        ${content}
      </section>
    </div>`;
  document.body.style.overflow = 'hidden';
  app.modalOpen = true;
  const target =
    $('.modal input, .modal textarea, .modal select', root) ||
    $('.modal .btn-primary, .modal .modal-close', root);
  setTimeout(() => target?.focus({ preventScroll: true }), 50);
}

function closeModal() {
  const root = $('#modal-root');
  if (root) root.innerHTML = '';
  document.body.style.overflow = '';
  app.modalOpen = false;
  app.confirmHandler = null;
}

function findInspiration(id) {
  return (app.data?.inspirations || []).find((item) => item.id === id);
}

function openArticle(id) {
  const item = findInspiration(id);
  if (!item) {
    toast('这条灵感已经不存在了', { tone: 'warn' });
    return;
  }
  const tags = Array.isArray(item.tags) ? item.tags : [];
  openModal(
    `
      <button class="modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
      <span class="modal-kicker">IDEA / ${esc(formatDate(item.createdAt))}</span>
      <h2>${esc(item.title || '无题')}</h2>
      <div class="article-modal-meta">
        ${item.pinned ? `<span class="pin-badge">${icon('pin')} PINNED</span>` : ''}
        ${tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}
      </div>
      <div class="article-modal-body">${esc(item.content)}</div>
      <div class="article-modal-foot">
        <button class="btn btn-danger" type="button" data-action="delete-inspiration" data-id="${esc(item.id)}">${icon('trash')} 删除</button>
        <button class="btn" type="button" data-action="edit-inspiration" data-id="${esc(item.id)}">${icon('edit')} 编辑</button>
        <span class="spacer"></span>
        <button class="btn btn-dark" type="button" data-action="close-modal">完成</button>
      </div>`,
    { wide: true, label: item.title || '灵感全文' },
  );
}

function openEditor(id = '') {
  const item = id ? findInspiration(id) : null;
  const tags = item?.tags?.join('，') || '';
  openModal(
    `
      <button class="modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
      <span class="modal-kicker">${item ? 'EDIT NOTE' : 'NEW NOTE'}</span>
      <h2>${item ? '编辑这条灵感' : '记下一个新念头'}</h2>
      <p class="modal-sub">不必写得完整。一个句子、一个画面，或者一个还没有答案的问题，都值得留下。</p>
      <form data-form="inspiration-editor" data-id="${esc(item?.id || '')}">
        <label class="field">
          <span class="field-label"><span>标题 / TITLE（可选）</span><span>最多 160 字</span></span>
          <input type="text" name="title" maxlength="160" value="${esc(item?.title || '')}" placeholder="给这个念头一个名字" />
        </label>
        <label class="field">
          <span class="field-label"><span>正文 / NOTE</span><span>最多 20000 字</span></span>
          <textarea name="content" maxlength="20000" required placeholder="此刻在想什么？">${esc(item?.content || '')}</textarea>
        </label>
        <label class="field">
          <span class="field-label"><span>标签 / TAGS</span><span>用逗号分隔，最多 6 个</span></span>
          <input type="text" name="tags" maxlength="160" value="${esc(tags)}" placeholder="随想，产品，待办" />
        </label>
        <label class="check-row">
          <input type="checkbox" name="pinned" ${item?.pinned ? 'checked' : ''} />
          <span>置顶这条灵感</span>
        </label>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">${icon('check')} ${item ? '保存修改' : '存入灵感'}</button>
        </div>
      </form>`,
    { wide: true, label: item ? '编辑灵感' : '新建灵感' },
  );
}

function openSettings() {
  if (!app.data) {
    toast('数据还在加载，请稍候', { tone: 'warn' });
    return;
  }
  const { modules, config, stats } = app.data;
  const rows = [
    ['douyin', '抖音热点视频', config.douyin.configured ? '开放平台已配置' : '未配置 · 当前可能展示示例数据'],
    ['github', 'GitHub 热门项目', config.github.configured ? '使用 Personal Access Token' : '匿名 Search API'],
    ['aiNews', 'AI 热点资讯', '公开 RSS 聚合 · 按相关度排序'],
    ['chill', '摸摸鱼资讯', '公开 RSS + 16 个平台入口'],
  ]
    .map(([id, name, detail]) => {
      const module = modules[id];
      const status = module?.status || 'idle';
      return `
        <div class="status-row">
          <span class="status-dot" data-state="${status === 'live' ? 'live' : status === 'error' ? 'error' : 'fallback'}"></span>
          <span class="status-row-main">
            <strong>${esc(name)}</strong>
            <span>${esc(detail)}${module?.updatedAt ? ` · ${esc(relTime(module.updatedAt))}` : ''}</span>
          </span>
          <span class="status-pill ${esc(status)}">${esc(STATUS_LABELS[status] || status)}</span>
        </div>`;
    })
    .join('');

  openModal(
    `
      <button class="modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
      <span class="modal-kicker">DATA SOURCES / SETUP</span>
      <h2>数据源设置</h2>
      <p class="modal-sub">四个模块各自缓存 24 小时，也支持随时手动刷新。密钥只从服务端 <code>.env</code> 读取，不会下发到浏览器。</p>
      <div class="status-list">${rows}</div>
      <div class="setup-note">
        <strong>抖音热榜需要开放平台授权。</strong>
        创建「网站应用」并申请「抖音热门视频榜单」能力（scope：<code>data.external.billboard_hot_video</code>）后，把
        <code>DOUYIN_CLIENT_KEY</code> 与 <code>DOUYIN_CLIENT_SECRET</code> 写入项目根目录的 <code>.env</code>，重启服务即可。
        <a href="${esc(config.douyin.docsUrl)}" target="_blank" rel="noopener noreferrer">查看能力接入文档 →</a>
      </div>
      <div class="code-block" id="env-snippet"># .env
PORT=4399
REFRESH_INTERVAL_HOURS=24

# 抖音开放平台 · 热门视频榜能力
DOUYIN_CLIENT_KEY=your_client_key
DOUYIN_CLIENT_SECRET=your_client_secret
# 也可以直接填已签发的 client token
DOUYIN_ACCESS_TOKEN=

# GitHub（可选，配置后额度更高）
GITHUB_TOKEN=

# 数据源全挂时是否展示明确的备用内容
ENABLE_DEMO_FALLBACK=true</div>
      <button class="btn btn-ghost" type="button" style="margin-top:8px" data-action="copy-code" data-target="env-snippet">${icon('copy')} 复制配置模板</button>
      <div class="modal-actions">
        <span class="status-row-main" style="flex:1"><strong style="font-size:10px">当前状态</strong><span>${stats.liveModules}/4 实时源 · ${stats.totalItems} 条聚合内容 · 每 ${config.refreshIntervalHours} 小时更新</span></span>
        <button class="btn btn-primary" type="button" data-action="refresh-all">${icon('refresh')} 立即刷新全部</button>
      </div>`,
    { wide: true, label: '数据源设置' },
  );
}

function openConfirm({ title, message, confirmText = '确认', danger = false, onConfirm }) {
  openModal(
    `
      <button class="modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
      <span class="modal-kicker">PLEASE CONFIRM</span>
      <h2>${esc(title)}</h2>
      <p class="confirm-copy">${esc(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-action="confirm-action">${esc(confirmText)}</button>
      </div>`,
    { narrow: true, label: title },
  );
  // openModal 会重置上一次的回调，因此必须在弹窗打开后再登记。
  app.confirmHandler = onConfirm;
}

/* ============================================================
   Actions
   ============================================================ */

async function doRefresh(moduleId) {
  if (app.manualBusy.has(moduleId)) return;
  if (moduleId === 'all' && app.manualBusy.size) {
    toast('刷新正在进行中，请稍等', { tone: 'warn' });
    return;
  }
  app.manualBusy.add(moduleId);
  if (moduleId === 'all') {
    ['douyin', 'github', 'aiNews', 'chill'].forEach((id) => app.manualBusy.add(id));
  }
  syncBusyStates();
  const label = MODULE_LABELS[moduleId] || moduleId;
  toast(`正在刷新${label}…`, { tone: 'warn', duration: 1800 });
  try {
    const slug = moduleId === 'aiNews' ? 'ai-news' : moduleId;
    const result = await api(`/api/refresh/${slug}`, { method: 'POST' });
    if (result.dashboard) applyDashboard(result.dashboard);
    const failed =
      moduleId === 'all'
        ? Number(result.failed) > 0 || Number(result.fallbackModules) > 0
        : !result.ok;
    if (failed) {
      toast(`${label}已刷新，但部分数据源返回了备用内容`, { tone: 'warn', duration: 5000 });
    } else {
      toast(`${label}已更新`, { tone: 'success' });
    }
  } catch (error) {
    toast(`刷新失败：${error.message}`, { tone: 'error', duration: 5000 });
  } finally {
    app.manualBusy.delete(moduleId);
    if (moduleId === 'all') {
      ['douyin', 'github', 'aiNews', 'chill'].forEach((id) => app.manualBusy.delete(id));
    }
    syncBusyStates();
  }
}

async function createInspiration(payload, button) {
  const original = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.textContent = '保存中…';
  }
  try {
    const result = await api('/api/inspirations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    app.composer = { title: '', content: '' };
    if (result.dashboard) applyDashboard(result.dashboard);
    toast('灵感已收好', { tone: 'success' });
    return true;
  } catch (error) {
    toast(`保存失败：${error.message}`, { tone: 'error' });
    if (button && original) {
      button.disabled = false;
      button.innerHTML = original;
    }
    return false;
  }
}

async function updateInspiration(id, payload, button) {
  const original = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.textContent = '保存中…';
  }
  try {
    const result = await api(`/api/inspirations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (result.dashboard) applyDashboard(result.dashboard);
    closeModal();
    toast('灵感已更新', { tone: 'success' });
  } catch (error) {
    toast(`保存失败：${error.message}`, { tone: 'error' });
    if (button && original) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

function deleteInspiration(id) {
  const item = findInspiration(id);
  openConfirm({
    title: '删除这条灵感？',
    message: `「${truncateText(item?.title || item?.content || '这条灵感', 42)}」会被永久删除，且无法恢复。`,
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      const result = await api(`/api/inspirations/${id}`, { method: 'DELETE' });
      if (result.dashboard) applyDashboard(result.dashboard);
      toast('灵感已删除', { tone: 'success' });
    },
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制到剪贴板', { tone: 'success' });
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    try {
      document.execCommand('copy');
      toast('已复制到剪贴板', { tone: 'success' });
    } catch {
      toast('复制失败，请手动选择文本', { tone: 'error' });
    }
    area.remove();
  }
}

/* ============================================================
   Event wiring
   ============================================================ */

document.addEventListener('click', async (event) => {
  const actionElement = event.target.closest('[data-action]');
  if (!actionElement) return;
  const action = actionElement.dataset.action;

  if (action === 'backdrop-close') {
    if (event.target === actionElement) closeModal();
    return;
  }

  if (action === 'close-modal') {
    closeModal();
    return;
  }

  if (action === 'toggle-nav') {
    document.body.classList.toggle('nav-open');
    return;
  }

  if (action === 'close-nav') {
    document.body.classList.remove('nav-open');
    return;
  }

  if (action === 'toggle-theme') {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    return;
  }

  if (action === 'refresh-all') {
    if (app.modalOpen) closeModal();
    await doRefresh('all');
    return;
  }

  if (action === 'refresh') {
    const moduleId = SLUG_TO_MODULE[actionElement.dataset.module] || actionElement.dataset.module;
    await doRefresh(moduleId);
    return;
  }

  if (action === 'open-settings') {
    openSettings();
    return;
  }

  if (action === 'focus-composer') {
    const search = $('#global-search');
    if (search?.value) {
      search.value = '';
      applySearch();
    }
    const content = $('#quick-content');
    content?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => content?.focus({ preventScroll: true }), 320);
    return;
  }

  if (action === 'read-inspiration') {
    openArticle(actionElement.dataset.id);
    return;
  }

  if (action === 'edit-inspiration') {
    openEditor(actionElement.dataset.id);
    return;
  }

  if (action === 'delete-inspiration') {
    const id = actionElement.dataset.id;
    closeModal();
    setTimeout(() => deleteInspiration(id), 60);
    return;
  }

  if (action === 'filter-platform') {
    app.platformCategory = actionElement.dataset.category || '全部';
    applyPlatformFilter();
    applySearch();
    return;
  }

  if (action === 'copy-code') {
    const target = document.getElementById(actionElement.dataset.target || '');
    if (target) await copyText(target.textContent);
    return;
  }

  if (action === 'confirm-action') {
    if (!app.confirmHandler) {
      closeModal();
      return;
    }
    const handler = app.confirmHandler;
    actionElement.disabled = true;
    const original = actionElement.textContent;
    actionElement.textContent = '处理中…';
    try {
      await handler();
      closeModal();
    } catch (error) {
      actionElement.disabled = false;
      actionElement.textContent = original;
      toast(`操作失败：${error.message}`, { tone: 'error' });
    }
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target.closest('form');
  if (!form) return;
  event.preventDefault();

  if (form.dataset.form === 'quick-note') {
    const data = new FormData(form);
    const content = String(data.get('content') || '').trim();
    const title = String(data.get('title') || '').trim();
    if (!content) {
      toast('先写一点什么，再保存吧', { tone: 'warn' });
      $('#quick-content')?.focus();
      return;
    }
    app.composer = { title, content };
    const button = form.querySelector('button[type="submit"]');
    void createInspiration({ title, content, tags: [] }, button);
    return;
  }

  if (form.dataset.form === 'inspiration-editor') {
    const data = new FormData(form);
    const content = String(data.get('content') || '').trim();
    if (!content) {
      toast('正文不能为空', { tone: 'warn' });
      form.querySelector('textarea')?.focus();
      return;
    }
    const payload = {
      title: String(data.get('title') || '').trim(),
      content,
      tags: String(data.get('tags') || '')
        .split(/[,，、\s]+/)
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 6),
      pinned: data.get('pinned') === 'on',
    };
    const button = form.querySelector('button[type="submit"]');
    const id = form.dataset.id;
    if (id) {
      void updateInspiration(id, payload, button);
    } else {
      void createInspiration(payload, button).then((success) => {
        if (success) closeModal();
      });
    }
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'quick-title') app.composer.title = event.target.value;
  if (event.target.id === 'quick-content') app.composer.content = event.target.value;
  if (event.target.id === 'global-search') applySearch();
});

document.addEventListener('keydown', (event) => {
  const tag = event.target.tagName;
  const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || event.target.isContentEditable;

  if (event.key === 'Escape') {
    if (app.modalOpen) {
      closeModal();
      return;
    }
    document.body.classList.remove('nav-open');
    const search = $('#global-search');
    if (document.activeElement === search) {
      search.value = '';
      applySearch();
      search.blur();
    }
    return;
  }

  if (event.key === '/' && !isTyping) {
    event.preventDefault();
    $('#global-search')?.focus();
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && event.target.id === 'quick-content') {
    event.preventDefault();
    $('#quick-note-form')?.requestSubmit();
  }
});

document.addEventListener(
  'error',
  (event) => {
    const target = event.target;
    if (target instanceof HTMLImageElement && target.dataset.removeOnError === 'true') {
      target.remove();
    }
  },
  true,
);

/* ============================================================
   Boot
   ============================================================ */

function boot() {
  initTheme();
  initDates();
  initNavigation();
  loadDashboard();

  setInterval(updateRelativeLabels, 60_000);
  setInterval(() => {
    if (!app.modalOpen) renderSidebarStatus();
  }, 60_000);
}

boot();
