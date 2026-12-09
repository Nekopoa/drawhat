// v3.14 新增回归：守则分层 / 候选三件套 / Roll点片 / 用途点选 / 方言回扫 / 显示信息收口
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

function quiet(ctx){
  ctx.save=()=>{};ctx.toast=()=>{};ctx.renderRoll=()=>{};ctx.renderWorkbench=()=>{};ctx.renderAll=()=>{};ctx.recordVersion=()=>{};
}
function seedProject(ctx,card){
  ctx.S.projects=[{id:'p1',cards:[card],images:[],memFails:[],memArchive:[]}];ctx.S.current=0;
}
function baseCard(over){
  return {id:'c1',title:'t',promptText:'女孩吃草莓冰淇淋，坐在长椅上',layers:{hook:'',image:'',tags:{}},
    machine:{subject:'女孩',action:'吃',space:'长椅'},meta:{},state:'used',createdAt:Date.now(),...(over||{})};
}

// ---------- A：守则分层（不增删规则、总阀门只管软建议层）----------
test('守则分层：硬红线层含写法红线9类与NO_TEXT，软建议层含细节组织法', () => {
  const { ctx } = loadApp();
  const D=ctx.DIRECTOR_PROMPT;
  const hard=D.indexOf('第一层 · 硬红线'),soft=D.indexOf('第二层 · 软建议'),valve=D.indexOf('【总阀门】');
  assert.ok(hard>=0 && soft>hard && valve>soft,'三层次序：硬红线→软建议→总阀门');
  assert.ok(D.includes(ctx.NO_TEXT_RULE),'硬红线层含 NO_TEXT_RULE');
  assert.ok(D.includes(ctx.DETAIL_RULES),'软建议层含 DETAIL_RULES');
  assert.ok(D.includes('所有守则是建议不是法律')||D.includes('"所有守则是建议不是法律"'),'总阀门句保留');
  assert.ok(valve<D.indexOf('不要输出总结'),'总阀门句在文末输出约束前');
});
test('守则分层：原9类禁令逐条仍在（未删规则）', () => {
  const { ctx } = loadApp();
  const D=ctx.DIRECTOR_PROMPT;
  ['比喻','拟人','抒情感慨','抽象词作主体','质量赞美词堆','同义形容词连排','不可见描写','过程描写','关键词堆砌'].forEach(k=>{
    assert.ok(D.includes(k),`禁令「${k}」应保留`);
  });
});

// ---------- B：候选三件套 ----------
test('候选：使用记录按频次优先，固定框只由用户CRUD写入', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.S.inputLog=[{text:'猫娘 雨后'},{text:'猫娘 海边'},{text:'猫娘'}];
  const f=ctx.historyCandidateFreq();
  assert.equal(f[0].text,'猫娘','频次最高的片段排前');assert.equal(f[0].count,3);
  assert.ok(ctx.CANDIDATE_SEEDS.includes('雨后'),'静态种子存在');
  assert.equal(ctx.S.fixedCandidates.length,0,'初始固定框为空');
  assert.equal(ctx.candidateFixedAdd('赛博朋克'),true);
  assert.equal(ctx.candidateFixedAdd('赛博朋克'),false,'去重');
  assert.deepEqual(ctx.S.fixedCandidates,['赛博朋克'],'add 经用户路径写入');
  assert.equal(ctx.candidateFixedEdit(0,'蒸汽朋克'),true);
  assert.deepEqual(ctx.S.fixedCandidates,['蒸汽朋克'],'edit 经用户路径写入');
  assert.equal(ctx.candidateFixedDel(0),true);
  assert.equal(ctx.S.fixedCandidates.length,0,'del 经用户路径生效');
});
test('候选：点选填入沿用边界口径，输猫点猫娘不叠字；整体开关与记录开关可关且持久化字段', () => {
  const { ctx } = loadApp();quiet(ctx);
  let fake={value:'猫',selectionStart:1,selectionEnd:1,focus(){},setSelectionRange(p){this.selectionStart=p;this.selectionEnd=p}};
  const orig=ctx.document.getElementById;ctx.document.getElementById=(id)=>id==='seed'?fake:orig(id);
  ctx.candidateApply('猫娘');
  assert.equal(fake.value,'猫娘','猫→猫娘，不出现猫猫娘');
  ctx.document.getElementById=orig;
  // 持久化字段存在且默认开
  assert.equal(ctx.S.candidateBoxOn,true);assert.equal(ctx.S.candidateHistoryOn,true);
  assert.ok(Array.isArray(ctx.S.fixedCandidates));
  // 关闭使用记录候选后，候选列表不含"常用"来源
  ctx.S.candidateHistoryOn=false;
  ctx.S.inputLog=[{text:'猫娘 雨后'}];
  assert.ok(!ctx.candidateList().some(x=>x.src==='常用'),'关掉后不再出使用记录候选');
});

