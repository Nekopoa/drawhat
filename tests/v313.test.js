// v3.13 新增回归：注脚条件句、守则10条、DIM_GROUPS覆盖、建议框替换、骰子锁定、画面文字兜底
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

// ---------- 验收1：方言注脚条件句 ----------
test('5条旧无条件句原文已不存在', () => {
  const { ctx } = loadApp();
  const old=[
    '画面文字用双引号并写明位置与字体',
    '画面文字逐串用引号+位置+字体+颜色',
    '文字用引号或全大写并注明字体大小颜色位置',
    '画面文字弱、只用短引号',
    '画面文字≤25 字符、≤3 短语'
  ];
  old.forEach(s=>{
    const hit=Object.keys(ctx.WN).filter(k=>ctx.WN[k].includes(s));
    assert.equal(hit.length,0,`旧句「${s}」不应残留在 WN`);
  });
});
test('涉文字注脚均含「仅当用户明确要求」', () => {
  const { ctx } = loadApp();
  ['seedream','qwen','gpt','mj','ideogram','imagen'].forEach(k=>{
    assert.ok(ctx.WN[k].includes('仅当用户明确要求'),`WN.${k} 应含条件句`);
  });
});
test('Seedream 结构删「文字与保留项」默认节、lengthCeiling 含 ≤300 汉字', () => {
  const { ctx } = loadApp();
  assert.ok(!ctx.WN.seedream.includes('文字与保留项'),'结构序不得含文字与保留项');
  assert.ok(ctx.WN.seedream.includes('主体 + 行为 + 环境'),'按官方口径重写');
  const s55=ctx.VERSION_CARDS.find(x=>x.id==='seedream-55');
  assert.ok(s55 && s55.dialect.lengthCeiling.includes('≤300 汉字'),'55 卡补中文上限');
});
test('WN.qwen 文末无悬空分号', () => {
  const { ctx } = loadApp();
  assert.notEqual(ctx.WN.qwen.trim().slice(-1),'；','qwen 末尾不应有悬空；');
});

// ---------- 验收2：守则细节组织法10条 + 默认无文字 ----------
test('DIRECTOR_PROMPT 含默认无文字条与10条细节组织法', () => {
  const { ctx } = loadApp();
  assert.ok(ctx.DIRECTOR_PROMPT.includes(ctx.NO_TEXT_RULE),'含 NO_TEXT_RULE');
  assert.ok(ctx.DIRECTOR_PROMPT.includes(ctx.DETAIL_RULES),'含 DETAIL_RULES');
  assert.ok(ctx.NO_TEXT_RULE.includes('默认不发明任何可读文字'));
  assert.ok(ctx.NO_TEXT_RULE.includes('本身即文字的物件'));
  for(let i=1;i<=10;i++)assert.ok(ctx.DETAIL_RULES.includes(i+'.'),`缺第${i}条`);
  assert.equal((ctx.DETAIL_RULES.match(/正例/g)||[]).length,10,'10个正例');
  assert.equal((ctx.DETAIL_RULES.match(/反例/g)||[]).length,10,'10个反例');
});

// ---------- 验收6/7：DIM_GROUPS 自检覆盖（不写死组名）----------
test('素材自检集合包含 DIM_GROUPS 各组 phrase', () => {
  const { ctx } = loadApp();
  const col=ctx.collectDemoMaterialSentences().DIM_GROUPS||[];
  let n=0;
  for(const g of Object.keys(ctx.DIM_GROUPS)){
    assert.ok(Array.isArray(ctx.DIM_GROUPS[g]),`${g} 应为数组`);
    for(const it of ctx.DIM_GROUPS[g]){
      n++;
      assert.ok(col.includes(it.phrase),`DIM_GROUPS 组 ${g} 的 phrase「${it.phrase}」应被自检收集`);
    }
  }
  assert.ok(n>0,'DIM phrase 至少有若干条');
});

