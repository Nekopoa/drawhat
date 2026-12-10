// ======== v3.10：输入流水的治理界面 ========
function renderInputLog(){
  const box=document.getElementById('logList');if(!box)return;
  const list=(S.inputLog||[]).slice().reverse();
  const pending=(S.inputLog||[]).filter(x=>!x.reviewed).length;
  const info=document.getElementById('logInfo');
  if(info)info.textContent=`共 ${(S.inputLog||[]).length} 条，其中 ${pending} 条未梳理。`;
  box.innerHTML=list.length?list.map(x=>{
    const type=x.type||'输入原文',when=new Date(x.at||Date.now()).toLocaleString('zh-CN');
    return `<div class="pref-item"><div class="pref-head"><span class="pref-src">${esc(type)}</span><span class="pref-src">${esc(x.projectName||'—')} · ${when}</span>${x.reviewed?'<span class="pref-src">已梳理</span>':''}<button class="mini-del" data-act="log-del" data-id="${x.id}">✕</button></div>
      <div style="font-size:12px;white-space:pre-wrap">${esc(x.text)}</div></div>`;
  }).join(''):'<div class="note">还没有流水。抽卡、相对调、复盘意见会自动留痕。</div>';
}
const logClearBtn=document.getElementById('logClearBtn');
if(logClearBtn)logClearBtn.onclick=()=>{
  if(!(S.inputLog||[]).length){toast('流水是空的');return}
  if(!confirm('清空全部输入流水？（提案箱里已采纳的候选不受影响）'))return;
  S.inputLog=[];save();renderInputLog();toast('已清空流水');
};
const logListEl=document.getElementById('logList');
if(logListEl)logListEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-act="log-del"]');if(!b)return;
  S.inputLog=(S.inputLog||[]).filter(x=>x.id!==b.dataset.id);save();renderInputLog();toast('已删除一条');
});
// 梳理：手动点一次才发一次请求；只发未梳理条目；用语言段配置；结构化候选写入提案箱
const LOG_REVIEW_PROMPT=`你是偏好提炼助手。下面给用户的一批输入流水（原文/相对调/复盘意见）。请只输出严格 JSON 数组，不要解释。每项格式：
{"type":"pref|globalAvoid|modelAvoid|tired","text":"候选内容","quote":"触发它的原输入句（必须逐字引用流水中的一句）","target":"建议落点：pref=空；globalAvoid=空；modelAvoid=填模型名；tired=空","term":"pref 专用：long 或 batch","confidence":"high|mid"}
规则：
- pref：同类倾向在流水中出现≥2次才提，标 term（长期 long / 仅本批语境 batch）。
- globalAvoid：用户明确表达"不要/避免"的通用项。
- modelAvoid：明确带模型名的雷点，target 必须是该模型名（来自流水提到或该批所用模型）。
- tired：同一组合反复出现且伴随负面表达时才提。
- 每条 quote 必须是下面某条输入的逐字原文片段；没有出处就不要出这条候选。
只基于给出的流水，不要臆测、不要扩写。`;
async function doLogReview(){
  const pending=(S.inputLog||[]).filter(x=>!x.reviewed);
  if(!pending.length){toast('没有未梳理的流水');return}
  if(!(S.mode==='api'&&S.apiKey)){toast('梳理要发一次请求：请先在设置里配好语言段并切到 API 模式');return}
  const btn=document.getElementById('logReviewBtn');if(btn){btn.disabled=true;btn.textContent='梳理中…'}
  try{
    const lines=pending.map((x,i)=>`${i+1}. [${x.type}] ${x.text}`).join('\n');
    const {data}=await routeChat(model=>({
      model,messages:[{role:'system',content:plainSystemBody(LOG_REVIEW_PROMPT,model)},
        {role:'user',content:'输入流水：\n'+lines}],...extraChatParams(model)
    }));
    let arr;try{arr=JSON.parse(String(data.choices[0].message.content||'').replace(/```json|```/g,'').trim())}catch(e){arr=null}
    if(!Array.isArray(arr))throw new Error('模型没返回合法的候选 JSON');
    const TYPES={pref:1,globalAvoid:1,modelAvoid:1,tired:1};
    let added=0;
    arr.forEach(c=>{
      if(!c||!TYPES[c.type]||!c.text||!c.quote)return;
      // 出处必须是流水里逐字出现过的一句（防伪造出处）
      const hasQuote=(S.inputLog||[]).some(x=>x.text.includes(String(c.quote)));
      if(!hasQuote)return;
      S.proposalBox.push({id:uid(),type:c.type,text:String(c.text).slice(0,120),quote:String(c.quote).slice(0,200),
        target:c.type==='modelAvoid'?String(c.target||'未指定模型').slice(0,60):'',term:c.term==='batch'?'batch':'long',
        status:'pending',at:Date.now()});
      added++;
    });
    pending.forEach(x=>x.reviewed=true); // 打标：梳理过的不再重发
    save();renderInputLog();renderProposals();
    toast(`梳理完成：新增 ${added} 条候选（出处不明的不采纳）；去「提案箱」逐条决定`);
  }catch(e){toast('梳理失败：'+(e.message||e))}
  finally{if(btn){btn.disabled=false;btn.textContent='🧪 梳理一下'}}
}
const logReviewBtn=document.getElementById('logReviewBtn');
if(logReviewBtn)logReviewBtn.onclick=doLogReview;

