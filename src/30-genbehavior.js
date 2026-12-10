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
// 生成后 / 设置变更后调用；只重算本地桶，梳理版（ai）不动；用户删过的词进 suppressed 不再复活。
function recomputeAvoidStats(){
  if(!S.avoidOn)return 0;
  const counts={};
  recentCards().forEach(c=>{
    const model=cardModel(c);
    const cleared=+(S.avoidClearedAt&&S.avoidClearedAt[model])||0;
    if((c.createdAt||0)<=cleared)return;
    extractElements(c).forEach(w=>{
      if((S.avoidSuppressed||[]).indexOf(w)>=0)return;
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
function avoidItemsFor(model){
  const b=modelAvoidBucket(model||currentWriteModel());
  const seen={},out=[];
  [...(b.local||[]),...(b.ai||[])].forEach(x=>{
    if(!x||!x.text||seen[x.text])return;
    seen[x.text]=1;out.push(x);
  });
  return out.slice(0,6);
}
// 注入导演上下文的软提示：关闭后返回空串，系统提示里一个字符都不出现。
function avoidLine(model){
  if(!S.avoidOn)return '';
  const items=avoidItemsFor(model||currentWriteModel());
  if(!items.length)return '';
  return '近期已多次出现 '+items.map(x=>x.text).join('、')+'，本批避开或明显换一种处理（软提示，不是硬禁；惊喜位免疫）。';
}
// ---- A · AI 梳理层（只有用户点按钮才发请求；结果须点采用才生效）----
async function startAvoidAI(){
  const model=currentWriteModel(),cards=recentCards().slice(-12);
  if(!cards.length){toast('最近还没有卡可梳理');return}
  const payload=cards.map(c=>{
    const layers=c.layers||{};
    const tags=Array.isArray(c.tags)?c.tags.map(t=>t&&t.name?t.name:'').filter(Boolean).join('、'):'';
    return '标题：'+(c.title||'')+'\n标签：'+tags+'\n画面：'+String(layers.image||c.prose||'');
  }).join('\n---\n').slice(0,6000);
  const demo=S.mode!=='api'||!S.apiKey;
  let items=[];
  if(demo){
    // 演示模式零请求：本地占位聚类，明示非模型产出
    const counts={};
    cards.forEach(c=>extractElements(c).forEach(w=>{counts[w]=(counts[w]||0)+1}));
    items=Object.keys(counts).sort((a,b)=>counts[b]-counts[a]).slice(0,6);
  }else{
    try{
      const {data}=await routeChat((m,base)=>({model:m,messages:[
        {role:'system',content:plainSystemBody('你是语义聚类助手。把下面概念卡里同义不同词的同一场景、人物设计套路合并成清单条目，提炼高频套路。只输出条目，每行一条，以「- 」开头，不超过 8 条。',m,base)},
        {role:'user',content:payload}
      ],temperature:0.2,...extraChatParams(m)}));
      items=String(data.choices[0].message.content||'').split(/\r?\n/)
        .map(s=>s.replace(/^\s*[-*•]\s*/,'').trim()).filter(Boolean).slice(0,8);
    }catch(e){toast('AI 梳理失败：'+(e&&e.message||e));return}
  }
  ui.avoidAIPending={model,items,demo,at:Date.now()};
  renderGenBehavior();
  toast((demo?'本地整理（演示模式 · 非模型产出）':'整理后的清单')+'已生成，点「采用」才生效');
}
function adoptAvoidAI(){
  const p=ui.avoidAIPending;if(!p)return;
  const b=modelAvoidBucket(p.model);
  p.items.forEach(t=>{
    const text=String(t).slice(0,40);
    if(!text||b.ai.some(x=>x.text===text))return;
    b.ai.push({text,at:Date.now(),source:p.demo?'ai-demo':'ai'});
  });
  ui.avoidAIPending=null;save();renderGenBehavior();toast('整理后的清单已采用，会一并写进提示词');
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
  S.cxProfile=structuredClone(DEFAULT.cxProfile);
  save();renderGenBehavior();toast('统计已清空，篇幅回到默认');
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

// ---------- 面板：全部可见可控 ----------
function renderGenBehavior(){
  const el=document.getElementById('genBehaviorBody');if(!el)return;
  const chev=document.getElementById('gbChevron');if(chev)chev.textContent=ui.genBehaviorOpen?'▾':'▸';
  const body=document.getElementById('genBehavior');if(body)body.classList.toggle('collapsed',!ui.genBehaviorOpen);
  if(!ui.genBehaviorOpen){if(el)el.innerHTML='';return}
  const model=currentWriteModel(),items=avoidItemsFor(model),r=cxRange(currentComplexity()),pf=S.cxProfile||{},pend=ui.avoidAIPending;
  const sum=document.getElementById('gbSummary');
  if(sum)sum.textContent=(S.avoidOn?'少重复：开':'少重复：关')+' · '+(ui.currentBias||'无倾向')+' · 已定案 '+((pf.count||0))+' 张';
  el.innerHTML=`
    <div class="gb-row"><span class="gb-k">自动避让</span>
      <label class="switch"><input type="checkbox" id="avoidOnChk" ${S.avoidOn?'checked':''}><span class="track"></span></label><span style="font-size:11px">${S.avoidOn?'开 · 只作参考':'关 · 不写进提示词'}</span><span class="gb-note">少写过头的场景和造型</span>
      <span class="gb-k" style="margin-left:10px">当前模型</span><b style="font-size:11px">${esc(model)}</b>
    </div>
    <div class="gb-row"><span class="gb-k">看多近</span>近 <input type="number" id="avoidDays" min="1" max="365" value="${+S.avoidWindowDays||7}"> 天且近 <input type="number" id="avoidBatches" min="1" max="500" value="${+S.avoidWindowBatches||30}"> 批 · 出现 ≥ <input type="number" id="avoidTh" min="2" max="10" value="${+S.avoidThreshold||3}"> 次进清单</div>
    <div class="gb-row"><span class="gb-k">反复出现的元素</span>${items.length?items.map(x=>`<span class="gb-avoid-item">${esc(x.text)}<span class="gb-src">${x.source==='local'?'本地':'梳理'}${x.hits?' ×'+x.hits:''}</span><button data-act="avoid-del" data-model="${escAttrVal(model)}" data-text="${escAttrVal(x.text)}" title="删掉这一条">×</button></span>`).join(''):'<span class="gb-note">最近还没有反复出现、够得上清单的元素。</span>'}
      <button class="mini" data-act="avoid-ai">AI 梳理（手动发一次）</button>
      <button class="mini" data-act="avoid-clear" data-model="${escAttrVal(model)}">清空本模型</button>
    </div>
    ${pend?`<div class="gb-pending">${pend.demo?'本地占位梳理（演示模式 · 非模型产出）':'梳理版清单'}：${pend.items.map(x=>esc(x)).join('、')||'（空）'}<br><button class="mini" data-act="avoid-adopt">✓ 采用（未点前不生效）</button> <button class="mini" id="gbAiCancel">取消</button></div>`:''}
    <div class="gb-row"><span class="gb-k">本批倾向</span><span class="gb-bias">${ui.currentBias?esc(ui.currentBias):'未抽'}</span>
      <label class="switch"><input type="checkbox" id="biasOnChk" ${S.batchBiasOn?'checked':''}><span class="track"></span></label><span style="font-size:11px">${S.batchBiasOn?'每批挑 1 个':'已关 · 不再挑也不写进提示词'}</span>
      <button class="mini" data-act="reroll-bias">换一个</button>
    </div>
    <div class="gb-row"><span class="gb-k">画面篇幅</span>「${esc(COMPLEXITY[currentComplexity()].name)}」区间 <b style="font-size:11px">${r.min}–${r.max}</b>${r.calibrated?' <span style="font-size:10px;color:var(--accent2)">已按你的定案调过</span>':''}
      <label class="switch"><input type="checkbox" id="cxProfileChk" ${S.cxProfileOn?'checked':''}><span class="track"></span></label><span style="font-size:11px">按定案调整</span>
      <span class="gb-note">已定案 ${pf.count||0} 张（满 10 张才调整）</span>
      <button class="mini" data-act="cx-clear">清空这项统计</button>
    </div>
    <details class="gb-why"><summary>这些开关是怎么起作用的</summary><div class="gb-note">「少重复」和「本批倾向」只是给写卡模型的一点参考，不会拦卡也不删卡；撞车标记只提醒你，重抽得你自己点。整理清单只在你点按钮时才发一次请求，点了「采用」才生效。</div></details>`;
  const bind=(id,fn)=>{const n=document.getElementById(id);if(n&&n.addEventListener)n.addEventListener('change',fn)};
  bind('avoidOnChk',e=>{S.avoidOn=!!e.target.checked;save();renderGenBehavior();toast(S.avoidOn?'自动避让已开':'自动避让已关，注入已停止')});
  bind('biasOnChk',e=>{S.batchBiasOn=!!e.target.checked;if(!S.batchBiasOn)ui.currentBias=null;save();renderGenBehavior();toast(S.batchBiasOn?'本批偏向已开':'本批偏向已关，不再抽也不注入')});
  bind('cxProfileChk',e=>{S.cxProfileOn=!!e.target.checked;save();renderGenBehavior();toast(S.cxProfileOn?'按定案调整已开（满 10 张才生效）':'按定案调整已关，用默认篇幅')});
  [['avoidDays','avoidWindowDays',1,365],['avoidBatches','avoidWindowBatches',1,500],['avoidTh','avoidThreshold',2,10]].forEach(([id,k,lo,hi])=>{
    bind(id,e=>{const v=Math.max(lo,Math.min(hi,parseInt(e.target.value,10)||lo));S[k]=v;save();if(k==='avoidThreshold')toast('阈值已改为 '+v+'，下批按新口径统计')});
  });
  const cancel=document.getElementById('gbAiCancel');
  if(cancel&&cancel.addEventListener)cancel.addEventListener('click',()=>{ui.avoidAIPending=null;renderGenBehavior()});
}
// 面板不在 #cards / #workbenchView 内，单独挂同一委托，保证「换偏向/AI 梳理/采用/清空/折叠」点得动。
(function bindGenBehaviorActions(){
  const box=document.getElementById('genBehavior');
  if(box&&box.addEventListener)box.addEventListener('click',onCardAction);
})();
