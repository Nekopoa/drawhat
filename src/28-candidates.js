// ---------- v3.14.1：输入候选区（全本地，零请求）----------
// 与打字建议框（suggestBar）是两回事：这里是输入框上方/旁的常驻候选区。
// 硬线：固定词库内容只由用户增删改；本片段没有任何自动写入/AI 建议覆盖路径。排序模式由用户选，
//      自定顺序（fixedCandidates 的数组顺序）不得被系统排序改写；切"常用度"只换显示，不写回数组。
const CANDIDATE_SEEDS=['雨后','霓虹夜市','海边日出','胶片质感','逆光','低角度机位','冷暖对比','留白构图'];
const FIXED_LIMIT=100;      // 词库总量上限
const FIXED_SHOW=8;         // 候选区固定词展示截断
const HISTORY_SHOW=8;       // 使用记录候选上限

// 固定词条目归一为字符串（兼容历史对象条目），数组顺序即"自定顺序"。
function fixedTexts(){return (S.fixedCandidates||[]).map(x=>typeof x==='string'?x:(x&&x.text)||'').filter(Boolean)}
// 使用记录候选：片段频次优先，切分口径简单可解释。只统计、不改写流水。
function historyCandidateFreq(){
  const out={};
  (S.inputLog||[]).forEach(entry=>{
    const t=String(entry&&entry.text||'');if(!t)return;
    t.split(/[\s,，、/／|｜]+/).forEach(piece=>{
      const p=piece.trim();
      if(p.length>=2&&p.length<=16&&!/^\d+$/.test(p))out[p]=(out[p]||0)+1;
    });
  });
  return Object.keys(out).map(k=>({text:k,count:out[k]})).sort((a,b)=>b.count-a.count||a.text.localeCompare(b.text,'zh'));
}
// 固定词显示顺序：custom=自定顺序（数组原序）；freq=按使用记录频次降序（只换顺序，不写回数组）。
// 每条带 freq（无记录记 0），供视图显示；未出现在流水的按自定序排后面。
function fixedOrdered(){
  const texts=fixedTexts();
  const freq={};historyCandidateFreq().forEach(x=>{freq[x.text]=x.count});
  const idx=texts.map((text,i)=>({text,pos:i,freq:freq[text]||0}));
  if((S.candidateSortMode||'custom')==='freq')idx.sort((a,b)=>b.freq-a.freq||a.pos-b.pos);
  return idx;
}
// 示例让位：仅当「固定词库为空 且 使用记录候选为空」时出现；任一自有词出现整组隐藏。
function seedsVisible(){return fixedTexts().length===0&&historyCandidateFreq().length===0}
// 汇总当前可见候选：固定词（按排序模式，截断前8）→ 使用记录高频（降序，上限8）→ 示例（条件）。
// 每条带 src 标注来源；去重（同文本只留一条，固定框优先）。
function candidateList(){
  const out=[],seen=Object.create(null);
  const push=(text,src,extra)=>{
    const t=String(text||'').trim();if(!t||seen[t])return;seen[t]=1;
    out.push({text:t,src,...(extra||{})});
  };
  fixedOrdered().slice(0,FIXED_SHOW).forEach(x=>push(x.text,'固定框',{freq:x.freq}));
  if(S.candidateHistoryOn!==false)historyCandidateFreq().slice(0,HISTORY_SHOW).forEach(x=>push(x.text,'常用',{count:x.count}));
  if(seedsVisible())CANDIDATE_SEEDS.forEach(x=>push(x,'示例'));
  return out;
}