// ======== v3.10：提案箱（未采纳不生效）=======
function renderProposals(){
  const box=document.getElementById('propList');if(!box)return;
  const CN={pref:'正向偏好',globalAvoid:'通用雷点',modelAvoid:'模型专属雷点',tired:'腻了组合'};
  const list=(S.proposalBox||[]).slice().reverse();
  box.innerHTML=list.length?list.map(x=>{
    const conflict=x.status==='pending'?proposalConflict(x):null;
    const conf=conflict?`<div class="note" style="color:var(--accent2)">⚠ 与现有条目冲突：${esc(conflict)}（采纳时选保留哪边）</div>`:'';
    const target=x.type==='modelAvoid'?`落点：${esc(x.target||'未指定模型')}档案弱项`:x.type==='pref'?`建议期限：${x.term==='batch'?'仅本批语境':'长期'}`:x.type==='tired'?'落点：腻了清单':'落点：全局雷点';
    const statusTag=x.status==='accepted'?'<span class="pref-src">已采纳</span>':x.status==='ignored'?'<span class="pref-src">已忽略</span>':'';
    return `<div class="pref-item" style="${x.status==='ignored'?'opacity:.55':''}">
      <div class="pref-head"><span class="pref-src">${CN[x.type]||x.type}</span>${statusTag}<span class="pref-src">${esc(target)}</span></div>
      <div style="font-size:13px">${esc(x.text)}</div>
      ${conf}
      <div class="note" style="margin-top:6px">出处（逐字）：「${esc(x.quote)}」</div>
      ${x.status==='pending'?`<div style="margin-top:8px">
        <button class="mini primary-act" data-act="prop-accept" data-id="${x.id}">采纳</button>
        <button class="mini" data-act="prop-edit" data-id="${x.id}">改字后采纳</button>
        <button class="mini" data-act="prop-ignore" data-id="${x.id}">忽略</button>
      </div><div id="propEdit-${x.id}" class="hidden" style="margin-top:6px"><input class="prop-edit-input" data-id="${x.id}" value="${escAttrVal(x.text)}" style="width:100%"><button class="mini" data-act="prop-edit-ok" data-id="${x.id}">确认采纳</button></div>`:''}
    </div>`;
  }).join(''):'<div class="note">提案箱是空的。去「输入流水」点「梳理一下」产出候选。</div>';
}
function acceptProposal(id,text,keepBoth){
  const x=(S.proposalBox||[]).find(y=>y.id===id);if(!x||x.status!=='pending')return;
  text=String(text||x.text).trim();if(!text)return;
  const p=P();
  if(x.type==='pref'){
    // 与现有偏好冲突时：替换 or 并存（用户裁决），绝不静默双留
    const conflict=proposalConflict(x);
    const newPref=()=>p.prefs.push({id:uid(),name:text,src:'提案采纳',on:true,strength:50,baseStrength:50,permanent:x.term!=='batch',createdAt:Date.now(),lastHitAt:Date.now(),faded:false,expired:false,proposed:false,term:x.term});
    if(conflict&&!keepBoth){
      const old=p.prefs.find(pr=>pr.name===conflict);
      // v3.10.1：冲突文本对不上偏好区条目时不静默丢失——按"替换"语义写入新条目（等价于改名），再标 accepted
      if(old){old.name=text;old.src='提案采纳';save();renderGovernance()}
      else newPref();
    }else{
      newPref();
    }
  }else if(x.type==='globalAvoid'){
    S.globalAvoid=S.globalAvoid||[];if(!S.globalAvoid.includes(text))S.globalAvoid.push(text);
  }else if(x.type==='modelAvoid'){
    // 落点：对应模型档案的弱项（与失败记录蒸馏同管线，结构化 weakness）
    const name=x.target||'未指定模型';
    let pf=(S.modelProfiles||[]).find(m=>m.model===name||(m.match||[]).some(k=>name.toLowerCase().includes(String(k).toLowerCase())));
    if(!pf){pf={id:uid(),model:name,vendor:'',match:[name.toLowerCase()],family:'llm',weaknesses:[],profileVer:1,researchedBy:'提案采纳'};S.modelProfiles.push(pf);expandInherits(S.modelProfiles)}
    pf.weaknesses=pf.weaknesses||[];
    pf.weaknesses.push({claim:text,source:'提案采纳',confidence:'mid'});
  }else if(x.type==='tired'){
    addTired(text,'temp','global');
  }
  x.status='accepted';x.text=text;save();renderProposals();renderGovernance();
  toast('已采纳，按建议落点写入；未采纳的候选不产生任何效果');
}
document.getElementById('propList').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const id=b.dataset.id,act=b.dataset.act;
  if(act==='prop-accept'){
    const conflict=proposalConflict((S.proposalBox||[]).find(y=>y.id===id)||{});
    if(conflict){
      if(confirm(`这条与现有偏好「${conflict}」冲突。\n确定 = 替换旧条目；取消 = 两条并存。`))acceptProposal(id,null,false);
      else acceptProposal(id,null,true);
    }else acceptProposal(id,null,false);
  }
  else if(act==='prop-ignore'){const x=(S.proposalBox||[]).find(y=>y.id===id);if(x){x.status='ignored';save();renderProposals();toast('已忽略')}}
  else if(act==='prop-edit'){const box=document.getElementById('propEdit-'+id);if(box)box.classList.remove('hidden')}
  else if(act==='prop-edit-ok'){const inp=document.querySelector(`.prop-edit-input[data-id="${id}"]`);acceptProposal(id,inp?inp.value:null,false)}
});
const propClearBtn=document.getElementById('propClearIgnored');
if(propClearBtn)propClearBtn.onclick=()=>{
  const n=(S.proposalBox||[]).filter(x=>x.status==='ignored').length;
  if(!n){toast('没有已忽略的候选');return}
  S.proposalBox=(S.proposalBox||[]).filter(x=>x.status!=='ignored');save();renderProposals();toast(`已清空 ${n} 条忽略`);
};

