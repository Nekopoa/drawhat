// 数据完整性：采纳改写保留其余句、重随原卡未变 + 旧存档迁移不丢数据
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

test('采纳改写：三句命中中间一句，另两句逐字保留', () => {
  const { ctx } = loadApp();
  const c = {
    id: 'i1', title: 't', promptText: '',
    layers: { hook: '一个钩子', image: '第一句，原样保留。她像一只猫。第三句，也原样保留。', tags: {} },
    prose: '', meta: {}, locks: [], state: 'used', createdAt: Date.now()
  };
  ctx.P().cards.push(c);
  const hits = ctx.checkCard(c);
  const si = hits.findIndex(h => h.kind === 'simile');
  assert.ok(si >= 0, '有比喻命中');
  ctx.adoptCheckFix(c.id, si);
  assert.ok(c.layers.image.includes('第一句，原样保留。'));
  assert.ok(c.layers.image.includes('第三句，也原样保留。'));
});

test('重随：原卡 prose/layers/promptText 逐字未变，新卡结构完整', async () => {
  const { ctx } = loadApp();
  ctx.S.mode = 'api'; ctx.S.apiKey = 'sk';
  const c = {
    id: 'r1', title: 't', promptText: 'ORIGINAL PT', prose: 'PROSE_VALUE',
    layers: { hook: 'H', image: 'IMG', tags: {} }, locks: ['光色'], meta: {}, state: 'used', createdAt: Date.now()
  };
  ctx.P().cards.push(c);
  const before = JSON.stringify({ p: c.prose, l: c.layers, pt: c.promptText });
  ctx.routeChat = async () => ({
    data: { choices: [{ message: { content: '### 卡1·新\n钩子｜新钩子\n画面｜新画面\n原文｜NEW PROMPT TEXT' } }] },
    cfg: { model: 'stub', base: 'b' }
  });
  await ctx.apiRerollSync(c);
  assert.equal(JSON.stringify({ p: c.prose, l: c.layers, pt: c.promptText }), before, '原卡未变');
  const child = ctx.P().cards[ctx.P().cards.length - 1];
  assert.ok(child.layers && child.layers.image, '新卡有 layers');
  assert.ok(child.promptText && child.promptText.includes('NEW PROMPT'), '新卡有原文');
  assert.equal(child.parentId, c.id);
});

test('旧存档迁移：v3.9 时代无版本字段存档升级后不丢数据', () => {
  const old = {
    mode: 'demo',
    apiKey: 'my-key-must-survive',
    inspiration: [{ id: 'i', text: '铜护目镜', category: '人物' }],
    tiredList: [{ id: 't', text: '雨夜×猫娘', term: 'temp' }],
    projects: [{ id: 'p', name: '旧项目', cards: [{ id: 'c', title: '旧卡', prose: '旧原文', layers: { hook: 'h', image: 'i', tags: {} }, machine: { subject: 'x' }, locks: [], meta: {}, promptText: 'i', state: 'used', createdAt: Date.now() }], prefs: [] }],
    current: 0
  };
  const { ctx } = loadApp({ storageSeed: { aigenlab_v0: JSON.stringify(old) } });
  assert.equal(ctx.S.apiKey, 'my-key-must-survive', 'Key 未丢');
  assert.equal(ctx.S.inspiration.length, 1, '灵感库未丢');
  assert.equal(ctx.S.tiredList.length, 1, '腻了未丢');
  assert.equal(ctx.S.projects[0].cards.length, 1, '卡片未丢');
  assert.equal(ctx.S.schemaVersion, ctx.SCHEMA_VERSION, '升到当前版本');
  assert.ok(Array.isArray(ctx.S.inputLog), '数据链字段补齐');
});

test('迁移幂等：重复跑 runMigrations 不产生重复数据', () => {
  const { ctx } = loadApp();
  const d = { schemaVersion: 1, inspiration: [{ id: 'x', text: 'a' }] };
  ctx.runMigrations(d);
  const n = d.inspiration.length;
  ctx.runMigrations(d);
  assert.equal(d.inspiration.length, n, '不重复补数据');
  assert.equal(d.schemaVersion, ctx.SCHEMA_VERSION);
});