// 固定词库 CRUD——只由用户操作路径调用。上限 100：到顶拒绝写入并 toast 提示（不静默丢弃、不挤旧条目）。
// 返回 boolean（兼容既有测试：成功 true / 失败 false）；拒绝原因走 toast + 词库界面 msg，保证"有可见提示"。
function candidateFixedAdd(text){
  const t=cleanTagName(String(text||''));
  if(!t){toast('词不能为空');return false}
  S.fixedCandidates=fixedTexts();
  if(S.fixedCandidates.length>=FIXED_LIMIT){toast(`词库已满（上限 ${FIXED_LIMIT} 条），请先删掉一些再加`);return false}
  if(S.fixedCandidates.includes(t)){toast('这条已经在词库里了');return false}
  S.fixedCandidates.push(t);save();refreshCandidateViews();
  return true;
}
function candidateFixedEdit(idx,text){
  const t=cleanTagName(String(text||''));
  if(!t){toast('词不能为空');return false}
  const arr=fixedTexts();if(!(idx>=0&&idx<arr.length)){toast('找不到这条');return false}
  if(arr.some((x,i)=>i!==idx&&x===t)){toast('这条已经在词库里了');return false}
  arr[idx]=t;S.fixedCandidates=arr;save();refreshCandidateViews();
  return true;
}
function candidateFixedDel(idx){
  const arr=fixedTexts();if(!(idx>=0&&idx<arr.length)){toast('找不到这条');return false}
  arr.splice(idx,1);S.fixedCandidates=arr;save();refreshCandidateViews();
  return true;
}
// 自定顺序内上下移（只动数组顺序=自定顺序；freq 模式下也允许，移完仍是用户排的序）。
function candidateFixedMove(idx,dir){
  const arr=fixedTexts(),j=idx+(dir==='up'?-1:1);
  if(!(idx>=0&&idx<arr.length&&j>=0&&j<arr.length))return false;
  const tmp=arr[idx];arr[idx]=arr[j];arr[j]=tmp;S.fixedCandidates=arr;save();refreshCandidateViews();return true;
}
function candidateSetSortMode(mode){
  if(!['custom','freq'].includes(mode))return false;
  S.candidateSortMode=mode;save();refreshCandidateViews();return true;
}
// 从常用候选一键收纳进词库（用户点击动作，符合硬线1）。
function candidateCollectFromHistory(text){
  const t=String(text||'').trim();if(!t)return false;
  return candidateFixedAdd(t)===true;
}

