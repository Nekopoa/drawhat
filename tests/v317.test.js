// v3.17 新增回归：W1配对 / W2三分类 / W3点名压过 / W4观察清单 / W5习性记忆三层开关与采用制 /
// Y4篇幅行双向同步+黑话 / Y5档案默认收起+搜索 / Y7折叠分页 / Y8存图重试 / 版本号 / 存档兼容。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function quiet(ctx){
  ctx.save=()=>{};ctx.toast=()=>{};ctx.renderAll=()=>{};ctx.renderGenBehavior=()=>{};
  ctx.renderCards=()=>{};ctx.renderWorkbench=()=>{};ctx.renderHabitManager=()=>{};
}
function card(over){
  return {id:'c'+Math.random().toString(36).slice(2),title:'t',promptText:'',prose:'',
    layers:{hook:'',image:'',tags:{}},machine:{},tags:[],meta:{},state:'concept',
    createdAt:Date.now(),batchId:'b1',...(over||{})};
}
function seed(ctx,model,cards,batches){
  ctx.S.projects=[{id:'p1',name:'p',cards,images:[],memFails:[],memArchive:[],prefs:[],batchLog:batches||[]}];
  ctx.S.current=0;
  ctx.S.avoidList={};ctx.S.avoidSuppressed=[];ctx.S.avoidClearedAt={};
  ctx.S.inputSnapshots={};ctx.S.modelHabits={};ctx.S.habitOn=true;
  ctx.S.avoidOn=true;ctx.S.avoidThreshold=3;ctx.S.apiModel=model||'模型A';
}
const batch=(bid,model,at)=>({batchId:bid,at:at||Date.now(),count:2,models:{lang:{model:model||'模型A'}}});

// ===== W1 配对：快照存在且与提交一致；事后改输入不回写；由卡可定位 =====
test('W1 输入快照与批次绑定、事后改输入不回写、由卡可定位', () => {
  const {ctx}=loadApp();quiet(ctx);
  const snap={seed:'雨夜咖啡馆',mode:'explore',purpose:'',roll:['雨夜','猫娘'],at:Date.now(),tags:['偏冷色调']};
  const p=ctx.P();p.batchLog.push(batch('bX','模型A'));
  const stored=ctx.saveInputSnapshot('bX',snap,['偏冷色调'],p);
  snap.seed='已被改掉'; // 提交后用户改输入框
  assert.equal(stored.seed,'雨夜咖啡馆','快照是提交时的副本');
  assert.equal(ctx.S.inputSnapshots['bX'].seed,'雨夜咖啡馆','存档快照未被事后改写');
  assert.equal(ctx.snapshotOfBatch('bX').seed,'雨夜咖啡馆','由批次可定位快照');
  const c=card({batchId:'bX'});
  assert.equal(ctx.snapshotOfCard(c).seed,'雨夜咖啡馆','由卡可定位其批快照');
  assert.equal(ctx.snapshotOfCard(card({batchId:'missing'})),null,'老批次无快照返回 null 不报错');
});

