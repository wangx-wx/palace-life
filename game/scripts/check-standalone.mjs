import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';

const html = await readFile(new URL('../dist/standalone.html', import.meta.url), 'utf8');
assert.ok(html.indexOf('id="app"') < html.indexOf('<script>'), '容器必须先于脚本创建');
assert.ok(!/<(?:script|link)\b[^>]*(?:src|href)=/.test(html), '离线版不能依赖外部资源');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
let stored = '';
function load() {
  const listeners = {};
  const root = { innerHTML: '', addEventListener: (kind, callback) => { listeners[kind] = callback; }, querySelector: () => ({ focus() {} }) };
  // This verifies application rendering and actions without controlling a live browser.
  runInNewContext(source, {
    document: { createElement: () => ({ relList: { supports: () => true } }), querySelector: () => root },
    crypto: webcrypto, structuredClone,
    localStorage: { getItem: () => stored, setItem: (_key, value) => { stored = value; } },
    window: { scrollTo() {} },
  });
  return { root, click(dataset) { listeners.click({ target: { closest: () => ({ dataset, disabled: false }) } }); } };
}
const page = load();
assert.ok(page.root.innerHTML.includes('写下我的名字'), '封面应正常显示');
page.click({ action: 'new' });
assert.ok(page.root.innerHTML.includes('先记下来处'));
page.click({ action: 'allocation' });
assert.ok(page.root.innerHTML.includes('/ 21'));
page.click({ action: 'talents' });
for (let count = 0; !page.root.innerHTML.includes('data-action="start"'); count++) {
  assert.ok(count < 4, '性情选择应在四轮内结束');
  const id = page.root.innerHTML.match(/data-talent="(\d+)"/)[1];
  page.click({ talent: id });
}
page.click({ action: 'start' });
let run = JSON.parse(stored);
assert.equal(run.phase, 'choice');
assert.equal(run.allocationPoints, 21);
const resumed = load();
resumed.click({ action: 'resume' });
assert.ok(resumed.root.innerHTML.includes('你会怎么做'), '刷新后恢复选择页');
for (let count = 0; run.phase !== 'finished'; count++) {
  assert.ok(count < 20);
  const choiceTag = resumed.root.innerHTML.match(/<button\b[^>]*data-choice="\d+"[^>]*>/g).find(tag => !tag.includes('disabled'));
  const index = choiceTag.match(/data-choice="(\d+)"/)[1];
  resumed.click({ choice: index });
  assert.equal(JSON.parse(stored).phase, 'result');
  const afterResult = stored;
  resumed.click({ choice: index });
  assert.equal(stored, afterResult, '重复点击不能重扣费用');
  const resultPage = load();
  resultPage.click({ action: 'resume' });
  assert.ok(resultPage.root.innerHTML.includes('event-result'), '刷新后恢复结果页');
  resumed.click({ action: 'advance' });
  run = JSON.parse(stored);
}
assert.ok(resumed.root.innerHTML.includes('本次试玩止于第一幕'));
resumed.click({ action: 'new' });
assert.ok(resumed.root.innerHTML.includes('先记下来处'), '结算后可重开');
console.log('离线启动及页面流程通过：创建 → 选择 → 结果 → 刷新续玩 → 第一幕回顾 → 重开');
