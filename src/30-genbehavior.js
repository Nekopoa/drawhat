// ===== v3.15 生成行为：A 自动避让 / B 相似标记 / C 本批偏向 / D 惊喜位分歧源 / E 复杂度总量制 / F 分层条件 =====
// 硬线：避让与偏向都是软提示；相似度只标记不自动删/抽；统计全本地零请求；AI 梳理仅手动点击触发、须点采用才生效。

// ---- A：字面提取词典（场景类 + 人物设计类），提取口径与 B 共用 ----
const AVOID_SCENE_WORDS=['咖啡馆','茶馆','面馆','便利店','书店','图书馆','教室','办公室','会议室','医院','厨房','阳台','天台','屋顶','地下室','车库','走廊','庭院','花园','公园','广场','小巷','老街','街头','地铁','公交','车站','机场','码头','海边','湖边','河边','雪山','山间','森林','草原','沙漠','雨夜','夜市','舞台','剧场','工地','操场','浴室','停车场','隧道','桥下','灯塔','温室','实验室','废墟','极简白房间'];
const AVOID_DESIGN_WORDS=['双马尾','齐刘海','卷发','丸子头','短发','长发','麻花辫','寸头','长裙','短裙','连衣裙','卫衣','西装','旗袍','汉服','风衣','牛仔外套','羽绒服','衬衫','毛衣','皮衣','制服','帽子','围巾','眼镜','耳环','项链','手链','背包','雨伞','手套','腰带','靴子','球鞋','高跟鞋','发夹','发带','口罩'];
const AVOID_ELEMENT_LEX={scene:AVOID_SCENE_WORDS,design:AVOID_DESIGN_WORDS};
// C：偏向池（≥12，按维度组织；轻斜，不是题材限定）
const BIAS_POOL=['偏人工光源','偏自然漫射','偏室内近景','偏室外远景','偏动态瞬间','偏静态定格','偏冷色调','偏暖色调','偏低机位仰拍','偏高机位俯拍','偏对称构图','偏留白极简','偏生活化道具','偏潮湿质感','偏逆光剪影','偏夜间霓虹','偏复古胶片','偏水面对倒影'];
// D：避让反面的语义远端映射 + 维度突变表
const FAR_SCENE={'咖啡馆':'开阔雪原','海边':'密闭地下室','雨夜':'正午沙漠','地铁':'高空天台','图书馆':'喧闹夜市','森林':'无人的城市广场','雪山':'潮湿热带雨林','教室':'废弃工厂','厨房':'海边礁石','舞台':'安静的旧书房','老街':'极简白房间','便利店':'深山湖泊','面馆':'空旷停车场','茶馆':'暴雨中的街头'};
const DIM_MUTATION=[{dim:'机位',value:'贴地仰拍'},{dim:'时刻',value:'正午硬光'},{dim:'媒介',value:'像老式传真纸的粗糙印刷品'},{dim:'主体类型',value:'非人物：一只器物当主角'},{dim:'景别',value:'极远全景，主体只占画面一角'},{dim:'媒介',value:'像湿版画/丝网印刷的平面色块'}];
const SURPRISE_SRC_CN={clash:'撞击 roll',avoidReverse:'避让反面',dimShift:'维度突变'};