// 点选填入：沿用 applySuggestion 的部分词替换口径；追加完整候选时在中间加顿号「、」。
// 规则：输入为空 / 光标处已是分隔符或空白时不重复加；部分词替换路径不加分隔符。
const CAND_SEP=/[\s,，。.!！?？、;；:：()（）\[\]【】{}"'“”‘’《》<>]/;
function appendWithSep(cur,pos,end,text){
  const before=cur.slice(0,pos),after=cur.slice(end);
  if(!before)return {value:text+after,pos:text.length};
  // 部分词替换：光标前是正在输入的部分词且候选以其为前缀 → 走 applySuggestion，不加分隔符
  let ws=pos;while(ws>0&&!CAND_SEP.test(cur[ws-1]))ws--;
  const partial=cur.slice(ws,pos);
  if(partial&&String(text).indexOf(partial)===0&&typeof applySuggestion==='function'){
    const r=applySuggestion(cur,pos,end,text);return {value:r.value,pos:r.pos};
  }
  // 追加：光标前已是分隔符/空白则不重复加顿号
  const sep=CAND_SEP.test(before[before.length-1])?'':'、';
  return {value:before+sep+text+after,pos:pos+sep.length+text.length};
}
function candidateApply(text){
  const seed=document.getElementById('seed');if(!seed)return;
  const cur=String(seed.value||''),pos=seed.selectionStart==null?cur.length:seed.selectionStart,end=seed.selectionEnd==null?pos:seed.selectionEnd;
  const r=appendWithSep(cur,pos,end,text);
  seed.value=r.value;try{seed.setSelectionRange(r.pos,r.pos)}catch(e){}seed.focus();
  // v3.14.1 第9条：与骰子片同口径 toast 反馈
  toast('已填入「'+text+'」');
  // 候选填入不写输入流水（只有真实生成动作才记，见 logInput）
}

// 供 generate 后调用：候选区可见则即时重算（第7条）。
function refreshCandidateIfVisible(){
  if(S.candidateBoxOn===false)return;
  if(typeof renderCandidateBox==='function')renderCandidateBox();
}
// 所有改 candidateBoxOn 的地方都成对刷新两个渲染函数（第1条：关→开不刷新可用）。
function setCandidateBoxOn(on){
  S.candidateBoxOn=!!on;save();renderCandidateBox();renderCandidateReopen();
}
// 候选区 + 词库界面 + 常用抽屉视图一起刷新（CRUD 后）。
function refreshCandidateViews(){
  renderCandidateBox();
  if(typeof renderLexicon==='function')renderLexicon();
  if(typeof renderInputLog==='function')renderInputLog();
}

function renderCandidateBox(){
  const box=document.getElementById('candidateBox');if(!box)return;
  if(S.candidateBoxOn===false){box.classList.add('hidden');return}
  box.classList.remove('hidden');
  const list=candidateList(),fixedAll=fixedTexts();
  const chips=list.map((x,i)=>{
    const src=x.src==='固定框'?'<b class="cd-src cd-fixed">固定</b>':x.src==='常用'?`<b class="cd-src">常用×${x.count||1}</b>`:'<b class="cd-src">示例</b>';
    return `<span class="cd-chip ${x.src==='固定框'?'fixed':''}" data-cd="${i}" role="button" tabindex="0" title="点一下填入输入框：${esc(x.text)}">${esc(x.text)} ${src}</span>`;
  }).join('');
  // 固定区展示：候选区只显示前8条固定词（按词库当前顺序），超出给一行提示（不新增首屏按钮）。
  const shownFixed=fixedTexts().length?fixedTexts():fixedTexts();
  const orderedTexts=fixedOrdered().map(x=>x.text);
  const fixed=orderedTexts.slice(0,FIXED_SHOW).map((t)=>{
    const i=fixedTexts().indexOf(t); // 回到原数组索引供删除（自定顺序）
    return `<span class="cd-fixed-item" data-fx="${i}">${esc(t)}<button class="cd-fx-edit" data-fedit="${i}" title="编辑这条">改</button><button class="cd-fx-del" data-fdel="${i}" title="删除这条">×</button></span>`;
  }).join('')||'<span class="cd-empty">还没有固定短语，点「管理词库」添加</span>';
  const moreTip=fixedTexts().length>FIXED_SHOW?`<div class="cd-more-tip">共 ${fixedTexts().length} 条，点「管理词库」看全部</div>`:'';
  box.innerHTML=`
    <div class="cd-head">
      <span class="cd-title">✨ 常用来点一下就填进输入框的词</span>
      <label class="cd-toggle"><input type="checkbox" id="cdHistoryOn" ${S.candidateHistoryOn!==false?'checked':''}> 用我输入过的常用词</label>
      <button class="mini" id="cdManage">管理词库</button>
      <button class="mini" id="cdClose" title="收起候选区">×</button>
    </div>
    <div class="cd-chips">${chips||'<span class="cd-empty">暂无候选</span>'}</div>
    <div class="cd-fixed">
      <span class="cd-fixed-label">我的固定短语：</span>
      <div class="cd-fixed-list">${fixed}</div>
      ${moreTip}
      <div class="cd-inline-add" id="cdInlineAdd"><input type="text" id="cdNewText" placeholder="输入一条常用短语，回车添加" maxlength="24"><button class="mini" id="cdNewAdd">＋ 加</button><span class="cd-add-msg" id="cdAddMsg"></span></div>
    </div>`;
  const chipsEl=box.querySelector('.cd-chips');
  if(chipsEl){
    chipsEl.querySelectorAll('[data-cd]').forEach(el=>{
      const hit=list[+el.dataset.cd];if(!hit)return;
      el.onclick=()=>candidateApply(hit.text);
      el.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();candidateApply(hit.text)}};
    });
  }
  const hOn=document.getElementById('cdHistoryOn');
  if(hOn)hOn.onchange=()=>{S.candidateHistoryOn=!!hOn.checked;save();renderCandidateBox()};
  const manage=document.getElementById('cdManage');
  if(manage)manage.onclick=()=>openLexicon();
  const close=document.getElementById('cdClose');
  if(close)close.onclick=()=>setCandidateBoxOn(false);
  // 内联添加（不再用 window.prompt）
  const addInput=document.getElementById('cdNewText'),addBtn=document.getElementById('cdNewAdd'),addMsg=document.getElementById('cdAddMsg');
  const doAdd=()=>{
    if(!addInput)return;const ok=candidateFixedAdd(addInput.value);
    if(ok){addInput.value='';if(addMsg)addMsg.textContent='已加进词库'}
    else if(addMsg)addMsg.textContent='没加进去（可能已满/重复/为空）';
  };
  if(addBtn)addBtn.onclick=doAdd;
  if(addInput)addInput.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();doAdd()}};
  box.querySelectorAll('[data-fdel]').forEach(b=>b.onclick=e=>{e.stopPropagation();candidateFixedDel(+b.dataset.fdel)});
  box.querySelectorAll('[data-fedit]').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    const i=+b.dataset.fedit,item=b.closest('.cd-fixed-item');if(!item)return;
    const label=item.querySelector('.cd-fx-edit');
    // 内联编辑：把词面替换为输入框（不再用 window.prompt）
    const cur=fixedTexts()[i]||'';
    label.textContent='';
    const inp=document.createElement('input');inp.type='text';inp.value=cur;inp.maxLength=24;inp.className='cd-inline-edit';
    const ok=document.createElement('button');ok.className='mini';ok.textContent='✓';ok.title='保存';
    const cancel=document.createElement('button');cancel.className='mini';cancel.textContent='×';cancel.title='取消';
    item.insertBefore(inp,label);item.insertBefore(ok,label);item.insertBefore(cancel,label);
    inp.focus();inp.select();
    const done=()=>{inp.remove();ok.remove();cancel.remove();renderCandidateBox()};
    ok.onclick=()=>{candidateFixedEdit(i,inp.value);done()};
    cancel.onclick=done;
    inp.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();ok.click()}else if(ev.key==='Escape')cancel.click()};
  });
}
// 关闭后常驻小入口重新打开（不抬高首屏步数）。
function renderCandidateReopen(){
  const el=document.getElementById('candidateReopen');if(!el)return;
  el.classList.toggle('hidden',S.candidateBoxOn!==false);
}