// ===== W2 三分类：载荷成对；a 不进清单不注入，b/c 进清单带标记；未采用不变 =====
test('W2 梳理载荷含输入快照；三分类采用后 a 不进清单、b/c 进清单带标记', async () => {
  const {ctx}=loadApp();quiet(ctx);
  const cs=[
    card({batchId:'b1',promptText:'咖啡馆里 A 咖啡馆'}),
    card({batchId:'b2',promptText:'咖啡馆 A 咖啡馆 招牌'}),
    card({batchId:'b3',promptText:'海边咖啡馆咖啡馆'}), // 换了输入仍带咖啡馆 → c
    card({batchId:'b3',promptText:'海边有咖啡馆'})
  ];
  seed(ctx,'模型A',cs,[batch('b1','模型A'),batch('b2','模型A'),batch('b3','模型A')]);
  // 输入快照：第1批点名 A、第2批点名 A、第3批不提 A（seed 之后设，避免被 seed 重置）
  ctx.S.inputSnapshots={b1:{seed:'我要咖啡馆',purpose:'',roll:[],at:Date.now()},
    b2:{seed:'还是要咖啡馆',purpose:'',roll:[],at:Date.now()},
    b3:{seed:'去海边随便画',purpose:'',roll:[],at:Date.now()}};
  // 载荷含输入快照文本
  const payload=ctx.buildAvoidPayload(cs);
  assert.ok(payload.includes('输入快照')&&payload.includes('我要咖啡馆'),'载荷含输入快照文本');
  // 本地三分类：咖啡馆应在多批出现，且有的批点名有的批没点名 → c；雪山从未在输入出现 → b
  const items=ctx.localClassify(cs);
  assert.ok(items.some(x=>x.text==='咖啡馆'&&x.kind==='c'),'咖啡馆归 c（旧意图带出来的）');
  // 构造一个含三类的待采用结果，断言采用行为
  ctx.ui.avoidAIPending={model:'模型A',items:[
    {text:'用户点名的X',kind:'a',evidence:'输入点名'},
    {text:'咖啡馆',kind:'c',evidence:'换输入仍带'},
    {text:'雪山',kind:'b',evidence:'从未在输入出现'}
  ],habits:[],demo:true,note:''};
  ctx.adoptAvoidAI();
  const ai=ctx.modelAvoidBucket('模型A').ai;
  assert.ok(!ai.some(x=>x.text==='用户点名的X'),'(a) 类不进清单');
  assert.ok(ai.some(x=>x.text==='咖啡馆'&&x.kind==='c'),'(c) 类进清单带标记');
  assert.ok(ai.some(x=>x.text==='雪山'&&x.kind==='b'),'(b) 类进清单带标记');
  assert.ok(!ctx.avoidLine('模型A').includes('用户点名的X'),'(a) 类不进注入文本');
});

test('W2 未点采用前清单与注入无任何变化', async () => {
  const {ctx}=loadApp();quiet(ctx);
  const cs=[card({batchId:'b1',promptText:'雪山雪山'}),card({batchId:'b2',promptText:'雪山很高'})];
  seed(ctx,'模型A',cs,[batch('b1','模型A'),batch('b2','模型A')]);
  const before=JSON.stringify(ctx.S.avoidList);
  await ctx.startAvoidAI();
  assert.ok(ctx.ui.avoidAIPending,'提案已生成');
  assert.equal(JSON.stringify(ctx.S.avoidList),before,'未点采用清单无变化');
  assert.ok(!ctx.avoidLine('模型A').includes('雪山'),'未点采用注入无变化');
});

// ===== W3 本批点名压过避让与习性提醒；对照批仍出现 =====
test('W3 本批点名的元素在避让行与习性提醒里都不出现，对照批仍出现', () => {
  const {ctx}=loadApp();quiet(ctx);
  seed(ctx,'模型A',[],[batch('b1','模型A')]);
  ctx.modelAvoidBucket('模型A').ai.push({text:'咖啡馆',kind:'b',at:Date.now(),source:'ai'});
  ctx.modelHabitBucket('模型A').items.push({id:'h1',text:'爱用咖啡馆',hits:2,lastAt:Date.now(),on:true,tag:'新增'});
  // 本批点名咖啡馆
  ctx.ui.genSnap={seed:'这次就要咖啡馆',purpose:'',roll:[],at:Date.now()};
  assert.ok(!ctx.avoidLine('模型A').includes('咖啡馆'),'避让行不含本批点名元素');
  assert.ok(!ctx.habitLine('模型A').includes('咖啡馆'),'习性提醒不含本批点名元素');
  // 对照批：输入不提咖啡馆
  ctx.ui.genSnap={seed:'画一片雪山',purpose:'',roll:[],at:Date.now()};
  assert.ok(ctx.avoidLine('模型A').includes('咖啡馆'),'对照批避让行仍含该元素');
  assert.ok(ctx.habitLine('模型A').includes('咖啡馆'),'对照批习性提醒仍含该元素');
});

