// ---------- 状态 ----------
const DEFAULT = {
  mode:'demo', entryMode:'explore', theme:'light',
  // 写提示词 API（语言段）
  apiBase:'https://api.openai.com/v1', apiKey:'', apiModel:'gpt-4o-mini', dialectOverride:'',
  // 生图 API（出图段）
  imgBase:'https://api.openai.com/v1', imgKey:'', imgModel:'gpt-image-1', imgSize:'1024x1024',
  outDialect:'auto', claimThreshold:0.18,
  // 复盘 API（复盘段）
  rvReuse:true, rvBase:'https://api.openai.com/v1', rvKey:'', rvModel:'gpt-4o-mini',
  divergence:50, exploreFloor:20, whitespace:false, preset:'', metrics:{},
  // v3.9：网页端移除文件夹回流；生成侧新增设计倾向与灵感碰撞
  features:{language:true, generate:true, review:true},
  genBias:'balanced', collision:false, collisionCount:1,
  inspiration:[], tiredList:[], // v3.9：灵感库与腻了清单（跨项目）
  // v3.10：数据链（全局，跨项目）
  inputLog:[], proposalBox:[], recordCopyEdit:false, suggestOn:true, collections:[],
  maxRounds:3, // 循环刹车：同一脉络最多重出轮数，到顶即停
  // v3.0：惊喜位模式（free=自由发散 / single=单维受控随机），机器面语言开关，套餐时机解锁标记
  surpriseMode:'free', machineLang:'auto', presetsUnlocked:false,
  // v3.1：批大小（3-6，默认3；惊喜位恒1，其余按槽位表平分）
  batchSize:3,
  // v3.3：上下文预算（注入偏好+记忆+失败记录的合计字数上限，高级可调）
  ctxBudget:800,
  // v3.1：语言段主备模型；单价由用户自填（每100万 total tokens），不内置价格表
  apiBase2:'', apiKey2:'', apiModel2:'', apiPrice:'', apiPrice2:'',
  // v3.1：生图段主备模型
  imgBase2:'', imgKey2:'', imgModel2:'',
  // v3.4.1：服务商预设选择（只记下拉，不覆盖用户手填的地址/模型名）
  langPreset:'custom', imgPreset:'custom', langPreset2:'custom', imgPreset2:'custom',
  // v3.4：模型档案（全局，不随项目）、收藏夹（全局）、复杂度默认设置
  modelProfiles:structuredClone(BUILTIN_PROFILES), favorites:[],
  rememberComplexity:false, complexityDefault:2, wordTarget:0, // 记住的是滑条字数；0=没记过，跟档位走
  // v3.5：复制时记住上次目标与比例（全局，存设置）；''=通用版/不指定
  copyTarget:'', copyAr:'',
  // v3.6：角色预设（全局，跨项目）；发送版压缩开关（默认开）
  presets:[], sendCompress:true,
  // v3.8：取用首卡后一次性轻提示是否已出现过（全局，出现过或关掉都不再出现）
  seenFirstUseTip:false,
  // v3.12：Roll 灵感骰子设置（跨项目，全局）。slots=null 表示全部槽参与；否则 {s:{槽id:bool},d:{槽id:bool}}
  roll:{mode:'coherent',skN:3,dtN:2,slots:null,pieces:[]},
  // v3.14 B 项：输入候选三件套（跨项目，全局，全本地）。候选区整体开关 + 使用记录候选开关 + 用户固定框。
  // 固定框内容只由用户亲手增删改；这里只有空初始，无任何自动生成/AI 建议写入路径。
  candidateBoxOn:true, candidateHistoryOn:true, fixedCandidates:[],
  // v3.14.1：固定词库排序模式——'custom'=用户自定顺序（默认，按 order）；'freq'=按使用记录频次显示（不改自定序数据）
  candidateSortMode:'custom',
  // v3.15：生成行为（全本地打底；AI 梳理仅手动触发）
  avoidOn:true, avoidWindowDays:7, avoidWindowBatches:30, avoidThreshold:3,
  avoidList:{}, avoidSuppressed:[], avoidClearedAt:{}, // {模型名:{local:[{text,hits,at,source}],ai:[{text,at,kind,source:'ai'}]}}
  batchBiasOn:true, cxProfileOn:true, cxProfile:{count:0,totalSum:0,clusterSum:0,layerSum:0,sceneSum:0,samples:[]},
  // v3.17 W1：每批「输入快照 → 出卡」配对，按 batchId 索引；W5：模型习性记忆（按模型绑定）
  // inputSnapshots: { [batchId]: {seed, mode, purpose, roll, at} } —— 提交时刻定格，生成后改输入不回写
  // modelHabits: { [model]: {on:bool, items:[{id,text,hits,lastAt,on,tag}]} }；habitOn：总开关
  inputSnapshots:{}, modelHabits:{}, habitOn:true,
  projects:[], current:0,
  schemaVersion:16 // v3.15：有序迁移链当前版本；v3.17 只加带默认值的新顶层键，不升版
};
// v3.1 槽位表：惊喜位恒 1，其余在安心位/探索位间平分（奇数时安心位多 1）
const BATCH_SLOTS={3:['comfort','explore','surprise'],4:['comfort','comfort','explore','surprise'],
  5:['comfort','comfort','explore','explore','surprise'],6:['comfort','comfort','comfort','explore','explore','surprise']};
