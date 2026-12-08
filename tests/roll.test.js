// v3.12 Roll 灵感骰子：词库完整性 / 边表引用 / 互斥对 / 采样策略 / 锁定 / 出口 / 守则衔接
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

const { ctx } = loadApp();

// 禁用词粗筛：IP 类（角色/作品/作者）与 NSFW 常见字样不得进词库。
const BANNED = /(初音|原神|崩坏|漫威|迪士尼|宫崎骏|梵高|皮克斯|角色名|色情|裸体|性交|阴茎|阴道|胸部特写|hentai|nsfw|futanari|lolicon)/i;

test('词库完整性：24 槽非空、每词四字段齐全、总量达标、无禁用词', () => {
  const slots = ctx.ROLL_SLOT_DEFS;
  assert.equal(slots.length, 24, '骨架10+细节14=24 槽');
  assert.equal(slots.filter(d => d[2] === 's').length, 10, '骨架 10 槽');
  assert.equal(slots.filter(d => d[2] === 'd').length, 14, '细节 14 槽');
  const st = ctx.rollLexStats();
  console.log(`  词库总量 ${st.total}（唯一词面 ${st.unique}）`);
  assert.ok(st.total >= 1200, `核心子集 ${st.total} < 1200 达标线`);
  for (const id of Object.keys(st.perSlot)) {
    assert.ok(st.perSlot[id].n > 0, `槽 ${id} 为空`);
  }
  for (const w of ctx.ROLL_WORDS) {
    assert.ok(w.w && w.s && w.c && [1, 2, 3].includes(w.f), `词条字段不全: ${JSON.stringify(w)}`);
    assert.ok(!BANNED.test(w.w), `禁用词混入: ${w.w}`);
  }
  // 人物/服装域最厚（承接设计补强）
  const personN = st.perSlot['person'].n;
  const clothN = ['top','bottom','accessory','footwear'].reduce((a,k)=>a+st.perSlot[k].n,0);
  assert.ok(personN >= 90 && clothN >= 250, `人物/服装应最厚，实际 person=${personN} cloth=${clothN}`);
});

test('边表引用完整：共现边与语义近邻边两端词都在库', () => {
  const g = ctx.ROLL_GRAPH;
  const all = new Set(ctx.ROLL_WORDS.map(w => w.w));
  let bad = 0, coN = 0, nearN = 0;
  Object.entries(g.co).forEach(([w, arr]) => {
    assert.ok(all.has(w), `共现边左端不在库: ${w}`);
    arr.forEach(([v]) => { coN++; if (!all.has(v)) bad++; });
  });
  Object.entries(g.near).forEach(([w, arr]) => {
    assert.ok(all.has(w), `近邻边左端不在库: ${w}`);
    arr.forEach(([v]) => { nearN++; if (!all.has(v)) bad++; });
  });
  console.log(`  共现边 ${coN} 条 / 近邻边 ${nearN} 条`);
  assert.equal(bad, 0, `有 ${bad} 条边右端词不在库`);
  // 两类边分开存（结构独立）
  assert.ok(g.co && g.near && g.co !== g.near, '共现边与近邻边须分开存');
});

test('互斥对：两端都在库且不同槽', () => {
  const g = ctx.ROLL_GRAPH;
  const slot = w => (ctx.ROLL_BY_WORD[w] || [])[0] && ctx.ROLL_BY_WORD[w][0].s;
  assert.ok(g.mutex.length >= 30, `互斥对 ${g.mutex.length} < 30，量级不足`);
  g.mutex.forEach(([a, b]) => {
    assert.ok(slot(a) && slot(b), `互斥端不在库: ${a}×${b}`);
    assert.notEqual(slot(a), slot(b), `互斥两端同槽（应靠一槽一词解决）: ${a}×${b}`);
  });
});

// 把词面还原成词对象（取库中第一个实例）
function wordOf(w) { return (ctx.ROLL_BY_WORD[w] || [])[0]; }

test('连贯采样：20 组骨架，每组至少 1 对共现边相连的片', () => {
  let okGroups = 0;
  for (let i = 0; i < 20; i++) {
    const pieces = ctx.rollThrowLayer('s', 4, 'coherent', []);
    assert.ok(pieces.length >= 3, `组 ${i} 只有 ${pieces.length} 片`);
    let hasCo = false;
    for (let a = 0; a < pieces.length && !hasCo; a++)
      for (let b = a + 1; b < pieces.length; b++)
        if (ctx.rollIsCo(pieces[a].w, pieces[b].w)) { hasCo = true; break; }
    assert.ok(hasCo, `连贯组 ${i} 无共现边相连: ${pieces.map(p=>p.w).join('/')}`);
    // 一槽一词
    const slots = pieces.map(p => p.s);
    assert.equal(new Set(slots).size, slots.length, `连贯组 ${i} 出现同槽多词`);
    // 无硬互斥
    for (let a = 0; a < pieces.length; a++)
      for (let b = a + 1; b < pieces.length; b++)
        assert.ok(!ctx.rollIsMutex(pieces[a], pieces[b]), `连贯组 ${i} 命中互斥: ${pieces[a].w}×${pieces[b].w}`);
    okGroups++;
  }
  assert.equal(okGroups, 20);
});