// ---------- A · 本地层 ----------
function currentWriteModel(){
  const u=(typeof ui!=='undefined'&&ui.lastModelUse&&ui.lastModelUse.lang&&ui.lastModelUse.lang.model)||'';
  return String(u||S.apiModel||'未指定模型');
}
function cardModel(c){
  const b=(P().batchLog||[]).find(x=>x.batchId===c.batchId);
  const m=b&&b.models&&b.models.lang&&b.models.lang.model;
  return String(m||'未指定模型');
}
// 近窗：默认近 7 天且近 30 批，两口径同时满足（先到者为准）；窗口设置可见可调。
function recentCards(){
  const p=P(),now=Date.now(),days=Math.max(1,+S.avoidWindowDays||7)*86400000;
  const log=(p.batchLog||[]).slice();
  const useBatch=log.length>0;
  const ids=new Set(log.slice(-Math.max(1,+S.avoidWindowBatches||30)).map(b=>b.batchId));
  return (p.cards||[]).filter(c=>{
    if(c.state==='discarded')return false;
    if(useBatch&&!ids.has(c.batchId))return false;
    return (now-(c.createdAt||Date.now()))<=days;
  });
}
function extractElements(c){
  const layers=c.layers||{};
  const tagNames=Array.isArray(c.tags)?c.tags.map(t=>t&&t.name?t.name:(typeof t==='string'?t:'')):[];
  const tagVals=layers.tags&&typeof layers.tags==='object'?Object.values(layers.tags):[];
  const text=[c.promptText,layers.image,c.prose,...tagNames,...tagVals].filter(Boolean).map(String).join(' ');
  const out=[];
  Object.values(AVOID_ELEMENT_LEX).forEach(words=>words.forEach(w=>{if(text.indexOf(w)>=0&&out.indexOf(w)<0)out.push(w)}));
  return out;
}
function modelAvoidBucket(model){
  S.avoidList=S.avoidList||{};
  if(!S.avoidList[model]||typeof S.avoidList[model]!=='object')S.avoidList[model]={local:[],ai:[]};
  const b=S.avoidList[model];
  if(!Array.isArray(b.local))b.local=[];
  if(!Array.isArray(b.ai))b.ai=[];
  return b;
}
// v3.17 W1：把提交快照与批次绑定保存，并淘汰超出近窗的最旧配对。快照只存本地，不受事后改输入影响。
function saveInputSnapshot(batchId,snap,tags,p){
  S.inputSnapshots=S.inputSnapshots||{};
  const copy={...(snap||{})};
  if(tags)copy.tags=tags.slice();
  S.inputSnapshots[batchId]=copy; // 存副本，之后 ui.genSnap 再变也不回写
  p=p||P();
  try{
    const windowB=Math.max(1,+S.avoidWindowBatches||30),windowD=Math.max(1,+S.avoidWindowDays||7)*86400000;
    const keepIds=new Set((p.batchLog||[]).slice(-windowB).map(b=>b.batchId));
    const since=Date.now()-windowD;
    Object.keys(S.inputSnapshots).forEach(bid=>{
      const b=(p.batchLog||[]).find(x=>x.batchId===bid);
      if(!keepIds.has(bid)||(b&&b.at&&b.at<since))delete S.inputSnapshots[bid];
    });
  }catch(e){}
  return copy;
}
// v3.17 W1：取某批的输入快照；由卡经 batchId 定位。老批次无快照返回 null。
function snapshotOfBatch(batchId){
  const m=S.inputSnapshots||{};
  return batchId&&m[batchId]?m[batchId]:null;
}
function snapshotOfCard(c){return c?snapshotOfBatch(c.batchId):null}
// v3.17 W4-②：快照文本（seed/用途/roll 词组）里出现过这个词吗——出现则本批不给它计数。
function snapMentions(snap,word){
  if(!snap||!word)return false;
  const text=[snap.seed,snap.purpose,Array.isArray(snap.roll)?snap.roll.join(' '):snap.roll].filter(Boolean).map(String).join(' ');
  return text.indexOf(word)>=0;
}
// 本批（生成那一刻）输入快照文本：W3 点名压过用；由 ui.genSnap 提供，非生成场景为空。
function currentBatchNamedText(){
  const s=ui&&ui.genSnap;
  if(!s)return '';
  return [s.seed,s.purpose,Array.isArray(s.roll)?s.roll.join(' '):s.roll].filter(Boolean).map(String).join(' ');
}
// 生成后 / 设置变更后调用；只重算本地桶（观察清单），梳理版（ai）不动。
// v3.17 W4：本地计数剔除——某元素在该批输入快照里出现过，这一批不计数；无快照老批次按现行口径计。
function recomputeAvoidStats(){
  if(!S.avoidOn)return 0;
  const counts={};
  recentCards().forEach(c=>{
    const model=cardModel(c);
    const cleared=+(S.avoidClearedAt&&S.avoidClearedAt[model])||0;
    if((c.createdAt||0)<=cleared)return;
    const snap=snapshotOfBatch(c.batchId);
    extractElements(c).forEach(w=>{
      if((S.avoidSuppressed||[]).indexOf(w)>=0)return;
      if(snapMentions(snap,w))return; // W4：用户点名的不计数
      const byModel=counts[model]||(counts[model]={});
      const t=byModel[w]||(byModel[w]={n:0,at:0});
      t.n++;t.at=Math.max(t.at,c.createdAt||0);
    });
  });
  const th=Math.max(2,+S.avoidThreshold||3);
  let total=0;
  Object.keys(counts).forEach(model=>{
    const b=modelAvoidBucket(model);
    b.local=Object.keys(counts[model]).filter(w=>counts[model][w].n>=th)
      .map(w=>({text:w,hits:counts[model][w].n,at:counts[model][w].at,source:'local'}))
      .sort((a,b)=>b.hits-a.hits||b.at-a.at);
    total+=b.local.length;
  });
  save();
  return total;
}
// 观察清单的全部条目（local=观察计数、ai=已采用的梳理结果）。注入只用 ai（见 avoidLine）。
function avoidItemsFor(model){
  const b=modelAvoidBucket(model||currentWriteModel());
  const seen={},out=[];
  [...(b.local||[]),...(b.ai||[])].forEach(x=>{
    if(!x||!x.text||seen[x.text])return;
    seen[x.text]=1;out.push(x);
  });
  return out.slice(0,12);
}
// v3.17：本批点名压过（W3）——清单条目文本与本批输入做字面匹配，命中则本次不注入。
function namedThisBatch(text,namedText){
  if(!text||!namedText)return false;
  if(namedText.indexOf(text)>=0||text.indexOf(namedText)>=0)return true;
  // 条目常是描述句（如「爱用咖啡馆」）：抽取其中的避让词典元素，任一在输入出现即算字面点名
  for(const words of Object.values(AVOID_ELEMENT_LEX)){
    for(const w of words){if(text.indexOf(w)>=0&&namedText.indexOf(w)>=0)return true}
  }
  // 命中该批标签/roll 词组也算点名
  try{const tags=(ui.genSnap&&ui.genSnap.tags)||[];if(tags.some(t=>String(t)===text||String(t).indexOf(text)>=0))return true}catch(e){}
  return false;
}
// 注入导演上下文的软提示：关闭后返回空串，系统提示里一个字符都不出现。
// v3.17 W4-③：避让行来源只剩「已采用的梳理清单（b/c 类）」；观察清单（local）不再注入。
// v3.17 W3：本批输入明确点名的元素，本批避让行里不出现。
function avoidLine(model,namedText){
  if(!S.avoidOn)return '';
  const named=arguments.length>1?namedText:currentBatchNamedText();
  const b=modelAvoidBucket(model||currentWriteModel());
  const items=(b.ai||[]).filter(x=>x&&x.text&&!namedThisBatch(x.text,named)).slice(0,6);
  if(!items.length)return '';
  return '近期发现这个模型反复这样写 '+items.map(x=>x.text).join('、')+'，本批避开或明显换一种处理（软提示，不是硬禁；惊喜位免疫）。';
}
// ---- A · AI 梳理层（只有用户点按钮才发请求；结果须点采用才生效）----
// v3.17 W2：梳理载荷 = 近窗各批的「输入快照 + 该批出卡」成对；每批上限 8 批、全文上限 9000 字。
const AVOID_PAYLOAD_MAX_BATCHES=8, AVOID_PAYLOAD_MAX_CHARS=9000;
function buildAvoidPayload(cards){
  const byBatch={};
  cards.forEach(c=>{(byBatch[c.batchId]||(byBatch[c.batchId]={cards:[]})).cards.push(c)});
  const ids=Object.keys(byBatch).slice(-AVOID_PAYLOAD_MAX_BATCHES);
  let out='';
  ids.forEach(bid=>{
    const snap=snapshotOfBatch(bid);
    const seed=snap?(snap.seed||'（空）'):'（无快照·老批次）';
    const extras=[snap&&snap.purpose,snap&&Array.isArray(snap.roll)?snap.roll.join('、'):null].filter(Boolean).join('；');
    const lines=byBatch[bid].cards.slice(0,8).map(c=>{
      const tags=Array.isArray(c.tags)?c.tags.map(t=>t&&t.name?t.name:'').filter(Boolean).join('、'):'';
      return '  卡：'+(c.title||'')+'｜标签：'+tags+'｜画面：'+String((c.layers&&c.layers.image)||c.prose||'').slice(0,160);
    }).join('\n');
    out+='第 '+bid+' 批\n输入快照：'+seed+(extras?'（'+extras+'）':'')+'\n'+lines+'\n---\n';
    if(out.length>AVOID_PAYLOAD_MAX_CHARS)return;
  });
  return out.slice(0,AVOID_PAYLOAD_MAX_CHARS);
}
// v3.17 W2：本地占位三分类（演示模式）。按意图段：输入出现过的归 (a)；从未在输入出现、反复在卡里出现的归 (b)；
// 早前点名、换不相干输入后仍在卡里出现的归 (c)。本地 (c) 判定较保守，判不准不产出并在结果里说明。
function localClassify(cards){
  const batchInfo={};
  cards.forEach(c=>{
    const bid=c.batchId||'_nobatch';
    const bi=batchInfo[bid]||(batchInfo[bid]={seed:'',cards:[]});
    const snap=snapshotOfBatch(bid);if(snap)bi.seed=[snap.seed,snap.purpose].filter(Boolean).join(' ');
    bi.cards.push(c);
  });
  const bids=Object.keys(batchInfo);
  // 每批里卡出现的元素
  const perBatch=bids.map(bid=>{
    const set={};batchInfo[bid].cards.forEach(c=>extractElements(c).forEach(w=>set[w]=1));
    return {bid,seed:batchInfo[bid].seed,words:set};
  });
  const everNamed={},cardCount={};
  perBatch.forEach(b=>{
    Object.keys(b.words).forEach(w=>{
      cardCount[w]=(cardCount[w]||0)+1;
      if(b.seed&&b.seed.indexOf(w)>=0)everNamed[w]=1;
    });
  });
  const items=[];
  Object.keys(cardCount).forEach(w=>{
    if(cardCount[w]<2)return;
    const namedBatches=perBatch.filter(b=>b.words[w]&&b.seed&&b.seed.indexOf(w)>=0).map(b=>b.bid);
    const unnamedBatches=perBatch.filter(b=>b.words[w]&&!(b.seed&&b.seed.indexOf(w)>=0)).map(b=>b.bid);
    let kind,evidence;
    if(!everNamed[w]){kind='b';evidence='从未在输入出现，反复出现在 '+cardCount[w]+' 张卡里';}
    else if(namedBatches.length&&unnamedBatches.length){kind='c';evidence='第 '+namedBatches.join('/')+' 批输入点名过，第 '+unnamedBatches.join('/')+' 批换了输入仍出现';}
    else{kind='a';evidence='第 '+namedBatches.join('/')+' 批输入明确点名';}
    items.push({text:w,kind,evidence});
  });
  const order={c:0,b:1,a:2};
  items.sort((x,y)=>(order[x.kind]-order[y.kind])||(cardCount[y.text]-cardCount[x.text]));
  return items.slice(0,8);
}
// v3.17 W5：本地占位习性提议——把 (b)/(c) 类里卡计数≥3 的项提议为「新增」习性；演示模式不做强化/退役判定。
function localHabitProposals(items,model){
  const hb=modelHabitBucket(model);
  const out=[];
  items.filter(x=>x.kind==='b'||x.kind==='c').slice(0,3).forEach(x=>{
    if(hb.items.some(it=>it.text===x.text))return;
    out.push({op:'add',text:x.text,evidence:x.evidence});
  });
  return out;
}
async function startAvoidAI(){
  const model=currentWriteModel(),cards=recentCards();
  if(!cards.length){toast('最近还没有卡可梳理');return}
  const payload=buildAvoidPayload(cards);
  const demo=S.mode!=='api'||!S.apiKey;
  let items=[],habits=[],note='';
  if(demo){
    // 演示模式零请求：本地占位三分类，明示非模型产出；(c) 本地判不准时如实说明
    items=localClassify(cards);
    habits=localHabitProposals(items,model);
    note='本地按输入快照做了粗分类；「旧意图外溢」只在输入/卡对得上号时判出，判不准的没列。';
  }else{
    const spec='把下面每批的「输入快照 + 出卡」按意图段分类，找出反复出现的元素。每条严格输出一行：类别|元素|依据。类别只能是 a（用户在对应批输入里明确点名，不避让）、b（从未在任何输入出现却反复在卡里出现，进避让）、c（早前输入点名过、换了不相干输入后仍被带进卡，进避让）。同一元素在不同段可不同类，别因早前点名就整体归 a。最多 8 条。';
    try{
      const {data}=await routeChat((m,base)=>({model:m,messages:[
        {role:'system',content:plainSystemBody(spec,m,base)},{role:'user',content:payload}
      ],temperature:0.2,...extraChatParams(m)}));
      String(data.choices[0].message.content||'').split(/\r?\n/).forEach(line=>{
        const parts=line.replace(/^\s*[-*•]\s*/,'').split('|').map(s=>s.trim());
        if(parts.length>=2&&['a','b','c'].includes(parts[0]))items.push({text:parts[1].slice(0,40),kind:parts[0],evidence:(parts[2]||'').slice(0,120)});
      });
      items=items.slice(0,8);
      habits=parseHabitProposals(String(data.choices[0].message.content||''),model);
    }catch(e){toast('AI 梳理失败：'+(e&&e.message||e));return}
  }
  ui.avoidAIPending={model,items,habits,demo,note,at:Date.now()};
  renderGenBehavior();
  toast((demo?'本地整理（演示模式 · 非模型产出）':'整理后的清单')+'已生成，点「采用」才生效');
}
// 解析模型回复里「习性提议」段（H|op|文本）；op=add/reinforce/retire。没有就不产出。
function parseHabitProposals(raw,model){
  const hb=modelHabitBucket(model),out=[];
  String(raw||'').split(/\r?\n/).forEach(line=>{
    const p=line.replace(/^\s*[-*•]\s*/,'').split('|').map(s=>s.trim());
    if(p[0]==='H'&&['add','reinforce','retire'].includes(p[1])&&p[2])out.push({op:p[1],text:p[2].slice(0,60)});
  });
  return out.slice(0,5);
}
function adoptAvoidAI(){
  const p=ui.avoidAIPending;if(!p)return;
  const b=modelAvoidBucket(p.model);
  // 只采用 b/c 类进避让清单，带类别标记；(a) 类不进清单、不注入
  p.items.forEach(x=>{
    if(!x||!x.text||!['b','c'].includes(x.kind))return;
    const text=String(x.text).slice(0,40);
    if(b.ai.some(y=>y.text===text)){const hit=b.ai.find(y=>y.text===text);hit.kind=x.kind;hit.at=Date.now();return}
    b.ai.push({text,kind:x.kind,evidence:x.evidence||'',at:Date.now(),source:p.demo?'ai-demo':'ai'});
  });
  // 习性提议逐项采用
  (p.habits||[]).forEach(h=>applyHabitProposal(p.model,h));
  ui.avoidAIPending=null;save();renderGenBehavior();
  toast('整理后的清单已采用；(a) 类只作展示、不避让');
}
function clearAvoidList(model){
  const m=model||currentWriteModel(),b=modelAvoidBucket(m);
  b.local=[];b.ai=[];
  S.avoidClearedAt=S.avoidClearedAt||{};S.avoidClearedAt[m]=Date.now();
  save();renderGenBehavior();toast('已清空「'+m+'」这张卡的避开清单');
}
function removeAvoidItem(model,text){
  const b=modelAvoidBucket(model);
  b.local=b.local.filter(x=>x.text!==text);
  b.ai=b.ai.filter(x=>x.text!==text);
  S.avoidSuppressed=S.avoidSuppressed||[];
  if(S.avoidSuppressed.indexOf(text)<0)S.avoidSuppressed.push(text);
  save();renderGenBehavior();toast('已删掉这一条，后续统计不会把它加回来');
}