function batchSize(){const n=parseInt(S.batchSize,10);return BATCH_SLOTS[n]?n:3}
function slotPlan(){return BATCH_SLOTS[batchSize()].slice()}
// v3.3：损坏保护声明（须在 load() 执行前初始化，避免暂时性死区）
const CORRUPT_PREFIX='aigenlab_v0_corrupt_';
let corruptDetected=false, corruptKeys=[];
// ===== v3.11：带 schemaVersion 的有序迁移链 =====
// 每个迁移只做「补字段/改结构」，绝不覆盖用户已有值，幂等可重复跑。
// 版本对应关系：1=最早无版本存档 2=API三段落点 3=方言/预算 4=模型档案/收藏 5=角色预设/压缩
// 6=一次性提示/废弃态 7=灵感库/腻了 8=数据链(流水/提案/建议/检索) 9=tag清洗 10=原文优先/体检接原文 11=复盘多模态/迁移版本化 12=Roll灵感骰子设置 13=骰子词片与锁定态持久化 14=输入候选三件套开关与固定框 15=固定词库排序模式+条目结构化(text/order) 16=生成行为(避让/偏向/复杂度画像)
const SCHEMA_VERSION=16;
const MIGRATIONS={
  2:d=>{ // 三组 API 缺省字段补到顶层（旧存档只有写提示词组）
    ['imgBase','imgModel','imgSize','rvBase','rvModel'].forEach(k=>{if(typeof d[k]!=='string')d[k]=DEFAULT[k]});
  },
  3:d=>{ // 方言出口 / 上下文预算
    if(!d.outDialect)d.outDialect=DEFAULT.outDialect;
    if(typeof d.ctxBudget!=='number')d.ctxBudget=DEFAULT.ctxBudget;
  },
  4:d=>{ // 模型档案 / 收藏
    if(!Array.isArray(d.modelProfiles)||!d.modelProfiles.length)d.modelProfiles=structuredClone(BUILTIN_PROFILES);
    if(!Array.isArray(d.favorites))d.favorites=[];
  },
  5:d=>{ // 角色预设 / 发送版压缩
    if(!Array.isArray(d.presets))d.presets=[];
    if(typeof d.sendCompress!=='boolean')d.sendCompress=DEFAULT.sendCompress;
  },
  6:d=>{ // 一次性提示 / 废弃态时间戳
    if(typeof d.seenFirstUseTip!=='boolean')d.seenFirstUseTip=DEFAULT.seenFirstUseTip;
    (d.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>{if(c.state==='discarded'&&!c.discardedAt)c.discardedAt=c.createdAt||Date.now()}));
  },
  7:d=>{ // 灵感库 / 腻了清单（跨项目）
    if(!Array.isArray(d.inspiration))d.inspiration=[];
    if(!Array.isArray(d.tiredList))d.tiredList=[];
  },
  8:d=>{ // 数据链：输入流水 / 提案箱 / 建议框 / 智能合集
    if(!Array.isArray(d.inputLog))d.inputLog=[];
    if(!Array.isArray(d.proposalBox))d.proposalBox=[];
    if(!Array.isArray(d.collections))d.collections=[];
    if(typeof d.recordCopyEdit!=='boolean')d.recordCopyEdit=false;
    if(typeof d.suggestOn!=='boolean')d.suggestOn=true;
  },
  9:d=>{ // tag 名清洗（剥 / ／ 、 , ， ; ； 残渣）+ 去重，全库就地改名
    (d.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>{
      if(!Array.isArray(c.tags)){c.tags=[];return}
      const seen=new Set();
      c.tags=c.tags.map(t=>{let n=cleanTagName(cleanTagName(t&&t.name).slice(0,24));if(!n||seen.has(n))return null;seen.add(n);t.name=n;return t}).filter(Boolean);
    }));
  },
  10:d=>{ // 原文优先出口：卡补 promptText（缺省用画面句/原文兜底，绝不覆盖已有原文）
    (d.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>{
      if(!c.promptText)c.promptText=String(c.layers&&c.layers.image||c.prose||'');
    }));
  },
  11:d=>{ // 复盘多模态 / 迁移收口：补齐项目级数组字段（旧存档缺 images 会在渲染时报错）
    if(!d.metrics||typeof d.metrics!=='object')d.metrics={};
    (d.projects||[]).forEach(pr=>{
      if(!Array.isArray(pr.images))pr.images=[];
      if(!Array.isArray(pr.memFails))pr.memFails=[];
      if(!Array.isArray(pr.memArchive))pr.memArchive=[];
      if(!Array.isArray(pr.cards))pr.cards=[];
    });
  },
  12:d=>{ // v3.12：Roll 设置——补齐（不覆盖已有）
    if(!d.roll||typeof d.roll!=='object')d.roll={mode:'coherent',skN:3,dtN:2,slots:null};
    else{
      if(!['coherent','clash'].includes(d.roll.mode))d.roll.mode='coherent';
      if(!(d.roll.skN>=1&&d.roll.skN<=6))d.roll.skN=3;
      if(!(d.roll.dtN>=1&&d.roll.dtN<=6))d.roll.dtN=2;
    }
  },
  13:d=>{ // v3.13：骰子词片与锁定态持久化——补 pieces 数组（不覆盖已有）
    if(!d.roll||typeof d.roll!=='object')d.roll={mode:'coherent',skN:3,dtN:2,slots:null,pieces:[]};
    if(!Array.isArray(d.roll.pieces))d.roll.pieces=[];
  },
  14:d=>{ // v3.14：输入候选三件套——补整体开关/使用记录候选开关/用户固定框（不覆盖已有）
    if(typeof d.candidateBoxOn!=='boolean')d.candidateBoxOn=true;
    if(typeof d.candidateHistoryOn!=='boolean')d.candidateHistoryOn=true;
    if(!Array.isArray(d.fixedCandidates))d.fixedCandidates=[];
  },
  15:d=>{ // v3.14.1：排序模式 + 固定词库条目规范化。数组顺序即"自定顺序"，不引入 order 字段（沿用字符串数组，向后兼容）
    if(!['custom','freq'].includes(d.candidateSortMode))d.candidateSortMode='custom';
    if(!Array.isArray(d.fixedCandidates))d.fixedCandidates=[];
    // 兼容历史里可能出现的对象条目，归一成字符串（内容只由用户改，此处只做结构归一不改词面）
    d.fixedCandidates=d.fixedCandidates.map(x=>typeof x==='string'?x:(x&&typeof x.text==='string'?x.text:'')).filter(Boolean);
  },
  16:d=>{ // v3.15：生成行为——补开关/清单/画像（只补不覆盖，用户已有值不动）
    if(typeof d.avoidOn!=='boolean')d.avoidOn=true;
    if(!(d.avoidWindowDays>=1&&d.avoidWindowDays<=365))d.avoidWindowDays=7;
    if(!(d.avoidWindowBatches>=1&&d.avoidWindowBatches<=500))d.avoidWindowBatches=30;
    if(!(d.avoidThreshold>=2&&d.avoidThreshold<=10))d.avoidThreshold=3;
    if(!d.avoidList||typeof d.avoidList!=='object'||Array.isArray(d.avoidList))d.avoidList={};
    if(!Array.isArray(d.avoidSuppressed))d.avoidSuppressed=[];
    if(!d.avoidClearedAt||typeof d.avoidClearedAt!=='object'||Array.isArray(d.avoidClearedAt))d.avoidClearedAt={};
    if(typeof d.batchBiasOn!=='boolean')d.batchBiasOn=true;
    if(typeof d.cxProfileOn!=='boolean')d.cxProfileOn=true;
    if(!d.cxProfile||typeof d.cxProfile!=='object'||Array.isArray(d.cxProfile))d.cxProfile=structuredClone(DEFAULT.cxProfile);
    else{
      if(!(d.cxProfile.count>=0))d.cxProfile.count=0;
      ['totalSum','clusterSum','layerSum','sceneSum'].forEach(k=>{if(!(d.cxProfile[k]>=0))d.cxProfile[k]=0});
      if(!Array.isArray(d.cxProfile.samples))d.cxProfile.samples=[];
    }
    // v3.17：只补新顶层键的默认，不改任何既有字段含义（老存档原样保留）
    if(typeof d.habitOn!=='boolean')d.habitOn=true;
    if(!d.inputSnapshots||typeof d.inputSnapshots!=='object'||Array.isArray(d.inputSnapshots))d.inputSnapshots={};
    if(!d.modelHabits||typeof d.modelHabits!=='object'||Array.isArray(d.modelHabits))d.modelHabits={};
  }
};
// 从存档版本逐级升到 SCHEMA_VERSION；无版本视为 1。迁移只补不覆盖，故可重复执行。
function runMigrations(d){
  let v=Math.min(Math.max(parseInt(d.schemaVersion,10)||1,1),SCHEMA_VERSION);
  for(let to=v+1;to<=SCHEMA_VERSION;to++){const fn=MIGRATIONS[to];if(typeof fn==='function')fn(d)}
  d.schemaVersion=SCHEMA_VERSION;
  return d;
}
let S = load();
// v3.4：当前复杂度档为会话级（ui），刷新即回默认；档案命中时取档案默认档
let ui = {complexity:0, cxCustom:false, wordTarget:0, selected:null, reviewOf:null, reviewData:null, anchorOn:false, presetOpen:false, adopted:[], revisedProse:null, compare:null, editMethod:'reout', maskStrokes:[], maskToolOn:false, prefHitThisGen:[], checkOpen:{}, checkHits:{}, checkDismissed:{}, anchorKind:'style', retain:{}, retainEdit:null, copyTarget:(typeof S!=='undefined'&&S.copyTarget)||'generic', copyAr:(typeof S!=='undefined'&&S.copyAr)||'', rewritePreview:null, undoOriginal:null,
  // v3.8：两级结构 —— 视图、工作台页签、批次折叠、流滚动快照、批量队列
  view:'flow', wbTabs:[], wbActive:null, openBatches:{}, flowScroll:0, wbLineageOpen:{}, attachCardId:null,
  batchQueue:null,
  // v3.12：Roll 会话态（词片/层/展开），seedFromRoll 标记生成流水来源
  roll:{pieces:[],layer:0,open:false}, seedFromRoll:false,
  // v3.15：生成行为会话态（每批重抽、不持久化）
  currentBias:null, surpriseDiv:null, avoidAIPending:null, simDetail:null, genBehaviorOpen:true,
  // v3.17：本批输入快照（生成时定格，供 W3 点名压过过滤）；细调展开；习性提议（采用才生效）
  genSnap:null, gbFineOpen:false, habitPending:null};