// ===== W4 观察清单：点名元素不计数、本地清单不注入、口径说明在面板 =====
test('W4 点名元素不计数、达阈值元素只在观察清单不进注入', () => {
  const {ctx}=loadApp();quiet(ctx);
  const cs=[card({batchId:'b1',promptText:'咖啡馆 咖啡馆 雪山'}),card({batchId:'b1',promptText:'咖啡馆 咖啡馆 雪山'}),card({batchId:'b1',promptText:'咖啡馆 雪山'})];
  seed(ctx,'模型A',cs,[batch('b1','模型A')]);
  // 输入点名咖啡馆（该批出卡也含咖啡馆多次）：咖啡馆本批不计数；雪山没点名→计数
  ctx.S.inputSnapshots={b1:{seed:'我要咖啡馆',purpose:'',roll:[],at:Date.now()}};
  ctx.recomputeAvoidStats();
  const b=ctx.modelAvoidBucket('模型A');
  assert.ok(!b.local.some(x=>x.text==='咖啡馆'),'点名元素咖啡馆不进观察清单计数');
  assert.ok(b.local.some(x=>x.text==='雪山'),'未点名元素雪山进观察清单');
  assert.ok(!ctx.avoidLine('模型A').includes('雪山'),'观察清单元素不进注入文本');
  const shellTxt=read('shell.html')+read('src/30-genbehavior.js');
  assert.ok(shellTxt.includes('只是计数展示'),'面板有「只是计数、定性以梳理为准」口径');
});

// ===== W5 三层开关零注入 + 采用制 + 强化/退役 =====
test('W5 习性记忆三层开关各自零注入，未关内容仍在', () => {
  const {ctx}=loadApp();quiet(ctx);
  seed(ctx,'模型A',[],[batch('b1','模型A')]);
  const A=ctx.modelHabitBucket('模型A');
  A.items.push({id:'h1',text:'爱用咖啡馆',hits:1,lastAt:Date.now(),on:true,tag:'新增'});
  const B=ctx.modelHabitBucket('模型B');
  B.items.push({id:'h2',text:'爱用雪山',hits:1,lastAt:Date.now(),on:true,tag:'新增'});
  ctx.ui.genSnap={seed:'随便画',purpose:'',roll:[],at:Date.now()};
  assert.ok(ctx.habitLine('模型A').includes('咖啡馆'),'基线：A 模型注入咖啡馆');
  assert.ok(ctx.habitLine('模型B').includes('雪山'),'基线：B 模型注入雪山');
  // 关总开关：全部零注入
  ctx.S.habitOn=false;
  assert.equal(ctx.habitLine('模型A'),'', '总开关关：A 零注入');
  assert.equal(ctx.habitLine('模型B'),'', '总开关关：B 零注入');
  ctx.S.habitOn=true;
  // 关模型开关：该模型零注入，另一模型仍在
  ctx.modelHabitBucket('模型A').on=false;
  assert.equal(ctx.habitLine('模型A'),'','按模型关：A 零注入');
  assert.ok(ctx.habitLine('模型B').includes('雪山'),'按模型关：B 仍在');
  ctx.modelHabitBucket('模型A').on=true;
  // 关单条：该条零注入
  ctx.setHabitItemOn('模型A','h1',false);
  assert.equal(ctx.habitLine('模型A'),'','单条关：该条零注入');
});

test('W5 提议未采用不写入；强化 +1 不新增重复；退役未采用不删', () => {
  const {ctx}=loadApp();quiet(ctx);
  seed(ctx,'模型A',[],[batch('b1','模型A')]);
  // 新增提议未采用：存储与注入都无
  ctx.ui.avoidAIPending={model:'模型A',items:[],habits:[{op:'add',text:'新习惯'}],demo:true,note:''};
  assert.equal(ctx.modelHabitBucket('模型A').items.length,0,'未采用存储无该条');
  ctx.adoptAvoidAI();
  assert.ok(ctx.modelHabitBucket('模型A').items.some(x=>x.text==='新习惯'),'采用后写入');
  // 强化：次数 +1、不新增重复
  ctx.applyHabitProposal('模型A',{op:'reinforce',text:'新习惯'});
  const h=ctx.modelHabitBucket('模型A').items.find(x=>x.text==='新习惯');
  assert.equal(h.hits,2,'强化次数 +1');
  assert.equal(ctx.modelHabitBucket('模型A').items.filter(x=>x.text==='新习惯').length,1,'不新增重复条目');
  // 建议退役未采用：条目仍在
  ctx.ui.avoidAIPending={model:'模型A',items:[],habits:[{op:'retire',text:'新习惯'}],demo:true,note:''};
  assert.ok(ctx.modelHabitBucket('模型A').items.some(x=>x.text==='新习惯'),'退役未采用条目仍在');
});

