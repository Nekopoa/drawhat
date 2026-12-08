// tag 派生与清洗、改名/合并、检索第一层
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

const { ctx } = loadApp();

test('派生 tag：槽位/模型/比例来源，且无尾随分隔符', () => {
  const tags = ctx.deriveTags({
    machine: { subject: '机械师 /', style: '动画 /', color: '冷 /', light: ' ／ ' },
    layers: { image: '紫色服装机械师' },
    promptTarget: '', meta: { ar: '3:4 /' }
  });
  const names = tags.map(t => t.name);
  assert.ok(names.includes('动画') && names.includes('冷') && names.includes('3:4'), names.join(','));
  for (const n of names) assert.ok(!/[\/／、,，;；]$/.test(n), `残渣: ${n}`);
});

test('cleanTagName：剥首尾空白与分隔残渣，清洗后为空返回空串', () => {
  assert.equal(ctx.cleanTagName('  动画 /  '), '动画');
  assert.equal(ctx.cleanTagName('／'), '');
  assert.equal(ctx.cleanTagName('、冷，'), '冷');
});

test('tag 改名对全库生效（模拟批量改名逻辑）', () => {
  const p = ctx.P();
  p.cards.push({ id: 't1', title: 'a', tags: [{ name: '旧名', src: 'slot' }], state: 'used' });
  p.cards.push({ id: 't2', title: 'b', tags: [{ name: '旧名', src: 'slot' }], state: 'used' });
  // 直接执行与 UI 改名相同的遍历
  ctx.S.projects.forEach(pr => (pr.cards || []).forEach(c => (c.tags || []).forEach(t => { if (t.name === '旧名') { t.name = '新名'; t.src = 'manual'; } })));
  assert.ok(p.cards.every(c => c.tags[0].name === '新名'));
});

test('检索第一层：本地 tag 包含匹配', () => {
  const p = ctx.P();
  p.cards.push({ id: 's1', title: 's', state: 'used', tags: [{ name: '紫色服装', src: 'manual' }] });
  assert.ok(ctx.localTagSearch('紫色').length >= 1);
  assert.equal(ctx.localTagSearch('不存在的词xyz').length, 0);
});