// ---------- A2 · 模型习性记忆（W5：按模型绑定、提议采用制、三层开关、软提醒）----------
function modelHabitBucket(model){
  S.modelHabits=S.modelHabits||{};
  const m=model||currentWriteModel();
  if(!S.modelHabits[m]||typeof S.modelHabits[m]!=='object')S.modelHabits[m]={on:true,items:[]};
  const hb=S.modelHabits[m];
  if(typeof hb.on!=='boolean')hb.on=true;
  if(!Array.isArray(hb.items))hb.items=[];
  hb.items.forEach(it=>{
    if(typeof it.on!=='boolean')it.on=true;
    if(!(it.hits>=0))it.hits=1;
    if(!it.id)it.id=uid();
    if(!(it.lastAt>=0))it.lastAt=Date.now();
    if(!it.tag)it.tag='新增';
  });
  return hb;
}
// 提议采用：新增/强化/建议退役，均由用户点「采用」才调用。忽略则不调用本函数、原样不动。
function applyHabitProposal(model,h){
  if(!h||!h.text)return false;
  const hb=modelHabitBucket(model),op=h.op||'add',text=String(h.text).slice(0,60);
  if(op==='retire'){
    const before=hb.items.length;
    hb.items=hb.items.filter(x=>x.text!==text);
    return hb.items.length<before;
  }
  if(op==='reinforce'){
    const hit=hb.items.find(x=>x.text===text);
    if(hit){hit.hits=(hit.hits||0)+1;hit.lastAt=Date.now();return true}
    // 没有对应条目则当作新增（不制造重复）
    hb.items.push({id:uid(),text,hits:1,lastAt:Date.now(),on:true,tag:'新增'});return true;
  }
  // add：同文不重复
  if(hb.items.some(x=>x.text===text))return false;
  hb.items.push({id:uid(),text,hits:1,lastAt:Date.now(),on:true,tag:'新增'});return true;
}
function setHabitItemOn(model,id,on){const hb=modelHabitBucket(model);const it=hb.items.find(x=>x.id===id);if(it){it.on=!!on;save();renderGenBehavior()}}
function renameHabitItem(model,id,text){const hb=modelHabitBucket(model);const it=hb.items.find(x=>x.id===id);if(it&&String(text||'').trim()){it.text=String(text).trim().slice(0,60);save();renderGenBehavior()}}
function delHabitItem(model,id){const hb=modelHabitBucket(model);hb.items=hb.items.filter(x=>x.id!==id);save();renderGenBehavior();toast('这条习性记忆已删除')}
// 三层开关与关系：总开关 habitOn → 按模型 hb.on → 单条 it.on；任一层关，零注入。
// W3：本批点名的元素不提。软提醒一处到数句，不改守则本体。
function habitLine(model,namedText){
  if(!S.habitOn)return '';
  const m=model||currentWriteModel(),hb=(S.modelHabits||{})[m];
  if(!hb||hb.on===false)return '';
  const named=arguments.length>1?namedText:currentBatchNamedText();
  const active=(hb.items||[]).filter(it=>it.on&&it.text&&!namedThisBatch(it.text,named)).slice(0,4);
  if(!active.length)return '';
  return '\n【已知习性·软提醒】已知「'+m+'」容易 '+active.map(x=>x.text).join('；')+'，本批留意（软提示，不是硬禁；你本批点名的不算）。';
}

