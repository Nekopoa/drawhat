// ===== v3.8 卡工作台：整页视图，五区深活 =====
function wbFocusTabsHTML(p){
  const tabs=[];
  // 主攻固定页签
  if(p.focusId){tabs.push(`<button class="wb-tab ${ui.wbActive===p.focusId?'active':''}" data-wbtab="${p.focusId}">★ ${esc((p.cards.find(c=>c.id===p.focusId)||{}).title||'主攻')}</button>`)}
  else tabs.push(`<button class="wb-tab empty-tab" data-act="wb-goto-set" data-kind="focus">＋ 主攻空位 · 去流里圈</button>`);
  // 副攻固定页签
  if(p.secondId){tabs.push(`<button class="wb-tab ${ui.wbActive===p.secondId?'active':''}" data-wbtab="${p.secondId}">☆ 副攻 · ${esc((p.cards.find(c=>c.id===p.secondId)||{}).title||'副攻')}</button>`)}
  else tabs.push(`<button class="wb-tab empty-tab" data-act="wb-goto-set" data-kind="second">＋ 副攻空位 · 去流里圈</button>`);
  // 临时打开的其他卡页签（可关）
  ui.wbTabs.forEach(t=>{
    if(t.id===p.focusId||t.id===p.secondId)return;
    const c=p.cards.find(x=>x.id===t.id);if(!c)return;
    tabs.push(`<button class="wb-tab ${ui.wbActive===t.id?'active':''}" data-wbtab="${t.id}">${esc(c.title)} <span class="wbt-x" data-wbtabclose="${t.id}" title="关闭页签">×</span></button>`);
  });
  return tabs.join('');
}
function renderWorkbench(){
  const p=P();
  const tabsEl=document.getElementById('wbTabs');const body=document.getElementById('wbBody');
  if(!tabsEl||!body)return;
  if(!ui.wbActive||!p.cards.some(c=>c.id===ui.wbActive)){
    const first=p.focusId||p.secondId||ui.wbTabs[0]||(p.cards.find(c=>c.state!=='discarded')||{}).id;
    if(first){ui.wbActive=(first.id||first);ensureWbTab(ui.wbActive)}
    else{body.innerHTML='<div class="empty">还没有卡可进工作台：先回抽卡流抽一批。</div>';tabsEl.innerHTML='';return}
  }
  const c=p.cards.find(x=>x.id===ui.wbActive);if(!c){body.innerHTML='<div class="empty">这张卡已不在。</div>';return}
  tabsEl.innerHTML=wbFocusTabsHTML(p);
  tabsEl.querySelectorAll('[data-wbtab]').forEach(b=>b.onclick=e=>{
    if(e.target.closest('[data-wbtabclose]')){e.stopPropagation();closeWbTab(b.dataset.wbtab);return}
    toggleWbTab(b.dataset.wbtab);
  });
  tabsEl.querySelectorAll('[data-wbtabclose]').forEach(x=>x.onclick=e=>{e.stopPropagation();closeWbTab(x.dataset.wbtabclose)});
  tabsEl.querySelectorAll('[data-act="wb-goto-set"]').forEach(b=>b.onclick=()=>{
    toast('回抽卡流点卡上的 ☆ 星标圈主攻/副攻，再进工作台');leaveWorkbench();
  });
  // 确保复盘数据（图到即可复盘）——v3.8.1：有在途请求就不补发，避免手动重发多花一次调用
  const hasImg=(p.images||[]).some(i=>i.cardId===c.id);
  if(hasImg&&!ui.reviewData&&!isReviewInFlight(c)){const rc=rvCfg();if(S.mode==='api'&&rc.key)apiReview(c,rc);else ui.reviewData=demoReview(c)}

  const cardWB=cardInnerHTML(c).replace(/data-act="enter-wb"/g,'data-act="noop"');
  const imgs=(p.images||[]).filter(i=>i.cardId===c.id);
  const imgHTML=imgs.length?imgs.map(i=>`<div class="wb-shot"><img src="${i.src}" data-full="${i.src}" alt="${esc(i.name)}"><div class="ws-tag">${esc(i.name)}</div></div>`).join('')
    :'<div class="empty" style="padding:16px">这张卡还没有图。点「🎨 生图」出一张，或点「⊕ 配图」把外面的图归进来。</div>';
  const lineageOpen=!!ui.wbLineageOpen[c.id];
  body.innerHTML=`
    <section class="wb-sec" id="wbConcept">
      <h3>① 概念与原文 <span class="wb-sec-sub">选、复制、重写、相对调、体检——一卡的全部文字活</span>
        <button class="mini" id="wbCheckBtn" title="对当前卡执行可执行性体检">🩺 体检这张</button></h3>
      <div class="concept-card ${ui.selected===c.id?'sel':''}" data-card="${c.id}">${cardWB}</div>
      <div class="wb-purpose-bar" id="wbPurposeBar"></div>
    </section>
    <section class="wb-sec" id="wbImages">
      <h3>② 图区 <span class="wb-sec-sub">出图 / 配图 / 成图 / 改图轮次 / 全屏</span></h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <button class="mini primary-act" data-act="gen" data-id="${c.id}">🎨 生图</button>
        <button class="mini" data-act="attach" data-id="${c.id}">⊕ 配图（拖放/粘贴/选文件）</button>
      </div>
      <div class="wb-images" id="wbImgGrid">${imgHTML}</div>
      ${editRoundsHTML(c)}
    </section>
    <section class="wb-sec" id="wbReview">
      <h3>③ 复盘 <span class="wb-sec-sub">对上的 / 跑偏的 / 意外好的 · 采纳一条改一处，改完再复盘</span></h3>
      <div class="review-box" id="reviewSection">
        <button class="icon-btn" id="reviewBtn" style="margin-bottom:10px">↻ 重新复盘这张</button>
        <div class="empty" id="reviewEmpty">这张卡还没有配图。配图或出图后即可复盘。</div>
        <div id="reviewContent" class="hidden"></div>
      </div>
    </section>
    <section class="wb-sec" id="wbLineage">
      <h3>④ 历程导图 <span class="wb-sec-sub">从哪来、改了什么，是保险不是货架</span>
        <button class="mini" id="wbLineageToggle">${lineageOpen?'收起':'展开'}导图 ▸</button></h3>
      <div id="wbLineageBody" class="${lineageOpen?'':'hidden'}">${lineageOpen?lineageHTML(c):''}</div>
    </section>
    <section class="wb-sec" id="wbFinish">
      <h3>⑤ 收尾 <span class="wb-sec-sub">定案 / 导出作品包</span></h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="mini" data-act="final" data-id="${c.id}">${c.state==='final'?'✓ 已定案':'就它了 · 定案'}</button>
        <button class="mini" id="wbExportBtn">⬇ 导出作品包</button>
      </div>
    </section>`;
  // v3.14 D 项：用途点选条（标注，用户点选存卡上，不改正文）
  if(typeof renderPurposeBar==='function')renderPurposeBar(c);
  // 复盘区内容交给原 renderReview（数据语义不变）
  renderReview();
  // v3.14.1 第13条：①区直达体检按钮——对当前卡执行同一套体检（与卡片「⋯更多→检查能不能画出来」同源），原入口保留。
  const wbc=document.getElementById('wbCheckBtn');if(wbc)wbc.onclick=()=>{
    ui.checkOpen[c.id]=!ui.checkOpen[c.id];
    if(ui.checkOpen[c.id]){ui.checkHits[c.id]=checkCard(c);if(typeof enrichCheckLLM==='function')enrichCheckLLM(c.id)}
    renderWorkbench();
    toast(ui.checkOpen[c.id]?'已对这张卡做体检':'已收起体检结果');
  };
  // v3.8.1：手动重发一次只发一次——不走 renderWorkbench 的自动复盘补发，且带在途保护
  const rb=document.getElementById('reviewBtn');if(rb)rb.onclick=()=>{
    ui.reviewData=null;ui.reviewError=null;
    const rc2=rvCfg();
    if(S.mode==='api'&&rc2.key)apiReview(c,rc2,true);
    else{ui.reviewData=demoReview(c);renderReview()}
  };
  // 导图开关
  const lt=document.getElementById('wbLineageToggle');
  if(lt)lt.onclick=()=>{ui.wbLineageOpen[c.id]=!ui.wbLineageOpen[c.id];renderWorkbench()};
  // 成图全屏
  body.querySelectorAll('.wb-shot img').forEach(im=>im.onclick=()=>{
    const ov=document.createElement('div');ov.className='modal-back open';
    ov.innerHTML=`<div class="modal" style="max-width:92vw"><img src="${im.src}" style="max-width:100%;max-height:78vh;border-radius:10px"><div class="modal-foot"><button class="mini" id="fsClose">关闭</button></div></div>`;
    document.body.appendChild(ov);ov.querySelector('#fsClose').onclick=()=>ov.remove();ov.onclick=e=>{if(e.target===ov)ov.remove()};
  });
  const ex=document.getElementById('wbExportBtn');if(ex)ex.onclick=()=>document.getElementById('pkgBtn').click();
  // noop：工作台里"进工作台"按钮已失效
  body.querySelectorAll('[data-act="noop"]').forEach(b=>{b.textContent='✓ 已在工作台';b.disabled=true});
  if(lineageOpen)bindLineage();
}