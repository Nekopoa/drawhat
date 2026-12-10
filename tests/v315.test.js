// v3.15 新增回归：自动避让/AI梳理手动/相似标记/本批偏向/惊喜位分歧源/复杂度总量制/版式重复/宽屏抽屉
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { loadApp } = require('./harness');

function quiet(ctx){
  ctx.save=()=>{};ctx.toast=()=>{};ctx.renderAll=()=>{};ctx.renderGenBehavior=()=>{};
  ctx.renderRoll=()=>{};ctx.renderWorkbench=()=>{};ctx.recordVersion=()=>{};
}
function card(over){
  return {id:'c'+Math.random().toString(36).slice(2),title:'t',promptText:'',prose:'',
    layers:{hook:'',image:'',tags:{}},machine:{},tags:[],meta:{},state:'concept',
    createdAt:Date.now(),batchId:'b1',...(over||{})};
}
function seed(ctx,model,cards,batches){
  // batchLog 是项目级字段（与生成流程一致），不是顶层
  ctx.S.projects=[{id:'p1',name:'p',cards,images:[],memFails:[],memArchive:[],prefs:[],batchLog:batches||[]}];
  ctx.S.current=0;
  ctx.S.avoidList={};ctx.S.avoidSuppressed=[];ctx.S.avoidClearedAt={};
  ctx.S.avoidOn=true;ctx.S.avoidThreshold=3;
  ctx.S.apiModel=model||'模型A';
}
function batches(){
  return [
    {batchId:'b1',at:Date.now(),count:3,models:{lang:{role:'main',model:'模型A'}}},
    {batchId:'b2',at:Date.now(),count:1,models:{lang:{role:'main',model:'模型B'}}}
  ];
}

// 1 A（v3.17 W4 修正）：高频词进对应模型桶的「观察清单」；观察清单只展示不注入，
// 注入只来自已采用的梳理清单；关掉避让零注入。
test('1 高频词进对应模型观察清单；观察清单不注入、关掉避让后系统提示零注入', () => {
  const { ctx } = loadApp();quiet(ctx);
  const cs=[card({batchId:'b1',promptText:'雨夜的咖啡馆里，咖啡馆的灯亮着，咖啡馆门口有人'}),
            card({batchId:'b1',promptText:'咖啡馆窗边坐着人，咖啡馆里有人读书，咖啡馆很安静'}),
            card({batchId:'b1',promptText:'另一批：咖啡馆、咖啡馆、咖啡馆的招牌'}),
            card({batchId:'b2',promptText:'雪原上一个人，雪原很空，雪原尽头有树'})];
  seed(ctx,'模型A',cs,batches());
  const n=ctx.recomputeAvoidStats();
  assert.ok(n>=1,'有高频元素进观察清单');
  assert.ok(ctx.avoidItemsFor('模型A').some(x=>x.text==='咖啡馆'),'模型A桶含咖啡馆（观察清单）');
  // W4：本地观察清单不再注入避让行
  assert.ok(!ctx.avoidLine('模型A').includes('咖啡馆'),'观察清单不进注入');
  assert.ok(!ctx.systemPrompt('模型A').includes('咖啡馆'),'观察清单不进系统提示');
  // 注入只来自已采用的梳理清单（b/c 类）
  const b=ctx.modelAvoidBucket('模型A');
  b.ai.push({text:'夜市',kind:'b',evidence:'从未在输入出现',at:Date.now(),source:'ai'});
  assert.ok(ctx.avoidLine('模型A').includes('夜市'),'已采用的梳理条目进注入');
  assert.ok(!ctx.avoidLine('模型B').includes('夜市'),'不注入别的模型桶');
  assert.ok(ctx.systemPrompt('模型A').includes('近期发现这个模型反复这样写'),'进入系统提示');
  ctx.S.avoidOn=false;
  assert.equal(ctx.avoidLine('模型A'),'','关掉后注入空串');
  assert.ok(!ctx.systemPrompt('模型A').includes('近期发现这个模型反复这样写'),'关掉后系统提示无残留');
});

