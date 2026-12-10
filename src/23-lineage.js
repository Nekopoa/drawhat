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

function renderCards(){
  const p=P();
  const active=p.cards.filter(c=>c.state!=='discarded').slice();
  const el=document.getElementById('cards');
  if(!active.length){el.innerHTML='<div class="empty">还没有概念卡。在上方丢进半句话，点「给我一批」。</div>';return}
  // 按批次分组：有 batchId 的按批次日志倒序，无 batchId 的老卡归"更早的卡"
  const log=(p.batchLog||[]).slice().reverse();
  const groups=[];const seen=new Set();
  log.forEach(b=>{
    const cards=active.filter(c=>c.batchId===b.batchId);
    if(cards.length){groups.push({key:b.batchId,batch:b,cards:cards.slice().reverse()});seen.add(b.batchId)}
  });
  const loose=active.filter(c=>!c.batchId||!seen.has(c.batchId));
  if(loose.length)groups.push({key:'__older__',batch:null,cards:loose.slice().reverse()});
  // 只展开最近一批；用户手动展开的批次记在 ui.openBatches（会话级，不持久化）
  el.innerHTML=groups.map((g,gi)=>{
    const open=(gi===0)||!!ui.openBatches[g.key];
    let title,meta='',mark='';
    if(g.batch){
      const t=new Date(g.batch.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
      title='第 '+(log.length-groups.findIndex(x=>x.key===g.key))+' 批 · '+t;
      const used=g.cards.filter(c=>c.state!=='concept').length;
      const focus=g.cards.some(c=>p.focusId===c.id)?' · 主攻':'';
      meta=`${g.cards.length} 张${used?' · 已动 '+used+' 张':''}${focus}`;
      let mn=null;if(g.batch.models&&g.batch.models.lang)mn=g.batch.models.lang.model;
      if(mn)meta+=' · '+esc(mn)+(g.batch.switched?'（中途切换过模型）':'');
    }else{title='更早的卡';meta=`${g.cards.length} 张`}
    const cardsHTML=g.cards.map(c=>`<div class="concept-card ${c.slot==='surprise'?'surprise':''} ${ui.selected===c.id?'sel':''} ${p.focusId===c.id?'focused':''} ${p.secondId===c.id?'second-focused':''}" data-card="${c.id}" style="${ui.selected===c.id?'border-color:var(--accent)':''}">${cardInnerHTML(c)}</div>`).join('');
    return `<div class="batch-group ${open?'open':''}" data-batch="${esc(g.key)}">
      <div class="batch-bar" data-act="batch-toggle" data-key="${esc(g.key)}">
        <span class="b-chevron">▶</span><span class="b-title">${esc(title)}</span>
        <span class="b-meta">${meta}</span><span class="b-spacer"></span>
        ${imgConfigured()?`<button class="mini" data-act="batch-gen" data-key="${esc(g.key)}" title="把本批已取用未出图的卡排队出图">批量出图</button>`:''}
      </div>
      <div class="batch-cards ${open?'':'hidden'}">${cardsHTML}</div>
    </div>`;
  }).join('');
  // v3.16 P2点名③：卡面「磨」直达入口（呈现增补，不动数据逻辑）
  try{if(typeof window!=='undefined'&&typeof window._v316InjectGrind==='function')window._v316InjectGrind()}catch(e){}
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
  else if(act==='batch-toggle'){const key=t.dataset.key;ui.openBatches[key]=!ui.openBatches[key];refreshCurrentView();return}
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
  else if(act==='final'){const c=P().cards.find(x=>x.id===id);if(c){c.state='final';const cxAdd=recordCxProfile(c);save();renderAll();toast('这张收好了 → 去设置里「导出作品」'+(cxAdd?'（已计入你的复杂度画像）':''))}}
  else if(act==='sim-detail'){showSimilarDetail(id);return}
  else if(act==='sim-reroll'){rerollSimilar(id);return}
  else if(act==='reroll-bias'){rerollBatchBias();return}
  else if(act==='avoid-ai'){startAvoidAI();return}
  else if(act==='avoid-adopt'){adoptAvoidAI();return}
  else if(act==='avoid-clear'){clearAvoidList(t.dataset.model);return}
  else if(act==='avoid-del'){removeAvoidItem(t.dataset.model,t.dataset.text);return}
  else if(act==='cx-clear'){clearCxProfile();return}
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