test('撞击采样：20 组骨架，每组至少 1 对簇距离≥3，且无硬互斥', () => {
  let okGroups = 0;
  for (let i = 0; i < 20; i++) {
    const pieces = ctx.rollThrowLayer('s', 4, 'clash', []);
    assert.ok(pieces.length >= 3, `组 ${i} 只有 ${pieces.length} 片`);
    let hasFar = false;
    for (let a = 0; a < pieces.length && !hasFar; a++)
      for (let b = a + 1; b < pieces.length; b++)
        if (ctx.rollClusterDist(pieces[a], pieces[b]) >= 3) { hasFar = true; break; }
    assert.ok(hasFar, `撞击组 ${i} 无距离≥3 的片: ${pieces.map(p=>p.w).join('/')}`);
    for (let a = 0; a < pieces.length; a++)
      for (let b = a + 1; b < pieces.length; b++)
        assert.ok(!ctx.rollIsMutex(pieces[a], pieces[b]), `撞击组 ${i} 命中互斥: ${pieces[a].w}×${pieces[b].w}`);
    okGroups++;
  }
  assert.equal(okGroups, 20);
});

test('整组重掷：锁定的片保持不变，其余片重掷', () => {
  const sk = ctx.rollThrowLayer('s', 4, 'coherent', []);
  assert.ok(sk.length >= 3);
  sk[0].locked = true;
  const locked = { ...sk[0] };
  ctx.ui.roll = { pieces: sk.slice(), layer: 1, open: true };
  ctx.renderRoll = () => {};
  ctx.toast = () => {};
  ctx.rollRerollAll();
  const after = ctx.ui.roll.pieces.find(p => p.locked);
  assert.ok(after, '锁定片仍在');
  assert.equal(after.w, locked.w, '锁定片词面未变');
  assert.equal(after.id, locked.id, '锁定片身份未变');
});

test('单片重掷：只变该片，其余片逐字不变', () => {
  const sk = ctx.rollThrowLayer('s', 4, 'coherent', []);
  assert.ok(sk.length >= 3);
  ctx.ui.roll = { pieces: sk.map(p => ({ ...p })), layer: 1, open: true };
  ctx.renderRoll = () => {};
  const target = sk[1];
  const othersBefore = ctx.ui.roll.pieces.filter(p => p.id !== target.id).map(p => p.w);
  // 连续重掷多次直到该片变化（频度加权下极端情况概率极低，给足次数）
  let changed = false;
  for (let i = 0; i < 40 && !changed; i++) {
    ctx.rollRerollOne(target.id);
    changed = ctx.ui.roll.pieces.find(p => p.id === target.id).w !== target.w;
  }
  assert.ok(changed, '单片重掷应能换词');
  const othersAfter = ctx.ui.roll.pieces.filter(p => p.id !== target.id).map(p => p.w);
  assert.deepEqual(othersAfter, othersBefore, '其余片未变');
  assert.equal(ctx.ui.roll.pieces.find(p => p.id === target.id).s, target.s, '槽位保持');
});

test('出口：词组作种子抽卡写入流水并标来源 roll（原文即词组）', () => {
  // 模拟 generate 的流水写入路径（rollUseAsSeed 置种子后 generate 读取标记）
  ctx.ui.seedFromRoll = true;
  const seed = '海边、日出、向日葵';
  ctx.logInput('输入原文', seed, ctx.ui.seedFromRoll ? { from: 'roll' } : null);
  ctx.ui.seedFromRoll = false;
  const last = ctx.S.inputLog[ctx.S.inputLog.length - 1];
  assert.equal(last.type, '输入原文');
  assert.equal(last.text, seed, '流水原文即词组');
  assert.equal(last.from, 'roll', '来源标注 roll，流水里可区分');
});

test('守则衔接：导演守则含 roll 词组口径句，且进入生成系统提示', () => {
  assert.ok(ctx.ROLL_SEED_RULE && ctx.ROLL_SEED_RULE.includes('同一个连贯场景'), '口径句存在');
  const sys = ctx.chatSystemBody('gpt-4o-mini', 'https://api.openai.com/v1');
  const text = typeof sys === 'string' ? sys : sys.map(s => s.text).join('');
  assert.ok(text.includes(ctx.ROLL_SEED_RULE), '生成请求系统提示逐字含新口径句');
  assert.ok(text.includes('不算场景过载'), '含"不算场景过载"表述');
});

test('观察项：DIM_GROUPS 纳入素材自检，正常句零高危', () => {
  const groups = ctx.collectDemoMaterialSentences();
  assert.ok(groups['DIM_GROUPS'] && groups['DIM_GROUPS'].length >= 50, 'DIM_GROUPS 短语已纳入自检');
  const dimSamples = groups['DIM_GROUPS'];
  const card = (s) => ({ id:'c', title:'t', promptText:s, layers:{hook:'',image:s,tags:{}}, prose:'', meta:{}, locks:[], state:'used', createdAt:Date.now() });
  const bad = dimSamples.filter(s => ctx.checkCard(card(s)).some(h => h.level === 'high'));
  assert.equal(bad.length, 0, `DIM_GROUPS 仍有高危误报: ${bad.join(' | ')}`);
});