// ---------- 验收5：建议框点选替换部分词 ----------
test('建议框：替换正在输入的部分词 / 非前缀则插入', () => {
  const { ctx } = loadApp();
  const f=ctx.applySuggestion;
  assert.equal(f('猫',1,1,'猫娘').value,'猫娘','猫→猫娘（非猫猫娘）');
  assert.equal(f('猫娘好',1,1,'猫娘').value,'猫娘好','光标在词中部不重复');
  assert.equal(f('小猫',2,2,'猫娘').value,'小猫猫娘','非前缀关系仍插入');
});

// ---------- 验收4/7：骰子锁定交互 ----------
test('骰子：整片锁定切换 / 单片重掷保留id与锁定态 / 整组重掷保留锁定片', () => {
  const { ctx } = loadApp();
  // 构造三片
  ctx.ui.roll={pieces:[
    {id:'a',w:'冬天',s:'season',c:'w',f:2,locked:false,layer:'s'},
    {id:'b',w:'教室',s:'space',c:'in',f:2,locked:false,layer:'s'},
    {id:'c',w:'霓虹',s:'light',c:'night',f:2,locked:false,layer:'d'}
  ],layer:2,open:true};
  ctx.renderRoll=()=>{};ctx.toast=()=>{};ctx.save=()=>{};
  const find=id=>ctx.ui.roll.pieces.find(p=>p.id===id);
  // 锁定切换
  ctx.rollToggleLock('a');
  assert.equal(find('a').locked,true,'点片锁定');
  ctx.rollToggleLock('a');
  assert.equal(find('a').locked,false,'再点解锁');
  // 单片重掷：只换该片，保留 id 与锁定态（在整组重掷前，b 仍存在）
  const bLocked=find('b').locked;
  ctx.rollRerollOne('b');
  assert.equal(find('b').id,'b','单片重掷保留 id');
  assert.equal(find('b').locked,bLocked,'单片重掷保留锁定态');
  // 锁 a 后整组重掷：a 不变（未锁定的片会换新 id，这是预期）
  ctx.rollToggleLock('a');
  const aWord=find('a').w;
  ctx.rollRerollAll();
  assert.equal(find('a').w,aWord,'整组重掷保留锁定片');
  assert.equal(find('a').locked,true,'重掷后仍锁定');
});
test('骰子：锁定态写入 S.roll.pieces 持久化', () => {
  const { ctx } = loadApp();
  ctx.ui.roll={pieces:[{id:'x',w:'雪',s:'season',c:'w',f:2,locked:false,layer:'s'}],layer:1,open:true};
  ctx.renderRoll=()=>{};ctx.toast=()=>{};
  ctx.rollToggleLock('x');
  assert.ok(Array.isArray(ctx.S.roll.pieces),'S.roll.pieces 为数组');
  const saved=ctx.S.roll.pieces.find(p=>p.id==='x');
  assert.ok(saved && saved.locked===true,'锁定态已持久化');
});

// ---------- 验收1第5条/体检兜底 ----------
test('体检：画面文字句式出声提示且可一键删改', () => {
  const { ctx } = loadApp();
  const c={id:'st',title:'t',promptText:'招牌上用优雅的字体写着“旧书店”几个字。女孩坐在长椅上。',
    layers:{hook:'',image:'',tags:{}},prose:'',meta:{},locks:[],state:'used',createdAt:Date.now()};
  const hits=ctx.checkCard(c);
  const h=hits.find(x=>x.kind==='screenText');
  assert.ok(h,'命中 screenText');
  assert.equal(h.level,'mid');
  assert.ok(!h.fixedSentence.includes('旧书店'),'一键改写删掉字面串');
  // 用户明确要求文字时不提示
  c.wantsText=true;
  const hits2=ctx.checkCard(c);
  assert.equal(hits2.find(x=>x.kind==='screenText'),undefined,'用户要求文字时不打扰');
});