// ---------- C · 本批偏向 ----------
function pickBatchBias(){
  if(!S.batchBiasOn)return null;
  return BIAS_POOL[Math.floor(Math.random()*BIAS_POOL.length)];
}
function batchBiasLine(bias,anchor){
  if(!S.batchBiasOn||!bias)return '';
  const anchored=!!String(anchor||'').trim()||S.entryMode==='directed';
  return '\n【本批偏向·轻斜】'+bias+'。全批往这个方向轻斜，是软倾向不是题材限定，不要牺牲主体。'
    +(anchored?'已有锚点/定向任务的维度不可改动，本偏向只作用于未被锚定的维度。':'');
}
function rerollBatchBias(){
  ui.currentBias=pickBatchBias();
  renderGenBehavior();
  toast(ui.currentBias?'本批偏向已换成：'+ui.currentBias:'本批偏向已关闭');
}

// ---------- D · 惊喜位结构性分歧源（三选一，定向任务不走）----------
function pickSurpriseDivergence(){
  if(S.entryMode==='directed')return null;
  try{if(String(anchorText&&anchorText()||'').trim())return null}catch(e){}
  const kinds=['clash','avoidReverse','dimShift'];
  const kind=kinds[Math.floor(Math.random()*kinds.length)];
  if(kind==='clash'){
    let words=[];
    try{words=(rollThrowLayer('all',3,'clash',[])||[]).map(p=>p.w).slice(0,3)}catch(e){}
    if(!words.length&&typeof ROLL_BY_WORD!=='undefined'){
      const keys=Object.keys(ROLL_BY_WORD);
      words=[0,1,2].map(i=>keys[Math.floor(Math.random()*keys.length)]).filter(Boolean);
    }
    if(!words.length)words=['雨夜','机械义肢'];
    return {kind,detail:words.join(' × '),seed:words.slice()};
  }
  if(kind==='avoidReverse'){
    const model=currentWriteModel();
    const hit=avoidItemsFor(model).filter(x=>FAR_SCENE[x.text])[0];
    const src=hit?hit.text:'咖啡馆',far=FAR_SCENE[src]||'开阔雪原';
    return {kind,detail:'避开「'+src+'」→「'+far+'」',avoid:src,far};
  }
  const d=DIM_MUTATION[Math.floor(Math.random()*DIM_MUTATION.length)];
  return {kind,detail:d.dim+'→'+d.value,dim:d.dim,value:d.value};
}
function surpriseDivergenceLine(div){
  if(!div)return '';
  if(div.kind==='clash')return '\n【惊喜位·分歧源=撞击 roll】本批惊喜位必须以这组现掷的远距离词组为锚，每个词都编进同一个连贯画面（走 roll 词组口径）：'+div.seed.join('、')+'。';
  if(div.kind==='avoidReverse')return '\n【惊喜位·分歧源=避让反面】当前模型高频场景「'+div.avoid+'」：惊喜位必须避开它，选语义远端场景「'+div.far+'」，不是换个形容词。';
  return '\n【惊喜位·分歧源=维度突变】本批惊喜位强制把「'+div.dim+'」这一维取非常规值：'+div.value+'；其余维度与其他卡同基准。';
}