// ---------- 固定词库管理界面（抽屉/面板形态，不新开页面）----------
function openLexicon(){
  let ov=document.getElementById('lexiconOverlay');
  if(!ov){ov=document.createElement('div');ov.className='modal-back open';ov.id='lexiconOverlay';document.body.appendChild(ov)}
  ov.classList.add('open');
  renderLexicon();
}
function closeLexicon(){const ov=document.getElementById('lexiconOverlay');if(ov)ov.remove()}
function renderLexicon(){
  const ov=document.getElementById('lexiconOverlay');if(!ov)return;
  const texts=fixedTexts(),mode=S.candidateSortMode||'custom';
  const shown=fixedOrdered().map(x=>({text:x.text,pos:x.pos,freq:x.freq}));
  const rows=shown.map(x=>{
    const i=x.pos;
    return `<div class="lx-row" data-lx="${i}">
      <button class="lx-fill" data-lxfill="${i}" title="填入输入框">${esc(x.text)}</button>
      ${x.freq?`<span class="lx-freq">常用×${x.freq}</span>`:''}
      <button class="mini" data-lxup="${i}" title="上移（自定顺序）">↑</button>
      <button class="mini" data-lxdown="${i}" title="下移（自定顺序）">↓</button>
      <button class="mini" data-lxedit="${i}" title="编辑">改</button>
      <button class="mini danger" data-lxdel="${i}" title="删除">×</button>
    </div>`;
  }).join('')||'<div class="cd-empty">词库是空的。用下方输入框添加，或从「常用词」一键收纳。</div>';
  // 常用候选收纳区（用户点击动作）
  const hist=historyCandidateFreq().slice(0,10).filter(x=>!texts.includes(x.text));
  const histHtml=hist.length?hist.map(x=>`<button class="lx-collect" data-lxcollect="${esc(x.text)}">＋ ${esc(x.text)} <span>常用×${x.count}</span></button>`).join(''):'<span class="cd-empty">暂无可收纳的常用词</span>';
  ov.innerHTML=`<div class="modal lx-modal">
    <h3>管理固定词库 <button class="icon-btn modal-x" id="lxClose" title="关闭">✕</button></h3>
    <p class="mdsub">只有你自己能增删改。词库最多 ${FIXED_LIMIT} 条；排序只换显示，不改你排的顺序。</p>
    <div class="lx-sort">
      <span>排序：</span>
      <button class="mini ${mode==='custom'?'on':''}" id="lxSortCustom">自定顺序</button>
      <button class="mini ${mode==='freq'?'on':''}" id="lxSortFreq">常用度</button>
      <span class="lx-count">${texts.length}/${FIXED_LIMIT} 条</span>
    </div>
    <div class="lx-list">${rows}</div>
    <div class="lx-add"><input type="text" id="lxNew" placeholder="添加一条常用短语" maxlength="24"><button class="mini primary-act" id="lxAddBtn">＋ 加</button><span class="cd-add-msg" id="lxMsg"></span></div>
    <div class="lx-collect-title">从「常用词」一键收进词库：</div>
    <div class="lx-collect-list">${histHtml}</div>
  </div>`;
  const q=(s)=>ov.querySelector(s),qa=(s)=>ov.querySelectorAll(s);
  q('#lxClose').onclick=closeLexicon;
  ov.onclick=e=>{if(e.target===ov)closeLexicon()};
  q('#lxSortCustom').onclick=()=>{candidateSetSortMode('custom');renderLexicon()};
  q('#lxSortFreq').onclick=()=>{candidateSetSortMode('freq');renderLexicon()};
  qa('[data-lxfill]').forEach(b=>b.onclick=()=>{candidateApply(fixedTexts()[+b.dataset.lxfill]);closeLexicon()});
  qa('[data-lxup]').forEach(b=>b.onclick=()=>candidateFixedMove(+b.dataset.lxup,'up'));
  qa('[data-lxdown]').forEach(b=>b.onclick=()=>candidateFixedMove(+b.dataset.lxdown,'down'));
  qa('[data-lxdel]').forEach(b=>b.onclick=()=>{candidateFixedDel(+b.dataset.lxdel)});
  qa('[data-lxedit]').forEach(b=>b.onclick=e=>{
    const i=+b.dataset.lxedit,row=b.closest('.lx-row'),btn=b;
    const inp=document.createElement('input');inp.type='text';inp.value=fixedTexts()[i]||'';inp.maxLength=24;inp.className='cd-inline-edit';
    const ok=document.createElement('button');ok.className='mini';ok.textContent='✓';
    row.insertBefore(inp,btn);row.insertBefore(ok,btn);btn.classList.add('hidden');inp.focus();inp.select();
    const done=()=>{inp.remove();ok.remove();btn.classList.remove('hidden');renderLexicon()};
    ok.onclick=()=>{candidateFixedEdit(i,inp.value);done()};
    inp.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();ok.click()}else if(ev.key==='Escape')done()};
  });
  const addDo=()=>{
    const ok=candidateFixedAdd(q('#lxNew').value);
    q('#lxMsg').textContent=ok?'已加进词库':'没加进去（可能已满/重复/为空）';if(ok)q('#lxNew').value='';
  };
  q('#lxAddBtn').onclick=addDo;
  q('#lxNew').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addDo()}};
  qa('[data-lxcollect]').forEach(b=>b.onclick=()=>{
    const r=candidateCollectFromHistory(b.dataset.lxcollect);toast(r?`已收纳「${b.dataset.lxcollect}」`:'收纳失败');
  });
}

// 启动：绘制候选区与重开入口（本片段在 manifest 末位，DOM 与工具函数均已就位）
renderCandidateBox();
renderCandidateReopen();
// 重开入口点击绑定（第1条：关→开全程可用）
(function(){
  const el=document.getElementById('candidateReopen');
  if(el)el.onclick=()=>setCandidateBoxOn(true);
})();
