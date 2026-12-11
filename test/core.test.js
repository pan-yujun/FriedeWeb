import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanErrorMessage,
  compactNumber,
  decodeEntities,
  parseDate,
  safeHttpUrl,
  stableId,
  stripHtml,
  truncate,
} from '../src/utils.js';
import { createInitialState, MODULE_IDS } from '../src/store.js';
import { getGithubFallback } from '../src/fallbacks.js';

test('decodeEntities 支持命名与数字实体', () => {
  assert.equal(decodeEntities('A &amp; B &#38; C &#x26; D'), 'A & B & C & D');
  assert.equal(decodeEntities('&ldquo;你好&rdquo;'), '“你好”');
});

test('stripHtml 清理标签、脚本和空白', () => {
  assert.equal(
    stripHtml('<div>Hello <strong>world</strong></div><script>alert(1)</script>'),
    'Hello world',
  );
  assert.equal(stripHtml('<![CDATA[<p>内容</p>]]>'), '内容');
});

test('safeHttpUrl 只接受 http/https 并处理协议相对地址', () => {
  assert.equal(safeHttpUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeHttpUrl('//example.com/b'), 'https://example.com/b');
  assert.equal(safeHttpUrl('javascript:alert(1)'), '');
  assert.equal(safeHttpUrl('data:text/html,x'), '');
  assert.equal(safeHttpUrl('/relative', 'https://example.com/base'), 'https://example.com/relative');
});

test('parseDate / compactNumber / truncate / stableId', () => {
  assert.equal(parseDate('Thu, 11 Dec 2025 08:00:00 GMT'), '2025-12-11T08:00:00.000Z');
  assert.equal(parseDate('not a date'), null);
  assert.equal(compactNumber(999), '999');
  assert.equal(compactNumber(12_345), '1.2万');
  assert.equal(compactNumber(180_000_000), '1.8亿');
  assert.equal(truncate('abcdef', 4), 'abcd…');
  assert.equal(stableId('same'), stableId('same'));
  assert.notEqual(stableId('same'), stableId('other'));
});

test('cleanErrorMessage 截断过长错误', () => {
  const message = cleanErrorMessage(new Error('x'.repeat(500)));
  assert.ok(message.length <= 221);
});

test('初始状态包含一条测试灵感与三个空模块', () => {
  const state = createInitialState();
  assert.equal(state.inspirations.length, 1);
  assert.equal(MODULE_IDS.length, 3);
  assert.ok(state.inspirations[0].title.includes('信息洪流'));
  assert.ok(state.inspirations[0].content.length > 50);
  for (const id of MODULE_IDS) {
    assert.ok(state.modules[id], `缺少模块 ${id}`);
    assert.equal(state.modules[id].status, 'idle');
    assert.deepEqual(state.modules[id].items, []);
  }
});

test('GitHub 备用项目固定为 5 个且顺序连续', () => {
  const items = getGithubFallback();
  assert.equal(items.length, 5);
  assert.deepEqual(
    items.map((item) => item.rank),
    [1, 2, 3, 4, 5],
  );
  assert.ok(items.every((item) => item.url.startsWith('https://github.com/')));
});