// ======== v3.10：标签区（全库批量改名/合并）=======
function renderTagPool(){
  const box=document.getElementById('tagList');if(!box)return;
  const tags=allTags();
  box.innerHTML=tags.length?tags.map(t=>{
    const srcs=Object.keys(t.srcs||{}).map(s=>TAG_SOURCE_CN[s]||s).join('/');
    return `<div class="pref-item"><div class="pref-head"><span class="pt">${esc(t.name)}</span><span class="pref-src">${t.count} 张卡 · ${esc(srcs)}</span><button class="mini-del" data-act="tag-del" data-name="${escAttrVal(t.name)}">✕</button></div>
      <div class="row" style="flex-wrap:wrap;gap:6px"><input class="tag-rename" data-name="${escAttrVal(t.name)}" placeholder="新名字" style="width:140px"><button class="mini" data-act="tag-rename" data-name="${escAttrVal(t.name)}">改名（全库）</button></div></div>`;
  }).join('')+`<div class="pref-item"><b style="font-size:13px">合并两个 tag</b><div class="note">选保留名，被合并方的全部替换成保留名。</div>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px"><input id="tagMergeFrom" placeholder="被合并的名字"><input id="tagMergeTo" placeholder="保留的名字"><button class="mini" id="tagMergeBtn">合并</button></div></div>`
    :'<div class="note">还没有标签。出卡时会自动派生（画面构成/模型/比例/画面词）。</div>';
  const mb=document.getElementById('tagMergeBtn');
  if(mb)mb.onclick=()=>{
    const from=document.getElementById('tagMergeFrom').value.trim(),to=document.getElementById('tagMergeTo').value.trim();
    if(!from||!to||from===to){toast('填两个不同的 tag 名');return}
    let n=0;(S.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>(c.tags||[]).forEach(t=>{if(t.name===from){t.name=to;t.src='manual';n++}})));
    save();renderTagPool();renderAll();toast(`已合并 ${n} 处：${from} → ${to}`);
  };
}
document.getElementById('tagList').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const name=b.dataset.name,act=b.dataset.act;
  if(act==='tag-del'){
    if(!confirm(`从全库所有卡删除 tag「${name}」？`))return;
    (S.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>c.tags=(c.tags||[]).filter(t=>t.name!==name)));
    save();renderTagPool();renderAll();toast('已删除');
  }else if(act==='tag-rename'){
    const inp=document.querySelector(`.tag-rename[data-name="${CSS.escape?CSS.escape(name):name}"]`);
    const nn=inp&&inp.value.trim();if(!nn){toast('先填新名字');return}
    let n=0;(S.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>(c.tags||[]).forEach(t=>{if(t.name===name){t.name=nn;t.src='manual';n++}})));
    save();renderTagPool();renderAll();toast(`已把 ${n} 处「${name}」改名为「${nn}」`);
  }
});

