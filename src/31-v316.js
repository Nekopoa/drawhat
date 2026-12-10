// ===== v3.16 界面改版增量层：固定生成条 / 可搜索分组设置页 / 卡面直达入口 =====
// 本片段只做「入口与呈现」的增补，不触碰任何生成、存储逻辑与数据结构。

// ---- P4 固定生成条：与主输入区双向同步，任何滚动位置都能再抽一批 ----
(function bindDock(){
  const dock=document.getElementById('genDock');
  const seed=document.getElementById('seed'),dockSeed=document.getElementById('dockSeed');
  const tModel=document.getElementById('targetModelSel'),dModel=document.getElementById('dockModel');
  const tAr=document.getElementById('targetArSel'),dAr=document.getElementById('dockAr');
  const gen=document.getElementById('genBtn'),dGen=document.getElementById('dockGen');
  if(!dock||!dockSeed||!seed||!gen||!dGen)return;
  // 同步 seed：主->dock 与 dock->主（只同步值，不改数据结构）
  seed.addEventListener('input',()=>{dockSeed.value=seed.value});
  dockSeed.addEventListener('input',()=>{seed.value=dockSeed.value});
  dockSeed.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();dGen.click()}});
  // 选项同步：从主下拉克隆，dock 改动写回主下拉并触发 change
  function syncOptions(){
    if(tModel&&dModel){const cur=tModel.value;dModel.innerHTML=tModel.innerHTML;dModel.value=cur}
    if(tAr&&dAr){const cur=tAr.value;dAr.innerHTML=tAr.innerHTML;dAr.value=cur;if(dAr.value!==cur&&tAr.value)dAr.value=tAr.value}
  }
  if(tModel&&dModel)dModel.addEventListener('change',()=>{tModel.value=dModel.value;tModel.dispatchEvent(new Event('change'))});
  if(tAr&&dAr)dAr.addEventListener('change',()=>{tAr.value=dAr.value;tAr.dispatchEvent(new Event('change'))});
  dock.addEventListener('mouseenter',syncOptions);
  dock.addEventListener('touchstart',syncOptions,{passive:true});
  window.addEventListener('load',syncOptions);
  try{syncOptions()}catch(e){}
  dGen.addEventListener('click',()=>{dockSeed.value=seed.value;syncOptions();gen.click()});
  ui._v316SyncDock=syncOptions;
})();

// ---- P3 可搜索分组设置页：输入关键词定位到分组并高亮命中项 ----
const V316_GROUP_TABS={
  pref:['pref','mem','tired','fav'],       // 偏好与记忆：偏好/记忆/腻了/收藏夹
  flow:['insp','log','prop','search'],     // 灵感与提案：灵感库/输入流水/提案箱/语义检索
  card:['tag','bin','img'],                // 卡片与图片：标签/回收站/图片
  role:['role'],                          // 角色预设
  switch:['ctl']                          // 开关与能力
};
const V316_TAB_LABEL={
  pref:'偏好',mem:'记忆',tired:'腻了',fav:'收藏夹',insp:'灵感库',log:'输入流水',
  prop:'提案箱',search:'语义检索',tag:'标签',bin:'回收站',img:'图片',role:'角色预设',ctl:'开关与能力'
};
(function bindSettingsSearch(){
  const input=document.getElementById('settingsSearch');if(!input||!input.addEventListener)return;
  const hint=document.getElementById('settingsSearchHint');
  let timer=null;
  function clearHi(){document.querySelectorAll('.srch-hit').forEach(el=>el.classList.remove('srch-hit'))}
  function run(){
    const q=(input.value||'').trim().toLowerCase();
    clearHi();
    if(!q){if(hint)hint.textContent='';return}
    // v3.17 Y5：先查是否命中某份模型档案的名字——命中则打开连接弹窗并展开档案区、定位到该档案
    const hitProfile=(S.modelProfiles||[]).find(pf=>String(pf.model||'').toLowerCase().includes(q)||String(pf.name||'').toLowerCase().includes(q));
    if(hitProfile){
      const sb=document.getElementById('setBtn');if(sb&&sb.click)sb.click();
      const fold=document.getElementById('profileFold');if(fold)fold.open=true;
      const rows=document.querySelectorAll('#profileList .profile-item');
      rows.forEach(r=>{if((r.textContent||'').toLowerCase().includes(q))r.classList.add('srch-hit')});
      const hitRow=Array.from(rows).find(r=>r.classList.contains('srch-hit'));
      if(hitRow&&hitRow.scrollIntoView)setTimeout(()=>hitRow.scrollIntoView({block:'center'}),120);
      if(hint)hint.textContent='找到档案：'+hitProfile.model;
      return;
    }
    // 命中 tab 名或容器文本
    let target=null;
    for(const [g,tabs] of Object.entries(V316_GROUP_TABS)){
      for(const t of tabs){
        const label=(V316_TAB_LABEL[t]||t);
        const el=document.getElementById('tab-'+t);
        const text=el?(el.textContent||''):'';
        if(label.toLowerCase().includes(q)||text.toLowerCase().includes(q)){target={g,t};break}
      }
      if(target)break;
    }
    if(target){
      if(typeof switchDrawerTab==='function')switchDrawerTab(target.t);
      const gbtn=document.querySelector('#setGroups button[data-group="'+target.g+'"]');
      if(gbtn)document.querySelectorAll('#setGroups button').forEach(b=>b.classList.toggle('active',b===gbtn));
      const el=document.getElementById('tab-'+target.t);
      if(el){el.querySelectorAll('*').forEach(node=>{if((node.textContent||'').toLowerCase().includes(q)&&node.children.length===0)node.classList.add('srch-hit')});
        if(el.scrollIntoView)el.scrollIntoView({block:'center'});}
      if(hint)hint.textContent='找到：'+(V316_TAB_LABEL[target.t]||target.t);
    }else if(hint){hint.textContent='没找到相关设置';}
  }
  input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(run,180)});
})();

