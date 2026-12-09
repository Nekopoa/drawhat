// ---------- Render ----------
// P1-5：按流水线状态显隐空阶段——没卡不露图片入口，没图不露复盘，新用户只看到当前该用的部分
function applyStageVisibility(){
  // v3.8：图片区常驻入口已移除（改为按需触发）；复盘 UI 迁入工作台。
  // 这里只负责目标二级条与批量出图入口的按需显隐——生图段未配置时流上看不到批量出图。
  const bg=document.getElementById('batchGenWrap');if(bg)bg.classList.toggle('hidden',!imgConfigured());
}
function renderAll(){
  renderCards();renderImages();renderStats();renderSeries();renderTargetBar();applyStageVisibility();
  renderClaimHint();renderBin();syncBiasUI();syncCollisionUI();renderGenBehavior();
  // 复盘只在工作台里渲染（数据不动）
  if(ui.view==='wb')renderWorkbench();
  else{const rc=document.getElementById('reviewContent');if(rc)rc.innerHTML=''}
}

function renderStats(){
  const p=P();
  const used=p.cards.filter(c=>c.state==='used').length;
  const imaged=p.cards.filter(c=>c.state==='imaged').length;
  document.getElementById('statRow').innerHTML=
    `<span class="stat">概念 ${p.cards.length}</span><span class="stat">已取用 ${used}</span><span class="stat">已出图 ${imaged}</span>`;
  document.getElementById('batchBadge').textContent=p.cards.length+' 张';
  // v3.1：本批真实 token 用量（无 usage 或演示模式则不显示，绝不估算）；实际使用模型留痕
  const urow=document.getElementById('usageRow');
  const last=(p.batchLog||[]).slice(-1)[0];
  if(!last||!last.usage||!Object.keys(last.usage).length||S.mode!=='api'){
    urow.innerHTML='';
  }else{
    const parts=Object.values(last.usage).map(u=>{
      const amt=usageAmount(u.model,u.total);
      const detail=(u.prompt!==null&&u.completion!==null)?` · 输入${u.prompt}/输出${u.completion}`:'';
      const money=amt?` · ≈ ¥${amt.amount.toFixed(4)}（单价 ${amt.price}）`:' · 未填单价';
      return `<span class="stat" title="实际模型 ${esc(u.model)}">🪙 ${u.total} tokens${detail}${money}</span>`;
    });
    const md=last.models&&last.models.lang?` · 模型 ${esc(last.models.lang.model)}${last.models.lang.role==='backup'?'(备)':''}`:'';
    const sw=last.switched?`<span class="stat" style="color:var(--accent2)">主模型失败，已自动切换到备用模型</span>`:'';
    urow.innerHTML=parts.join('')+`<span class="stat" style="opacity:.7">${md}</span>`+sw;
  }
  // v3.4：出图入口明示当前档案（有名字有来源），无档案给提示
  const ib=document.getElementById('imgProfileBadge');
  if(ib){const pf=profileForImg();
    ib.innerHTML=pf?`当前模型档案：<b style="color:var(--accent2)">${esc(pf.model)}</b>（来源：${esc(pf.source||'未标')}）`
      :`当前生图模型还没有档案 · <a href="#" id="imgProfileHint" style="color:var(--accent2)">去设置里建一份</a>`;
    const hint=document.getElementById('imgProfileHint');
    if(hint)hint.onclick=e=>{e.preventDefault();document.getElementById('setBtn').click();
      setTimeout(()=>{const g=document.getElementById('profileGroup');if(g){g.scrollIntoView({behavior:'smooth',block:'start'});g.parentElement.open=true}},80)};
  }
}
// 三层人类面渲染：钩子行（突出）+ 画面句 + 4 槽位标签。可见正文≤90字。
// 合并显示：钩子与画面句开头重复时，画面句去掉重复前缀（同一句只出现一次）
function dedupeLayersText(hook,image){
  const h=(hook||'').trim(),im=(image||'').trim();
  let n=0;while(n<h.length&&n<im.length&&h[n]===im[n])n++;
  if(n>=4){const rest=im.slice(n).replace(/^[，。、\s]+/,'');if(rest.length>=8)return{hook:h,image:rest}}
  return{hook:h,image:im};
}
function layersHTML(c){
  ensureLayers(c);
  const t=dedupeLayersText(c.layers.hook,c.layers.image);
  const maxTags=COMPLEXITY[currentComplexity()].maxTags;
  const tags=SLOT_TAG_ORDER.filter(k=>maxTags>=4||k!=='light').map(k=>c.layers.tags&&c.layers.tags[k]?`<span class="layer-tag">${SLOT_TAG_CN[k]}·${esc(c.layers.tags[k])}</span>`:'').filter(Boolean).join('');
  return `<div class="layer-hook">${esc(t.hook)}</div>
    <p class="cc-prose layer-image">${esc(t.image)}</p>
    <div class="layer-tags">${tags}</div>`;
}
// v3.7：卡面原文段（给机器读的完整提示词），折叠显示，不增加主按钮预算
function origBlockHTML(c){
  const pt=(c.promptText||'').trim();if(!pt)return '';
  const born=c.promptTarget||'generic';
  const bornCard=resolveDialectCard(born);
  const bornName=born==='generic'?'通用版':(bornCard?bornCard.model:born);
  return `<details class="more-sub orig-block"><summary>提示词原文（出生：${esc(bornName)}）▸</summary>
    <div class="orig-text">${esc(pt)}</div></details>`;
}
// 体检建议卡面板：只列风险，逐条给一键改写与忽略；不自动改、不评好坏
// 水面/倒影：按目标模型能力给中性信息条，不当雷区、不警告（v3.0 附则）。仅在模型名已知不擅长倒影时出现。
function reflectionNoteHTML(c){
  const m=(S.imgModel||'').toLowerCase();
  const weak=/sd1|sd2|sdxl|stable.diffusion|flux/.test(m); // 已知在复杂倒影上较易出问题的开模型；未知/擅长则不出现
  const hasWater=/积水|水面|倒影|反光|镜面/.test((c.prose||'')+' '+((c.layers&&c.layers.image)||''));
  if(!(weak&&hasWater))return '';
  return `<div class="reflection-note">ⓘ 此构图效果因模型而异：水面/倒影在你的目标模型上可能出现人物与倒影融合，强模型则能出惊艳镜面效果。这是模型能力差异，不是写法错误——按你的模型实测判断即可。</div>`;
}
function checkPanelHTML(c){
  const hits=ui.checkHits[c.id]||checkCard(c);
  const note=reflectionNoteHTML(c);
  if(!hits.length)return `<div class="check-panel"><div class="check-head">🩺 可执行性体检</div><div class="check-empty">✓ 未发现明显"画不出来"的写法（仅查可执行性，不评内容好坏）</div>${note}</div>`;
  const lvName={high:'高',mid:'中',low:'低',effect:'中'};
  return `<div class="check-panel">
    <div class="check-head">🩺 可执行性体检 · ${hits.length} 处风险（可逐条采纳，不采纳就不存在）</div>
    ${hits.map((h,i)=>`<div class="check-item">
      <span class="check-lv ${h.level==='mid'&&h.kind==='effect'?'effect':h.level}">${lvName[h.level]}</span><span class="check-quote">「${esc(h.quote)}」</span> ${esc(h.why)}
      <span class="check-fix">建议：${esc(h.fix.slice(0,90))}${
        h.fixSrc==='llm'?'<span class="check-src llm">模型改写</span>':
        h.fixSrc==='unavailable'?'<span class="check-src local">改写位：LLM 不可用，此为规则草稿</span>':
        h.needsLLM?'<span class="check-src local">改写位：模型改写中…</span>':''
      }</span>
      <span class="check-actions">
        <button class="mini" data-act="check-adopt" data-id="${c.id}" data-idx="${i}">✓ 采纳改写</button>
        <button class="mini" data-act="check-ignore" data-id="${c.id}" data-idx="${i}">忽略</button>
      </span>
    </div>`).join('')}
    ${note}
  </div>`;
}
// 卡面只留一层人话备注：诚实标记 + 用户真的设置过的留意项；内部语义不上卡面
function humanMetaHTML(c){
  const m=c.meta||{},out=[];
  if(m.fallback)out.push('<span class="meta-chip warn">本地兜底 · 非模型产出</span>');
  const notes=[];
  if(m.dims&&m.dims.length)notes.push('留意了：'+m.dims.map(x=>String(x).split(':').pop()).join('、'));
  if(m.locked&&m.locked.length)notes.push('锁住了：'+m.locked.join('、'));
  if(m.preset)notes.push('方向：'+m.preset);
  if(notes.length)out.push('<span class="meta-chip">'+esc(notes.join(' · '))+'</span>');
  return out.length?`<div class="cc-meta">${out.join('')}</div>`:'';
}
// 来历行：只告诉用户这张从哪张改来、改了什么；父子关系数据不动
function cardLineageHTML(c){
  if(!c.parentId)return '';
  const par=P().cards.find(x=>x.id===c.parentId);
  // v3.8.1：与导图连线同源取数——改图子卡继承了父卡 relLabel，不能拿它当本次动作
  const why=lineageActionOf(c).source||'改了一处';
  return `<div class="cc-origin">由《${esc(par?par.title:'上一张')}》改来 · ${esc(why)} <a href="#" data-act="viewparent" data-id="${c.parentId}">看上一张</a></div>`;
}
// v3.8：卡面内部 HTML（流与工作台共用，工作台不重复实现深活）
function cardInnerHTML(c){
  const p=P();
  return `
      <div class="cc-top">
        <button class="focus-star ${p.focusId===c.id?'on':''}" data-act="focus" data-id="${c.id}" title="${p.focusId===c.id?'取消主攻':'圈为主攻：出图/改图/复盘默认对着它'}" style="margin-right:auto">${p.focusId===c.id?'★':'☆'}</button>
        ${p.focusId===c.id?'<span class="focus-flag">主攻</span>':''}
        ${p.secondId===c.id?'<span class="focus-flag second">副攻</span>':''}
        <span class="slot-tag slot-${c.slot}">${SLOT_LABEL[c.slot]}</span>
        <span class="state-tag">${STATE_LABEL[c.state]}</span>
        <span class="cc-corner">
          ${(c.state==='used'||p.focusId===c.id||p.secondId===c.id)?`<button class="cc-icon attach" data-act="attach" data-id="${c.id}" title="给这张卡配图">⊕</button>`:''}
          <button class="cc-icon discard" data-act="discard-x" data-id="${c.id}" title="废弃这张（可撤销）">✕</button>
        </span>
      </div>
      ${cardBadgesHTML(c)}
      ${cardLineageHTML(c)}
      <h3 class="cc-title">${esc(c.title)}</h3>
      <div class="cc-layers">${layersHTML(c)}</div>
      ${origBlockHTML(c)}
      ${humanMetaHTML(c)}
      <div class="cc-actions">
        <button class="mini primary-act" data-act="copy" data-id="${c.id}">⧉ 复制</button>
        <button class="mini primary-act" data-act="gen" data-id="${c.id}">🎨 生图</button>
        <button class="mini" data-act="enter-wb" data-id="${c.id}">${p.focusId===c.id||p.secondId===c.id?'↗ 进工作台':'◎ 继续改这张'}</button>
        <button class="mini" data-act="more" data-id="${c.id}" style="margin-left:auto">⋯ 更多</button>
        <div class="cc-more">
          <button class="mini" data-act="copy-more" data-id="${c.id}">换个版本复制…</button>
          ${ui.undoOriginal&&ui.undoOriginal.id===c.id?'<button class="mini" data-act="undo-original" data-id="'+c.id+'">↺ 撤销原文替换</button>':''}
          <button class="mini" data-act="reroll" data-id="${c.id}">留住我选的，其余重写</button>
          <button class="mini" data-act="preview" data-id="${c.id}">看最终提示词</button>
          <button class="mini" data-act="check" data-id="${c.id}">检查能不能画出来</button>
          <button class="mini" data-act="second" data-id="${c.id}">${p.secondId===c.id?'取消副攻':'设为副攻'}</button>
          <button class="mini" data-act="fav" data-id="${c.id}">🔖 ${isFavorited(c.id)?'取消收藏':'收起来'}</button>
          <details class="more-sub"><summary>✦ 存进灵感库 ▸</summary>
            <div class="rel-tune-row" style="flex-wrap:wrap">
              <input class="insp-card-text" data-id="${c.id}" value="${escAttrVal(inspirationCandidate(c))}" placeholder="改一改再存（只存这一个片段）" style="flex:1;min-width:130px">
              <select class="insp-card-cat" data-id="${c.id}">${INSPIRATION_CATS.map(x=>`<option>${x}</option>`).join('')}</select>
              <button class="mini" data-act="insp-card-save" data-id="${c.id}">存入</button>
            </div>
          </details>
          <details class="more-sub"><summary>😮‍💨 这个组合腻了 ▸</summary>
            <div class="rel-tune-row" style="flex-wrap:wrap">
              <input class="tired-card-text" data-id="${c.id}" value="${escAttrVal(tiredCandidate(c))}" placeholder="主体 × 场景，可改" style="flex:1;min-width:130px">
              <select class="tired-card-term" data-id="${c.id}"><option value="temp">暂时 7 天</option><option value="long">长期</option></select>
              <select class="tired-card-scope" data-id="${c.id}"><option value="global">全局</option><option value="project">只限本项目</option></select>
              <button class="mini" data-act="tired-card-add" data-id="${c.id}">记入</button>
            </div>
          </details>
          <button class="mini" data-act="enter-wb" data-id="${c.id}">↗ 在工作台打开（临时页签）</button>
          <details class="more-sub"><summary>更 X 一点 ▸</summary>
            <div class="rel-tune-row">${REL_TUNES.map(t=>`<button class="mini rel-tune" data-act="rtune" data-id="${c.id}" data-key="${t.key}">${t.label}</button>`).join('')}</div>
          </details>
          <details class="more-sub"><summary>这张锁住哪些 ▸</summary>
            <div class="lock-sub">${DIMS.map(d=>`<span class="lock-chip ${c.locks.includes(d)?'locked':''}" data-act="lock" data-id="${c.id}" data-dim="${d}">${d}${c.locks.includes(d)?'🔒':''}</span>`).join('')}</div>
          </details>
        </div>
      </div>
      ${(p.images||[]).some(i=>i.cardId===c.id)||c.state==='reviewed'||c.state==='final'
        ?`<div class="cc-finalize"><span>满意这张了？</span><button class="mini" data-act="final" data-id="${c.id}">就它了 · 存成作品</button></div>`:''}
      ${ui.checkOpen[c.id]?checkPanelHTML(c):''}`;
}
// v3.8：流里主攻/副攻卡只留状态徽标，不再展开图与复盘块（图/复盘都在工作台）
function cardBadgesHTML(c){
  const p=P(),out=[];
  // v3.9：只给碰撞落点卡标注来源，不冒充其他卡也用了配料
  if(c.meta&&c.meta.inspiration&&c.meta.inspiration.length)out.push('<span class="cc-badge-mini">✦ 灵感来自你的灵感库：'+esc(c.meta.inspiration.join('、'))+'</span>');
  if((p.images||[]).some(i=>i.cardId===c.id))out.push('<span class="cc-badge-mini">🖼 已出图</span>');
  if(c.state==='reviewed')out.push('<span class="cc-badge-mini">↻ 已复盘</span>');
  if(c.state==='final')out.push('<span class="cc-badge-mini">✓ 已定案</span>');
  if(c.promptText&&c.promptTarget&&c.promptTarget!==c.bornTarget&&c.bornTarget)out.push('<span class="cc-badge-mini">✎ 原文已改</span>');
  // v3.15 D：惊喜位分歧源小字标注（定向任务无）
  if(c.slot==='surprise'&&c.meta&&c.meta.surpriseSource)out.push('<span class="cc-badge-mini">✧ 惊喜位分歧源：'+esc(SURPRISE_SRC_CN[c.meta.surpriseSource.kind]||c.meta.surpriseSource.kind)+' · '+esc(String(c.meta.surpriseSource.detail||'').slice(0,28))+'</span>');
  // v3.15 B：相似度标记只提示，点开看撞了什么，重抽须用户点
  if(c.meta&&c.meta.similarTo&&c.meta.similarTo.length){
    const n=c.meta.similarTo.length;
    out.push(`<span class="cc-badge-mini warn">⚠ 与近窗 ${n} 张相似 <a href="#" data-act="sim-detail" data-id="${c.id}">看撞了什么</a> <button class="mini" data-act="sim-reroll" data-id="${c.id}">重抽这张</button></span>`);
  }
  // v3.15 E：生成后按同一口径粗计总量，偏离所选档位只提示
  const cxNote=cxDensityNote(c);
  if(cxNote)out.push('<span class="cc-badge-mini">'+esc(cxNote)+'</span>');
  return out.length?`<div class="cc-badges">${out.join('')}</div>`:'';
}