// ======== v3.10：语义检索（第一层本地 / 第二层手动请求）+ 智能合集 ========
let searchHits=[];
function renderSearch(){
  const box=document.getElementById('searchResult');if(!box)return;
  if(!searchHits.length){box.innerHTML='<div class="note">输入查询，点「本地筛选」或「AI 语义找」。第二层只查当前项目。</div>';renderCollections();return}
  box.innerHTML=searchHits.map(h=>{
    const c=P().cards.find(x=>x.id===h.id);if(!c)return '';
    const tagExisting=(c.tags||[]).some(t=>t.name===h.tag);
    return `<div class="pref-item"><div class="pref-head"><span class="pt">${esc(c.title)}</span><span class="pref-src">${h.layer==='local'?'本地命中':'AI 命中'}</span></div>
      <div class="note">命中理由：${esc(h.reason)}</div>
      <button class="mini" data-act="search-locate" data-id="${h.id}">定位到这张（展开所在批）</button>
      ${h.tag&&!tagExisting?`<button class="mini" data-act="search-save-tag" data-id="${h.id}" data-tag="${escAttrVal(h.tag)}">＋ 存为 tag（检索回写）</button>`:''}
      ${tagExisting?'<span class="pref-src">已存为 tag</span>':''}</div>`;
  }).join('');
  renderCollections();
}
const searchQEl=document.getElementById('searchQ');
const searchLocalBtn=document.getElementById('searchLocalBtn');
if(searchLocalBtn)searchLocalBtn.onclick=()=>{
  const q=(searchQEl.value||'').trim();if(!q){toast('先输入查询');return}
  searchHits=localTagSearch(q).map(c=>({id:c.id,reason:'tag 命中「'+q+'」',tag:'',layer:'local'}));
  renderSearch();toast(`本地命中 ${searchHits.length} 张（零请求）`);
};
const searchAIBtn=document.getElementById('searchAIBtn');
if(searchAIBtn)searchAIBtn.onclick=async()=>{
  const q=(searchQEl.value||'').trim();if(!q){toast('先输入查询');return}
  if(!(S.mode==='api'&&S.apiKey)){toast('AI 语义找要发一次请求：请先配好语言段并切到 API 模式');return}
  searchAIBtn.disabled=true;searchAIBtn.textContent='找图中…';
  try{
    const p=P(),cards=(p.cards||[]).filter(c=>c.state!=='discarded');
    const payload=cards.map(c=>({id:c.id,title:c.title,image:(c.layers&&c.layers.image)||'',original:c.promptText||c.prose||'',
      slots:c.machine||{},tags:(c.tags||[]).map(t=>t.name)}));
    const {data}=await routeChat(model=>({
      model,messages:[{role:'system',content:plainSystemBody('你是语义检索助手。给定查询和一组卡，输出严格 JSON 数组：每项 {"id":"卡id","tag":"命中所依据的稳定描述（如 紫色服装）","reason":"一句话命中理由"}。只返回真正相关的卡，最多 8 张，不要解释。',model)},
        {role:'user',content:'查询：'+q+'\n卡：'+JSON.stringify(payload)}],...extraChatParams(model)
    }));
    let arr;try{arr=JSON.parse(String(data.choices[0].message.content||'').replace(/```json|```/g,'').trim())}catch(e){arr=null}
    if(!Array.isArray(arr))throw new Error('模型没返回合法 JSON');
    const ids=new Set(cards.map(c=>c.id));
    searchHits=arr.filter(x=>x&&ids.has(x.id)).map(x=>({id:x.id,tag:String(x.tag||'').slice(0,24),reason:String(x.reason||'语义相关').slice(0,120),layer:'ai'}));
    renderSearch();toast(`AI 语义命中 ${searchHits.length} 张（本次项目范围内）`);
  }catch(e){toast('语义检索失败：'+(e.message||e))}
  finally{searchAIBtn.disabled=false;searchAIBtn.textContent='🤖 AI 语义找'}
};
document.getElementById('searchResult').addEventListener('click',e=>{
  const loc=e.target.closest('[data-act="search-locate"]');
  if(loc){if(typeof revealCardBatch==='function'){revealCardBatch(loc.dataset.id);toast('已定位到这张卡所在的批并展开')}return}
  const b=e.target.closest('[data-act="search-save-tag"]');if(!b)return;
  const c=P().cards.find(x=>x.id===b.dataset.id),tag=b.dataset.tag;if(!c||!tag)return;
  c.tags=c.tags||[];if(!c.tags.some(t=>t.name===tag))c.tags.push({name:tag,src:'search'});
  save();renderSearch();renderAll();toast('已存为 tag（标注来源：检索回写），可去「标签」区删除');
});
function renderCollections(){
  const box=document.getElementById('collectionList');if(!box)return;
  const list=(S.collections||[]).slice().reverse();
  box.innerHTML=list.length?list.map(x=>`<div class="pref-item"><div class="pref-head"><span class="pt">${esc(x.name)}</span><span class="pref-src">${x.layer==='ai'?'含AI层':'本地层'}</span><button class="mini-del" data-act="col-del" data-id="${x.id}">✕</button></div>
    <div class="note">查询：「${esc(x.q)}」</div><div style="margin-top:6px"><button class="mini" data-act="col-open" data-id="${x.id}">打开（重跑）</button><button class="mini" data-act="col-rename" data-id="${x.id}">改名</button></div></div>`).join(''):'<div class="note">还没有智能合集。</div>';
}
const searchSaveBtn=document.getElementById('searchSaveBtn');
if(searchSaveBtn)searchSaveBtn.onclick=()=>{
  const q=(searchQEl.value||'').trim();if(!q){toast('先输入查询');return}
  const name=prompt('给这个智能合集起个名',q.slice(0,16));if(!name)return;
  S.collections=S.collections||[];
  S.collections.push({id:uid(),name:name.slice(0,40),q,layer:searchHits.some(h=>h.layer==='ai')?'ai':'local',at:Date.now()});
  save();renderCollections();toast('已存为智能合集');
};
document.getElementById('collectionList').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const id=b.dataset.id,x=(S.collections||[]).find(y=>y.id===id);if(!x)return;
  if(b.dataset.act==='col-del'){S.collections=S.collections.filter(y=>y.id!==id);save();renderCollections();toast('已删除合集')}
  else if(b.dataset.act==='col-open'){searchQEl.value=x.q;searchHits=localTagSearch(x.q).map(c=>({id:c.id,reason:'tag 命中「'+x.q+'」',tag:'',layer:'local'}));renderSearch();toast('合集已按存下查询重跑：第一层已出，第二层点「AI 语义找」')}
  else if(b.dataset.act==='col-rename'){const nn=prompt('新名字',x.name);if(nn){x.name=nn.slice(0,40);save();renderCollections()}}
});