test('W5 条目可改文本、可删、可单关', () => {
  const {ctx}=loadApp();quiet(ctx);
  seed(ctx,'模型A',[],[batch('b1','模型A')]);
  const A=ctx.modelHabitBucket('模型A');
  A.items.push({id:'h1',text:'旧说法',hits:1,lastAt:Date.now(),on:true,tag:'新增'});
  ctx.renameHabitItem('模型A','h1','新说法');
  assert.equal(A.items[0].text,'新说法','可改文本');
  ctx.setHabitItemOn('模型A','h1',false);
  assert.equal(A.items[0].on,false,'可单关');
  ctx.delHabitItem('模型A','h1');
  assert.equal(A.items.length,0,'可删');
});

// ===== Y4 篇幅行：行内改档与抽卡区双向同步；「篇幅」可见文案零命中；区间数值不变 =====
test('Y4 行内改档与抽卡区同步；区间数值不变', () => {
  const {ctx}=loadApp();quiet(ctx);
  ctx.setComplexityFromPanel(3);
  assert.equal(ctx.ui.complexity,3,'面板改档改了同一状态');
  // 反向：直接改 ui 后 currentComplexity 反映
  ctx.ui.complexity=1;
  assert.equal(ctx.currentComplexity(),1,'抽卡区状态同步到面板读取');
  const C=ctx.COMPLEXITY;
  assert.equal(C[1].totalMin,3);assert.equal(C[1].totalMax,5);
  assert.equal(C[2].totalMin,6);assert.equal(C[2].totalMax,9);
  assert.equal(C[3].totalMin,10);assert.equal(C[3].totalMax,15);
});
test('Y4 「篇幅」并入黑话扫描词表，用户可见文案零命中', () => {
  const vis=read('index.html')
    .replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
  assert.ok(!vis.includes('篇幅'),'静态可见文案无「篇幅」');
  // 动态可见文案（面板/确认/toast）逐条确认
  const srcs=['23-lineage.js','30-genbehavior.js'].map(f=>read(path.join('src',f)).split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n')).join('\n');
  assert.ok(!srcs.includes('篇幅'),'动态可见文案无「篇幅」');
});

// ===== Y5 模型档案默认收起；搜索定位展开 =====
test('Y5 模型档案默认收起，搜索定位档案展开', () => {
  const s=read('shell.html');
  assert.ok(/<details id="profileFold">(?![\s\S]{0,40}open)/.test(s),'档案区默认收起（无 open 属性）');
  assert.ok(/id="profileCount"/.test(s),'有份数摘要');
  const v=read('src/31-v316.js');
  assert.ok(/profileFold/.test(v)&&/hitProfile/.test(v),'搜索命中档案时展开档案区');
});

// ===== Y7 折叠持久化 + 分页定位展开 =====
test('Y7 新批旧批默认折叠、折叠状态持久化、分页定位展开', () => {
  const {ctx}=loadApp();quiet(ctx);
  const cs=[card({batchId:'b1'}),card({batchId:'b2'}),card({batchId:'b3'})];
  seed(ctx,'模型A',cs,[batch('b1','模型A'),batch('b2','模型A'),batch('b3','模型A')]);
  const groups=ctx.buildBatchGroups(ctx.P());
  assert.equal(groups.length,3,'三条批分组');
  // 折叠持久化
  ctx.batchFoldSave({[groups[1].key]:false}); // 用户展开第2批
  const fold=ctx.batchFoldLoad();
  assert.equal(fold[groups[1].key],false,'折叠状态写入本地并可读');
  ctx.batchFoldReset();
  assert.deepEqual(ctx.batchFoldLoad(),{},'新批生成后折叠记忆重置（旧批回默认折叠）');
  // 分页定位展开：revealBatchByIndex 会把目标批标为展开（false）并切页
  ctx.ui.cardPage=0;
  ctx.revealBatchByIndex(1);
  assert.equal(ctx.batchFoldLoad()[groups[1].key],false,'定位到旧批时展开该批');
  const v=read('src/23-lineage.js');
  assert.ok(/BATCH_FOLD_KEY/.test(v)&&/localStorage/.test(v),'折叠状态存本地');
  assert.ok(/revealCardBatch/.test(v),'检索命中可定位展开');
});

// ===== Y8 存图重试：连接类重试成功、两次失败只提示一次、非连接类不重试 =====
test('Y8 连接类失败自动重试一次并成功；非连接类不重试', async () => {
  const {ctx}=loadApp();quiet(ctx);
  let calls=0;
  const connErr=()=>{const e=new Error('connection is closing');e.name='InvalidStateError';return e};
  // 第一次连接类失败、第二次成功
  const r=await ctx.storeImageWithRetry(async()=>{calls++;if(calls===1)throw connErr()},'data:x',()=>{});
  assert.equal(calls,2,'连接类错误自动重试一次');
  assert.equal(r.ok,true,'重试后成功');
  // 非连接类错误：只调用一次
  calls=0;
  await assert.rejects(()=>ctx.storeImageWithRetry(async()=>{calls++;throw new Error('quota exceeded')},'data:x',()=>{}),
    e=>e.publicMsg&&e.publicMsg.includes('卡还在'),'失败提示说清卡还在');
  assert.equal(calls,1,'非连接类错误不重试');
});
test('Y8 两次都失败只抛一次且提示含三要素', async () => {
  const {ctx}=loadApp();quiet(ctx);
  let calls=0;
  const connErr=()=>{const e=new Error('connection is closing');e.name='InvalidStateError';return e};
  await assert.rejects(()=>ctx.storeImageWithRetry(async()=>{calls++;throw connErr()},'data:x',()=>{}),
    e=>{
      assert.ok(e.publicMsg.includes('没存上')&&e.publicMsg.includes('卡还在')&&e.publicMsg.includes('再点一次'),'提示含三要素');
      return e.retried===true;
    });
  assert.equal(calls,2,'两次失败共两次尝试（只提示一次，由调用方 toast 一次）');
  assert.equal(ctx.isConnStateError(connErr()),true,'连接类错误判定正确');
  assert.equal(ctx.isConnStateError(new Error('quota exceeded')),false,'非连接类判定正确');
});

// ===== 版本号三处一致（v3.17.1 热修：升到精确 3.17.1）=====
test('版本号三处一致：package / 标题 / 页眉 = v3.17.1', () => {
  const pkg=JSON.parse(read('package.json'));
  assert.equal(pkg.version,'3.17.1','package 精确 3.17.1');
  const s=read('shell.html');
  assert.ok(/<title>DrawHat v3\.17\.1/.test(s),'标题 v3.17.1');
  assert.ok(/<small>v3\.17\.1<\/small>/.test(s),'页眉 v3.17.1');
});

// ===== 存档兼容：v3.16 形态存档无损加载 + 新键补默认 =====
test('存档兼容：v3.16 存档无损打开，新键补默认，schemaVersion 仍 16', () => {
  const legacy={schemaVersion:16,apiBase:'https://api.openai.com/v1',apiKey:'k',apiModel:'m',
    modelProfiles:[],favorites:[],presets:[],inspiration:[],tiredList:[],inputLog:[],proposalBox:[],collections:[],
    avoidList:{},avoidSuppressed:[],avoidClearedAt:{},avoidOn:true,cxProfileOn:true,cxProfile:{count:0},
    projects:[{id:'p',name:'旧项目',cards:[{id:'c',title:'旧卡',promptText:'稿',prose:'旧',layers:{image:'i',tags:{}},machine:{},tags:[],meta:{},state:'concept',batchId:'b',createdAt:Date.now(),locks:[],versions:[],imageIds:[],review:null}],images:[],memFails:[],memArchive:[],prefs:[],batchLog:[{batchId:'b',at:Date.now(),models:{lang:{model:'m'}}}]}],current:0};
  const {ctx}=loadApp({storageSeed:{aigenlab_v0:JSON.stringify(legacy)}});
  assert.equal(ctx.S.schemaVersion,16,'schemaVersion 仍 16');
  assert.equal(ctx.S.projects[0].cards[0].title,'旧卡','旧卡不丢');
  assert.equal(ctx.S.projects[0].cards[0].promptText,'稿','原文不丢');
  assert.ok(ctx.S.inputSnapshots&&typeof ctx.S.inputSnapshots==='object'&&!Array.isArray(ctx.S.inputSnapshots),'输入快照补对象默认');
  assert.ok(ctx.S.modelHabits&&typeof ctx.S.modelHabits==='object'&&!Array.isArray(ctx.S.modelHabits),'习性记忆补对象默认');
  assert.equal(ctx.S.habitOn,true,'习惯总开关补默认');
});
