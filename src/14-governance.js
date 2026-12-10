// ---------- Governance ----------
function maybePropose(seed){
  const p=P();
  const key=seed.split(/[，,、。\s]+/).filter(Boolean)[0];
  if(!key)return;
  const exists=p.prefs.some(x=>x.name.includes(key));
  if(exists)return;
  const now=Date.now();
  const pr={id:uid(),name:`常画「${key}」`,src:'提议学习',on:false,strength:50,baseStrength:50,permanent:false,createdAt:now,lastHitAt:now,faded:false,expired:false,proposed:true};
  p.prefs.push(pr);save();renderGovernance();
}
function addPref(){
  const name=prompt('偏好名称（例如：偏爱夜景 / 低机位）');if(!name)return;
  const now=Date.now();
  P().prefs.push({id:uid(),name,src:'手动设置',on:true,strength:50,baseStrength:50,permanent:true,createdAt:now,lastHitAt:now,faded:false,expired:false,proposed:false});
  save();renderGovernance();toast('已添加偏好');
}
// ---------- 失败记忆（绑定模型，模型变更后待复核）----------
function currentModels(){return [S.imgModel,S.apiModel].filter(Boolean)}
function addMemFail(){
  const text=document.getElementById('memFailText').value.trim();if(!text){toast('先写失败现象');return}
  const model=document.getElementById('memFailModel').value.trim()||S.imgModel||'未指定模型';
  P().memFails.push({id:uid(),text,model,createdAt:Date.now(),review:false});
  document.getElementById('memFailText').value='';
  archiveOverflowIn(P());save();renderGovernance();toast('已记入失败记忆（绑定 '+model+'）');
}
function recheckMemFails(){
  const models=currentModels();let changed=false;
  P().memFails.forEach(x=>{
    if(x.review)return; // 已待复核的不重复标
    // 绑定模型已不在当前使用的模型列表里 → 视为模型升级，标灰待复核
    if(x.model&&x.model!=='未指定模型'&&models.length&&!models.includes(x.model)){x.review=true;changed=true}
  });
  if(changed){save();toast('有失败记忆因模型变更已标灰待复核');}
  return changed;
}
function memFailKeep(id){
  const x=P().memFails.find(y=>y.id===id);if(!x)return;
  x.model=S.imgModel||x.model;x.review=false;x.createdAt=Date.now();
  save();renderGovernance();toast('已确认仍有效，重新绑定到当前生图模型');
}
function memFailDel(id){const p=P();p.memFails=p.memFails.filter(x=>x.id!==id);save();renderGovernance()}
function logBadAsMemFail(i){
  const txt=ui.reviewData&&ui.reviewData.bad&&ui.reviewData.bad[i];if(!txt)return;
  const model=S.imgModel||S.apiModel||'未指定模型';
  P().memFails.push({id:uid(),text:txt,model,createdAt:Date.now(),review:false});
  archiveOverflowIn(P());save();toast('已记入失败记忆（绑定 '+model+'）→ 可在设置 → 我的偏好 → 记忆里查看');
}
function togglePref(id){const x=P().prefs.find(p=>p.id===id);if(x){x.on=!x.on;save();renderGovernance()}}
function setStrength(id,v){const x=P().prefs.find(p=>p.id===id);if(x){
  x.strength=+v;x.baseStrength=+v;x.lastHitAt=Date.now();x.faded=false;x.expired=false; // 手动调强度 = 重新确认，重置老化
  save();renderGovernance();
}}
function renewPref(id){const x=P().prefs.find(p=>p.id===id);if(x){x.on=true;x.strength=x.baseStrength;x.lastHitAt=Date.now();x.faded=false;x.expired=false;save();renderGovernance();toast('已恢复这条偏好')}}
function acceptOldProposal(id){const x=P().prefs.find(p=>p.id===id);if(x){x.proposed=false;x.on=true;x.lastHitAt=Date.now();x.baseStrength=x.strength;x.faded=false;x.expired=false;save();renderGovernance();toast('已钉成偏好')}}
function delPref(id){const p=P();p.prefs=p.prefs.filter(x=>x.id!==id);save();renderGovernance()}
// 上下文预算条渲染
function ctxMeterHTML(approx,budget,memLen,activeN,prefN,over){
  const warn=over?'<span style="color:#d94b55;font-weight:600">⚠ 记忆/经验已超发送预算，新记的内容可能不会发给模型，建议压缩旧记录。</span>':'<span>在预算内，内容都会发给模型。</span>';
  const pct=Math.min(100,Math.round(approx/budget*100));
  return '<b style="font-size:12px">每批发送量</b>：约 '+approx+' 字 / 上限 '+budget+' 字 '
    +'<span style="opacity:.7">（记忆 '+memLen+' · 经验 '+activeN+' 条 · 偏好 '+prefN+' 条）</span>'
    +'<div class="bar"><i style="width:'+pct+'%"></i></div>'+warn;
}
// 留档原文单条渲染
function archiveItemHTML(a){
  const kind=a.kind==='fails'?'失败记录':'记忆';
  return '<div class="archive-item"><div style="font-size:11px;color:var(--muted)">'+kind+' · '
    +new Date(a.at).toLocaleString('zh-CN')+(a.demo?' · 演示占位':'')+'</div>'
    +'<pre>'+esc(a.text.slice(0,200))+'</pre><div class="ar-actions">'
    +'<button class="mini" data-act="archive-view" data-id="'+a.id+'">查看原文</button>'
    +'<button class="mini" data-act="archive-restore" data-id="'+a.id+'">↺ 恢复到记忆</button></div></div>';
}
// 失败记忆单条渲染（独立函数，避免深层三元嵌套）
function memFailItemHTML(x){
  const cls='pref-item'+(x.archived?' mem-archived':'');
  const style=x.review?'opacity:.55;border-style:dashed':'';
  let tail='';
  if(x.archived){
    tail='<div class="note" style="color:var(--accent2);margin-top:4px">已归档，不占发送预算。</div><div style="margin-top:6px">'
      +'<button class="mini" data-act="mfrestore" data-id="'+x.id+'">↺ 恢复为在用</button> '
      +'<button class="mini" data-act="mfdel" data-id="'+x.id+'">删除</button></div>';
  }else if(x.review){
    tail='<div class="note" style="color:var(--accent2);margin-top:4px">⚠ 模型已变更，这条还成立吗？</div><div style="margin-top:6px">'
      +'<button class="mini" data-act="mfkeep" data-id="'+x.id+'">仍有效</button> '
      +'<button class="mini" data-act="mfdel" data-id="'+x.id+'">已失效·删除</button></div>';
  }else{
    tail='<button class="mini" data-act="mfdel" data-id="'+x.id+'" style="margin-top:6px">删除</button>';
  }
  return '<div class="'+cls+'" style="'+style+'"><div style="font-size:12px;line-height:1.5">'+esc(x.text)+'</div>'
    +'<div class="note" style="margin-top:4px">绑定：'+esc(x.model)+' · '+new Date(x.createdAt).toLocaleDateString('zh-CN')
    +(x.archived?' · 已留档（不发给模型）':'')+'</div>'+tail+'</div>';
}
// ===== v3.4 模型档案：导入预览 / 手动建档 / 列表 / 蒸馏 =====
let profileDraft=null; // 待确认的档案 {profile, mode:'new'|'edit', preview}
function profileActiveHTML(){
  const lp=profileForLang(),ip=profileForImg();
  const one=(role,pf,model)=>{
    if(!pf)return `<div class="pa-row"><b>${role}</b> · 模型 <code>${esc(model||'未填')}</code> <span style="color:var(--faint)">→ 还没有档案</span></div>`;
    return `<div class="pa-row"><b>${role}</b> · 模型 <code>${esc(model||'')}</code> → <span style="color:var(--accent2)">${esc(pf.model)}</span> <span class="pa-src">来源：${esc(pf.source||'未标')}</span></div>`;
  };
  return one('写提示词',lp,S.apiModel)+one('生图',ip,S.imgModel);
}
function refreshProfileUI(){
  const act=document.getElementById('profileActive');
  if(act)act.innerHTML=profileActiveHTML();
  const badge=document.getElementById('profileMatchBadge');
  if(badge){const ip=profileForImg();badge.textContent=ip?`当前档案：${ip.model}`:'当前：无档案'}
  const cnt=document.getElementById('profileCount');
  if(cnt)cnt.textContent='共 '+((S.modelProfiles||[]).length)+' 份';
  renderProfileList();
  // 蒸馏入口：生图模型在用失败记录 ≥5 条
  const model=S.imgModel||'';
  const n=(P().memFails||[]).filter(x=>!x.review&&!x.archived&&(x.model||'')===model).length;
  const db=document.getElementById('profileDistillBtn');if(db)db.classList.toggle('hidden',n<5);
}
function renderProfileList(){
  const el=document.getElementById('profileList');if(!el)return;
  const pf=S.modelProfiles||[];
  if(!pf.length){el.innerHTML='<div class="note">还没有档案。可导入一份调研结果，或手动新建。</div>';return}
  el.innerHTML=pf.map(x=>{
    const sm=profileSummary(x);
    const onLang=profileForLang()&&profileForLang().id===x.id, onImg=profileForImg()&&profileForImg().id===x.id;
    const badges=[onLang?'<span class="pa-src">写提示词在用</span>':'',onImg?'<span class="pa-src">生图在用</span>':''].filter(Boolean).join('');
    const lows=(x.weaknesses||[]).filter(w=>w.confidence==='low');
    return `<div class="profile-item ${onLang||onImg?'active':''}">
      <div class="pf-head"><b>${esc(x.model)}</b>${badges}<span class="pa-src">来源：${esc(x.source||'未标')}</span></div>
      <div class="pf-line">读提示词：${sm.fam} · ${sm.len}（约 ${x.maxWords} 词）· 开头权重 ${{high:'高',normal:'一般'}[x.leadWeight]||x.leadWeight} · 否定：${sm.neg} · 中文：${sm.cn} · 默认档：${sm.cx}</div>
      ${x.dialect?`<div class="pf-line">出口写法：${DIALECT_FAM_CN[x.dialect.family]||x.dialect.family} · 负面 ${{separate:'独立段',flag:'--no',positive:'正面改写',none:'结尾句'}[x.dialect.negative]||x.dialect.negative} · 可信度 ${{high:'高',mid:'中',low:'低'}[x.dialect.confidence]||'低'}${isStaleDialect(x.dialect.checkedAt)?' · <span style="color:var(--accent2)">建议复核（核对于 '+esc(x.dialect.checkedAt)+'）</span>':''}</div>`:''}
      ${(x.weaknesses||[]).filter(w=>w.confidence!=='low').length?`<div class="pf-line">体检会提醒（${(x.weaknesses||[]).filter(w=>w.confidence!=='low').length} 条）：${esc((x.weaknesses||[]).filter(w=>w.confidence!=='low').map(w=>w.claim).join('；'))}</div>`:''}
      ${lows.length?`<div class="pf-line" style="color:var(--faint)">仅此页可见（低可信 ${lows.length} 条，不进体检）：${esc(lows.map(w=>w.claim+'（'+w.source+'）').join('；'))}</div>`:''}
      ${x.notes?`<div class="pf-line" style="color:var(--faint)">备注：${esc(x.notes.slice(0,120))}</div>`:''}
      <div class="pf-actions"><button class="mini" data-pf="edit" data-id="${x.id}">编辑</button><button class="mini danger" data-pf="del" data-id="${x.id}">删除</button></div>
    </div>`;
  }).join('');
}
function profilePreviewHTML(pf){
  const sm=profileSummary(pf);
  return `<div class="compress-proposal">
    <div class="cp-label">档案预览 · ${esc(pf.model)} · 来源：${esc(pf.source||'未标')}</div>
    <div class="pf-line">这个模型怎么读提示词：<b>${sm.fam}</b>，认真读${sm.len}（约 ${pf.maxWords} 词），开头权重${{high:'高',normal:'一般'}[pf.leadWeight]||pf.leadWeight}，否定提示${sm.neg}，中文服从度${sm.cn}，画面内文字${{none:'无',weak:'弱',strong:'强'}[pf.textRender]||pf.textRender}。</div>
    <div class="pf-line">默认复杂度：<b>${sm.cx}</b> · 适合风格：${esc(pf.style)}</div>
    ${pf.dialect?`<div class="pf-line">出口写法：${DIALECT_FAM_CN[pf.dialect.family]||pf.dialect.family} · 负面 ${DIALECT_NEG_CN[pf.dialect.negative]||pf.dialect.negative} · 偏好语言 ${{zh:'中文',en:'英文',either:'跟随界面'}[pf.dialect.langPref]||pf.dialect.langPref} · 可信度 ${{high:'高',mid:'中',low:'低'}[pf.dialect.confidence]||'低'}${pf.dialect.structure?' · '+esc(pf.dialect.structure):''}${isStaleDialect(pf.dialect.checkedAt)?' · 建议复核':''}</div>`:''}
    ${pf.strengths.length?`<div class="pf-line">强项：${esc(pf.strengths.join('；'))}</div>`:''}
    ${pf.weaknesses.length?`<div class="pf-line">弱项（仅 中/高 可信进体检）：<br>${pf.weaknesses.map(w=>`· ${esc(w.claim)} 〔${{high:'高',mid:'中',low:'低'}[w.confidence]} · ${esc(w.source||'未标来源')}〕`).join('<br>')}</div>`:''}
    ${pf.wasted.length?`<div class="pf-line">对它无效的写法：${esc(pf.wasted.join('；'))}</div>`:''}
    ${pf.notes?`<div class="pf-line" style="color:var(--faint)">备注：${esc(pf.notes.slice(0,200))}</div>`:''}
    <div class="cp-actions"><button class="mini" id="pfConfirm">✓ 确认保存</button><button class="mini" id="pfCancel">取消</button></div>
  </div>`;
}
function showProfilePreview(pf,mode){
  profileDraft={profile:pf,mode};
  const box=document.getElementById('profilePreview');
  box.innerHTML=profilePreviewHTML(pf);
  document.getElementById('pfConfirm').onclick=()=>{
    const d=profileDraft;if(!d)return;
    if(d.mode==='edit'){const i=S.modelProfiles.findIndex(x=>x.id===d.profile.id);if(i>=0)S.modelProfiles[i]=d.profile}
    else{if(S.modelProfiles.some(x=>x.model===d.profile.model)){toast('已有同名档案，可在列表里编辑');return}S.modelProfiles.push(d.profile)}
    profileDraft=null;save();document.getElementById('profileImportBox').classList.add('hidden');
    refreshProfileUI();applyProfileDefaults();toast('档案已保存，生效处已标注来源');
  };
  document.getElementById('pfCancel').onclick=()=>{profileDraft=null;box.innerHTML='';document.getElementById('profileImportBox').classList.add('hidden')};
}
function parseProfileJSON(txt){
  let raw;try{raw=JSON.parse(txt)}catch(e){toast('档案不是合法 JSON：'+e.message);return null}
  const v=validateProfile(raw);
  if(!v.ok){notify('这份档案没能导入。'+v.error,v.error);return null}
  return v.profile;
}
// 档案命中时的默认档：若用户没手动改档，档案切换后复杂度控件跟着更新
function applyProfileDefaults(){
  if(S.rememberComplexity)return; // 记住开关开时，用户默认优先
  ui.complexity=0;ui.cxCustom=false;ui.wordTarget=0; // 回到档案默认档与其字数
  updateComplexityUI();
}
function updateComplexityUI(){
  const cx=currentComplexity(),t=currentWordTarget();
  const custom=!!ui.cxCustom&&!(S.rememberComplexity&&+S.wordTarget>=20);
  document.querySelectorAll('#cxSeg label').forEach(l=>l.classList.toggle('active',+l.dataset.cx===cx&&!custom));
  const note=document.getElementById('cxNote');
  if(note){const pf=matchProfile(S.imgModel)||matchProfile(S.apiModel);
    note.textContent=`${custom?'自定义':`当前：${COMPLEXITY[cx].name}`} · ${t} 字${pf?' · 档案 '+pf.model:''} · 全批生效（含放飞那张）`}
  const sl=document.getElementById('cxSlider'),val=document.getElementById('cxSliderVal');
  if(sl)sl.value=String(t);
  if(val)val.textContent=t+' 字'+(custom?' · 自定义':'');
}
// 从失败记录蒸馏草案（提案制：先预览、逐条勾选、确认并入）
let distillDraft=null;
async function startDistill(){
  const model=S.imgModel||'';
  const recs=(P().memFails||[]).filter(x=>!x.review&&!x.archived&&(x.model||'')===model).slice(-15);
  if(recs.length<5){toast('这个模型的在用失败记录不足 5 条');return}
  const text=recs.map(x=>`- ${x.text}`).join('\n');
  const demo=S.mode!=='api'||!S.apiKey;
  let claims;
  if(demo){
    claims=recs.slice(-8).map(x=>x.text.length>34?x.text.slice(0,34):x.text);
  }else{
    try{
      const {data}=await routeChat((m,mb)=>({model:m,messages:[
        {role:'system',content:plainSystemBody('把下面这些「模型失败经验」压成不超过 6 条简短弱项，每条一句话，保留具体症状。只输出条目，每行一条，不要编号。',m,mb)},
        {role:'user',content:text}],temperature:0.2,...extraChatParams(m)}));
      claims=(data.choices[0].message.content||'').split('\n').map(x=>x.replace(/^[-·\d.\s]+/,'').trim()).filter(Boolean).slice(0,8);
    }catch(e){claims=recs.slice(-8).map(x=>x.text.slice(0,34));toast('模型蒸馏失败，已用本地要点兜底')}
  }
  if(!claims.length){toast('没能从失败记录里提出要点');return}
  distillDraft={model,claims};
  const box=document.getElementById('profileEditBox');
  box.classList.remove('hidden');
  box.innerHTML=`<div class="compress-proposal"><div class="cp-label">失败记录蒸馏草案 · ${demo?'本地要点（非模型产出）':'模型压缩'} · 待逐条勾选</div>
    <div class="note" style="font-size:11px">来源：本机失败记录 · 可信度：中。勾选要并入的弱项，确认后写进档案（已有同名档案则合并）。</div>
    ${claims.map((c,i)=>`<label class="reuse-line"><input type="checkbox" data-distill="${i}" checked> ${esc(c)}</label>`).join('')}
    <div class="cp-actions"><button class="mini" id="distillConfirm">✓ 并入档案</button><button class="mini" id="distillCancel">取消</button></div></div>`;
  document.getElementById('distillConfirm').onclick=()=>{
    const picked=[...box.querySelectorAll('[data-distill]:checked')].map(x=>+x.dataset.distill);
    if(!picked.length){toast('一条都没勾');return}
    const news=picked.map(i=>({claim:claims[i],source:'本机失败记录',confidence:'mid'}));
    let pf=S.modelProfiles.find(x=>x.model===model);
    if(pf){const seen=new Set((pf.weaknesses||[]).map(w=>w.claim));news.forEach(w=>{if(!seen.has(w.claim))pf.weaknesses.push(w)})}
    else{
      const v=validateProfile({profileVer:1,model,match:[model.toLowerCase()],family:'llm',source:'本机失败记录蒸馏',weaknesses:news,notes:'由本机失败记录自动蒸馏，请人工复核来源与措辞。',researchedBy:'本机'});
      if(v.ok)S.modelProfiles.push(v.profile);
    }
    distillDraft=null;box.classList.add('hidden');save();refreshProfileUI();applyProfileDefaults();toast('已并入档案（来源已标注，可在档案页复核）');
  };
  document.getElementById('distillCancel').onclick=()=>{distillDraft=null;box.classList.add('hidden')};
}
function renderGovernance(){
  const p=P();
  // proposals
  const props=p.prefs.filter(x=>x.proposed);
  document.getElementById('proposals').innerHTML=props.length?props.map(x=>
    `<div class="proposal">🤔 你最近常往「${esc(x.name.replace('常画「','').replace('」',''))}」方向走，要钉成偏好吗？<br><button class="mini" data-act="accept" data-id="${x.id}">钉住</button> <button class="mini" data-act="del" data-id="${x.id}">忽略</button></div>`).join(''):'';
  // prefs
  const active=p.prefs.filter(x=>!x.proposed);
  document.getElementById('prefList').innerHTML=active.length?active.map(x=>{
    const days=Math.floor((Date.now()-(x.lastHitAt||x.createdAt))/86400000);
    const status=x.expired?'<span class="pref-src" style="color:var(--accent2)">已过期·待复核</span>'
      :x.faded?'<span class="pref-src" style="color:var(--accent2)">褪色中</span>':'';
    const renew=(x.faded||x.expired)?`<button class="mini" data-act="renew" data-id="${x.id}" style="margin-top:8px">↺ 恢复这条</button>`:'';
    return `<div class="pref-item" style="${x.expired?'opacity:.6':''}"><div class="pref-head"><span class="pt">${esc(x.name)}</span><span class="pref-src">${x.src}</span>${status}<label class="switch"><input type="checkbox" ${x.on?'checked':''} data-act="toggle" data-id="${x.id}"><span class="track"></span></label><button class="mini-del" data-act="del" data-id="${x.id}">✕</button></div>
    <div class="strength"><span>倾向强度</span><input type="range" min="0" max="100" value="${x.strength}" data-act="strength" data-id="${x.id}"><span>${x.strength}%</span></div>
    <div class="note" style="margin-top:6px">${x.permanent?'手动设置 · 长期有效':`学到的偏好 · ${days} 天未被选中${x.faded?'（已褪色，长期不用会自动关闭）':''}`}</div>${renew}</div>`;
  }).join(''):'<div class="note">还没有偏好。可以手动添加，或让系统提议。</div>';
  document.getElementById('memory').value=p.memory||'';
  // 失败记忆列表
  const mfs=(p.memFails||[]).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  document.getElementById('memFailList').innerHTML=mfs.length?mfs.map(memFailItemHTML).join(''):'<div class="note">还没有失败记忆。可在复盘采纳跑偏点评，或在上面手动记入。</div>';
  // v3.3：上下文预算条 + 超限人话提示（禁止静默失效）
  const budget=Number(S.ctxBudget)||800;
  const memLen=(p.memory||'').length,archN=archivedCount(p),activeN=(p.memFails||[]).filter(x=>!x.review&&!x.archived).length;
  const approx=memLen+activeN*40+p.prefs.filter(x=>x.on).length*20;
  const over=approx>budget||ui.ctxOverflow||memLen>budget;
  const meter=document.getElementById('ctxMeter');
  if(meter){meter.classList.remove('hidden');meter.classList.toggle('over',!!over);
    meter.innerHTML=ctxMeterHTML(approx,budget,memLen,activeN,p.prefs.filter(x=>x.on).length,over);
  }
  const cb=document.getElementById('compressBox');if(cb)cb.classList.toggle('hidden',!compressionNeeded());
  // 原文留档列表
  const ab=document.getElementById('memArchiveBox'),al=document.getElementById('memArchiveList');
  if(ab&&al){const arcs=(p.memArchive||[]).slice().reverse();ab.classList.toggle('hidden',!arcs.length);
    al.innerHTML=arcs.map(archiveItemHTML).join('')}
  renderCompressProposal();
  document.getElementById('whitespace').checked=S.whitespace;
  // v3.10：两个新开关回填
  const sugEl=document.getElementById('suggestOn');if(sugEl)sugEl.checked=S.suggestOn!==false;
  const rceEl=document.getElementById('recordCopyEdit');if(rceEl)rceEl.checked=!!S.recordCopyEdit;
  document.getElementById('exploreFloor').value=S.exploreFloor;
  document.getElementById('floorVal').textContent=S.exploreFloor+'%';
  document.getElementById('maxRounds').value=S.maxRounds;
  document.getElementById('roundsVal').textContent=S.maxRounds+' 轮';
  // v3.9：网页端移除回流段开关（旧数据里的 reflow 设置静默忽略，不显示不报错）
  const FT=[['language','语言段（底盘）'],['generate','出图段（直出）'],['review','复盘段（多模态点评）']];
  document.getElementById('featureToggles').innerHTML=FT.map(([k,label])=>
    `<div class="pref-head" style="margin-bottom:8px"><span class="pt" style="font-size:12.5px">${label}</span><label class="switch"><input type="checkbox" ${S.features[k]?'checked':''} data-act="feature" data-key="${k}"><span class="track"></span></label></div>`
  ).join('');
  // v3.6：待复核汇总（方言卡过期 + 低可信弱项）
  renderReviewSummary();
}
document.getElementById('addPref').onclick=addPref;
document.getElementById('saveMem').onclick=()=>{P().memory=document.getElementById('memory').value;save();toast('记忆已保存')};
document.getElementById('addMemFail').onclick=addMemFail;
document.getElementById('memFailList').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const{act,id}=b.dataset;act==='mfkeep'?memFailKeep(id):act==='mfdel'?memFailDel(id):act==='mfrestore'?memFailRestore(id):null});
document.getElementById('memArchiveList').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const{act,id}=b.dataset;act==='archive-view'?viewArchive(id):act==='archive-restore'?restoreArchive(id):null});
document.getElementById('compressBtn').onclick=()=>startCompress();
document.getElementById('whitespace').onchange=e=>{S.whitespace=e.target.checked;save();toast(S.whitespace?'已进白纸模式':'已恢复上下文')};
const suggestOnEl=document.getElementById('suggestOn');
if(suggestOnEl)suggestOnEl.onchange=e=>{S.suggestOn=e.target.checked;save();if(!S.suggestOn)hideSuggest();toast(S.suggestOn?'输入建议已开':'输入建议已关，候选条不再出现')};
const rceEl2=document.getElementById('recordCopyEdit');
if(rceEl2)rceEl2.onchange=e=>{S.recordCopyEdit=e.target.checked;save();toast(S.recordCopyEdit?'已开启记录复制前手改':'已关闭记录复制前手改')};
document.getElementById('exploreFloor').oninput=e=>{S.exploreFloor=+e.target.value;document.getElementById('floorVal').textContent=S.exploreFloor+'%';save()};
document.getElementById('maxRounds').oninput=e=>{S.maxRounds=+e.target.value;document.getElementById('roundsVal').textContent=S.maxRounds+' 轮';save();if(ui.reviewOf)renderReview()};
document.getElementById('proposals').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const{act,id}=b.dataset;act==='accept'?acceptOldProposal(id):delPref(id)});
document.getElementById('prefList').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const{act,id}=b.dataset;act==='del'?delPref(id):act==='renew'?renewPref(id):null});
document.getElementById('prefList').addEventListener('change',e=>{if(e.target.dataset.act==='toggle')togglePref(e.target.dataset.id)});
document.getElementById('prefList').addEventListener('input',e=>{if(e.target.dataset.act==='strength')setStrength(e.target.dataset.id,e.target.value)});
document.getElementById('featureToggles').addEventListener('change',e=>{
  const k=e.target.dataset.key;if(!k)return;
  S.features[k]=e.target.checked;save();toast('能力开关已更新');
});