// v3.8：工作台视图切换（整页；进入/返回保留流的滚动与折叠状态）
function enterWorkbench(cardId){
  if(!cardId){const p=P();cardId=p.focusId||p.secondId||ui.selected||(p.cards.find(c=>c.state!=='discarded')||{}).id}
  if(!cardId){toast('还没有卡可进工作台：先抽一批');return}
  const c=P().cards.find(x=>x.id===cardId);if(!c)return;
  ui.flowScroll=window.scrollY||document.documentElement.scrollTop||0;
  ui.view='wb';document.body.classList.add('wb-mode');
  ensureWbTab(cardId);ui.wbActive=cardId;
  // 复盘数据按卡切换：换卡时清空上一张的会话态，避免串味
  if(ui.reviewOf!==cardId){ui.adopted=[];ui.revisedProse=null;ui.compare=null;ui.reviewOf=cardId;ui.reviewData=null}
  renderWorkbench();window.scrollTo(0,0);
}
function ensureWbTab(cardId){
  if(!ui.wbTabs.some(t=>t.id===cardId))ui.wbTabs.push({id:cardId,temp:false});
}
function leaveWorkbench(){
  ui.view='flow';document.body.classList.remove('wb-mode');
  // 清空工作台 DOM，确保复盘块/图块不残留在页面里（数据不动，只清呈现）
  const wb=document.getElementById('wbBody');if(wb)wb.innerHTML='';
  renderCards();window.scrollTo(0,ui.flowScroll||0);
  // 复盘 UI 已迁走，回流时清掉旧会话态的选中框（数据不动）
  ui.reviewOf=null;ui.reviewData=null;
}
function toggleWbTab(cardId){
  if(ui.wbActive===cardId)return;
  ui.wbActive=cardId;ensureWbTab(cardId);
  if(ui.reviewOf!==cardId){ui.adopted=[];ui.revisedProse=null;ui.compare=null;ui.reviewOf=cardId;ui.reviewData=null}
  renderWorkbench();
}
function closeWbTab(cardId){
  ui.wbTabs=ui.wbTabs.filter(t=>t.id!==cardId);
  if(ui.wbActive===cardId){
    const next=ui.wbTabs[ui.wbTabs.length-1];
    if(next){ui.wbActive=next.id;ui.reviewOf=null;ui.reviewData=null;renderWorkbench()}
    else leaveWorkbench();
  }else renderWorkbench();
}
// 并排对比：以原卡图为基准，累积多个改图变体（重出/图生图/局部重绘各一张）
function pushCompare(baseCard,variantCard,label){
  if(!ui.compare||ui.compare.baseId!==baseCard.id)ui.compare={baseId:baseCard.id,baseTitle:baseCard.title,variants:[]};
  if(!ui.compare.variants.some(v=>v.id===variantCard.id))ui.compare.variants.push({id:variantCard.id,title:variantCard.title,label});
}