// ---------- B · 出口相似度标记（只标记，不删卡不自动重抽）----------
function similarityOverlap(a,b){
  const A=extractElements(a),B=extractElements(b);
  return A.filter(x=>B.indexOf(x)>=0);
}
function markSimilarities(fresh,batchId){
  const old=recentCards().filter(c=>c.batchId!==batchId);
  const th=Math.max(2,+S.avoidThreshold||3);
  let marked=0;
  (fresh||[]).forEach(c=>{
    const hits=[];
    old.forEach(o=>{
      const common=similarityOverlap(c,o);
      if(common.length>=th)hits.push({id:o.id,title:o.title,elements:common});
    });
    if(hits.length){c.meta={...(c.meta||{}),similarTo:hits.slice(0,8)};marked++}
  });
  return marked;
}
function showSimilarDetail(id){
  const c=P().cards.find(x=>x.id===id);if(!c||!c.meta||!c.meta.similarTo)return;
  ui.simDetail=id;
  const lines=c.meta.similarTo.map(x=>'《'+(x.title||'最近的卡')+'》：'+(x.elements||[]).join('、')).join('\n');
  toast('撞了这些元素：\n'+(lines||'（无）'));
}
function rerollSimilar(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  ui.lastRerollSimilarId=id; // 用户点过才置位，供自测/审计
  if(S.mode==='api'&&S.apiKey){
    c.meta=c.meta||{};c.meta.similarTo=null;save();apiRerollSync(c);renderAll();
    toast('已按你的点击重抽这张（原卡保留为父卡）');return;
  }
  const t=theme(document.getElementById('seed').value)||theme('');
  const prose=makeProse(t,c.slot==='surprise'?'surprise':'explore');
  const title=String(c.title||'卡').replace(/ · 重抽$/,'')+' · 重抽';
  const layers=layersFromProse(prose,title),machine=machineFromProse(prose,title),pt=demoOriginal(machine,currentTarget());
  c.title=title;c.prose=prose;c.layers=layers;c.machine=machine;c.promptText=pt;c.promptTarget=currentTarget();
  c.versions=[...(c.versions||[]),{text:pt,target:currentTarget(),source:'相似重抽',at:Date.now(),note:'用户点了「重抽这张」'}];
  c.meta={...(c.meta||{}),similarTo:null};
  save();renderAll();toast('已按你的点击重抽这张');
}

