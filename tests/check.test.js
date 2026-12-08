// 体检规则：正样本命中 + 正常中文句零误报 + 采纳保留其余句
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

const { ctx } = loadApp();
function card(promptText, image = '') {
  return { id: 'c', title: 't', promptText, layers: { hook: '一个钩子', image, tags: {} }, prose: '', meta: {}, locks: [], state: 'used', createdAt: Date.now() };
}

test('正样本：promptText 里的高危词被检出（原文优先）', () => {
  const hits = ctx.checkCard(card('8k, 杰作, 最佳质量, 绝美震撼, 孤独的人, 没有其他人'));
  const kinds = hits.map(h => h.kind);
  assert.ok(kinds.includes('praise') || kinds.includes('abstract') || kinds.includes('negation'), kinds.join(','));
});

test('正样本：比喻命中', () => {
  const hits = ctx.checkCard(card('她像一只被雨淋湿的猫。'));
  assert.ok(hits.some(h => h.kind === 'simile'));
});

test('误报样本：10 句正常中文否定/比喻词不命中高危', () => {
  const samples = [
    '他非常高兴地走进房间', '并非如此，事情没那么简单', '这不是我要的结果',
    '这是一幅画像', '她崇拜偶像', '好像要下雨了', '雕像立在广场中央',
    '图像已经处理好了', '想象一下未来的样子', '他安静地站在屋檐下'
  ];
  for (const s of samples) {
    const hits = ctx.checkCard(card(s)).filter(h => (h.kind === 'negation' || h.kind === 'simile') && h.level === 'high');
    assert.equal(hits.length, 0, `误报: ${s} -> ${hits.map(h => h.kind + ':' + h.quote).join(',')}`);
  }
});

test('采纳改写只替换命中句，其余句子逐字保留', () => {
  const c = card('',
    '女人收伞站在便利店门口，伞尖滴水。玻璃门后是暖黄的货架光。她像一只被雨淋湿的猫。');
  ctx.P().cards.push(c);
  const hits = ctx.checkCard(c);
  const si = hits.findIndex(h => h.kind === 'simile');
  assert.ok(si >= 0);
  ctx.adoptCheckFix(c.id, si);
  assert.ok(c.layers.image.includes('女人收伞站在便利店门口，伞尖滴水。'));
  assert.ok(c.layers.image.includes('玻璃门后是暖黄的货架光。'));
  assert.ok(!c.layers.image.includes('像一只'));
});

test('演示素材全池无高危命中（注册表自动枚举，新增池自动纳入）', () => {
  // v3.11.1：不再写死池名与字段名——遍历素材注册表收集全部会拼进卡的句子。
  const groups = ctx.collectDemoMaterialSentences();
  const names = Object.keys(groups);
  const detail = names.map(n => `${n}=${groups[n].length}`).join(', ');
  const total = names.reduce((a, n) => a + groups[n].length, 0);
  console.log(`  素材自检覆盖集合(${names.length}): ${detail}`);
  console.log(`  素材自检总条数: ${total}`);
  assert.ok(total >= 81, `覆盖条数 ${total} < 81，注册表可能漏登记素材池`);
  const bad = [];
  for (const n of names) for (const s of groups[n]) {
    if (ctx.checkCard(card(s)).some(h => h.level === 'high')) bad.push(`${n}:${s}`);
  }
  assert.equal(bad.length, 0, `被标高危的演示素材(${bad.length}): ${bad.join(' | ')}`);
});