// ---------- 成功指标（本地埋点，只在用户真实操作发生时写入；不估算、不上传）----------
const SLOT_KEYS=['comfort','explore','surprise'];
function initMetrics(){
  const m=S.metrics||(S.metrics={});
  m.gen=m.gen||{comfort:0,explore:0,surprise:0};
  m.used=m.used||{comfort:0,explore:0,surprise:0};
  m.firstUseMs=m.firstUseMs||[];
  m.sessions=(m.sessions||0)+1; // 每次打开应用记一次会话
  save();
}
const SESSION_OPENED_AT=Date.now();
let firstUseDone=false;
function metricGen(slots){
  slots.forEach(sl=>{const k=SLOT_KEYS.includes(sl)?sl:'comfort';S.metrics.gen[k]++});
  save();
}
function metricUse(card){
  const k=SLOT_KEYS.includes(card.slot)?card.slot:'comfort';
  S.metrics.used[k]++;
  if(!firstUseDone){firstUseDone=true;S.metrics.firstUseMs.push(Math.round((Date.now()-SESSION_OPENED_AT)/1000))}
  save();
  // v3.8：取用首卡后的一次性轻提示（只加提示，不改数据语义；state 仍由 advance 推进）
  maybeFirstUseTip();renderClaimHint();
}
function median(arr){
  if(!arr.length)return null;
  const a=arr.slice().sort((x,y)=>x-y),mid=Math.floor(a.length/2);
  return a.length%2?a[mid]:Math.round((a[mid-1]+a[mid])/2);
}

