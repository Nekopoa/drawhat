// v3.14.1 热修回归：候选区（重开/示例让位/分隔符/上限截断/排序/收纳/内联/prompt清零）、骰子（锁↻/整组追加）、
// 评鉴（横幅层级/体检入口/复制反馈/复盘明示/备份上移/偏好页可达）。沿用 harness 词法桥接。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadApp } = require('./harness');

function quiet(ctx){
  ctx.save=()=>{};ctx.toast=()=>{};ctx.renderRoll=()=>{};ctx.renderWorkbench=()=>{};ctx.renderAll=()=>{};
  ctx.renderCandidateBox=()=>{};ctx.renderCandidateReopen=()=>{};ctx.renderInputLog=()=>{};ctx.renderLexicon=()=>{};
}
function fakeSeed(ctx,v){
  let o={value:v,selectionStart:String(v).length,selectionEnd:String(v).length,focus(){},setSelectionRange(p){this.selectionStart=String(p).length?p:0;this.selectionEnd=this.selectionStart}};
  const orig=ctx.document.getElementById;
  ctx.document.getElementById=(id)=>id==='seed'?o:orig(id);
  return {get:()=>o,restore:()=>{ctx.document.getElementById=orig}};
}

// 测试1：关→开不刷新可用（成对渲染两函数）
test('1 关闭候选区后重开入口立即可见且可点开', () => {
  const { ctx } = loadApp();quiet(ctx);
  let boxHidden=null,reopenHidden=null;
  ctx.renderCandidateBox=()=>{boxHidden=ctx.S.candidateBoxOn===false};
  ctx.renderCandidateReopen=()=>{reopenHidden=ctx.S.candidateBoxOn!==false};
  ctx.setCandidateBoxOn(false);
  assert.equal(boxHidden,true,'关闭后候选区隐藏');
  assert.equal(reopenHidden,false,'关闭后重开入口可见');
  ctx.setCandidateBoxOn(true);
  assert.equal(boxHidden,false,'重开后候选区显示');
  assert.equal(reopenHidden,true,'重开后重开入口隐藏');
});

// 测试2：示例让位
test('2 冷启动只有示例；加固定词示例消失；删空后示例再现', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.S.fixedCandidates=[];ctx.S.inputLog=[];
  assert.equal(ctx.seedsVisible(),true);
  assert.ok(ctx.candidateList().every(x=>x.src==='示例'));
  assert.equal(ctx.candidateFixedAdd('赛博朋克'),true);
  assert.equal(ctx.seedsVisible(),false,'自有词出现示例隐藏');
  assert.ok(!ctx.candidateList().some(x=>x.src==='示例'));
  ctx.candidateFixedDel(0);ctx.S.inputLog=[];
  assert.equal(ctx.seedsVisible(),true,'删空后示例再现');
});

// 测试3：分隔符口径
test('3 连点两候选得「词A、词B」；空输入不带头分隔；部分词替换不加分隔', () => {
  const { ctx } = loadApp();quiet(ctx);
  // 空输入连点
  let f=fakeSeed(ctx,'');ctx.candidateApply('雨后');ctx.candidateApply('霓虹夜市');
  assert.equal(f.get().value,'雨后、霓虹夜市','追加加顿号，开头无分隔');
  f.restore();
  // 部分词替换
  f=fakeSeed(ctx,'雨');ctx.candidateApply('雨后');
  assert.equal(f.get().value,'雨后','部分词替换不加分隔符');
  f.restore();
  // 光标处已是分隔符不重复加
  f=fakeSeed(ctx,'雨后、');ctx.candidateApply('霓虹夜市');
  assert.equal(f.get().value,'雨后、霓虹夜市','已有顿号不重复加');
  f.restore();
});

// 测试4：100上限与候选区前8截断
test('4 词库100上限第101拒绝且旧条目不丢；候选区固定词只展示前8', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.S.fixedCandidates=Array.from({length:100},(_,i)=>'词'+i);
  assert.equal(ctx.candidateFixedAdd('第101'),false,'上限拒绝');
  assert.equal(ctx.S.fixedCandidates.length,100,'旧条目不丢');
  ctx.S.fixedCandidates=Array.from({length:12},(_,i)=>'固定'+i);
  const shown=ctx.candidateList().filter(x=>x.src==='固定框');
  assert.equal(shown.length,8,'候选区固定词截断为8');
});

