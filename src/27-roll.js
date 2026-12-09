// ---------- Roll 灵感骰子：采样逻辑与交互（纯本地，零请求） ----------
// 状态：S.roll = {mode, skN, dtN, slots}（持久化设置）；ui.roll = {pieces, layer, open}（会话态）。
// 一片 = {id,w,s,c,f,locked,layer}；同一层内每片来自不同槽（一槽一词）。
const ROLL_NEUTRAL_SLOTS=['camera','light','color','style']; // 撞击时留作"桥"的中性维度

function rollCfg(){
  return (S.roll&&typeof S.roll==='object')?S.roll:{mode:'coherent',skN:3,dtN:2,slots:null};
}
// v3.13：锁定态持久化——词片（含 locked）同步进 S.roll.pieces 并 save()，刷新后仍在。
function rollSync(){
  S.roll=S.roll||{};
  S.roll.pieces=((ui.roll&&ui.roll.pieces)||[]).map(p=>({id:p.id,w:p.w,s:p.s,c:p.c,f:p.f,locked:!!p.locked,layer:p.layer}));
  save();
}
// v3.13：启动时从 S.roll.pieces 恢复会话词片（仅恢复片，不强制展开面板）。
function rollRestore(){
  const saved=(S.roll&&S.roll.pieces);
  if(Array.isArray(saved)&&saved.length){
    ui.roll=ui.roll||{pieces:[],layer:0,open:false};
    ui.roll.pieces=saved.slice();
    ui.roll.layer=saved.some(p=>p.layer==='d')?2:1;
  }
}
function rollSlotsForLayer(layer){
  const all=layer==='s'?ROLL_SKELETON:ROLL_DETAIL;
  const sel=(rollCfg().slots||{})[layer];
  if(!sel||typeof sel!=='object'||!Object.keys(sel).length)return all.slice();
  const picked=all.filter(id=>sel[id]===true);
  return picked.length?picked:all.slice();
}
function rollFreqWeight(w){return w===3?6:w===2?3:1}
function rollCoGet(a,b){
  const arr=ROLL_GRAPH.co[a]||[];
  const hit=arr.find(x=>x[0]===b);
  return hit?hit[1]:0;
}
function rollIsCo(a,b){return rollCoGet(a,b)>0}
function rollClusterDist(a,b){
  if(a.c===b.c)return 0;
  if(a.s===b.s)return 1;
  if(rollIsCo(a.w,b.w))return 2;
  return 3;
}
function rollIsMutex(a,b){
  return (ROLL_GRAPH.mutex||[]).some(p=>(p[0]===a.w&&p[1]===b.w)||(p[1]===a.w&&p[0]===b.w));
}
function rollConflicts(piece,chosen){
  return chosen.some(p=>p.w===piece.w||rollIsMutex(piece,p)||(p.s===piece.s));
}
function rollWeightedPick(list){
  const total=list.reduce((a,x)=>a+Math.max(0,x.weight),0);
  if(total<=0)return list.length?list[Math.floor(Math.random()*list.length)].it:null;
  let r=Math.random()*total;
  for(const x of list){r-=Math.max(0,x.weight);if(r<=0)return x.it}
  return list[list.length-1].it;
}
// 可从词库全部词里取一个"锚"：优先取有跨槽共现边的词（保证连贯模式能成组）。
const ROLL_ANCHOR_POOL=(function(){
  const out=[];
  ROLL_WORDS.forEach(w=>{
    const arr=ROLL_GRAPH.co[w.w]||[];
    if(arr.some(([v])=>{const o=ROLL_BY_WORD[v]&&ROLL_BY_WORD[v][0];return o&&o.s!==w.s}))out.push(w);
  });
  return out.length?out:ROLL_WORDS;
})();
// 有跨槽共现邻、且该邻也在参与槽内的锚候选——保证连贯模式一定能连出一对共现边。
function rollAnchorCandidates(slots){
  return ROLL_ANCHOR_POOL.filter(w=>{
    if(slots.indexOf(w.s)<0)return false;
    return (ROLL_GRAPH.co[w.w]||[]).some(([v])=>{
      const o=ROLL_BY_WORD[v]&&ROLL_BY_WORD[v][0];
      return o&&o.s!==w.s&&slots.indexOf(o.s)>=0;
    });
  });
}
function rollPickAnchor(slots,chosen){
  const good=rollAnchorCandidates(slots).filter(w=>!chosen.some(p=>p.w===w.w||p.s===w.s));
  const pool=good.length?good:ROLL_ANCHOR_POOL.filter(w=>slots.indexOf(w.s)>=0&&!chosen.some(p=>p.w===w.w||p.s===w.s));
  const use=pool.length?pool:ROLL_WORDS.filter(w=>slots.indexOf(w.s)>=0);
  const list=use.map(w=>({it:w,weight:rollFreqWeight(w.f)}));
  return rollWeightedPick(list);
}
// 为一个目标槽选词：连贯=按共现边权加权；撞击=按簇距离反向采样 + 留桥 + 硬互斥过滤。
function rollPickForSlot(slotId,mode,chosen,bridgeSlot){
  const slot=ROLL_BY_SLOT[slotId];if(!slot)return null;
  const isBridge=bridgeSlot===slotId;
  const list=[];
  slot.words.forEach(w=>{
    if(chosen.some(p=>p.w===w.w))return;
    if(chosen.some(p=>rollIsMutex(w,p)))return; // 硬互斥：任何模式都过滤
    let weight=rollFreqWeight(w.f);
    if(mode==='clash'&&!isBridge){
      // 撞击：与已选词簇距离越远权重越高（≥3 远簇强加权），近簇降权；桥槽走普通权重。
      let minD=9;
      chosen.forEach(p=>{const d=rollClusterDist(w,p);if(d<minD)minD=d});
      if(minD===9)minD=3;
      weight=weight*(minD>=3?6:minD===2?1:0.15);
    }else if(mode==='coherent'){
      // 连贯：对已选词的共现边权 + 频度先验。
      let co=0;chosen.forEach(p=>{co+=rollCoGet(w.w,p.w)});
      weight=weight*(1+co);
    }
    list.push({it:w,weight});
  });
  return rollWeightedPick(list);
}
// 掷一层：count 片，来自 count 个不同槽；保证连贯至少一对共现边、撞击至少一对远簇且无互斥。
function rollThrowLayer(layer,count,mode,chosen){
  const slots=rollSlotsForLayer(layer).slice();
  if(!slots.length)return [];
  const n=Math.max(1,Math.min(6,count||(layer==='s'?3:2)));
  const usedSlots=new Set(chosen.map(p=>p.s));
  let avail=slots.filter(s=>!usedSlots.has(s));
  if(!avail.length)avail=slots.slice();
  // 桥：撞击模式从可用槽里挑一个中性维度作桥（留一个维度不撞，保画面成立）。
  let bridgeSlot=null;
  if(mode==='clash'){
    bridgeSlot=avail.find(s=>ROLL_NEUTRAL_SLOTS.indexOf(s)>=0)||null;
  }
  const pieces=[];
  // 锚片（仅整组起手、chosen 为空时）。
  if(!chosen.length){
    const anchor=rollPickAnchor(avail,chosen);
    if(anchor){avail=avail.filter(s=>s!==anchor.s);pieces.push(rollAsPiece(anchor,layer));}
  }
  // 连贯：强制至少一片来自锚的跨槽共现邻，确保组内有一对共现边。
  if(mode==='coherent'&&pieces.length){
    const anchor=pieces[0];
    const coW=(ROLL_GRAPH.co[anchor.w]||[]).map(([v,wt])=>({v,wt})).sort((a,b)=>b.wt-a.wt);
    let placed=false;
    for(const cand of coW){
      const o=ROLL_BY_WORD[cand.v]&&ROLL_BY_WORD[cand.v][0];
      if(!o||o.s===anchor.s||avail.indexOf(o.s)<0)continue;
      if(pieces.some(p=>p.w===o.w)||chosen.some(p=>rollIsMutex(o,p)))continue;
      pieces.push(rollAsPiece(o,layer));avail=avail.filter(s=>s!==o.s);placed=true;break;
    }
    if(!placed){
      // 兜底：若锚无跨槽共现邻，选同簇异槽词（近邻边也保证边相连）。
      const nearW=(ROLL_GRAPH.near[anchor.w]||[])[0];
      const o=nearW&&ROLL_BY_WORD[nearW[0]]&&ROLL_BY_WORD[nearW[0]][0];
      if(o&&o.s!==anchor.s&&avail.indexOf(o.s)>=0){pieces.push(rollAsPiece(o,layer));avail=avail.filter(s=>s!==o.s)}
    }
  }
  // 撞击：强制至少一片与锚簇距离≥3（远簇），且非互斥。
  if(mode==='clash'&&pieces.length){
    const anchor=pieces[0];let placed=false;
    for(const s of avail){
      if(s===bridgeSlot)continue;
      const slot=ROLL_BY_SLOT[s];
      const far=slot.words.filter(w=>!pieces.some(p=>p.w===w.w)&&!pieces.some(p=>rollIsMutex(w,p))&&rollClusterDist(w,anchor)>=3);
      if(far.length){const w=far[Math.floor(Math.random()*far.length)];pieces.push(rollAsPiece(w,layer));avail=avail.filter(x=>x!==s);placed=true;break}
    }
    if(!placed&&bridgeSlot&&avail.indexOf(bridgeSlot)>=0){const w=rollPickForSlot(bridgeSlot,mode,pieces.concat(chosen),bridgeSlot);if(w){pieces.push(rollAsPiece(w,layer));avail=avail.filter(x=>x!==bridgeSlot)}}
  }
  // 填满剩余片。
  while(pieces.length<n&&avail.length){
    const s=avail[Math.floor(Math.random()*avail.length)];
    avail=avail.filter(x=>x!==s);
    const w=rollPickForSlot(s,mode,pieces.concat(chosen),bridgeSlot);
    if(w)pieces.push(rollAsPiece(w,layer));
  }
  return pieces;
}
function rollAsPiece(w,layer){
  return {id:uid(),w:w.w,s:w.s,c:w.c,f:w.f,locked:false,layer};
}
// 整组起手：掷骨架（layer s）。保留 locked 片仅用于重掷，不用于起手。
function rollStart(){
  const cfg=rollCfg();
  ui.roll=ui.roll||{pieces:[],layer:0,open:true};
  ui.roll.open=true;ui.roll.layer=1;ui.roll.pieces=[];
  const sk=rollThrowLayer('s',cfg.skN,cfg.mode||'coherent',[]);
  ui.roll.pieces=sk;
  renderRoll();rollSync();
  return sk;
}
// 加细节：在骨架基础上掷细节层。
function rollAddDetail(){
  if(!ui.roll||!ui.roll.pieces.length){toast('先点「掷一组」出骨架');return []}
  const cfg=rollCfg(),mode=cfg.mode||'coherent';
  const dt=rollThrowLayer('d',cfg.dtN,mode,ui.roll.pieces.slice());
  ui.roll.pieces=ui.roll.pieces.concat(dt);ui.roll.layer=2;
  renderRoll();rollSync();toast(`加了 ${dt.length} 片细节`);
  return dt;
}
// 整组重掷：保留 locked 片，其余按当前模式重掷（骨架+已出细节各自重掷）。
function rollRerollAll(){
  if(!ui.roll||!ui.roll.pieces.length){toast('还没有词片');return}
  const cfg=rollCfg(),mode=cfg.mode||'coherent';
  const locked=ui.roll.pieces.filter(p=>p.locked);
  const rest=ui.roll.pieces.filter(p=>!p.locked);
  const byLayer={s:rest.filter(p=>p.layer==='s'),d:rest.filter(p=>p.layer==='d')};
  const kept=locked.slice();
  ['s','d'].forEach(layer=>{
    const old=byLayer[layer];if(!old.length)return;
    const fresh=rollThrowLayer(layer,old.length,mode,kept.slice());
    fresh.forEach(p=>p.locked=false);
    kept.push(...fresh);
  });
  ui.roll.pieces=kept;renderRoll();rollSync();toast(locked.length?`重掷完成，保留了 ${locked.length} 片`:'重掷完成');
  return kept;
}
// 单片重掷：只换这一片，保持槽位与层。
// v3.14.1 第10条：锁定片不可单片重掷（↻ 置灰禁用）；即使被程序调用也拒绝，与整组重掷"保留锁定片"口径一致。
function rollRerollOne(id){
  if(!ui.roll)return;
  const idx=ui.roll.pieces.findIndex(p=>p.id===id);if(idx<0)return;
  const p=ui.roll.pieces[idx];
  if(p.locked){renderRoll();return}
  const others=ui.roll.pieces.filter(x=>x.id!==id);
  const cfg=rollCfg(),mode=cfg.mode||'coherent';
  const w=rollPickForSlot(p.s,mode,others, mode==='clash'?ROLL_NEUTRAL_SLOTS.find(s=>s===p.s)||null:null)
        ||rollPickForSlot(p.s,'coherent',others,null);
  // 单片重掷保留原 id 与锁定态：换的只是词面/槽内容，身份稳定，便于对比与后续锁定。
  if(w){const np=rollAsPiece(w,p.layer);np.id=p.id;np.locked=p.locked;ui.roll.pieces[idx]=np;renderRoll();rollSync()}
}
function rollToggleLock(id){
  if(!ui.roll)return;
  const p=ui.roll.pieces.find(x=>x.id===id);if(!p)return;
  p.locked=!p.locked;renderRoll();rollSync();
}
// 出口①：自然短语填入输入框（空格/顿号连接，用户可改）。
function rollPhrase(){
  if(!ui.roll||!ui.roll.pieces.length)return '';
  return ui.roll.pieces.map(p=>p.w).join('、');
}
// v3.14.1 第4条：单片填入与候选片同口径——走 appendWithSep（部分词替换不加分隔、追加加顿号「、」）。
function rollFillOne(id){
  if(!ui.roll)return;
  const p=ui.roll.pieces.find(x=>x.id===id);if(!p)return;
  const seed=document.getElementById('seed');if(!seed)return;
  const cur=String(seed.value||''),pos=seed.selectionStart==null?cur.length:seed.selectionStart,end=seed.selectionEnd==null?pos:seed.selectionEnd;
  const r=(typeof appendWithSep==='function')?appendWithSep(cur,pos,end,p.w)
    :applySuggestion(cur,pos,end,p.w);
  seed.value=r.value;seed.focus();
  try{seed.setSelectionRange(r.pos,r.pos)}catch(e){}
  toast('已填入「'+p.w+'」');
}
// v3.14.1 第11条：整组填入改为「追加」到现有输入后（与单片/候选同顿号口径），不再静默覆盖。
// 逐片追加：每加一片都重算光标位置，自然在词间加顿号；输入为空时第一片直接写入。
function rollFillInput(){
  const phrase=rollPhrase();if(!phrase){toast('还没有词片');return}
  const seed=document.getElementById('seed');if(!seed)return;
  const had=String(seed.value||'').trim().length>0;
  let cur=String(seed.value||''),pos=cur.length;
  (ui.roll.pieces||[]).forEach(p=>{
    const r=(typeof appendWithSep==='function')?appendWithSep(cur,pos,pos,p.w):applySuggestion(cur,pos,pos,p.w);
    cur=r.value;pos=r.pos;
  });
  seed.value=cur;
  try{seed.setSelectionRange(pos,pos)}catch(e){}
  seed.focus();
  toast(had?'已把这组词追加到输入框（没覆盖你原来的输入）':'已把这组词填入输入框');
}
// 出口②：以词组为种子走现有生成；原文即词组、流水标注来自 roll。
function rollUseAsSeed(){
  const phrase=rollPhrase();if(!phrase){toast('还没有词片');return}
  const seed=document.getElementById('seed');if(seed)seed.value=phrase;
  ui.seedFromRoll=true; // generate() 读取后给流水打来源标记
  generate();
}