// v3.8：清空回收站——全产品唯一保留一次确认的废弃操作
const binClearBtn=document.getElementById('binClearBtn');
if(binClearBtn)binClearBtn.onclick=()=>{
  const disc=P().cards.filter(c=>c.state==='discarded');
  if(!disc.length){toast('回收站是空的');return}
  if(!confirm(`彻底清空回收站里 ${disc.length} 张废弃卡？不可恢复。`))return;
  const ids=new Set(disc.map(c=>c.id)),p=P();
  const imgIds=p.images.filter(i=>ids.has(i.cardId)).map(i=>i.id);
  p.cards=p.cards.filter(c=>!ids.has(c.id));
  p.images=p.images.filter(i=>!ids.has(i.cardId));
  S.favorites=(S.favorites||[]).filter(f=>!ids.has(f.cardId));
  imgIds.forEach(i=>{try{if(imgStoreReady)idbDel(i)}catch(e){}});
  save();renderAll();renderBin();toast('回收站已清空');
};
document.getElementById('anchorToggle').onclick=()=>{ui.anchorOn=!ui.anchorOn;document.getElementById('anchorBox').classList.toggle('hidden',!ui.anchorOn);document.getElementById('anchorToggle').classList.toggle('active',ui.anchorOn);if(ui.anchorOn)renderAnchors()};
document.getElementById('anchorClear').onclick=()=>{document.getElementById('anchorInput').value='';ui.anchorOn=false;document.getElementById('anchorBox').classList.add('hidden');document.getElementById('anchorToggle').classList.remove('active')};
