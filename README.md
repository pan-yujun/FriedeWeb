# Friede Daily · 把世界收进一页

一个无前端框架、无运行时依赖的个人信息聚合站。把个人灵感、抖音热点、GitHub AI 趋势、AI 资讯与摸鱼入口收在同一个页面里，使用暖纸张质感的编辑排版，支持明暗主题与移动端。

> 默认即开即用。抖音真实热榜需要抖音开放平台的应用凭证与「热门视频榜」能力授权；未配置时会明确展示示例数据，而不是伪装成真实榜单。

## 功能

| 模块 | 内容 | 更新方式 | 跳转 |
| --- | --- | --- | --- |
| 灵感手记 | 本地持久化的个人笔记，预置 1 篇测试文章 | 手动新增 / 编辑 / 删除 | 本地 |
| 抖音热点视频 | 抖音开放平台「热门视频榜」最近 24 小时 Top 10 | 每 24 小时自动 + 手动刷新 | 视频播放页 |
| GitHub 热门项目 | Topic `ai` / `artificial-intelligence` 中 Star 最多的 5 个项目，附 [Git 镜像站](https://git.hiwiki.org/zh-CN) 入口 | 每 24 小时自动 + 手动刷新 | 原仓库 / Git 镜像站 |
| AI 热点资讯 | 从公开 RSS 抓取，按来源权重、时效、AI 相关度排序 | 每 24 小时自动 + 手动刷新 | 原文 |
| 摸摸鱼资讯 | 16 个资讯/社区平台入口 + 8 条轻松读物 | 每 24 小时自动 + 手动刷新 | 各平台 / 原文 |

其他细节：

- 每个数据模块独立缓存，持久化到 `data/state.json`，服务重启后不会丢失。
- 拉取失败的模块 15 分钟后自动重试；正常模块 24 小时后更新。
- 页面支持全局搜索、移动端侧边栏、暗色主题、复制 `.env` 模板、键盘快捷键。
- 所有外部链接使用新标签页打开，并带 `rel="noopener noreferrer"`。
- 服务端无第三方 npm 依赖，使用 Node 内置 `http`、`fetch` 与持久化文件。

## 快速开始

要求 **Node.js >= 20.12**（推荐 22 或更新）。

```bash
# 进入项目目录后直接启动，无需 npm install
npm start
```

打开 <http://localhost:4399>。

```bash
npm run dev    # Node watch 模式
npm test       # 单元测试
npm run check  # 语法检查
```

### 配置环境变量

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

编辑 `.env` 后重启服务生效。密钥只在服务端读取，不会下发到浏览器。

```dotenv
PORT=4399
REFRESH_INTERVAL_HOURS=24

DOUYIN_CLIENT_KEY=
DOUYIN_CLIENT_SECRET=
# 或者直接配置已签发的 client token
DOUYIN_ACCESS_TOKEN=

# 可选：提高 GitHub API 额度
GITHUB_TOKEN=

ENABLE_DEMO_FALLBACK=true
```

## 抖音开放平台接入

真实抖音榜单必须完成以下步骤：

1. 登录 [抖音开放平台](https://developer.open-douyin.com/)，创建一个「网站应用」。
2. 在控制台的能力中心申请 **「抖音热门视频榜单」** 能力。
   - 能力文档：<https://developer.open-douyin.com/capacity-center-page/capacity-detail/7180577040481910795>
   - 所需 scope：`data.external.billboard_hot_video`
   - 平台审核通常需要 2–3 个工作日。
3. 在应用详情中获取 `Client Key` 与 `Client Secret`，写入 `.env`：
   ```dotenv
   DOUYIN_CLIENT_KEY=your_client_key
   DOUYIN_CLIENT_SECRET=your_client_secret
   ```
4. 重启服务。服务端会自动调用 `POST /oauth/client_token/` 获取 client token，再调用：
   ```text
   GET https://open.douyin.com/data/extern/billboard/hot_video/
   ```
5. 如果能力未授权，接口会返回类似 `2190004 应用未授权`。此时需要回到能力中心确认能力已通过审核，而不是重复刷新。

如果你已经有一个有效的 client token，也可以直接填写 `DOUYIN_ACCESS_TOKEN`，会跳过换取 token 的步骤。

> 未配置凭证时，服务会尝试抖音公网榜单备用接口；如果公网接口也没有数据，则展示带有「示例」标记的演示卡片，并在模块顶部说明原因。

## 数据源说明

### GitHub 热门 AI 项目

调用 GitHub Search API：

```text
GET /search/repositories?q=topic:ai+stars:>1000&sort=stars&order=desc
GET /search/repositories?q=topic:artificial-intelligence+stars:>1000&sort=stars&order=desc
```

合并结果、过滤 fork / archived / awesome 列表后按 Star 降序取前 5。Star 是请求时的快照。未配置 `GITHUB_TOKEN` 时使用匿名额度（Search API 约 10 次/分钟），配置 token 后更稳定。模块标题旁与说明文字中均提供 [Git 镜像站](https://git.hiwiki.org/zh-CN) 跳转入口。

### AI 热点资讯

从以下公开 RSS 源抓取（部分源可能因网络原因临时失败，失败不会影响其他源）：

- 量子位、36氪、IT之家、极客公园、爱范儿、Solidot、少数派
- MIT Technology Review · Artificial Intelligence
- Hacker News

排序分数由四部分组成：

```text
source_weight + recency + ai_relevance + title_signal
```

同时做三件事保证阅读质量：

- 只要 AI 相关度足够的内容，普通新闻不会被误收；
- 用中文二元组相似度合并同一事件的不同标题；
- 单一来源最多 3 条，避免一个媒体刷屏。

### 摸摸鱼

聚合 16 个平台入口：36氪、虎嗅、少数派、爱范儿、IT之家、极客公园、Solidot、V2EX、知乎热榜、微博热搜、掘金、Hacker News、Product Hunt、小红书、豆瓣、B 站热门。

平台入口是静态安全链接，不依赖抓取；「今日摸鱼读物」来自同一套公开 RSS，并过滤股市、监管、财报等不适合摸鱼的快讯。

## 项目结构

```text
.
├─ server.js                 # HTTP 服务、API 路由、静态文件、定时调度
├─ src/
│  ├─ app.js                 # dashboard 数据结构与统计
│  ├─ config.js              # .env 加载与公开配置
│  ├─ store.js               # 状态文件、灵感 CRUD、原子写入
│  ├─ refresher.js           # 模块刷新编排、并发锁、失败重试
│  ├─ feeds.js               # RSS 解析、AI 排序、摸鱼筛选
│  ├─ fallbacks.js           # 明确标记的示例数据
│  ├─ platforms.js           # 摸鱼平台入口
│  ├─ utils.js               # 网络、HTML、时间、URL 安全工具
│  └─ services/
│     ├─ douyin.js           # 抖音开放平台 client_token + 热榜
│     ├─ github.js           # GitHub Search API
│     └─ news.js             # AI 资讯 / 摸鱼读物模块
├─ public/
│  ├─ index.html             # 页面骨架
│  ├─ styles.css             # 编辑排版、响应式、明暗主题
│  ├─ app.js                 # 原生 ESM 前端逻辑
│  └─ favicon.svg
├─ test/                     # node:test 单元测试
├─ data/state.json           # 首次启动自动生成（已 .gitignore）
└─ .env.example
```

## HTTP API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/dashboard` | 页面全量数据、配置状态与刷新状态 |
| GET | `/api/health` | 健康检查与各模块状态 |
| GET | `/api/config` | 不含密钥的公开配置 |
| POST | `/api/refresh/all` | 强制刷新全部模块 |
| POST | `/api/refresh/douyin` | 强制刷新抖音热榜 |
| POST | `/api/refresh/github` | 强制刷新 GitHub 趋势 |
| POST | `/api/refresh/ai-news` | 强制刷新 AI 资讯 |
| POST | `/api/refresh/chill` | 强制刷新摸鱼读物 |
| POST | `/api/inspirations` | 新建灵感 `{ title, content, tags, pinned }` |
| PATCH | `/api/inspirations/:id` | 局部更新灵感 |
| DELETE | `/api/inspirations/:id` | 删除灵感 |

手动刷新会等待真实拉取完成再返回，网络较慢时可能需要十几秒。服务端有模块级并发锁，重复点击不会产生并发请求。

## 扩展一个新模块

1. 在 `src/services/` 增加一个返回统一结构的 `async` 函数：
   ```js
   {
     items,
     status: 'live' | 'fallback' | 'error',
     source,
     note,
     error,
     meta
   }
   ```
2. 在 `src/store.js` 的 `MODULE_IDS` / `MODULE_META` 中登记模块。
3. 在 `src/refresher.js` 的 `PROVIDERS` / `FALLBACKS` 中注册。
4. 在 `public/index.html` 增加 section，在 `public/app.js` 增加 render 函数。
5. 在 `src/platforms.js` 或对应 service 中维护自己的数据源清单。

## 安全与合规

- 不绕过登录、验证码或平台反爬机制；抖音部分只调用开放平台授权接口，并保留公网备用源作为降级。
- 对外部 HTML/RSS 做标签清理、URL 协议白名单（仅 http/https）和前端转义，避免 XSS。
- 页面设置了 CSP、`nosniff`、`frame-ancestors 'none'` 等安全响应头。
- 状态文件为本地单机持久化；如果要部署到多实例，请把 `store.js` 替换成数据库实现。
- 请遵守抖音开放平台、GitHub 与各 RSS 来源的使用条款，不要高频抓取或公开再分发受限制的数据。

## 常见问题

**页面里抖音卡片带「示例」标记？**  
没有配置开放平台凭证，或凭证/能力尚未生效。按上面的步骤配置后，在页面上点「抖音热点」的刷新按钮即可。

**GitHub 只显示示例项目？**  
通常是 API 触发限流或网络失败。配置 `GITHUB_TOKEN`，或在 15 分钟后自动重试。

**AI 资讯某几个来源缺失？**  
公开 RSS 会偶发超时或返回 403，模块会保留其他成功来源，不会因为一个源失败而整体失败。

**数据多久更新一次？**  
正常模块 24 小时；拉取失败或使用示例数据的模块 15 分钟后重试。手动刷新会立即执行并重置下一次自动更新时间。

**测试灵感在哪？**  
首次启动时会自动写入 `data/state.json`，标题是「在信息洪流里，给自己留一盏小灯」。之后可以自由编辑或删除。