// ---------- Roll 面板渲染与事件绑定 ----------
function renderRoll(){
  const panel=document.getElementById('rollPanel');if(!panel)return;
  if(!ui.roll||!ui.roll.open){panel.classList.add('hidden');return}
  panel.classList.remove('hidden');
  const pieces=ui.roll.pieces||[];
  const mode=rollCfg().mode||'coherent';
  const modeBtnC=document.getElementById('rollModeCoherent');
  const modeBtnX=document.getElementById('rollModeClash');
  if(modeBtnC&&modeBtnX){modeBtnC.classList.toggle('on',mode==='coherent');modeBtnX.classList.toggle('on',mode==='clash')}
  const box=document.getElementById('rollPieces');
  if(box){
    box.innerHTML=pieces.length?pieces.map(p=>{
      const slotName=(ROLL_BY_SLOT[p.s]||{}).name||p.s;
      // v3.14 C 项：点词片 = 把该词填入输入框（单片可选）；锁定改回片上小钮 🔒；↻ 仍是片旁独立钮。
      // 锁定态视觉双重区分保留（虚线描边 + ✓已锁文字标记，不靠颜色单通道）。
      return `<span class="roll-unit">
        <span class="roll-piece ${p.locked?'locked':''}" data-act="fill" data-id="${p.id}" role="button" tabindex="0" title="${esc(slotName)} · 点击把「${esc(p.w)}」填入输入框（空格或回车也可）">
          ${p.locked?'<span class="rp-lockmark" aria-hidden="true">✓ 已锁</span>':''}
          <span class="rp-w">${esc(p.w)}</span><span class="rp-slot">${esc(slotName)}</span>
          <button class="rp-lock ${p.locked?'on':''}" data-act="lock" data-id="${p.id}" aria-pressed="${p.locked?'true':'false'}" aria-label="${p.locked?'解锁':'锁定'}${esc(p.w)}这片" title="${p.locked?'解锁这片':'锁定这片（整组重掷会保留）'}">${p.locked?'🔒':'🔓'}</button>
        </span>
        <button class="rp-reroll" data-act="reroll" data-id="${p.id}" ${p.locked?'disabled aria-disabled="true"':''} aria-label="只换${esc(p.w)}这片" title="${p.locked?'先解锁才能换这片':'只换这片'}">↻</button>
      </span>`;
    }).join(''):'<span class="roll-empty">点「掷一组」先出骨架词片</span>';
  }
  const hint=document.getElementById('rollHint');
  if(hint)hint.textContent=pieces.length?`${pieces.length} 片 · ${mode==='coherent'?'连贯（顺共现走）':'撞击（跨远簇）'} · 点词片填入输入框、🔒 锁定、↻ 只换这片 · 全本地零请求`:'先出骨架，再加细节；锁住的片整组重掷会保留';
  const detailBtn=document.getElementById('rollAddDetail');
  if(detailBtn)detailBtn.disabled=!(ui.roll.layer>=1&&ui.roll.layer<2);
  // 设置面板回显
  const cfg=rollCfg();
  const skN=document.getElementById('rollSkN'),dtN=document.getElementById('rollDtN');
  if(skN)skN.value=cfg.skN;if(dtN)dtN.value=cfg.dtN;
  const modeDef=document.getElementById('rollModeDefault');
  if(modeDef)modeDef.value=cfg.mode||'coherent';
  renderRollSlotChecks();
}
function renderRollSlotChecks(){
  const box=document.getElementById('rollSlotsBox');if(!box)return;
  const cfg=rollCfg(),sel=(cfg.slots||{})||{};
  const group=(layer,title)=>{
    const ids=layer==='s'?ROLL_SKELETON:ROLL_DETAIL;
    return `<div class="roll-slot-group"><b>${title}</b><div class="roll-slot-chips">`+ids.map(id=>{
      const on=sel[layer]?(sel[layer][id]===true):true;
      return `<label class="roll-slot-chip"><input type="checkbox" data-layer="${layer}" data-slot="${id}" ${on?'checked':''}>${esc(ROLL_BY_SLOT[id].name)}</label>`;
    }).join('')+`</div></div>`;
  };
  box.innerHTML=group('s','骨架层（先掷 · 定结构）')+group('d','细节层（后掷 · 填血肉）');
}
function initRollUI(){
  // 设置：参与槽勾选（写入 S.roll.slots，持久化）
  const box=document.getElementById('rollSlotsBox');
  if(box)box.addEventListener('change',e=>{
    const cb=e.target;if(!cb||cb.type!=='checkbox')return;
    S.roll=S.roll||{mode:'coherent',skN:3,dtN:2,slots:{}};
    S.roll.slots=S.roll.slots||{};
    const layer=cb.dataset.layer,slot=cb.dataset.slot;
    S.roll.slots[layer]=S.roll.slots[layer]||{};
    S.roll.slots[layer][slot]=cb.checked;save();
  });
  const skN=document.getElementById('rollSkN');
  if(skN)skN.onchange=()=>{S.roll=S.roll||{};S.roll.skN=Math.max(1,Math.min(6,parseInt(skN.value,10)||3));save()};
  const dtN=document.getElementById('rollDtN');
  if(dtN)dtN.onchange=()=>{S.roll=S.roll||{};S.roll.dtN=Math.max(1,Math.min(6,parseInt(dtN.value,10)||2));save()};
  const modeDef=document.getElementById('rollModeDefault');
  if(modeDef)modeDef.onchange=()=>{S.roll=S.roll||{};S.roll.mode=modeDef.value;ui.roll=ui.roll||{};ui.roll.mode=modeDef.value;save()};
  // 开关：掷一组 / 加细节 / 重掷 / 填入 / 抽卡
  const rollBtn=document.getElementById('rollBtn');
  if(rollBtn)rollBtn.onclick=()=>{
    ui.roll=ui.roll||{pieces:[],layer:0,open:false};
    // v3.13：恢复态（刷新后已有词片）点钮只展开，不重掷——保住锁定态。
    if(!ui.roll.open&&ui.roll.pieces.length){ui.roll.open=true;renderRoll()}
    else if(!ui.roll.open){ui.roll.open=true;rollStart()}
    else{ui.roll.open=false;renderRoll()}
  };
  const addBtn=document.getElementById('rollAddDetail');if(addBtn)addBtn.onclick=rollAddDetail;
  const reBtn=document.getElementById('rollRerollAll');if(reBtn)reBtn.onclick=rollRerollAll;
  const fillBtn=document.getElementById('rollFillInput');if(fillBtn)fillBtn.onclick=rollFillInput;
  const useBtn=document.getElementById('rollUseSeed');if(useBtn)useBtn.onclick=rollUseAsSeed;
  const mC=document.getElementById('rollModeCoherent'),mX=document.getElementById('rollModeClash');
  if(mC)mC.onclick=()=>{S.roll=S.roll||{};S.roll.mode='coherent';save();renderRoll()};
  if(mX)mX.onclick=()=>{S.roll=S.roll||{};S.roll.mode='clash';save();renderRoll()};
  const close=document.getElementById('rollPanelClose');
  if(close)close.onclick=()=>{ui.roll=ui.roll||{};ui.roll.open=false;renderRoll()};
  const piecesBox=document.getElementById('rollPieces');
  if(piecesBox)piecesBox.addEventListener('click',e=>{
    const b=e.target.closest('[data-act]');if(!b)return;
    // 锁钮/↻ 是片上的独立控件，优先按 data-act 分派；点词片本体=填入。
    if(b.dataset.act==='lock'){e.stopPropagation();rollToggleLock(b.dataset.id)}
    else if(b.dataset.act==='reroll'){e.stopPropagation();rollRerollOne(b.dataset.id)}
    else if(b.dataset.act==='fill')rollFillOne(b.dataset.id);
  });
  // v3.14：键盘可达——词片 role=button，聚焦后空格/回车=填入该词；锁钮/↻ 为原生按钮，回车/空格本就触发 click。
  if(piecesBox)piecesBox.addEventListener('keydown',e=>{
    const piece=e.target.closest('.roll-piece[data-act="fill"]');if(!piece)return;
    if(e.target.closest('button'))return; // 让片上小钮/↻ 的原生键盘行为生效
    if(e.key===' '||e.key==='Enter'){e.preventDefault();rollFillOne(piece.dataset.id)}
  });
  // 设置折叠
  const setTog=document.getElementById('rollSettingsToggle'),setBox=document.getElementById('rollSettings');
  if(setTog&&setBox)setTog.onclick=()=>{setBox.classList.toggle('hidden');setTog.classList.toggle('on')};
}

// 启动：恢复持久化的词片（含锁定态），再绑定面板（本片段为 manifest 末位，所有数据与函数已就位）
rollRestore();
initRollUI();