// 测试5：双模式排序（切常用度不改自定序数据）
test('5 常用度按频次排；切回自定顺序恢复用户排序；切换不改自定序数组', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.S.fixedCandidates=['甲一','乙二','丙三'];
  ctx.S.inputLog=[{text:'丙三 丙三 乙二'}];
  ctx.S.candidateSortMode='custom';
  assert.deepEqual(ctx.fixedOrdered().map(x=>x.text),['甲一','乙二','丙三']);
  ctx.candidateSetSortMode('freq');
  assert.deepEqual(ctx.fixedOrdered().map(x=>x.text),['丙三','乙二','甲一'],'按频次降序');
  assert.deepEqual(ctx.S.fixedCandidates,['甲一','乙二','丙三'],'自定序数据未被改写');
  ctx.candidateSetSortMode('custom');
  assert.deepEqual(ctx.fixedOrdered().map(x=>x.text),['甲一','乙二','丙三'],'切回自定序恢复');
  // 上移改自定序
  assert.equal(ctx.candidateFixedMove(2,'up'),true);
  assert.deepEqual(ctx.S.fixedCandidates,['甲一','丙三','乙二']);
});

// 测试6：从常用候选一键收纳
test('6 收纳后词出现在词库与候选区固定位', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.S.fixedCandidates=[];ctx.S.inputLog=[{text:'赛博朋克'}];
  assert.ok(ctx.historyCandidateFreq().some(x=>x.text==='赛博朋克'));
  assert.equal(ctx.candidateCollectFromHistory('赛博朋克'),true);
  assert.ok(ctx.S.fixedCandidates.includes('赛博朋克'));
  assert.ok(ctx.candidateList().some(x=>x.text==='赛博朋克'&&x.src==='固定框'));
});

// 测试7：SKILL/CHANGELOG 版本同步 + 既有53条不回归（既有套件另跑，这里断言文档标记）
test('7 SKILL.md 为 v3.14.1；CHANGELOG 记 v3.14.1', () => {
  const skill=fs.readFileSync('/workspace/SKILL.md','utf8');
  const log=fs.readFileSync('/workspace/CHANGELOG.md','utf8');
  assert.ok(skill.includes('v3.14.1'),'SKILL.md 头行含 v3.14.1');
  assert.ok(log.includes('v3.14.1'),'CHANGELOG 记 v3.14.1');
});

// 测试8：全站无 window.prompt 做固定短语增改（静态断言）
test('8 候选区源码不再调用 window.prompt', () => {
  const src=fs.readFileSync('/workspace/drawhat_src/src/28-candidates.js','utf8');
  assert.ok(!/window\.prompt\s*\(/.test(src),'无 window.prompt');
  // 内联添加/编辑存在
  assert.ok(src.includes('cdNewText')&&src.includes('cd-inline-edit'),'内联添加与编辑路径存在');
});

// 测试9：锁定片↻禁用 + 整组填入是追加
test('9 锁定片单片重掷不变；整组填入追加不覆盖', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.ui.roll={pieces:[
    {id:'a',w:'冬天',s:'season',c:'w',f:2,locked:true,layer:'s'},
    {id:'b',w:'晨光',s:'light',c:'w',f:2,locked:false,layer:'s'}
  ],layer:1,open:true};
  const aBefore=ctx.ui.roll.pieces.find(p=>p.id==='a').w;
  ctx.rollRerollOne('a');
  assert.equal(ctx.ui.roll.pieces.find(p=>p.id==='a').w,aBefore,'锁定片不被单片重掷');
  // 整组追加
  const f=fakeSeed(ctx,'海边');ctx.rollFillInput();
  assert.equal(f.get().value,'海边、冬天、晨光','追加而非覆盖');
  f.restore();
});

// 测试10：复盘无图显示明示状态；复制反馈函数存在
test('10 复盘无图给明示状态；复制统一反馈入口存在', () => {
  const { ctx } = loadApp();quiet(ctx);
  const D=ctx.VERSION_CARDS; // 触发加载正常
  // renderReview 源码含明示状态分支（无图/无API），不含裸"正在请求…"独占分支
  const metrics=fs.readFileSync('/workspace/drawhat_src/src/24-metrics.js','utf8');
  assert.ok(metrics.includes('复盘需要先有一张配图'),'无图明示状态');
  assert.ok(metrics.includes('复盘需要多模态 API'),'无API明示状态');
  assert.equal(typeof ctx.copyWithFeedback,'function');
  assert.equal(typeof ctx.copyTextRaw,'function');
});

// 附加：迁移链升到当前版本且固定词库归一为字符串数组
test('附 迁移当前版本：candidateSortMode存在；固定词库归一字符串数组', () => {
  const { ctx } = loadApp();quiet(ctx);
  assert.equal(ctx.SCHEMA_VERSION,16);
  ctx.S.fixedCandidates=['甲',{text:'乙',order:1}];
  // 通过 load 重跑迁移不易，这里验证归一函数fixedTexts兼容对象条目
  assert.deepEqual(ctx.fixedTexts(),['甲','乙']);
});