// 2 A·AI梳理（v3.17 W2 修正）：未点击零请求；结果按三分类呈现，未采用不写入，采用后 b/c 类进清单
test('2 AI梳理未点击零请求；未采用不写入清单；采用后 b 类进清单', async () => {
  const calls=[];
  const { ctx } = loadApp({fetchImpl:(u,o)=>{calls.push({u,o});return Promise.reject(new Error('不应自动请求'))}});quiet(ctx);
  ctx.S.mode='api';ctx.S.apiKey='k';
  assert.equal(calls.length,0,'未点击时零请求');
  // 演示模式梳理（零请求）→ 三分类候选 → 待采用 → 采用才生效
  const { ctx: c2 } = loadApp();quiet(c2);
  seed(c2,'模型M',[
    card({batchId:'b1',promptText:'雪山脚下有一间小屋，雪山很高'}),
    card({batchId:'b2',promptText:'远处雪山连着天，雪山顶上有雪'})
  ],[{batchId:'b1',at:Date.now(),models:{lang:{model:'模型M'}}},{batchId:'b2',at:Date.now(),models:{lang:{model:'模型M'}}}]);
  assert.ok(!c2.avoidItemsFor('模型M').some(x=>x.text==='雪山'),'统计次数不够，观察清单无雪山');
  await c2.startAvoidAI();
  assert.ok(c2.ui.avoidAIPending,'梳理提案已生成');
  assert.ok(c2.ui.avoidAIPending.items.some(x=>x.text==='雪山'&&x.kind==='b'),'雪山归 b 类（未在任何输入点名）');
  assert.ok(!c2.avoidItemsFor('模型M').some(x=>x.text==='雪山'),'未点采用不生效');
  c2.adoptAvoidAI();
  assert.ok(c2.avoidItemsFor('模型M').some(x=>x.text==='雪山'),'点采用后 b 类进清单');
  assert.ok(c2.modelAvoidBucket('模型M').ai.find(x=>x.text==='雪山').kind==='b','进清单带类别标记');
  assert.equal(c2.ui.avoidAIPending,null,'采用后提案清空');
});

// 3 B：高重合卡出现标记且不自动重抽；点「重抽这张」才触发
test('3 相似标记只提示；rerollSimilar 用户点了才改卡', () => {
  const { ctx } = loadApp();quiet(ctx);
  const old=card({id:'old',batchId:'b1',promptText:'咖啡馆雨夜猫娘围巾'});
  const fresh=card({id:'fresh',batchId:'b2',promptText:'咖啡馆雨夜猫娘围巾'});
  seed(ctx,'模型A',[old,fresh],[{batchId:'b1',models:{lang:{model:'模型A'}}},{batchId:'b2',models:{lang:{model:'模型A'}}}]);
  const n=ctx.markSimilarities([fresh],'b2');
  assert.equal(n,1,'出现相似标记');
  assert.ok(fresh.meta.similarTo&&fresh.meta.similarTo.length,'标记含撞了哪些元素');
  assert.equal(ctx.ui.lastRerollSimilarId,undefined,'未点击不重抽');
  const before=fresh.title;
  ctx.rerollSimilar('fresh');
  assert.equal(ctx.ui.lastRerollSimilarId,'fresh','点了才置位');
  assert.notEqual(fresh.title,before,'卡已重抽');
  assert.equal(fresh.meta.similarTo,null,'重抽后清标记');
});

// 4 C：偏向池≥12、每批恰1个可见；关闭后不再抽不注入；有锚点只作用未锚定维度
test('4 本批偏向单值可见；关闭后空；锚点维度受保护', () => {
  const { ctx } = loadApp();quiet(ctx);
  assert.ok(ctx.BIAS_POOL.length>=12,'池子≥12条');
  ctx.S.batchBiasOn=true;
  for(let i=0;i<20;i++){
    const b=ctx.pickBatchBias();
    assert.equal(typeof b,'string','每次抽一个单值');
    assert.ok(ctx.BIAS_POOL.includes(b),'来自偏向池');
  }
  const line=ctx.batchBiasLine('偏冷色调','');
  assert.ok(line.includes('偏冷色调'),'偏向被注入');
  assert.ok(!line.includes('未被锚定'),'无锚点时不加锚点限定');
  const anchored=ctx.batchBiasLine('偏冷色调','一只戴帽子的猫');
  assert.ok(anchored.includes('未被锚定'),'有锚点时限定只作用未锚定维度');
  ctx.S.batchBiasOn=false;
  assert.equal(ctx.pickBatchBias(),null,'关后不再抽');
  assert.equal(ctx.batchBiasLine('偏冷色调',''),'','关后不注入');
});

// 5 D：分歧源三选一有且仅有一个并标注；定向任务不走
test('5 惊喜位分歧源三选一、单值、定向任务不走', () => {
  const { ctx } = loadApp();quiet(ctx);
  const kinds=['clash','avoidReverse','dimShift'];
  for(let i=0;i<24;i++){
    const d=ctx.pickSurpriseDivergence();
    assert.ok(d&&!Array.isArray(d),'有且仅有一个分歧源');
    assert.ok(kinds.includes(d.kind),'来自三选一');
    assert.ok(d.detail,'卡面可标注来源细节');
    const line=ctx.surpriseDivergenceLine(d);
    assert.ok(line.includes('惊喜位'),'注入文案指明惊喜位');
  }
  assert.equal(ctx.surpriseDivergenceLine(null),'','无分歧源不注入');
  ctx.S.entryMode='directed';
  assert.equal(ctx.pickSurpriseDivergence(),null,'定向任务不走分歧源');
});