// ---- P2 点名③：「磨」循环卡面直达入口——已配图/已出图时在卡面直接给复盘、配图入口 ----
// 通过包裹 renderCards，在每张卡渲染后补一条直达条；不改任何卡数据与状态逻辑。
(function grindEntries(){
  function injectGrindEntries(){
    const p=P(),wrap=document.getElementById('cards');if(!wrap)return;
    wrap.querySelectorAll('.concept-card[data-card]').forEach(card=>{
      if(card.querySelector('.cc-grind'))return;
      const id=card.getAttribute('data-card');
      const c=p.cards.find(x=>x.id===id);if(!c)return;
      const hasImg=(p.images||[]).some(i=>i.cardId===id);
      const canAttach=c.state==='used'||c.state==='imaged'||c.state==='reviewed'||p.focusId===id||p.secondId===id;
      if(!hasImg&&!canAttach)return;
      const bar=document.createElement('div');bar.className='cc-grind';
      bar.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;padding-top:8px;border-top:1px dashed var(--border)';
      let html='';
      if(canAttach)html+='<button class="mini" data-v316="attach" data-id="'+id+'">⊕ 配图</button>';
      if(hasImg)html+='<button class="mini primary-act" data-v316="review" data-id="'+id+'">↻ 直接复盘这张</button>';
      html+='<span style="font-size:10.5px;color:var(--faint)">在卡面就能进入「磨」，不用翻到工作台找</span>';
      bar.innerHTML=html;card.appendChild(bar);
    });
  }
  document.getElementById('cards').addEventListener('click',e=>{
    const t=e.target.closest('[data-v316]');if(!t)return;
    const id=t.dataset.id;
    if(t.dataset.v316==='attach'){if(typeof attachToCard==='function')attachToCard(id)}
    else if(t.dataset.v316==='review'){if(typeof startReviewFor==='function')startReviewFor(id)}
  });
  // 渲染后立即补入口，并在轮次变化后由 renderAll 再次调用（见 23-lineage.js 末尾挂载）
  try{injectGrindEntries()}catch(e){}
  window._v316InjectGrind=injectGrindEntries;
})();

// ---- P2 #10：语义检索入口升到卡流上方工具条（1 层打开检索面）----
(function addFlowToolbar(){
  const head=document.getElementById('searchSectionHead')||document.querySelector('.section-head');
  if(!head||document.getElementById('flowFindBtn'))return;
  const b=document.createElement('button');b.className='mini';b.id='flowFindBtn';
  b.textContent='🔍 找卡片';
  b.style.marginLeft='6px';
  b.onclick=()=>{
    if(typeof switchDrawerTab==='function')switchDrawerTab('search');
    const d=document.getElementById('drawer');if(d)d.classList.add('open');
    const q=document.getElementById('searchQ');if(q&&q.focus)setTimeout(()=>q.focus(),120);
  };
  head.appendChild(b);
})();

// ---- P2 #9：废弃动作发生处给回收站直达链接 ----
(function addBinLink(){
  const head=document.getElementById('searchSectionHead')||document.querySelector('.section-head');
  if(!head||document.getElementById('flowBinBtn'))return;
  const b=document.createElement('button');b.className='mini';b.id='flowBinBtn';
  b.textContent='🗑 回收站';
  b.style.marginLeft='6px';
  b.onclick=()=>{
    if(typeof switchDrawerTab==='function')switchDrawerTab('bin');
    const d=document.getElementById('drawer');if(d)d.classList.add('open');
  };
  head.appendChild(b);
})();