function load(){
  try{const r=localStorage.getItem(STORAGE_KEY); if(r){const d=JSON.parse(r);
    runMigrations(d); // v3.11：先按版本有序升级，再走既有幂等合并兜底（行为等价）
    // v2：把三组 API 缺省字段补齐，兼容旧数据（旧 localStorage 只有写提示词组）
    const merged={...DEFAULT,...d};
    merged.imgBase=merged.imgBase||DEFAULT.imgBase; merged.imgModel=merged.imgModel||DEFAULT.imgModel; merged.imgSize=merged.imgSize||DEFAULT.imgSize;
    merged.rvBase=merged.rvBase||DEFAULT.rvBase; merged.rvModel=merged.rvModel||DEFAULT.rvModel;
    if(typeof merged.rvReuse!=='boolean')merged.rvReuse=DEFAULT.rvReuse;
    if(typeof merged.maxRounds!=='number')merged.maxRounds=DEFAULT.maxRounds;
    // v2.9：方言出口 + 认领阈值（旧数据补默认）
    if(!merged.outDialect)merged.outDialect=DEFAULT.outDialect;
    if(typeof merged.claimThreshold!=='number')merged.claimThreshold=DEFAULT.claimThreshold;
    // v3.3：上下文预算 + 项目新字段（旧数据补默认）
    if(typeof merged.ctxBudget!=='number')merged.ctxBudget=DEFAULT.ctxBudget;
    // v3.4：模型档案 / 收藏 / 复杂度默认（旧数据补默认）
    if(!Array.isArray(merged.modelProfiles))merged.modelProfiles=structuredClone(BUILTIN_PROFILES);
    else if(!merged.modelProfiles.length)merged.modelProfiles=structuredClone(BUILTIN_PROFILES);
    if(!Array.isArray(merged.favorites))merged.favorites=[];
    if(typeof merged.rememberComplexity!=='boolean')merged.rememberComplexity=DEFAULT.rememberComplexity;
    if(![1,2,3].includes(+merged.complexityDefault))merged.complexityDefault=DEFAULT.complexityDefault;
    if(typeof merged.wordTarget!=='number'||merged.wordTarget<20||merged.wordTarget>400)merged.wordTarget=DEFAULT.wordTarget;
    // v3.7：旧内置卡（v3.5 的 8 张，id 以 builtin- 开头）标为「旧版」分组保留；新版版本卡按 id 补齐（用户改过的卡不覆盖）。
    const LEGACY_IDS=['builtin-midjourney','builtin-flux-schnell','builtin-sdxl','builtin-sd35','builtin-gpt-image','builtin-nano-banana','builtin-seedream','builtin-qwen-image'];
    (merged.modelProfiles||[]).forEach(pf=>{if(LEGACY_IDS.includes(pf.id)){pf.legacy=true;pf.groupName='旧版';}});
    const haveIds=new Set((merged.modelProfiles||[]).map(p=>p.id));
    BUILTIN_PROFILES.forEach(p=>{if(!haveIds.has(p.id))merged.modelProfiles.push(structuredClone(p))});
    expandInherits(merged.modelProfiles);
    // 已有 dialect 段的档案补全缺失字段（含 v3.7 新字段）；无段的旧档案保持无段（走三档兜底）
    (merged.modelProfiles||[]).forEach(pf=>{if(pf.dialect)pf.dialect=normalizeDialect(pf.dialect,pf.family,pf.maxWords)});
    if(typeof merged.copyTarget!=='string')merged.copyTarget=DEFAULT.copyTarget;
    if(typeof merged.copyAr!=='string')merged.copyAr=DEFAULT.copyAr;
    // v3.6：角色预设 / 发送版压缩开关（旧数据补默认）
    if(!Array.isArray(merged.presets))merged.presets=[];
    if(typeof merged.sendCompress!=='boolean')merged.sendCompress=DEFAULT.sendCompress;
    // v3.8：一次性轻提示标记 + 废弃卡补时间戳（旧废弃卡用 createdAt 兜底，数据语义不变）
    if(typeof merged.seenFirstUseTip!=='boolean')merged.seenFirstUseTip=DEFAULT.seenFirstUseTip;
    (merged.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>{if(c.state==='discarded'&&!c.discardedAt)c.discardedAt=c.createdAt||Date.now()}));
    // v3.9：灵感库与腻了清单跨项目保存在顶层；旧数据里的回流设置静默忽略（不提示、不报错）
    if(!Array.isArray(merged.inspiration))merged.inspiration=[];
    if(!Array.isArray(merged.tiredList))merged.tiredList=[];
    // v3.10：数据链全局字段兼容旧存档
    if(!Array.isArray(merged.inputLog))merged.inputLog=[];
    if(!Array.isArray(merged.proposalBox))merged.proposalBox=[];
    if(!Array.isArray(merged.collections))merged.collections=[];
    if(typeof merged.recordCopyEdit!=='boolean')merged.recordCopyEdit=false;
    if(typeof merged.suggestOn!=='boolean')merged.suggestOn=true;
    (merged.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>{if(!Array.isArray(c.tags))c.tags=[]}));
    // v3.10.1：存量 tag 名同口径清洗（剥 / ／ 、 , ， ; ； 残渣），就地改名并全库同步，不留新旧两份；清洗后为空的删除；同卡去重
    (merged.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>{
      const seen=new Set();
      c.tags=(c.tags||[]).map(t=>{let n=cleanTagName(cleanTagName(t&&t.name).slice(0,24));if(!n||seen.has(n))return null;seen.add(n);t.name=n;return t}).filter(Boolean);
    }));
    // v3.14：输入候选三件套字段兼容（迁移链已处理，这里是合并兜底，不覆盖已有）
    if(typeof merged.candidateBoxOn!=='boolean')merged.candidateBoxOn=true;
    if(typeof merged.candidateHistoryOn!=='boolean')merged.candidateHistoryOn=true;
    if(!Array.isArray(merged.fixedCandidates))merged.fixedCandidates=[];
    if(!['custom','freq'].includes(merged.candidateSortMode))merged.candidateSortMode='custom';
    // v3.15：生成行为字段合并兜底（迁移链已升级，这里防手工改存档时漏字段）
    if(typeof merged.avoidOn!=='boolean')merged.avoidOn=true;
    if(!(merged.avoidWindowDays>=1&&merged.avoidWindowDays<=365))merged.avoidWindowDays=7;
    if(!(merged.avoidWindowBatches>=1&&merged.avoidWindowBatches<=500))merged.avoidWindowBatches=30;
    if(!(merged.avoidThreshold>=2&&merged.avoidThreshold<=10))merged.avoidThreshold=3;
    if(!merged.avoidList||typeof merged.avoidList!=='object'||Array.isArray(merged.avoidList))merged.avoidList={};
    if(!Array.isArray(merged.avoidSuppressed))merged.avoidSuppressed=[];
    if(!merged.avoidClearedAt||typeof merged.avoidClearedAt!=='object'||Array.isArray(merged.avoidClearedAt))merged.avoidClearedAt={};
    if(typeof merged.batchBiasOn!=='boolean')merged.batchBiasOn=true;
    if(typeof merged.cxProfileOn!=='boolean')merged.cxProfileOn=true;
    if(!merged.cxProfile||typeof merged.cxProfile!=='object'||Array.isArray(merged.cxProfile))merged.cxProfile=structuredClone(DEFAULT.cxProfile);
    // v3.17：配对快照 / 习性记忆合并兜底（只补空结构，不动既有字段）
    if(typeof merged.habitOn!=='boolean')merged.habitOn=true;
    if(!merged.inputSnapshots||typeof merged.inputSnapshots!=='object'||Array.isArray(merged.inputSnapshots))merged.inputSnapshots={};
    if(!merged.modelHabits||typeof merged.modelHabits!=='object'||Array.isArray(merged.modelHabits))merged.modelHabits={};
    if(!['balanced','persona','outfit'].includes(merged.genBias))merged.genBias='balanced';
    if(typeof merged.collision!=='boolean')merged.collision=false;
    if(![1,2].includes(+merged.collisionCount))merged.collisionCount=1;
    ['langPreset','imgPreset','langPreset2','imgPreset2'].forEach(k=>{if(typeof merged[k]!=='string'||!merged[k])merged[k]='custom'});
    // v3.0：惊喜位模式 / 机器面语言 / 套餐解锁（旧数据补默认）
    if(!merged.surpriseMode)merged.surpriseMode=DEFAULT.surpriseMode;
    if(!merged.machineLang)merged.machineLang=DEFAULT.machineLang;
    if(typeof merged.presetsUnlocked!=='boolean')merged.presetsUnlocked=DEFAULT.presetsUnlocked;
    // v3.1：批大小 + 主备配置 + 单价（旧数据补默认，新增备用配置默认为空/未启用、单价默认为空）
    if(!BATCH_SLOTS[parseInt(merged.batchSize,10)])merged.batchSize=DEFAULT.batchSize;
    ['apiBase2','apiKey2','apiModel2','imgBase2','imgKey2','imgModel2','apiPrice','apiPrice2'].forEach(k=>{
      if(typeof merged[k]!=='string')merged[k]=DEFAULT[k];
    });
    // v2.4：偏好老化字段 + 失败记忆结构，兼容旧数据
    (merged.projects||[]).forEach(pr=>{
      (pr.prefs||[]).forEach(x=>{
        if(!x.createdAt)x.createdAt=Date.now();
        if(!x.lastHitAt)x.lastHitAt=x.createdAt;
        if(typeof x.baseStrength!=='number')x.baseStrength=x.strength||50;
        if(typeof x.permanent!=='boolean')x.permanent=x.src==='手动设置';
        if(typeof x.faded!=='boolean')x.faded=false;
        if(typeof x.expired!=='boolean')x.expired=false;
      });
      if(!Array.isArray(pr.memFails))pr.memFails=[];
      // v3.3：失败记录补「在用/归档」标记 + 原文留档 + 主攻卡字段
      pr.memFails.forEach(x=>{if(typeof x.archived!=='boolean')x.archived=false});
      if(!Array.isArray(pr.memArchive))pr.memArchive=[];
      if(!('focusId' in pr))pr.focusId=null;
      // v3.4：副攻 / 成系列字段
      if(!('secondId' in pr))pr.secondId=null;
      if(typeof pr.seriesOn!=='boolean')pr.seriesOn=false;
      if(typeof pr.seriesStyle!=='string')pr.seriesStyle='';
      // v3.0：旧项目补 anchors 结构
      if(!pr.anchors)pr.anchors={style:[],role:[]};
      if(!Array.isArray(pr.anchors.style))pr.anchors.style=[];
      if(!Array.isArray(pr.anchors.role))pr.anchors.role=[];
      // v3.6：项目人设固定位 + 套用预设标记（旧项目补默认，人设不自动迁移）
      if(typeof pr.persona!=='string')pr.persona='';
      if(!('presetId' in pr))pr.presetId=null;
      if(typeof pr.presetName!=='string')pr.presetName='';
    });
    // v3.6：预设结构补全（图数组、时间戳），不动内容
    (merged.presets||[]).forEach(pf=>{
      if(!Array.isArray(pf.roleAnchors))pf.roleAnchors=[];
      if(!Array.isArray(pf.styleAnchors))pf.styleAnchors=[];
      if(typeof pf.persona!=='string')pf.persona='';
      if(typeof pf.prefNotes!=='string')pf.prefNotes='';
      if(typeof pf.name!=='string')pf.name='未命名角色';
      if(typeof pf.updatedAt!=='number')pf.updatedAt=Date.now();
    });
    return merged;
  }}catch(e){saveCorruptSnapshot();}
  return structuredClone(DEFAULT);
}
// v3.3：本地数据损坏保护——原文另存最近 3 份，界面常驻说明，设置里可导出
function saveCorruptSnapshot(){
  try{
    const raw=localStorage.getItem(STORAGE_KEY);
    if(raw){const key=CORRUPT_PREFIX+Date.now();localStorage.setItem(key,raw);corruptDetected=true;
      corruptKeys=Object.keys(localStorage).filter(k=>k.startsWith(CORRUPT_PREFIX)).sort().reverse();
      corruptKeys.slice(3).forEach(k=>{try{localStorage.removeItem(k)}catch(e){}});
      corruptKeys=corruptKeys.slice(0,3);
    }
  }catch(e){}
}
function exportCorrupt(){
  try{
    const keys=Object.keys(localStorage).filter(k=>k.startsWith(CORRUPT_PREFIX)).sort().reverse();
    if(!keys.length){toast('没有可导出的损坏原文');return}
    const obj={};keys.forEach(k=>obj[k]=localStorage.getItem(k));
    downloadText('损坏原文_'+Date.now()+'.json',JSON.stringify(obj,null,2));
    toast('已导出 '+keys.length+' 份损坏原文');
  }catch(e){toast('导出失败：'+e.message)}
}
let storageFull=false; // P0-1：本地存储写满标记，避免错误被上层吞成"生成失败"
// 列出某项目里所有“图片记录”（images + 两类锚点），供迁移/清理/备份统一处理
function allImageRefs(pr){
  const out=[];
  (pr.images||[]).forEach(im=>{if(im&&im.id)out.push({kind:'image',obj:im})});
  const a=pr.anchors||{};
  ['style','role'].forEach(k=>(a[k]||[]).forEach(x=>{if(x&&x.id)out.push({kind:'anchor:'+k,obj:x})}));
  return out;
}
// v3.6：列出所有角色预设里的锚图记录（供迁移/备份/回填统一处理）
function allPresetImageRefs(state){
  const out=[];
  (state.presets||[]).forEach(pf=>{
    ['roleAnchors','styleAnchors'].forEach(k=>(pf[k]||[]).forEach(x=>{if(x&&x.id)out.push({kind:'preset:'+k,obj:x})}));
  });
  return out;
}
// v3.6：遍历全部图片引用（项目 + 预设）
function allImageRefsGlobal(state){
  const out=[];
  (state.projects||[]).forEach(pr=>allImageRefs(pr).forEach(r=>out.push(r)));
  allPresetImageRefs(state).forEach(r=>out.push(r));
  return out;
}
// 序列化到 localStorage 时剥离图片 dataURL，只留 id + 元数据引用（v3.1 / v3.6 含预设）
function stripImagesForStorage(state){
  const d=JSON.parse(JSON.stringify(state));
  allImageRefsGlobal(d).forEach(({obj})=>delete obj.src);
  return d;
}
// 图片存储就绪标记：迁移/校验成功前为 false，save 仍写完整快照（保住老数据）
let imgStoreReady=false, imgStoreError='';
function save(){
  try{
    const payload=imgStoreReady?stripImagesForStorage(S):S;
    localStorage.setItem(STORAGE_KEY,JSON.stringify(payload));storageFull=false;updateStorageWarning();
  }
  catch(e){
    storageFull=true;updateStorageWarning();
    // 明确提示，不向上抛——否则生成流程的 catch 会把它误报成"生成失败"
    toast('⚠ 本地空间已满，本次内容未能保存。请导出备份或清理旧图后重试。');
  }
}