// 6 E：导演指令只有总量区间无分项配额；画像<10不校准、≥10且开时区间变化
test('6 复杂度总量制与画像校准', () => {
  const { ctx } = loadApp();quiet(ctx);
  const line=ctx.complexityRuleLine();
  assert.ok(line.includes('总量区间'),'给总量区间');
  assert.ok(!line.includes('分项配额')&&!line.includes('参考元素数约'),'无分项配额字段');
  assert.ok(!/细节簇\s*\d/.test(line),'不写分项定额数字');
  const def=ctx.cxRange(2);
  assert.equal(def.min,6);assert.equal(def.max,9);
  ctx.S.cxProfile={count:9,totalSum:90,clusterSum:0,layerSum:0,sceneSum:0,samples:[]};
  const under=ctx.cxRange(2);
  assert.equal(under.min,6);assert.equal(under.max,9);assert.ok(!under.calibrated,'<10张不校准');
  ctx.S.cxProfile.count=10;ctx.S.cxProfile.totalSum=150;
  const on=ctx.cxRange(2);
  assert.ok(on.calibrated,'≥10且开关开时校准');
  assert.notDeepEqual({min:on.min,max:on.max},{min:def.min,max:def.max},'区间变化');
  ctx.S.cxProfileOn=false;
  const off=ctx.cxRange(2);
  assert.equal(off.min,6);assert.equal(off.max,9);assert.ok(!off.calibrated,'关掉用默认区间');
  // 定案画像累积与密度提示
  ctx.S.cxProfileOn=true;ctx.S.cxProfile=structuredClone(ctx.DEFAULT.cxProfile);
  const c=card({id:'final1',promptText:'咖啡馆，雨夜，猫娘，围巾，缎面领口，口袋，缝线，帽子'});
  assert.equal(ctx.recordCxProfile(c),true,'定案计入画像');
  assert.equal(ctx.recordCxProfile(c),false,'同一张不重复计入');
  assert.equal(ctx.S.cxProfile.count,1);
  assert.ok(typeof ctx.cxDensityNote(c)==='string','密度提示函数可用');
});

// 7 F：同批多卡同版式出声；单卡不误报
test('7 体检对同批同版式出声，单卡不误报', () => {
  const { ctx } = loadApp();quiet(ctx);
  const layout='前景一个女孩捧着冰淇淋；中景石板路旁小吃摊冒白气；背景是落日海面与渔船。';
  const a=card({id:'a',batchId:'b1',promptText:layout});
  const b=card({id:'b',batchId:'b1',promptText:layout});
  seed(ctx,'模型A',[a,b],[{batchId:'b1',models:{lang:{model:'模型A'}}}]);
  assert.ok(ctx.checkCard(a).some(h=>h.kind==='layoutRepeat'),'同批多卡出声');
  ctx.S.projects[0].cards=[a];
  assert.ok(!ctx.checkCard(a).some(h=>h.kind==='layoutRepeat'),'单卡不误报');
  const normal=card({id:'n',batchId:'b1',promptText:'女孩吃冰淇淋，蛋筒滴下奶油'});
  ctx.S.projects[0].cards=[normal,b];
  assert.ok(!ctx.checkCard(normal).some(h=>h.kind==='layoutRepeat'),'正常顺写不误报');
});

// 8 G/H：宽屏抽屉滚动根因修复 + 守则第10条条件前置 + SKILL/CHANGELOG 同步
test('8 抽屉滚动修复、守则条件前置、文档版本同步', () => {
  const shell=fs.readFileSync('/workspace/drawhat_src/shell.html','utf8');
  assert.ok(/\.drawer-body\{[^}]*min-height:0/.test(shell),'抽屉 body 可收缩（宽屏滚动根因）');
  assert.ok(/\.drawer\{[^}]*max-height:100dvh/.test(shell),'抽屉高度钉在视口');
  const d=ctxConst();
  function ctxConst(){return loadApp().ctx}
  assert.ok(d.DETAIL_RULES.includes('仅当一张卡的元素确实多到单段写不清时才分层组织'),'第10条条件前置');
  assert.ok(d.DETAIL_RULES.includes('不得每卡都按前景/中景/背景报结构'),'明示不是版式通则');
  const skill=fs.readFileSync('/workspace/SKILL.md','utf8');
  const log=fs.readFileSync('/workspace/CHANGELOG.md','utf8');
  assert.ok(skill.includes('v3.15'),'SKILL 同步 v3.15');
  assert.ok(log.includes('v3.15.0'),'CHANGELOG 记 v3.15.0');
});
