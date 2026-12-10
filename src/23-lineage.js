// ===== v3.8：历程导图（思维导图式横向树；节点=版本/状态，连线注明改了什么）=====
// v3.8.1：连线标注按「产生该节点的实际动作」取——版本记录/节点来源优先，relLabel 只给相对调产生的节点用。
// 改图子卡会整体继承父卡 meta（含 relLabel），所以不能再用 relLabel 猜动作，否则改图轮次被误标成相对调。
function lineageActionOf(card){
  const vs=Array.isArray(card.versions)?card.versions:[];
  const v0=vs[0];
  // 1) 相对调/改图子卡的 versions[0] 都写了产生它的动作，优先采信
  if(v0&&v0.source&&!/^(原始出卡|早期卡)/.test(v0.source))return {source:v0.source,note:v0.note||''};
  // 2) 老数据无版本记录时看本卡自带 meta：relTune 才算相对调（继承来的 relLabel 不算）
  const m=card.meta||{};
  if(m.relTune&&m.relLabel)return {source:'相对调：'+m.relLabel,note:m.relLabel};
  if(m.editMethod)return {source:'改图 · '+METHOD_LABEL[m.editMethod],note:''};
  return {source:'原始出卡',note:''};
}
function lineageNodes(c){
  const p=P(),byId={};p.cards.forEach(x=>byId[x.id]=x);
  // 血缘链：根 → ... → 当前卡
  const chain=[];let cur=c,guard=0;
  while(cur&&guard++<100){chain.unshift(cur);cur=cur.parentId?byId[cur.parentId]:null}
  const nodes=[];
  chain.forEach((card,ci)=>{
    const im=(p.images||[]).find(i=>i.cardId===card.id&&/^data:image\//.test(i.src));
    const act=lineageActionOf(card);
    const why=ci===0?'原始出卡':act.source;
    // 改图轮次写全「改图第 N 轮 · 方式：只改了什么」；相对调/重写沿用其自身说明
    const linkNote=ci===0?'':(/^改图第/.test(act.source)&&act.note?act.source+'：'+act.note:(act.note||act.source));
    nodes.push({kind:'card',id:card.id,title:card.title,src:im?im.src:null,text:card.promptText||card.prose||'',
      source:why,at:card.createdAt,note:act.note,linkNote});
    // 该卡的原文版本变更（去掉第一条"原始/当前"），作为子节点
    if(Array.isArray(card.versions))card.versions.forEach((v,vi)=>{
      if(vi===0)return;
      nodes.push({kind:'version',id:card.id,vi,title:card.title+' · 原文 v'+(vi+1),src:null,text:v.text,
        source:v.source,at:v.at,note:v.note||'',linkNote:v.note||v.source});
    });
    // 复盘标记：有图且已复盘的卡，附一个复盘节点
    if(card.state==='reviewed'||card.state==='final'){
      nodes.push({kind:'review',id:card.id,title:'复盘 / 定案',src:null,text:'',source:'复盘记录',at:card.createdAt,
        note:card.state==='final'?'已定案':'已完成一轮复盘',linkNote:'复盘一圈'});
    }
  });
  return nodes;
}
function lineageHTML(c){
  const nodes=lineageNodes(c);
  if(!nodes.length)return '<div class="empty">这张卡还没有来历记录。</div>';
  const escAttr=s=>String(s||'').replace(/"/g,'&quot;');
  const cells=[];
  nodes.forEach((n,i)=>{
    if(i>0){
      const ln=n.linkNote||'改了什么';
      cells.push(`<div class="ln-link" data-lnlink="${i}" title="点看这次改动"><div class="ln-line"></div><div class="ln-note">${esc(ln)}</div></div>`);
    }
    const thumb=n.src?`<img class="ln-thumb" src="${n.src}" alt="">`:`<div class="ln-thumb" style="display:grid;place-items:center;padding:4px;text-align:center;font-size:9.5px;color:var(--faint)">${esc((n.text||n.title||'卡面').slice(0,30))}</div>`;
    cells.push(`<div class="ln-node" data-lnnode="${i}">
      <div class="ln-label">${esc(n.title)}</div>
      ${thumb}
      <label class="ln-toggle"><input type="checkbox" data-lntext="${i}"> 显示提示词</label>
      <div class="ln-txt hidden" data-lnshow="${i}">${esc(n.text||'（无原文文本）')}</div>
    </div>`);
  });
  return `<div class="lineage-wrap"><div class="lineage-row">${cells.join('')}</div></div>
    <div class="ln-detail" id="lnDetail">点节点或连线，看它是从哪来、什么时候、改了什么。</div>
    <div style="margin-top:10px"><button class="mini" id="lnBackBtn">↶ 回到上一版</button>
      <span class="note" style="margin-left:8px">回退只改原文一步，带一次撤销；这是保险，不做版本货架挑选。</span></div>`;
}
// 导图交互：开关显隐、点节点/连线出详情、回到上一版
function bindLineage(){
  const body=document.getElementById('wbBody');if(!body)return;
  body.querySelectorAll('[data-lntext]').forEach(cb=>cb.onchange=()=>{
    const i=cb.dataset.lntext,show=body.querySelector(`[data-lnshow="${i}"]`);if(show)show.classList.toggle('hidden',!cb.checked);
  });
  const nodes=lineageNodes(P().cards.find(x=>x.id===ui.wbActive)||{});
  const detail=(i,isLink)=>{
    const d=document.getElementById('lnDetail');if(!d)return;
    // 连线 i 指向节点 i（连线插在节点 i 之前），节点序号 = i
    const n=nodes[isLink?i:i];
    if(!n){d.textContent='没有这条记录。';return}
    const t=new Date(n.at||Date.now()).toLocaleString('zh-CN');
    d.innerHTML=`<b>${esc(n.title)}</b><br>来源：${esc(n.source)} · 时间：${esc(t)}<br>
      改动：${esc(n.note||n.linkNote||'（无改动说明）')}<br>
      ${n.text?'提示词：'+esc(n.text.slice(0,300)):''}`;
  };
  body.querySelectorAll('[data-lnnode]').forEach(el=>el.onclick=e=>{if(e.target.closest('[data-lntext]'))return;detail(+el.dataset.lnnode,false)});
  body.querySelectorAll('[data-lnlink]').forEach(el=>el.onclick=()=>detail(+el.dataset.lnlink,true));
  const back=document.getElementById('lnBackBtn');
  if(back)back.onclick=()=>{
    const c=P().cards.find(x=>x.id===ui.wbActive);if(!c)return;
    const vs=Array.isArray(c.versions)?c.versions:[];
    if(vs.length<2){toast('这张卡没有更早的文字版本（老卡只有当前节点）');return}
    const prev=vs[vs.length-2];
    ui.undoOriginal={id:c.id,text:c.promptText,target:c.promptTarget,at:Date.now()};
    recordVersion(c,'回到上一版','沿导图回退一步');
    c.promptText=prev.text;c.promptTarget=prev.target;save();renderWorkbench();
    toast('已回到上一版原文（可撤销一次）',{label:'撤销',fn:()=>{const cc=P().cards.find(x=>x.id===ui.wbActive);if(cc&&ui.undoOriginal.id===cc.id){cc.promptText=ui.undoOriginal.text;cc.promptTarget=ui.undoOriginal.target;ui.undoOriginal=null;save();renderWorkbench();toast('已撤销回退')}}});
  };
}

// 改图轮次（只改 X + 保留清单，沿用现有数据；改图操作在复盘区完成）
function editRoundsHTML(c){
  const p=P();const kids=p.cards.filter(x=>x.parentId===c.id&&(x.meta&&x.meta.revised));
  if(!kids.length)return '<div class="note">还没有改图轮次。在下面复盘区采纳点评、选个改图方式就会产生一轮。</div>';
  return `<div class="rb-title" style="margin-top:14px">改图轮次 <span style="font-weight:400;color:var(--faint)">· 每轮「只改 X + 保留清单」</span></div>`+
    kids.map(k=>{const im=(p.images||[]).find(i=>i.cardId===k.id);return `<div class="queue-row"><span>${esc(k.title)}</span>${im?'<img src="'+im.src+'" style="width:34px;height:34px;object-fit:cover;border-radius:6px">':''}<span class="q-st q-wait">${esc((k.meta&&k.meta.editMethod)||'改图')}</span></div>`}).join('');
}

// v3.17 Y7：批次折叠状态持久化（独立 localStorage，刷新不丢，不进备份）
const BATCH_FOLD_KEY='drawhat_batchfold', BATCH_PER_PAGE=5;
function batchFoldLoad(){try{return JSON.parse(localStorage.getItem(BATCH_FOLD_KEY)||'{}')||{}}catch(e){return {}}}
function batchFoldSave(m){try{localStorage.setItem(BATCH_FOLD_KEY,JSON.stringify(m||{}))}catch(e){}}
function batchFoldReset(){try{localStorage.removeItem(BATCH_FOLD_KEY)}catch(e){}} // 新批生成后：旧批回默认（折叠）
function buildBatchGroups(p){
  const active=p.cards.filter(c=>c.state!=='discarded').slice();
  const log=(p.batchLog||[]).slice().reverse(),groups=[],seen=new Set();
  log.forEach(b=>{
    const cards=active.filter(c=>c.batchId===b.batchId);
    if(cards.length){groups.push({key:b.batchId,batch:b,cards:cards.slice().reverse(),idx:groups.length});seen.add(b.batchId)}
  });
  const loose=active.filter(c=>!c.batchId||!seen.has(c.batchId));
  if(loose.length)groups.push({key:'__older__',batch:null,cards:loose.slice().reverse(),idx:groups.length});
  return groups;
}
function renderCards(){
  const p=P();
  const active=p.cards.filter(c=>c.state!=='discarded').slice();
  const el=document.getElementById('cards');
  if(!active.length){el.innerHTML='<div class="empty">还没有概念卡。在上方丢进半句话，点「给我一批」。</div>';return}
  const groups=buildBatchGroups(p),fold=batchFoldLoad();
  const pages=Math.max(1,Math.ceil(groups.length/BATCH_PER_PAGE));
  if(!(ui.cardPage>=0&&ui.cardPage<pages))ui.cardPage=pages-1; // 默认停在最新一页
  const shown=groups.slice(ui.cardPage*BATCH_PER_PAGE,(ui.cardPage+1)*BATCH_PER_PAGE);
  // 分页控件：上一页/下一页 + 按批跳转；定位到某批时展开该批
  const pager=`<div class="batch-pager" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
    <button class="mini" data-act="card-page" data-dir="-1" ${ui.cardPage<=0?'disabled':''}>← 上一页</button>
    <span style="font-size:11px">第 ${ui.cardPage+1}/${pages} 页 · 共 ${groups.length} 批</span>
    <button class="mini" data-act="card-page" data-dir="1" ${ui.cardPage>=pages-1?'disabled':''}>下一页 →</button>
    <select id="cardBatchJump" aria-label="按批跳转" style="font-size:11px">${groups.map((g,i)=>`<option value="${i}" ${Math.floor(i/BATCH_PER_PAGE)===ui.cardPage?'selected':''}>${g.batch?new Date(g.batch.at).toLocaleDateString('zh-CN'):'更早的卡'} · ${g.cards.length} 张</option>`).join('')}</select>
  </div>`;
  const body=shown.map(g=>{
    const isLatest=(g.idx===0);
    const open=fold[g.key]===true?false:fold[g.key]===false?true:isLatest; // 显式状态优先，否则最新展开其余折叠
    let title,meta='';
    if(g.batch){
      const t=new Date(g.batch.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
      title='第 '+(groups.length-g.idx)+' 批 · '+t;
      const used=g.cards.filter(c=>c.state!=='concept').length;
      const focus=g.cards.some(c=>p.focusId===c.id)?' · 主攻':'';
      const fin=g.cards.filter(c=>c.state==='final').length;
      meta=`${g.cards.length} 张${used?' · 已动 '+used+' 张':''}${focus}${fin?' · 已定案 '+fin:''}`;
      let mn=null;if(g.batch.models&&g.batch.models.lang)mn=g.batch.models.lang.model;
      if(mn)meta+=' · '+esc(mn);
    }else{title='更早的卡';meta=`${g.cards.length} 张`}
    const snap=g.batch?snapshotOfBatch(g.batch.batchId):null;
    const seedHead=snap&&snap.seed?String(snap.seed).slice(0,24):'';
    const headNote=seedHead?'<span class="b-seed">「'+esc(seedHead)+(String(snap.seed).length>24?'…':'')+'」</span>':'';
    const cardsHTML=g.cards.map(c=>`<div class="concept-card ${c.slot==='surprise'?'surprise':''} ${ui.selected===c.id?'sel':''} ${p.focusId===c.id?'focused':''} ${p.secondId===c.id?'second-focused':''}" data-card="${c.id}" style="${ui.selected===c.id?'border-color:var(--accent)':''}">${cardInnerHTML(c)}</div>`).join('');
    return `<div class="batch-group ${open?'open':''}" data-batch="${esc(g.key)}">
      <div class="batch-bar" data-act="batch-toggle" data-key="${esc(g.key)}">
        <span class="b-chevron">${open?'▾':'▶'}</span><span class="b-title">${esc(title)}</span>
        ${headNote}<span class="b-meta">${meta}</span><span class="b-spacer"></span>
        ${imgConfigured()?`<button class="mini" data-act="batch-gen" data-key="${esc(g.key)}" title="把本批已取用未出图的卡排队出图">批量出图</button>`:''}
      </div>
      <div class="batch-cards ${open?'':'hidden'}">${cardsHTML}</div>
    </div>`;
  }).join('');
  el.innerHTML=pager+body;
  const jump=document.getElementById('cardBatchJump');
  if(jump&&jump.addEventListener)jump.addEventListener('change',e=>revealBatchByIndex(+e.target.value));
  // v3.16 P2点名③：卡面「磨」直达入口
  try{if(typeof window!=='undefined'&&typeof window._v316InjectGrind==='function')window._v316InjectGrind()}catch(e){}
}
// 定位并展开某批（分页 + 折叠状态联动），供按批跳转与检索命中调用
function revealBatchByIndex(idx){
  const p=P(),groups=buildBatchGroups(p);if(!(idx>=0&&idx<groups.length))return;
  ui.cardPage=Math.floor(idx/BATCH_PER_PAGE);
  const fold=batchFoldLoad();fold[groups[idx].key]=false;batchFoldSave(fold);
  renderCards();
  try{
    const all=document.querySelectorAll('[data-batch]');
    let el=null;for(const n of all){if(n&&n.getAttribute&&n.getAttribute('data-batch')===groups[idx].key){el=n;break}}
    if(el&&el.scrollIntoView)el.scrollIntoView({block:'center'});
  }catch(e){}
}
function revealCardBatch(cardId){
  const p=P(),c=p.cards.find(x=>x.id===cardId);if(!c)return;
  const groups=buildBatchGroups(p),idx=groups.findIndex(g=>g.cards.some(x=>x.id===cardId));
  if(idx>=0)revealBatchByIndex(idx);
}
// v3.8：从卡片动作直接对指定卡复盘（工作台复盘区入口）
function startReviewFor(id){
  const p=P(),c=p.cards.find(x=>x.id===id);if(!c)return;
  const imgs=p.images.filter(x=>x.cardId===c.id);if(!imgs.length){toast('这张卡还没有配上的图片');return}
  if(ui.reviewOf!==id){ui.adopted=[];ui.revisedProse=null;ui.compare=null}
  ui.reviewOf=id;
  const rc=rvCfg();
  // v3.8.1：先发手动复盘并置在途标记，后面的 enterWorkbench/renderWorkbench 不再重复补发
  ui.reviewData=null;ui.reviewError=null;
  if(S.mode==='api'&&rc.key)apiReview(c,rc,true);
  else ui.reviewData=demoReview(c);
  if(ui.view!=='wb')enterWorkbench(id);else renderWorkbench();
}
// v3.8：卡片动作统一处理（流与工作台共用）；刷新按当前视图分派
function refreshCurrentView(){if(ui.view==='wb')renderWorkbench();else renderCards()}
function onCardAction(e){
  const t=e.target.closest('[data-act]');if(!t)return;
  const{act,id,dim}=t.dataset;
  if(act==='viewparent'){e.preventDefault();const par=document.querySelector(`[data-card="${id}"]`);if(par){par.scrollIntoView({behavior:'smooth',block:'center'});par.classList.add('flash');setTimeout(()=>par.classList.remove('flash'),1800)}return}
  else if(act==='batch-toggle'){
    const key=t.dataset.key,grp=buildBatchGroups(P()).find(g=>g.key===key);
    const isLatest=grp&&grp.idx===0,fold=batchFoldLoad();
    // cur = 当前展开态（true=展开）；fold 存值约定 false=展开、true=折叠。
    // v3.17.1 热修：目标存值应等于当前展开态 cur，点一下才翻转。旧写法 !cur 写成了当前态的同义值，等于没点。
    const cur=fold[key]===true?false:fold[key]===false?true:isLatest;
    fold[key]=cur;batchFoldSave(fold);ui.openBatches[key]=!cur;renderCards();return;
  }
  else if(act==='card-page'){ui.cardPage=Math.max(0,(ui.cardPage||0)+(+t.dataset.dir));renderCards();return}
  else if(act==='batch-gen'){e.stopPropagation();startBatchGen(t.dataset.key);return}
  else if(act==='enter-wb'){enterWorkbench(id);return}
  else if(act==='attach'){attachToCard(id);return}
  else if(act==='discard-x'){discard(id);return}
  else if(act==='lock')toggleLock(id,dim);
  else if(act==='more'){const el=t.closest('.concept-card');el.classList.toggle('more-open')}
  else if(act==='copy')copyPrompt(id);
  else if(act==='copy-more'){openCopyPanel(id)}
  else if(act==='undo-original'){
    const u=ui.undoOriginal;if(u&&u.id===id){const c=P().cards.find(x=>x.id===id);if(c){recordVersion(c,'撤销重写','回到上一版原文');c.promptText=u.text;c.promptTarget=u.target;save();renderAll();toast('已恢复替换前的原文')}ui.undoOriginal=null}
  }
  else if(act==='gen')genImage(id);
  else if(act==='reroll')reroll(id);
  else if(act==='rtune')relativeTune(id,t.dataset.key);
  else if(act==='preview')previewMachine(id);
  else if(act==='check'){
    ui.checkOpen[id]=!ui.checkOpen[id];
    if(ui.checkOpen[id]){const c=P().cards.find(x=>x.id===id);ui.checkHits[id]=checkCard(c);
      // v3.0：高等级命中尝试模型改写（API 模式）；演示模式会诚实标注不可用
      enrichCheckLLM(id);
    }
    refreshCurrentView();
  }
  else if(act==='check-adopt'){adoptCheckFix(id,+t.dataset.idx);ui.checkHits[id]=checkCard(P().cards.find(x=>x.id===id));renderCards()}
  else if(act==='check-ignore'){ui.checkHits[id]=(ui.checkHits[id]||[]).filter((_,i)=>i!==+t.dataset.idx);refreshCurrentView();toast('已忽略这条建议')}
  else if(act==='focus'){const p=P();if(p.focusId===id){p.focusId=null;ui.selected=null;
      if(p.secondId===id)toast('已取消主攻。副攻仍是副攻，不会自动升主攻——想换主攻请自己点星标');
      else toast('已取消主攻，批次可无主攻')}
    else{p.focusId=id;ui.selected=id;toast('已圈为主攻：出图、改图、复盘默认对着这张，随时可换或取消')}
    save();renderAll();return}
  else if(act==='second'){const p=P();
    if(p.secondId===id){p.secondId=null;toast('已取消副攻')}
    else{if(p.focusId===id){toast('这张已是主攻，副攻要换一张不同的卡');return}
      p.secondId=id;toast('已设为副攻：这张的出图/改图/复盘默认对着自己；与主攻同批时可开「成系列」')}
    save();renderAll();return}
  else if(act==='fav'){toggleFavorite(id);refreshCurrentView();return}
  else if(act==='insp-card-save'){
    const box=t.closest('.concept-card');
    const txt=box.querySelector(`.insp-card-text[data-id="${id}"]`).value;
    const cat=box.querySelector(`.insp-card-cat[data-id="${id}"]`).value;
    if(addInspiration(txt,cat)){toast('已存进灵感库·可在设置页改删');refreshCurrentView()}
    return;
  }
  else if(act==='tired-card-add'){
    const box=t.closest('.concept-card');
    const txt=box.querySelector(`.tired-card-text[data-id="${id}"]`).value;
    const term=box.querySelector(`.tired-card-term[data-id="${id}"]`).value;
    const scope=box.querySelector(`.tired-card-scope[data-id="${id}"]`).value;
    if(addTired(txt,term,scope)){toast('已记入腻了清单·可在设置页改删');refreshCurrentView()}
    return;
  }
  else if(act==='select'){ui.selected=id;refreshCurrentView();toast('已设为当前这张，可去出图或复盘')}
  else if(act==='discard')discard(id);
  else if(act==='final'){const c=P().cards.find(x=>x.id===id);if(c){c.state='final';const cxAdd=recordCxProfile(c);save();renderAll();toast('就它了，这张已定案：它仍留在卡流里带「✓ 已定案」标记；要打包带走，从工作台⑤收尾或页眉「我的偏好 → 导出作品」导出作品包'+(cxAdd?'（已计入按定案调整的数据）':''))}}
  else if(act==='sim-detail'){showSimilarDetail(id);return}
  else if(act==='sim-reroll'){rerollSimilar(id);return}
  else if(act==='reroll-bias'){rerollBatchBias();return}
  else if(act==='avoid-ai'){startAvoidAI();return}
  else if(act==='avoid-adopt'){adoptAvoidAI();return}
  else if(act==='habit-adopt'){const h=(ui.avoidAIPending&&ui.avoidAIPending.habits||[])[+t.dataset.i];if(h){applyHabitProposal(ui.avoidAIPending.model,h);ui.avoidAIPending.habits[+t.dataset.i]._done=true;save();renderGenBehavior();toast('这条习惯已记下')}return}
  else if(act==='habit-ignore'){const h=(ui.avoidAIPending&&ui.avoidAIPending.habits||[])[+t.dataset.i];if(h){h._done=true;renderGenBehavior();toast('这条提议已忽略，什么都不改')}return}
  else if(act==='habit-manage'){openHabitManager(currentWriteModel());return}
  else if(act==='habit-toggle'){setHabitItemOn(t.dataset.model,t.dataset.id,t.dataset.on!=='1');return}
  else if(act==='habit-del'){delHabitItem(t.dataset.model,t.dataset.id);return}
  else if(act==='habit-rename'){const v=window.prompt('改这条习惯的说法：',t.dataset.text||'');if(v)renameHabitItem(t.dataset.model,t.dataset.id,v);return}
  else if(act==='gb-cx'){setComplexityFromPanel(+t.dataset.cx);return}
  else if(act==='gb-fine-toggle'){ui.gbFineOpen=!ui.gbFineOpen;renderGenBehavior();return}
  else if(act==='avoid-clear'){
    const m=t.dataset.model;
    if(window.confirm('确定清空「'+m+'」的避开清单吗？\n\n清掉：这个模型已采用的梳理结果（含「模型反复加的」「旧意图带出来的」两类）与观察计数。\n影响范围：只针对写卡模型「'+m+'」，其他模型不受影响。\n不清：这个模型的习惯记忆、已定案的卡与作品包、你的偏好与记忆，都不会动。\n\n点「取消」什么都不清。')){clearAvoidList(m)}
    return;
  }
  else if(act==='avoid-del'){removeAvoidItem(t.dataset.model,t.dataset.text);return}
  else if(act==='cx-clear'){
    if(window.confirm('确定清空「按定案调整」的数据吗？\n\n清掉：按已定案卡攒出的字数校准数据（当前 '+(S.cxProfile&&S.cxProfile.count||0)+' 张）。\n影响范围：全局、不分模型。\n不清：各模型的避开清单、习惯记忆、已定案的卡与作品包都不会动。\n\n点「取消」什么都不清。')){clearCxProfile()}
    return;
  }
  else if(act==='genbehavior-toggle'){ui.genBehaviorOpen=!ui.genBehaviorOpen;renderGenBehavior();return}
  else if(act==='review'){startReviewFor(id)}
}
document.getElementById('cards').addEventListener('click',onCardAction);
document.getElementById('workbenchView').addEventListener('click',onCardAction);

function renderImages(){
  const p=P();
  const el=document.getElementById('tray');
  const un=p.images.filter(i=>!i.cardId);
  if(!p.images.length){el.innerHTML='';return}
  el.innerHTML=p.images.map(i=>{
    const c=p.cards.find(x=>x.id===i.cardId);
    return `<div class="thumb ${i.cardId?'claimed':''}"><img src="${i.src}"><div class="tlabel">${esc(i.name)}</div>
      ${i.reflowNote?`<div class="tclaim" style="opacity:1;font-size:10px">${esc(i.reflowNote)}</div>`:''}
      ${i.cardId?`<div class="tclaim" style="opacity:1">→ ${esc(c?c.title:'')}</div>`:''}
      <div class="tclaim">配到选中的卡</div></div>`;
  }).join('');
  // click to claim unclaimed to selected
  el.querySelectorAll('.thumb').forEach((th,idx)=>{
    const im=p.images[idx];
    th.onclick=()=>{
      if(im.cardId){toast('已配到：'+esc(P().cards.find(x=>x.id===im.cardId)?.title||''));return}
      if(!ui.selected){toast('先在概念卡上点「继续改这张」');return}
      claimImage(im.id,ui.selected);
    };
  });
}