// ---------- C：Roll 交互改版（点片填入 / 锁钮切换 / 整组保留锁定）----------
test('Roll：点词片只填入该词，锁钮才切换锁定，整组重掷保留锁定片', () => {
  const { ctx } = loadApp();quiet(ctx);
  ctx.ui.roll={pieces:[
    {id:'a',w:'冬天',s:'season',c:'w',f:2,locked:false,layer:'s'},
    {id:'b',w:'教室',s:'space',c:'in',f:2,locked:false,layer:'s'}
  ],layer:1,open:true};
  let fake={value:'',selectionStart:0,selectionEnd:0,focus(){},setSelectionRange(p){this.selectionStart=p;this.selectionEnd=p}};
  const orig=ctx.document.getElementById;ctx.document.getElementById=(id)=>id==='seed'?fake:orig(id);
  ctx.rollFillOne('a');
  assert.equal(fake.value,'冬天','点词片=填入该词，不触发锁定');
  assert.equal(ctx.ui.roll.pieces[0].locked,false,'填词不改变锁定态');
  ctx.rollToggleLock('a'); // 锁钮切换
  assert.equal(ctx.ui.roll.pieces[0].locked,true,'锁钮切换锁定');
  const aw=ctx.ui.roll.pieces[0].w;
  ctx.rollRerollAll();
  assert.equal(ctx.ui.roll.pieces.find(p=>p.id==='a').w,aw,'整组重掷保留锁定片');
  ctx.document.getElementById=orig;
});

// ---------- D：用途点选（未选不写 / 选定按方言置前 / 不改正文）----------
test('用途：未选定时 Seedream 机器面无用途；选定后前置且正文其余不动', () => {
  const { ctx } = loadApp();quiet(ctx);
  const c=baseCard();seedProject(ctx,c);
  let r=ctx.compileExport(c,{target:'seedream-55',ar:'',model:''});
  assert.ok(!r.text.includes('用途'),'未选用途不出现用途表述');
  assert.equal(ctx.cardPurpose(c),'');
  assert.equal(ctx.setCardPurpose('c1','角色展示图'),true,'点选用途写入卡');
  assert.equal(ctx.cardPurpose(c),'角色展示图');
  r=ctx.compileExport(c,{target:'seedream-55',ar:'',model:''});
  assert.ok(r.text.startsWith('用途：角色展示图'),'选定后按方言把用途与主体前置');
  assert.ok(r.text.includes('女孩吃草莓冰淇淋'),'正文其余逐字不动');
  // 非 Seedream 目标不因用途改写
  const g=ctx.compileExport(c,{target:'generic',ar:'',model:''});
  assert.ok(!g.text.includes('用途'),'非Seedream目标不写用途');
  // 清除
  ctx.setCardPurpose('c1','');
  assert.equal(ctx.cardPurpose(c),'','清除后整项不存在');
});
test('用途：无任何默认用途，候选不含默认选中项', () => {
  const { ctx } = loadApp();quiet(ctx);
  const c=baseCard();assert.equal(ctx.cardPurpose(c),'','新卡无默认用途');
  assert.ok(Array.isArray(ctx.PURPOSE_OPTIONS)&&ctx.PURPOSE_OPTIONS.length>0);
  assert.ok(!ctx.PURPOSE_OPTIONS.some(x=>/默认/.test(x)),'候选项里没有"默认"字样');
});

// ---------- E：方言过拟合回扫 ----------
test('方言回扫：Nano顺序固定软化 / Imagen ≥30词条件化 / Recraft风格参数正道 / Seedream用途条件式', () => {
  const { ctx } = loadApp();
  assert.ok(!ctx.WN.nano.includes('顺序固定'),'Nano 不再写顺序固定');
  assert.ok(ctx.WN.nano.includes('推荐结构'),'Nano 改推荐结构');
  assert.ok(ctx.WN.imagen.includes('仅当'),'Imagen 改条件句');
  assert.ok(ctx.WN.imagen.includes('改写器'),'Imagen 仍标明改写器机制');
  assert.ok(ctx.WN.recraft.includes('A <style> of <content>'),'Recraft 补官方风格先行文本式');
  assert.ok(ctx.WN.recraft.includes('参数'),'Recraft 风格以参数为正道');
  assert.ok(!ctx.WN.seedream.includes('用途/类型写明可提升场景适配'),'Seedream 删旧默认用途动作');
  assert.ok(ctx.WN.seedream.includes('仅当用户已点选具体用途'),'Seedream 改条件式');
});

// ---------- F：显示信息句式收口（守则+体检）----------
test('守则：NO_TEXT_RULE 扩到"指定表面显示某类信息内容"', () => {
  const { ctx } = loadApp();
  assert.ok(ctx.NO_TEXT_RULE.includes('显示'),'守则含显示信息禁用');
  assert.ok(ctx.NO_TEXT_RULE.includes('信息内容'),'明确信息内容');
  assert.ok(ctx.NO_TEXT_RULE.includes('载体本身'),'载体本身不拦截口径保留');
});
test('体检：「显示/贴着…信息类词」命中可一键删改；纯载体描写不误报', () => {
  const { ctx } = loadApp();
  const mk=(t)=>({id:'x',title:'t',promptText:t,layers:{hook:'',image:'',tags:{}},prose:'',meta:{},state:'used',createdAt:Date.now()});
  for(const s of ['大屏幕显示列车的时刻表','墙上贴着小吃的价格和介绍','屏幕显示着总金额']){
    const h=ctx.checkCard(mk(s)).find(x=>x.kind==='screenText');
    assert.ok(h,`「${s}」应命中 screenText`);
    assert.equal(h.level,'mid');
    assert.ok(!h.fixedSentence.includes('时刻表')&&!h.fixedSentence.includes('价格')&&!h.fixedSentence.includes('金额'),`「${s}」一键删掉信息内容`);
  }
  const none=ctx.checkCard(mk('墙上贴着一张褪色的海报')).find(x=>x.kind==='screenText');
  assert.equal(none,undefined,'纯载体描写不误报');
});
