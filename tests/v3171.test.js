// v3.17.1 定点热修回归：批头点击展开/收起必须真的走 DOM 事件委托与处理函数。
// 本文件全部点击一律通过 #cards 节点派发 click 事件（dispatch）触发，绝不直接调 onCardAction /
// 绝不直接写 fold 存值冒充——否则就重蹈上版「只验结构不真点」的覆辙。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadApp } = require('./harness');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const FOLD_KEY = 'drawhat_batchfold';

function quiet(ctx){ ctx.save=()=>{}; ctx.toast=()=>{}; }
function card(id,batchId){
  return {id,title:'卡'+id,batchId,promptText:'雨夜咖啡馆',prose:'旧稿',layers:{image:'x'},
    machine:{},tags:[],meta:{},state:'concept',createdAt:Date.now(),locks:[],versions:[],imageIds:[]};
}
function batch(id,at){ return {batchId:id,at,count:1,models:{lang:{model:'m'}}}; }

// 造两批：b1（较早 idx=1）、b2（最新 idx=0）。默认 b2 展开、b1 折叠。
function seedTwo(ctx){
  quiet(ctx);
  ctx.S.projects=[{id:'p',name:'p',cards:[card('c1','b1'),card('c2','b2')],images:[],
    memFails:[],memArchive:[],prefs:[],batchLog:[batch('b1',1000),batch('b2',2000)]}];
  ctx.S.current=0;
  ctx.localStorage.removeItem(FOLD_KEY);
  ctx.ui.cardPage=0;
  ctx.renderCards();
}

function fold(ctx){ return JSON.parse(ctx.localStorage.getItem(FOLD_KEY)||'{}'); }

// 真点击：在 #cards 委托节点上派发 click，target.closest 返回批头元素（带 data-act/data-key）。
function clickBatchHead(ctx,key){
  const head={dataset:{act:'batch-toggle',key}};
  const ev={target:{closest:sel=>sel==='[data-act]'?head:null},stopPropagation(){}};
  const cards=ctx.document.getElementById('cards');
  assert.ok(cards,'#cards 委托节点存在');
  cards.dispatch('click',ev); // 走真实注册的事件委托 → onCardAction
}

// 从真实渲染的 innerHTML 读某批卡片是否可见（无 hidden 即展开）
function cardsVisible(ctx,key){
  const h=ctx.document.getElementById('cards').innerHTML;
  const i=h.indexOf('data-batch="'+key+'"');
  if(i<0)return null;
  const seg=h.slice(i,i+1200);
  const cm=seg.match(/class="batch-cards([^"]*)"/);
  return cm?cm[1].indexOf('hidden')<0:null;
}

test('真点击：折叠批点一次展开（存值翻转 + 卡片可见）、已展开批点一次收起、再点恢复', () => {
  const {ctx}=loadApp(); seedTwo(ctx);
  // 初始：b1 折叠（非最新、无显式存值）
  assert.equal(cardsVisible(ctx,'b1'),false,'初始 b1 折叠');
  assert.equal(fold(ctx)['b1'],undefined,'初始 b1 无显式存值');

  clickBatchHead(ctx,'b1');
  assert.equal(fold(ctx)['b1'],false,'点一次：存值写 false（展开）');
  assert.equal(cardsVisible(ctx,'b1'),true,'点一次：卡片可见（已展开）');

  clickBatchHead(ctx,'b1');
  assert.equal(fold(ctx)['b1'],true,'再点一次：存值写 true（折叠）');
  assert.equal(cardsVisible(ctx,'b1'),false,'再点一次：卡片隐藏（已收起）');

  clickBatchHead(ctx,'b1');
  assert.equal(fold(ctx)['b1'],false,'第三次点：存值回到 false（展开）');
  assert.equal(cardsVisible(ctx,'b1'),true,'第三次点：卡片重新可见');
});

test('真点击：最新批默认展开，点其批头能收起', () => {
  const {ctx}=loadApp(); seedTwo(ctx);
  assert.equal(cardsVisible(ctx,'b2'),true,'最新批 b2 默认展开');
  clickBatchHead(ctx,'b2');
  assert.equal(fold(ctx)['b2'],true,'点最新批批头：存值写 true（折叠）');
  assert.equal(cardsVisible(ctx,'b2'),false,'点最新批批头：卡片收起');
});

test('真点击：刷新 / 重渲染后折叠状态保持', () => {
  const {ctx}=loadApp(); seedTwo(ctx);
  clickBatchHead(ctx,'b1'); // b1 → 展开
  assert.equal(cardsVisible(ctx,'b1'),true,'展开态已生效');
  const saved=ctx.localStorage.getItem(FOLD_KEY);

  // 模拟刷新：同一存档种子重新加载应用，再真点一次确认状态延续且可继续翻转
  const {ctx:ctx2}=loadApp({storageSeed:{[FOLD_KEY]:saved}});
  quiet(ctx2);
  ctx2.S.projects=[{id:'p',name:'p',cards:[card('c1','b1'),card('c2','b2')],images:[],
    memFails:[],memArchive:[],prefs:[],batchLog:[batch('b1',1000),batch('b2',2000)]}];
  ctx2.S.current=0; ctx2.ui.cardPage=0; ctx2.renderCards();
  assert.equal(cardsVisible(ctx2,'b1'),true,'重渲染后 b1 仍展开（存值保持）');
  clickBatchHead(ctx2,'b1');
  assert.equal(fold(ctx2)['b1'],true,'刷新后再点仍能收起（委托有效）');
  assert.equal(cardsVisible(ctx2,'b1'),false,'刷新后再点卡片隐藏');
});

test('真点击：点批头只影响本批，不动其他批与数据', () => {
  const {ctx}=loadApp(); seedTwo(ctx);
  const before=JSON.stringify(ctx.S.projects);
  clickBatchHead(ctx,'b1');
  assert.equal(JSON.stringify(ctx.S.projects),before,'点击批头不改任何卡片数据');
  assert.equal(fold(ctx)['b2'],undefined,'未点的 b2 无显式存值被写入');
});

// ===== 版本号：三处一致升 v3.17.1（v3.17.1 热修）=====
test('版本号三处一致 = v3.17.1（package / 标题 / 页眉）', () => {
  const pkg=JSON.parse(read('package.json'));
  assert.equal(pkg.version,'3.17.1','package 精确 3.17.1');
  const s=read('shell.html');
  assert.ok(/<title>DrawHat v3\.17\.1/.test(s),'页面标题 v3.17.1');
  assert.ok(/<small>v3\.17\.1<\/small>/.test(s),'页眉小字 v3.17.1');
  const h=read('index.html');
  assert.ok(/<title>DrawHat v3\.17\.1/.test(h),'构建产物标题 v3.17.1');
});

test('schemaVersion 仍为 16（热修不动数据结构）', () => {
  const {ctx}=loadApp();
  assert.equal(ctx.S.schemaVersion,16,'schemaVersion 保持 16');
});