// ===== v3.4 档案区事件（设置层3）=====
document.getElementById('profileImportBtn').onclick=()=>document.getElementById('profileFile').click();
document.getElementById('profileFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const fr=new FileReader();fr.onload=()=>{
    const pf=parseProfileJSON(fr.result);
    if(pf){document.getElementById('profileImportBox').classList.remove('hidden');
      document.getElementById('profileJson').value=fr.result;showProfilePreview(pf,'new')}
  };fr.readAsText(f);e.target.value='';
};
document.getElementById('profilePreviewBtn').onclick=()=>{
  const txt=document.getElementById('profileJson').value.trim();
  if(!txt){toast('先粘贴档案 JSON');return}
  const pf=parseProfileJSON(txt);if(pf)showProfilePreview(pf,'new');
};
document.getElementById('profileImportCancel').onclick=()=>{document.getElementById('profileImportBox').classList.add('hidden');document.getElementById('profilePreview').innerHTML=''};
document.getElementById('profileNewBtn').onclick=()=>{
  const box=document.getElementById('profileEditBox');box.classList.remove('hidden');
  box.innerHTML=`<div class="compress-proposal"><div class="cp-label">手动新建档案（可只填一半，其余按家族默认）</div>
    <div class="form-row"><label>模型显示名</label><input id="pfModel" placeholder="例：MyModel v2"></div>
    <div class="form-row"><label>匹配串（逗号分隔，小写）</label><input id="pfMatch" placeholder="例：mymodel, v2"></div>
    <div class="form-row"><label>家族</label><select id="pfFamily"><option value="llm">自然句大模型（llm）</option><option value="clip">标签+权重（clip）</option><option value="midjourney">短语+参数（midjourney）</option></select></div>
    <div class="form-row"><label>默认复杂度</label><select id="pfCx"><option value="1">简单</option><option value="2" selected>标准</option><option value="3">丰富</option></select></div>
    <div class="form-row"><label>中文服从度</label><select id="pfCn"><option value="unknown">未查到</option><option value="good">好</option><option value="weak">偏弱</option></select></div>
    <div class="form-row"><label>弱项（每行一条，来源写"手动填写"）</label><textarea id="pfWeak" style="min-height:64px" placeholder="例：低引导下否定不生效"></textarea></div>
    <div class="cp-actions"><button class="mini" id="pfManualPreview">预览并确认</button><button class="mini" id="pfManualCancel">取消</button></div></div>`;
  document.getElementById('pfManualPreview').onclick=()=>{
    const model=document.getElementById('pfModel').value.trim();
    const match=document.getElementById('pfMatch').value.split(/[,，]/).map(x=>x.trim().toLowerCase()).filter(Boolean);
    const family=document.getElementById('pfFamily').value;
    const weaknesses=document.getElementById('pfWeak').value.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>({claim:x,source:'手动填写',confidence:'mid'}));
    const v=validateProfile({profileVer:1,model,match,family,source:'手动建档',complexityDefault:+document.getElementById('pfCx').value,
      chinese:document.getElementById('pfCn').value,weaknesses,researchedBy:'用户手动填写'});
    if(!v.ok){notify('这份档案没建起来。'+v.error,v.error);return}
    box.classList.add('hidden');showProfilePreview(v.profile,'new');
  };
  document.getElementById('pfManualCancel').onclick=()=>box.classList.add('hidden');
};
document.getElementById('profileDistillBtn').onclick=()=>startDistill();
document.getElementById('profileList').addEventListener('click',e=>{
  const b=e.target.closest('button[data-pf]');if(!b)return;const id=b.dataset.pf_id||b.dataset.id,act=b.dataset.pf;
  if(act==='del'){
    const pf=S.modelProfiles.find(x=>x.id===id);if(!pf)return;
    if(!confirm('删除档案「'+pf.model+'」？删除后该模型回到家族默认。'))return;
    S.modelProfiles=S.modelProfiles.filter(x=>x.id!==id);save();refreshProfileUI();applyProfileDefaults();toast('档案已删除');
  }else if(act==='edit'){
    const pf=S.modelProfiles.find(x=>x.id===id);if(!pf)return;
    const box=document.getElementById('profileEditBox');box.classList.remove('hidden');
    const d=pf.dialect||normalizeDialect(null,pf.family,pf.maxWords);
    const sel=(id,opts,cur)=>`<select id="${id}">${opts.map(([v,l])=>`<option value="${v}" ${cur===v?'selected':''}>${l}</option>`).join('')}</select>`;
    box.innerHTML=`<div class="compress-proposal"><div class="cp-label">编辑档案 · ${esc(pf.model)}</div>
      <div class="form-row"><label>默认复杂度</label><select id="pfEditCx"><option value="1" ${pf.complexityDefault===1?'selected':''}>简单</option><option value="2" ${pf.complexityDefault===2?'selected':''}>标准</option><option value="3" ${pf.complexityDefault===3?'selected':''}>丰富</option></select></div>
      <div class="form-row"><label>弱项（每行一条；可标 [高]/[中]/[低] 可信度）</label><textarea id="pfEditWeak" style="min-height:96px">${esc((pf.weaknesses||[]).map(w=>w.claim+' ['+({high:'高',mid:'中',low:'低'}[w.confidence]||'低')+']').join('\n'))}</textarea></div>
      <div class="note" style="font-size:11px">只有标 [中] 或 [高] 的弱项会进体检；[低] 只在这个档案页展示。</div>
      <div class="cp-label" style="margin-top:12px">写法规则（复制改写时按它来）</div>
      <div class="form-row"><label>语法家族</label>${sel('pfEditDFam',[['prose','自然句'],['tags','标签权重'],['flags','短语参数'],['hybrid','混合']],d.family)}</div>
      <div class="form-row"><label>负面策略</label>${sel('pfEditDNeg',[['separate','独立负面段'],['flag','--no'],['positive','正面改写'],['none','结尾句']],d.negative)}</div>
      <div class="form-row"><label>偏好语言</label>${sel('pfEditDLang',[['zh','中文'],['en','英文'],['either','跟随界面']],d.langPref)}</div>
      <div class="form-row"><label>参数尾巴模板（flags 用，{ar} 是比例占位）</label><input id="pfEditDSuffix" value="${esc(d.suffix||'')}" placeholder="例：--ar {ar} --stylize 250"></div>
      <div class="form-row"><label>画面文字上限（字，留空=不检查）</label><input id="pfEditDCeiling" type="number" min="1" value="${d.textCeiling||''}"></div>
      <div class="form-row"><label>可信度</label>${sel('pfEditDConf',[['high','高'],['mid','中'],['low','低']],d.confidence)}</div>
      <div class="form-row"><label>核对日期</label><input id="pfEditDCheck" value="${esc(d.checkedAt||'')}" placeholder="2026-12-07">${isStaleDialect(d.checkedAt)?' <span style="color:var(--accent2);font-size:11px">建议复核（已超 180 天）</span>':''}</div>
      <div class="form-row"><label>结构提示（一句）</label><input id="pfEditDStruct" value="${esc(d.structure||'')}"></div>
      <div class="note" style="font-size:11px">这里的字数上限跟档案一致。资料少的写法不进体检。</div>
      <div class="cp-actions"><button class="mini" id="pfEditSave">保存</button><button class="mini" id="pfEditCancel">取消</button></div></div>`;
    document.getElementById('pfEditSave').onclick=()=>{
      pf.complexityDefault=+document.getElementById('pfEditCx').value;
      pf.weaknesses=document.getElementById('pfEditWeak').value.split('\n').map(x=>x.trim()).filter(Boolean).map(line=>{
        const m=line.match(/^([\s\S]*?)\s*\[(高|中|低)\]\s*$/);
        return {claim:m?m[1]:line,source:pf.source||'手动建档',confidence:m?{高:'high',中:'mid',低:'low'}[m[1]]:'low'};
      });
      // v3.5：写回方言段（缺失字段按家族兜底，不报错）
      pf.dialect=normalizeDialect({
        family:document.getElementById('pfEditDFam').value,
        negative:document.getElementById('pfEditDNeg').value,
        langPref:document.getElementById('pfEditDLang').value,
        suffix:document.getElementById('pfEditDSuffix').value,
        textCeiling:document.getElementById('pfEditDCeiling').value,
        confidence:document.getElementById('pfEditDConf').value,
        checkedAt:document.getElementById('pfEditDCheck').value.trim(),
        structure:document.getElementById('pfEditDStruct').value,
        source:d.source||'',
      },pf.family,pf.maxWords);
      box.classList.add('hidden');save();refreshProfileUI();applyProfileDefaults();toast('档案已更新，写法规则一并保存');
    };
    document.getElementById('pfEditCancel').onclick=()=>box.classList.add('hidden');
  }
});