// ---------- E · 复杂度总量制 + 定案画像 ----------
function cxRange(level){
  const lv=[1,2,3].includes(+level)?+level:2,cx=COMPLEXITY[lv];
  const base={min:cx.totalMin,max:cx.totalMax};
  const pf=S.cxProfile||{};
  if(!S.cxProfileOn||!(pf.count>=10))return base;
  const avg=(pf.totalSum||0)/pf.count;
  let min=Math.max(2,Math.round(avg-2)),max=Math.min(24,Math.round(avg+3));
  if(max<min+2)max=min+2;
  return {min,max,calibrated:true,from:pf.count};
}
function estimateComplexity(c){
  const layers=(c&&c.layers)||{};
  const text=[c&&c.promptText,layers.image,c&&c.prose,JSON.stringify((c&&c.machine)||{})].filter(Boolean).map(String).join(' ');
  const clusters=Math.min(4,Math.max(0,Math.ceil((String(c&&c.promptText||'').match(/[，,]/g)||[]).length/4)));
  const layerWords=['面料','缎','棉','麻','丝','呢','革','领','袖','门襟','口袋','缝线','下摆','系带','层叠','挽起','塞进'];
  const layerN=Math.min(4,layerWords.filter(w=>text.indexOf(w)>=0).length);
  const scene=Math.min(12,extractElements(c||{}).length);
  return {clusters,layers:layerN,scene,total:clusters+layerN+scene};
}
function cxDensityNote(c){
  if(!c||c.state==='discarded')return '';
  const lv=(c.meta&&c.meta.cxLevel)||currentComplexity(),r=cxRange(lv),e=estimateComplexity(c);
  if(e.total<r.min)return '本卡密度低于所选档位（粗计 '+e.total+'，区间 '+r.min+'–'+r.max+'）';
  if(e.total>r.max)return '本卡密度高于所选档位（粗计 '+e.total+'，区间 '+r.min+'–'+r.max+'）';
  return '';
}
function recordCxProfile(c){
  const pf=S.cxProfile||(S.cxProfile=structuredClone(DEFAULT.cxProfile));
  pf.samples=pf.samples||[];
  if(pf.samples.indexOf(c.id)>=0)return false;
  const e=estimateComplexity(c);
  pf.count=(pf.count||0)+1;
  pf.totalSum=(pf.totalSum||0)+e.total;
  pf.clusterSum=(pf.clusterSum||0)+e.clusters;
  pf.layerSum=(pf.layerSum||0)+e.layers;
  pf.sceneSum=(pf.sceneSum||0)+e.scene;
  pf.samples=pf.samples.slice(-49);pf.samples.push(c.id);
  return true;
}
function clearCxProfile(){
  const pf=S.cxProfile||{};
  const was=pf.count||0;
  S.cxProfile=structuredClone(DEFAULT.cxProfile);
  save();renderGenBehavior();toast('「按定案调整」的数据已清空（原 '+was+' 张定案的校准）：每张卡写多少回到默认');
}

// ---------- F · 版式重复提示（条件性规则，不自动改写）----------
function layoutRepeatHit(c){
  const p=P();
  const re=/前景[\s\S]{0,140}?中景[\s\S]{0,140}?背景/;
  const txt=x=>[x&&x.promptText,(x&&x.layers&&x.layers.image)||'',x&&x.prose].filter(Boolean).map(String).join(' ');
  if(!re.test(txt(c)))return null;
  // 同批优先；同批只有这一张时再看近窗（两口径任一满足即出声，单卡不误报）
  let pool=(p.cards||[]).filter(x=>x.id!==c.id&&x.state!=='discarded'&&x.batchId&&x.batchId===c.batchId);
  let scope='同一批';
  if(!pool.some(x=>re.test(txt(x)))){
    pool=recentCards().filter(x=>x.id!==c.id&&re.test(txt(x)));
    scope='最近';
  }
  const n=1+pool.filter(x=>re.test(txt(x))).length;
  if(n<2)return null;
  return {level:'low',kind:'layoutRepeat',quote:'前景…中景…背景',
    why:scope+'已有 '+n+' 张卡按「前景…中景…背景」同版式写；细节组织法第10条是条件性组织法，不是每卡都要报版式。',
    fix:'元素不多的卡直接顺写主体动作→空间→光色；只有确实多到单段写不清时才分层。',fixSrc:'template',needsLLM:false};
}

