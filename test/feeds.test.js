import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFeed,
  pickChillNews,
  rankAiNews,
  _resetFeedCacheForTests,
} from '../src/feeds.js';

const source = {
  id: 'qbitai',
  name: '量子位',
  url: 'https://www.qbitai.com/feed',
  weight: 14,
  aiOnly: true,
  language: 'zh',
};

test('parseFeed 解析 RSS、CDATA、相对链接和日期', () => {
  const xml = `<?xml version="1.0"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[OpenAI 发布新模型（测试）]]></title>
        <link>https://example.com/posts/1</link>
        <description><![CDATA[<p>这是一段 <b>摘要</b> &amp; 更多内容。</p>]]></description>
        <pubDate>Thu, 11 Dec 2025 08:00:00 GMT</pubDate>
      </item>
      <item>
        <title>第二条资讯</title>
        <link>/relative/post</link>
        <description>简短描述</description>
      </item>
    </channel></rss>`;
  const items = parseFeed(xml, source, '2025-12-11T09:00:00.000Z');
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'OpenAI 发布新模型（测试）');
  assert.equal(items[0].summary, '这是一段 摘要 & 更多内容。');
  assert.equal(items[0].publishedAt, '2025-12-11T08:00:00.000Z');
  assert.equal(items[1].url, 'https://www.qbitai.com/relative/post');
});

test('parseFeed 兼容 Atom entry', () => {
  const atom = `<?xml version="1.0"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title>Atom 标题</title>
        <link rel="alternate" href="https://example.com/atom" />
        <summary>Atom 摘要</summary>
        <updated>2025-12-10T08:00:00Z</updated>
      </entry>
    </feed>`;
  const items = parseFeed(atom, source);
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://example.com/atom');
  assert.equal(items[0].publishedAt, '2025-12-10T08:00:00.000Z');
});

test('rankAiNews 过滤非 AI 内容，合并近似重复标题，限制单来源数量', () => {
  const now = Date.parse('2025-12-11T10:00:00.000Z');
  const base = {
    source: '示例',
    language: 'zh',
    summary: '',
    fetchedAt: '2025-12-11T10:00:00.000Z',
    order: 0,
  };
  const items = [
    {
      ...base,
      id: '1',
      sourceId: '36kr',
      source: '36氪',
      title: 'SK集团会长崔泰源：AI智能体和人形机器人将带动存储芯片需求增长',
      publishedAt: '2025-12-11T09:50:00.000Z',
    },
    {
      ...base,
      id: '2',
      sourceId: 'ithome',
      source: 'IT之家',
      title: 'SK 会长崔泰源：AI 智能体、人形机器人将重塑存储芯片的使用方式',
      publishedAt: '2025-12-11T09:40:00.000Z',
    },
    {
      ...base,
      id: '3',
      sourceId: '36kr',
      source: '36氪',
      title: '今天天气不错，适合出门散步',
      publishedAt: '2025-12-11T09:55:00.000Z',
    },
    ...Array.from({ length: 5 }, (_, index) => ({
      ...base,
      id: `qbit-${index}`,
      sourceId: 'qbitai',
      source: '量子位',
      title: `量子位 AI 大模型观察第 ${index + 1} 期，开源模型发布新进展`,
      publishedAt: `2025-12-11T0${8 - index}:00:00.000Z`,
      order: index,
    })),
    {
      ...base,
      id: '10',
      sourceId: 'mit-tr',
      source: 'MIT Tech Review',
      title: 'A new benchmark tests reasoning models in the real world',
      publishedAt: '2025-12-11T07:00:00.000Z',
    },
  ];

  const ranked = rankAiNews(items, now);
  const titles = ranked.map((item) => item.title);
  assert.ok(!titles.some((title) => title.includes('适合出门散步')));
  assert.equal(
    titles.filter((title) => title.startsWith('SK')).length,
    1,
    '近似重复的国际新闻应只保留一条',
  );
  const qbitCount = ranked.filter((item) => item.sourceId === 'qbitai').length;
  assert.ok(qbitCount <= 3, `量子位最多保留 3 条，实际 ${qbitCount}`);
  assert.ok(ranked.length <= 12);
});

test('pickChillNews 排除股市与监管类快讯', () => {
  const now = '2025-12-11T10:00:00.000Z';
  const items = [
    {
      id: 'stock',
      sourceId: '36kr',
      source: '36氪',
      title: '上交所：本周对223起证券异常交易行为采取监管措施',
      publishedAt: now,
      order: 0,
    },
    {
      id: 'tech',
      sourceId: 'ithome',
      source: 'IT之家',
      title: '华为智慧屏支持 iOS 一键投屏',
      publishedAt: now,
      order: 1,
    },
    {
      id: 'life',
      sourceId: 'sspai',
      source: '少数派',
      title: '我的跨生态文件同步方案',
      publishedAt: now,
      order: 2,
    },
  ];
  const picked = pickChillNews(items, 8);
  assert.equal(picked.length, 2);
  assert.ok(picked.every((item) => item.id !== 'stock'));
});

test('_resetFeedCacheForTests 不抛错', () => {
  assert.doesNotThrow(() => _resetFeedCacheForTests());
});