// ===== v3.4 收藏（全局）/ 成系列 =====
function isFavorited(cardId){return (S.favorites||[]).some(x=>x.cardId===cardId)}
function toggleFavorite(id){
  const p=P(),c=p.cards.find(x=>x.id===id);if(!c)return;
  const existed=(S.favorites||[]).find(x=>x.cardId===id);
  if(existed){S.favorites=S.favorites.filter(x=>x.cardId!==id);toast('已取消收藏');save();return}
  ensureLayers(c);
  S.favorites=S.favorites||[];
  S.favorites.push({id:uid(),cardId:id,title:c.title,prose:c.prose,slot:c.slot,meta:c.meta||null,
    layers:{hook:c.layers.hook,image:c.layers.image,tags:c.layers.tags},machine:c.machine||null,
    fromProject:p.name,fromProjectId:p.id,at:Date.now()});
  save();toast('已收起来（跨项目可见，在设置 → 我的偏好 → 收藏夹）');
}
// 成系列：主副攻同批时，生成一份共享风格描述，注入两张卡的机器面 + 写入作品包
// v3.4.1：共享风格只能由两张卡 machine 字段的共同值构成；字段是整句级或抽不到就不写
function seriesCommonValue(v){
  const s=shortPhrase(v);
  return (s&&s.length<=PHRASE_MAX)?s:'';
}
function ensureSeriesStyle(){
  const p=P();
  if(!p.seriesStyle){
    const cards=[p.cards.find(x=>x.id===p.focusId),p.cards.find(x=>x.id===p.secondId)].filter(Boolean);
    const fields=[['style','风格'],['color','色调'],['light','光线']],shared=[];
    fields.forEach(([k,label])=>{
      const a=seriesCommonValue(cards[0]&&cards[0].machine&&cards[0].machine[k]);
      const b=seriesCommonValue(cards[1]&&cards[1].machine&&cards[1].machine[k]);
      if(a&&b&&a===b)shared.push(`${label}：${a}`); // 相同才进；不同就各自保留，不写进共享段
    });
    p.seriesStyle=shared.length
      ?`成系列共享风格：${shared.join('、')}（两张出图共用这些要点，其余各自保留）`
      :'成系列共享风格：两张卡各自保留原有风格与光线，仅统一为同一组作品';
  }
  return p.seriesStyle;
}
function renderSeries(){
  const row=document.getElementById('seriesRow');if(!row)return;
  const p=P(),a=p.cards.find(x=>x.id===p.focusId),b=p.cards.find(x=>x.id===p.secondId);
  if(!a||!b){row.innerHTML='';return}
  row.innerHTML=`<label class="series-switch"><input type="checkbox" id="seriesOn" ${p.seriesOn?'checked':''}> 这两张成系列 <span style="opacity:.7">（共用风格参考与一致性要点）</span></label>`;
  document.getElementById('seriesOn').onchange=e=>{
    p.seriesOn=e.target.checked;
    if(p.seriesOn){p.seriesStyle=null;ensureSeriesStyle();toast('已成系列：两张的给 AI 提示词会含同一段共享风格描述，导出作品也会带上系列字段')}
    else toast('已取消成系列');
    save();renderAll();
  };
}
// 共享风格注入：编译机器面时，若该卡是主/副攻且开了成系列，追加共享段
function seriesInjection(c){
  const p=P();if(!p.seriesOn)return '';
  if(c.id!==p.focusId&&c.id!==p.secondId)return '';
  return ensureSeriesStyle();
}
// ===== v3.4 收藏夹（全局，跨项目）=====
function renderFavorites(){
  const el=document.getElementById('favList');if(!el)return;
  const favs=S.favorites||[];
  if(!favs.length){el.innerHTML='<div class="note">还没有收藏。在卡片的「⋯ 更多」里点「🔖 收起来」。</div>';
    document.getElementById('favExportWrap').classList.add('hidden');return}
  document.getElementById('favExportWrap').classList.remove('hidden');
  el.innerHTML=favs.slice().reverse().map(f=>`<div class="fav-item">
    <div class="fav-head"><b>${esc(f.title||'无题')}</b><span class="pa-src">来自：${esc(f.fromProject||'未知项目')} · ${new Date(f.at).toLocaleDateString('zh-CN')}</span></div>
    <div class="fav-hook">${esc((f.layers&&f.layers.hook)||f.hook||'')}</div>
    <div class="pf-actions"><button class="mini" data-fav="anchor" data-id="${f.id}">↗ 拿这张当参考发散</button><button class="mini danger" data-fav="del" data-id="${f.id}">取消收藏</button></div>
  </div>`).join('');
}
document.getElementById('favList').addEventListener('click',e=>{
  const b=e.target.closest('button[data-fav]');if(!b)return;const id=b.dataset.fav_id||b.dataset.id,act=b.dataset.fav;
  if(act==='del'){S.favorites=(S.favorites||[]).filter(x=>x.id!==id);save();renderFavorites();toast('已取消收藏');return}
  if(act==='anchor'){
    const f=(S.favorites||[]).find(x=>x.id===id);if(!f)return;
    // 带入定向模式输入：把收藏卡的槽位内容拼成文字参考
    const m=f.machine||{},parts=[m.subject,m.action,m.space,m.light,m.style].filter(Boolean);
    S.entryMode='directed';applyEntryMode();
    document.getElementById('seed').value=parts.join('、').slice(0,120)||f.title||'';
    ui.anchorOn=true;document.getElementById('anchorInput').value=f.title||'';
    document.getElementById('anchorBox').classList.remove('hidden');document.getElementById('anchorToggle').classList.add('active');
    drawer.classList.remove('open');
    document.getElementById('seed').scrollIntoView({behavior:'smooth',block:'center'});
    toast('已带入定向输入：可改可删，点「给我一批」发散变体');
  }
});
document.getElementById('favExport').onclick=()=>{
  // 复用作品包格式，把收藏卡快照当作定案卡导出
  const favs=S.favorites||[];if(!favs.length){toast('没有可导出的收藏');return}
  const snap={__pkg:{app:'aigenlab',ver:2,name:'我的收藏',exportedAt:Date.now(),series:null},
    cards:favs.map(f=>({id:f.id,title:f.title,prose:f.prose,slot:f.slot||'comfort',meta:f.meta||null,state:'final'})),
    images:[],anchors:{style:[],role:[]},prefs:[],memory:'',favorites:favs.map(f=>({title:f.title,fromProject:f.fromProject,at:f.at}))};
  const html=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>导出作品 · 我的收藏</title><style>body{font-family:system-ui,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#222;line-height:1.7}.card{border:1px solid #ddd;border-radius:12px;padding:16px;margin:14px 0}.meta{color:#777;font-size:12px}pre{white-space:pre-wrap;background:#f5f5f7;padding:12px;border-radius:8px}</style></head><body><h1>导出作品 · 我的收藏</h1><p class="meta">导出于 ${new Date().toLocaleString('zh-CN')}</p>${favs.map(f=>`<div class="card"><h3>${esc(f.title||'无题')}</h3><pre>${esc(f.prose||'')}</pre><p class="meta">来自 ${esc(f.fromProject||'')}</p></div>`).join('')}<script id="pkgData" type="application/json">${JSON.stringify(snap).replace(/</g,'\\u003c')}<\/script></body></html>`;
  downloadText('我的收藏_'+Date.now()+'.html',html,'text/html');toast('收藏已导出为作品文件');
};

// ===== v3.6 角色预设（角色包）=====
function newPresetId(){return 'pf_'+uid()}
function getPreset(id){return (S.presets||[]).find(x=>x.id===id)}
// 建预设：从表单取值 + 可选的两组图（图记录对象数组，含 src）
async function createPresetFrom(roleImgs,styleImgs){
  const name=(document.getElementById('presetNameIn').value||'').trim();
  if(!name){toast('先给预设起个名字');return}
  const persona=(document.getElementById('presetPersonaIn').value||'').trim();
  const prefNotes=(document.getElementById('presetNotesIn').value||'').trim();
  // 图片复制成新记录（独立 id），避免与项目锚点共用同一条记录
  let roleAnchors=[],styleAnchors=[];
  try{
    for(const im of (roleImgs||[]))roleAnchors.push(await makeImgRecord(im.src,{name:im.name||'角色参考'}));
    for(const im of (styleImgs||[]))styleAnchors.push(await makeImgRecord(im.src,{name:im.name||'风格参考'}));
  }catch(e){toast('图片保存失败：'+e.message);return}
  const pf={id:newPresetId(),name,persona,roleAnchors,styleAnchors,prefNotes,updatedAt:Date.now()};
  S.presets=S.presets||[];S.presets.push(pf);save();
  document.getElementById('presetNameIn').value='';document.getElementById('presetPersonaIn').value='';document.getElementById('presetNotesIn').value='';
  renderPresets();toast('角色预设已保存（跨项目可用）');
}
// 套用预设：把内容复制进当前项目（复制不是引用），人设进固定位字段，锚图进项目锚点区
async function applyPresetToProject(id){
  const pf=getPreset(id),p=P();if(!pf)return;
  if(!confirm(`把「${pf.name}」套用到当前项目「${p.name}」？\n会把它的人设与参考图复制进项目（不影响预设本身；项目里再改不回写预设）。`))return;
  p.persona=pf.persona||'';p.presetId=pf.id;p.presetName=pf.name;
  // 复制到项目锚点区（新记录），保留已有锚图？—— 套用即替换该角色的锚图，避免混角色
  const a=ensureAnchors(p);a.role=[];a.style=[];
  try{
    for(const im of (pf.roleAnchors||[]))a.role.push(await makeImgRecord(im.src,{name:im.name||'角色参考'}));
    for(const im of (pf.styleAnchors||[]))a.style.push(await makeImgRecord(im.src,{name:im.name||'风格参考'}));
  }catch(e){toast('部分图片复制失败：'+e.message)}
  save();
  ui.anchorOn=a.role.length+a.style.length>0;
  const box=document.getElementById('anchorBox');
  if(box){box.classList.toggle('hidden',!ui.anchorOn);const t=document.getElementById('anchorToggle');if(t){t.classList.toggle('active',ui.anchorOn);t.textContent=ui.anchorOn?'− 收起参考图':'＋ 钉一张参考图（可选）'}}
  renderAnchors();renderPresets();renderAll();
  toast('已套用「'+pf.name+'」：人设进固定位，参考图已复制进项目');
}
// 取消套用：只断开引用标记，人设与锚图都保留在项目内
function unapplyPreset(){
  const p=P();if(!p.presetId){toast('当前项目没有套用预设');return}
  p.presetId=null;p.presetName='';save();renderPresets();toast('已取消套用（人设和参考图都留在项目里，只是不再关联预设）');
}
// 更新预设：把项目当前人设 + 项目锚图回写预设（须确认）
async function updatePresetFromProject(id){
  const pf=getPreset(id),p=P();if(!pf)return;
  if(!confirm(`用当前项目的人设与参考图覆盖预设「${pf.name}」？这会改掉预设本体（其他已套用项目不会自动变）。`))return;
  pf.persona=p.persona||'';pf.updatedAt=Date.now();
  const a=ensureAnchors(p);
  try{
    pf.roleAnchors=[];pf.styleAnchors=[];
    for(const im of (a.role||[]))pf.roleAnchors.push(await makeImgRecord(im.src,{name:im.name||'角色参考'}));
    for(const im of (a.style||[]))pf.styleAnchors.push(await makeImgRecord(im.src,{name:im.name||'风格参考'}));
  }catch(e){toast('部分图片回写失败：'+e.message)}
  save();renderPresets();toast('预设已更新（其他已套用的项目不会自动同步，只会提示「预设有更新」）');
}
function delPreset(id){
  const pf=getPreset(id);if(!pf)return;
  const idx=(S.presets||[]).findIndex(x=>x.id===id);
  if(idx<0)return;
  const removed=S.presets.splice(idx,1)[0];save();renderPresets();
  toast('已删除预设「'+pf.name+'」。',{label:'撤销',fn:()=>{S.presets.splice(idx,0,removed);save();renderPresets();toast('已恢复预设')}});
  const p=P();if(p.presetId===id){p.presetId=null;p.presetName='';save();}
}
// 编辑预设（只改文本字段，图片单独管理）
function editPreset(id){
  const pf=getPreset(id);if(!pf)return;
  const name=prompt('预设名字',pf.name);if(name===null)return;
  const persona=prompt('固定人设（进系统提示固定位）',pf.persona||'');if(persona===null)return;
  const notes=prompt('偏好备注（可空，只给自己看）',pf.prefNotes||'');if(notes===null)return;
  if(name.trim())pf.name=name.trim();pf.persona=persona;pf.prefNotes=notes;pf.updatedAt=Date.now();
  save();renderPresets();toast('预设已编辑');
}
// 导出单个角色包（JSON + 真图内嵌，字段稳定，供将来其他端读取）
async function exportRolePack(id){
  const pf=getPreset(id);if(!pf)return;
  const snap={__rolepack:{app:'aigenlab',ver:1,name:pf.name,exportedAt:new Date().toISOString()},
    id:pf.id,name:pf.name,persona:pf.persona||'',prefNotes:pf.prefNotes||'',updatedAt:pf.updatedAt,
    roleAnchors:(pf.roleAnchors||[]).map(x=>({name:x.name||'',src:x.src||''})),
    styleAnchors:(pf.styleAnchors||[]).map(x=>({name:x.name||'',src:x.src||''}))};
  // src 可能只在 IDB：用 embedImages 的思路回填（对单预设）
  const all=idb?await idbGetAll().catch(()=>[]):[];const map={};all.forEach(x=>map[x.id]=x.src);
  // 从原记录按 id 找 src（内存/IDB 两处兜底）
  const fill=(srcArr,packArr)=>{packArr.forEach((px,i)=>{const o=srcArr[i];if(px.src)return;if(o&&o.id&&map[o.id])px.src=map[o.id];else if(o&&o.src)px.src=o.src})};
  fill(pf.roleAnchors||[],snap.roleAnchors);fill(pf.styleAnchors||[],snap.styleAnchors);
  downloadText('角色包_'+pf.name.replace(/[\\/:*?"<>|]/g,'_')+'_'+Date.now()+'.json',JSON.stringify(snap,null,2));
  toast('角色包已导出（含真图，可导入还原）');
}
// 导入角色包：走校验路径，图片写回 IDB
async function importRolePack(text){
  let d;try{d=JSON.parse(text)}catch(e){toast('角色包不是合法 JSON');return}
  const rp=d&&d.__rolepack;
  if(!rp||rp.app!=='aigenlab'||typeof d.name!=='string'||!Array.isArray(d.roleAnchors)||!Array.isArray(d.styleAnchors)){toast('认不出的角色包');return}
  const pf={id:newPresetId(),name:d.name||'导入角色',persona:typeof d.persona==='string'?d.persona:'',
    prefNotes:typeof d.prefNotes==='string'?d.prefNotes:'',updatedAt:Date.now(),roleAnchors:[],styleAnchors:[]};
  try{
    for(const im of (d.roleAnchors||[])){if(!im||!im.src)continue;pf.roleAnchors.push(await makeImgRecord(im.src,{name:im.name||'角色参考'}))}
    for(const im of (d.styleAnchors||[])){if(!im||!im.src)continue;pf.styleAnchors.push(await makeImgRecord(im.src,{name:im.name||'风格参考'}))}
  }catch(e){toast('部分图片导入失败：'+e.message)}
  S.presets=S.presets||[];S.presets.push(pf);save();renderPresets();
  toast('已导入角色包「'+pf.name+'」'+(pf.roleAnchors.length+pf.styleAnchors.length?`（含 ${pf.roleAnchors.length+pf.styleAnchors.length} 张图）`:''));
}
function presetImgsHTML(arr,kind){
  return (arr||[]).map(x=>`<div class="anchor-img ${kind==='role'?'role-anchor':'style-anchor'}"><img src="${x.src||''}" alt="${esc(x.name||'')}"><span class="aimg-tag">${kind==='role'?'角色':'风格'}</span></div>`).join('');
}
// 待复核汇总：方言卡过期（>180 天）+ 低可信弱项计数，只显示与跳转
function staleDialectCards(){
  const now=Date.now(),LIMIT=180*86400000;
  return (S.modelProfiles||[]).filter(pf=>pf.dialect&&typeof pf.dialect.checkedAt==='number'&&(now-pf.dialect.checkedAt)>LIMIT);
}
function lowConfidenceCount(){
  return (S.modelProfiles||[]).reduce((n,pf)=>n+(pf.weaknesses||[]).filter(w=>w.confidence==='low').length,0);
}
function renderReviewSummary(){
  const el=document.getElementById('reviewSummary');if(!el)return;
  const stale=staleDialectCards(),low=lowConfidenceCount();
  if(!stale.length&&!low){el.classList.add('hidden');return}
  el.classList.remove('hidden');
  const staleStr=stale.length?stale.map(x=>esc(x.model)).join('、'):'无';
  el.innerHTML=`<b>待复核</b> · 该更新了的写法（超过 180 天）：${staleStr} · 档案低可信弱项 ${low} 条（只在本页展示，不进体检）　<button class="mini" id="reviewGoProfiles">去模型档案查看 →</button>`;
  const btn=document.getElementById('reviewGoProfiles');
  if(btn)btn.onclick=()=>{
    document.getElementById('drawer').classList.remove('open');
    const sm=document.getElementById('setModal');sm.classList.add('open');
    const l3=document.getElementById('setLayer3');if(l3)l3.open=true;
    document.getElementById('profileGroup').scrollIntoView({behavior:'smooth',block:'center'});
    toast('已打开模型档案（过旧的会标「建议复核」）');
  };
}
function updatePresetChip(){
  const el=document.getElementById('curPresetChip');if(!el)return;
  const p=P();
  if(p.presetId){el.textContent='👤 '+(p.presetName||getPreset(p.presetId)?.name||'预设');el.classList.remove('hidden')}
  else el.classList.add('hidden');
}
function renderPresets(){
  const el=document.getElementById('presetList');if(!el)return;
  const p=P();
  updatePresetChip();
  // 当前项目套用行（含人设手填框）
  const cur=`<div class="cur-preset-line">
    <b>当前项目 · ${esc(p.name)}</b>　${p.presetId?`已套用预设：<b>${esc(p.presetName||getPreset(p.presetId)?.name||'（已删）')}</b>`:'未套用预设'}
    <div class="form-row" style="margin-top:8px"><label>固定人设（逐字稳定，留空则不带人设段）</label><textarea id="projPersonaIn" placeholder="直接在这里手填人设；或在上面新建/套用角色预设" style="min-height:56px">${esc(p.persona||'')}</textarea></div>
    <div class="preset-acts">
      <button class="mini" id="projPersonaSave">保存人设</button>
      ${p.presetId?'<button class="mini" id="presetUnapply">取消套用</button><button class="mini" id="presetUpdate">↑ 更新预设（回写）</button>':''}
    </div>
  </div>`;
  const list=(S.presets||[]).slice().reverse().map(pf=>{
    const applied=p.presetId===pf.id;
    const dim=(pf.persona||'').replace(/\s+/g,' ').slice(0,60);
    return `<div class="preset-item ${applied?'applied':''}">
      <div class="preset-head"><span class="pn">${esc(pf.name)}</span>${applied?'<span class="pj-cur">已套用</span>':''}<span class="pa-src">${new Date(pf.updatedAt).toLocaleDateString('zh-CN')}</span></div>
      <div class="preset-meta">人设：${dim?esc(dim):'<i>（空）</i>'}${pf.prefNotes?'<br>备注：'+esc(pf.prefNotes.slice(0,60)):''}</div>
      ${(pf.roleAnchors.length||pf.styleAnchors.length)?`<div class="preset-imgs">${presetImgsHTML(pf.roleAnchors,'role')}${presetImgsHTML(pf.styleAnchors,'style')}</div>`:''}
      <div class="preset-acts">
        <button class="mini primary-act" data-pa="apply" data-id="${pf.id}">套用到当前项目</button>
        <button class="mini" data-pa="edit" data-id="${pf.id}">编辑</button>
        <button class="mini" data-pa="export" data-id="${pf.id}">⬇ 导出角色包</button>
        <button class="mini danger" data-pa="del" data-id="${pf.id}">删除</button>
      </div>
    </div>`;
  }).join('');
  el.innerHTML=cur+(list||'<div class="note">还没有角色预设。填好上面的名字/人设，点「新建预设」。</div>');
  // 绑定
  const ps=document.getElementById('projPersonaSave');if(ps)ps.onclick=()=>{
    const t=document.getElementById('projPersonaIn');P().persona=t.value;save();toast('人设已保存（进系统提示固定位，逐字稳定）');
  };
  const ua=document.getElementById('presetUnapply');if(ua)ua.onclick=unapplyPreset;
  const up=document.getElementById('presetUpdate');if(up)up.onclick=()=>{if(P().presetId)updatePresetFromProject(P().presetId)};
  el.querySelectorAll('button[data-pa]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.pa_id||b.dataset.id,act=b.dataset.pa;
    if(act==='apply')applyPresetToProject(id);
    else if(act==='edit')editPreset(id);
    else if(act==='del')delPreset(id);
    else if(act==='export')exportRolePack(id);
  });
  renderReviewSummary();
}
document.getElementById('presetCreate').onclick=()=>createPresetFrom([],[]);
document.getElementById('presetFromProject').onclick=()=>{
  const a=ensureAnchors(P());
  document.getElementById('presetNameIn').value=P().name+' · 角色';
  document.getElementById('presetPersonaIn').value=P().persona||'';
  createPresetFrom(a.role||[],a.style||[]);
};
document.getElementById('presetImportBtn').onclick=()=>document.getElementById('presetImportFile').click();
document.getElementById('presetImportFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const fr=new FileReader();fr.onload=()=>importRolePack(String(fr.result));fr.readAsText(f);e.target.value='';
};