// ---------- 面板：默认态只露常用的，低频进一层「细调」（Y1）；W2/W4/W5 呈现 ----------
const GB_KIND_CN={a:'你点名要的 · 不避让',b:'模型反复加的 · 进避让',c:'旧意图带出来的 · 进避让'};
function renderGenBehavior(){
  const el=document.getElementById('genBehaviorBody');if(!el)return;
  const chev=document.getElementById('gbChevron');if(chev)chev.textContent=ui.genBehaviorOpen?'▾':'▸';
  const body=document.getElementById('genBehavior');if(body)body.classList.toggle('collapsed',!ui.genBehaviorOpen);
  if(!ui.genBehaviorOpen){if(el)el.innerHTML='';return}
  const model=currentWriteModel(),items=avoidItemsFor(model),r=cxRange(currentComplexity()),pf=S.cxProfile||{},pend=ui.avoidAIPending;
  const hb=modelHabitBucket(model);
  const sum=document.getElementById('gbSummary');
  if(sum)sum.textContent=(S.avoidOn?'少重复：开':'少重复：关')+' · '+(ui.currentBias||'无倾向')+' · 已定案 '+((pf.count||0))+' 张';
  // 观察清单：local（计数）与 ai（已采用梳理）分开标注；避让行只用 ai，界面上说清这一点
  const watch=items.length?items.map(x=>`<span class="gb-avoid-item">${esc(x.text)}<span class="gb-src">${x.source==='local'||!x.kind?'计数':GB_KIND_CN[x.kind]||'梳理'}${x.hits?' ×'+x.hits:''}</span><button data-act="avoid-del" data-model="${escAttrVal(model)}" data-text="${escAttrVal(x.text)}" title="删掉这一条">×</button></span>`).join(''):'<span class="gb-note">最近还没有反复出现、够得上观察的元素。</span>';
  // 梳理待采用区：按三类分组展示，每条标类别与依据；习性提议同屏、逐条采用/忽略
  let pendHtml='';
  if(pend){
    const groups=['c','b','a'].map(k=>{
      const xs=(pend.items||[]).filter(x=>x.kind===k);
      if(!xs.length)return '';
      return '<div class="gb-cat"><b>'+GB_KIND_CN[k]+'</b>'+xs.map(x=>'<div class="gb-cat-item">'+esc(x.text)+(x.evidence?'<span class="gb-note"> · '+esc(x.evidence)+'</span>':'')+'</div>').join('')+'</div>';
    }).join('');
    const habitHtml=(pend.habits||[]).length?'<div class="gb-habits"><b>模型的习惯提议（采用才记）</b>'+pend.habits.map((h,i)=>`<div class="gb-habit-item">${{add:'新增',reinforce:'强化',retire:'建议退役'}[h.op]||h.op}：${esc(h.text)} <button class="mini" data-act="habit-adopt" data-i="${i}">采用</button><button class="mini" data-act="habit-ignore" data-i="${i}">忽略</button></div>`).join('')+'</div>':'';
    pendHtml=`<div class="gb-pending">${pend.demo?'本地整理（演示模式 · 非模型产出）':'整理后的清单'}${pend.note?'<div class="gb-note">'+esc(pend.note)+'</div>':''}${groups||'（没有明确反复的元素）'}${habitHtml}<br><button class="mini" data-act="avoid-adopt">✓ 采用全部（未点前不生效）</button> <button class="mini" id="gbAiCancel">取消</button></div>`;
  }
  // 细调：统计窗口三参数 + 两个清除动作（Y3 钮面写清范围）
  const fine=`<div class="gb-fine${ui.gbFineOpen?'':' hidden'}" id="gbFine">
    <div class="gb-row"><span class="gb-k">看多近</span>近 <input type="number" id="avoidDays" min="1" max="365" value="${+S.avoidWindowDays||7}"> 天且近 <input type="number" id="avoidBatches" min="1" max="500" value="${+S.avoidWindowBatches||30}"> 批 · 出现 ≥ <input type="number" id="avoidTh" min="2" max="10" value="${+S.avoidThreshold||3}"> 次进计数</div>
    <div class="gb-row"><button class="mini" data-act="avoid-clear" data-model="${escAttrVal(model)}">清空「${esc(model)}」的避开清单</button>
      <button class="mini" data-act="cx-clear">清空「按定案调整」的数据（全局）</button></div>
  </div>`;
  el.innerHTML=`
    <div class="gb-row"><span class="gb-k">自动避让</span>
      <label class="switch"><input type="checkbox" id="avoidOnChk" ${S.avoidOn?'checked':''}><span class="track"></span></label><span style="font-size:11px">${S.avoidOn?'开 · 只作参考':'关 · 不写进提示词'}</span><span class="gb-note">少写过头的场景和造型</span>
      <span class="gb-k" style="margin-left:10px">当前模型</span><b style="font-size:11px">${esc(model)}</b>
    </div>
    <div class="gb-row"><span class="gb-k">本批倾向</span><span class="gb-bias">${ui.currentBias?esc(ui.currentBias):'未抽'}</span>
      <label class="switch"><input type="checkbox" id="biasOnChk" ${S.batchBiasOn?'checked':''}><span class="track"></span></label><span style="font-size:11px">${S.batchBiasOn?'每批挑 1 个':'已关 · 不再挑也不写进提示词'}</span>
      <button class="mini" data-act="reroll-bias">换一个</button>
    </div>
    <div class="gb-row"><span class="gb-k">观察清单</span>${watch}
      <div class="gb-note">这只是计数展示，定性以 AI 梳理为准；你点名的元素本批不算。</div>
      <button class="mini" data-act="avoid-ai">AI 梳理（手动发一次）</button>
    </div>
    ${pendHtml}
    <div class="gb-row"><span class="gb-k">每张卡写多少</span>
      <span class="gb-cx-pick" data-gbcx>
        ${[1,2,3].map(lv=>`<button class="mini${currentComplexity()===lv?' primary-act':''}" data-act="gb-cx" data-cx="${lv}">${COMPLEXITY[lv].name}</button>`).join('')}
      </span>
      <b style="font-size:11px">总量 ${r.min}–${r.max}</b>${r.calibrated?' <span style="font-size:10px;color:var(--accent2)">已按定案调过</span>':''}
      <label class="switch" style="margin-left:8px"><input type="checkbox" id="cxProfileChk" ${S.cxProfileOn?'checked':''}><span class="track"></span></label><span style="font-size:11px">按定案调整</span>
      <span class="gb-note">已定案 ${pf.count||0} 张（满 10 张才调整）</span>
    </div>
    <div class="gb-row"><span class="gb-k">这个模型的习惯</span><b style="font-size:11px">${hb.items.length} 条</b>
      <label class="switch" style="margin-left:6px"><input type="checkbox" id="habitOnChk" ${S.habitOn?'checked':''}><span class="track"></span></label>
      <button class="mini" data-act="habit-manage">管理</button>
    </div>
    <div class="gb-row"><button class="mini" data-act="gb-fine-toggle">${ui.gbFineOpen?'− 收起细调':'＋ 细调（窗口 / 清除）'}</button></div>
    ${fine}
    <details class="gb-why"><summary>这些开关是怎么起作用的</summary><div class="gb-note">「少重复」和「本批倾向」只是给写卡模型的一点参考，不会拦卡也不删卡；观察清单只是计数，真正避让的是你采用过的梳理结果。整理清单只在你点按钮时才发一次请求，点了「采用」才生效。</div></details>`;
  const bind=(id,fn)=>{const n=document.getElementById(id);if(n&&n.addEventListener)n.addEventListener('change',fn)};
  bind('avoidOnChk',e=>{S.avoidOn=!!e.target.checked;save();renderGenBehavior();toast(S.avoidOn?'自动避让已开':'自动避让已关，注入已停止')});
  bind('biasOnChk',e=>{S.batchBiasOn=!!e.target.checked;if(!S.batchBiasOn)ui.currentBias=null;save();renderGenBehavior();toast(S.batchBiasOn?'本批偏向已开':'本批偏向已关，不再抽也不注入')});
  bind('cxProfileChk',e=>{S.cxProfileOn=!!e.target.checked;save();renderGenBehavior();toast(S.cxProfileOn?'按定案调整已开（满 10 张才生效）':'按定案调整已关，用默认字数')});
  bind('habitOnChk',e=>{S.habitOn=!!e.target.checked;save();renderGenBehavior();toast(S.habitOn?'习惯记忆已开':'习惯记忆已关，全部零注入')});
  [['avoidDays','avoidWindowDays',1,365],['avoidBatches','avoidWindowBatches',1,500],['avoidTh','avoidThreshold',2,10]].forEach(([id,k,lo,hi])=>{
    bind(id,e=>{const v=Math.max(lo,Math.min(hi,parseInt(e.target.value,10)||lo));S[k]=v;save();if(k==='avoidThreshold')toast('阈值已改为 '+v+'，下批按新口径统计')});
  });
  const cancel=document.getElementById('gbAiCancel');
  if(cancel&&cancel.addEventListener)cancel.addEventListener('click',()=>{ui.avoidAIPending=null;renderGenBehavior()});
}
// Y4：面板行内改档——与抽卡区三档同一状态、双向同步（复用 updateComplexityUI 刷新抽卡区）
function setComplexityFromPanel(lv){
  if(![1,2,3].includes(+lv))return;
  ui.complexity=+lv;ui.cxCustom=false;ui.wordTarget=COMPLEXITY[ui.complexity].words;
  if(typeof updateComplexityUI==='function')updateComplexityUI();
  renderGenBehavior();
  toast('每张卡写多少：'+COMPLEXITY[ui.complexity].name+'（抽卡区已同步）');
}
// W5：习性记忆管理界面（在设置页「偏好与记忆」组内，页内折叠，≤2 层、不平铺）
function renderHabitManager(){
  const box=document.getElementById('habitManager');if(!box)return;
  const models=Object.keys(S.modelHabits||{}).filter(m=>(S.modelHabits[m].items||[]).length);
  if(!models.length){box.innerHTML='<div class="gb-note">还没有记下任何模型习惯。点面板里的「AI 梳理」，看提议、点采用才会记。</div>';return}
  box.innerHTML=models.map(m=>{
    const hb=S.modelHabits[m];
    return '<div class="habit-model" style="margin-top:10px"><b>'+esc(m)+'</b>'
      +'<label class="switch" style="margin-left:8px"><input type="checkbox" data-act="habit-model-toggle" data-model="'+escAttrVal(m)+'" '+(hb.on?'checked':'')+'><span class="track"></span></label>'
      +'<div class="gb-note">按模型开关：关掉后这个模型的习惯零注入。</div>'
      +(hb.items||[]).map(it=>`<div class="habit-row" style="margin-top:8px;padding:8px;border:1px solid var(--border);border-radius:8px">
        <span>${esc(it.text)}</span><span class="gb-note">· 证据 ${it.hits||1} 次 · ${new Date(it.lastAt||Date.now()).toLocaleDateString('zh-CN')}</span>
        <label class="switch" style="margin-left:6px"><input type="checkbox" data-act="habit-toggle" data-model="${escAttrVal(m)}" data-id="${escAttrVal(it.id)}" data-on="${it.on?'1':'0'}" ${it.on?'checked':''}><span class="track"></span></label>
        <button class="mini" data-act="habit-rename" data-model="${escAttrVal(m)}" data-id="${escAttrVal(it.id)}" data-text="${escAttrVal(it.text)}">改</button>
        <button class="mini" data-act="habit-del" data-model="${escAttrVal(m)}" data-id="${escAttrVal(it.id)}">删</button>
      </div>`).join('')+'</div>';
  }).join('');
  box.querySelectorAll('[data-act="habit-model-toggle"]').forEach(c=>{
    if(c.addEventListener)c.addEventListener('change',e=>{const hb=modelHabitBucket(e.target.dataset.model);hb.on=!!e.target.checked;save();renderHabitManager();toast(e.target.checked?'这个模型的习惯已开':'这个模型的习惯已关，零注入')});
  });
}
function openHabitManager(model){
  const gov=document.getElementById('govBtn');if(gov&&gov.click)gov.click();
  if(typeof switchDrawerTab==='function')switchDrawerTab('pref');
  const box=document.getElementById('habitMgrBox');if(box)box.open=true;
  renderHabitManager();
  setTimeout(()=>{const b=document.getElementById('habitManager');if(b&&b.scrollIntoView)b.scrollIntoView({block:'center'})},120);
}
// 设置页重渲染时同步习性列表
if(typeof window!=='undefined'){
  document.addEventListener('DOMContentLoaded',()=>{renderHabitManager()});
  // 兜底：若 DOM 已就绪
  if(document.readyState!=='loading')renderHabitManager();
}
// 面板不在 #cards / #workbenchView 内，单独挂同一委托，保证「换偏向/AI 梳理/采用/清空/折叠」点得动。
(function bindGenBehaviorActions(){
  const box=document.getElementById('genBehavior');
  if(box&&box.addEventListener)box.addEventListener('click',onCardAction);
  const hm=document.getElementById('habitManager');
  if(hm&&hm.addEventListener)hm.addEventListener('click',onCardAction);
})();
