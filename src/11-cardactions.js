// ---------- Card actions ----------
// v3.5：复制提示词先弹贴卡面板选目标/比例，记住上次选择；不再静默用一个用户看不见的目标。
const AR_OPTIONS=['','1:1','3:4','4:3','16:9','9:16','3:2','2:3'];
// v3.7 一级界面：目标模型（版本名，按厂商分组）+ 比例，两个 <select> 全批共用，复制与出图共用。
// 用 select 而非按钮，故不计入「首屏按钮 ≤8」口径；控件总数仍克制（见交付说明）。
function targetGroups(){
  const cards=(S.modelProfiles||[]).filter(pf=>pf&&pf.dialect);
  const groups=new Map();
  cards.forEach(pf=>{const g=pf.dialect.vendor||pf.vendor||'其他';if(!groups.has(g))groups.set(g,[]);groups.get(g).push(pf)});
  return groups;
}
function renderTargetBar(){
  const sel=document.getElementById('targetModelSel'),arSel=document.getElementById('targetArSel');
  if(!sel||!arSel)return;
  const cur=currentTarget();
  let html='<option value="generic">通用版</option>';
  targetGroups().forEach((list,g)=>{
    html+=`<optgroup label="${esc(g)}">`+list.map(pf=>`<option value="${esc(pf.id)}">${esc(pf.model)}${pf.deprecated?'（已弃用）':''}</option>`).join('')+'</optgroup>';
  });
  // 兼容：若当前目标已不在清单里（如自定义档案 id），补一个选项避免丢失
  if(cur&&cur!=='generic'&&!html.includes(`value="${cur}"`)){
    const pf=resolveDialectCard(cur);html+=`<option value="${esc(cur)}">${esc(pf?pf.model:cur)}</option>`;
  }
  sel.innerHTML=html;
  sel.value=cur;
  arSel.innerHTML=AR_OPTIONS.map(a=>`<option value="${esc(a)}">${a||'不指定比例'}</option>`).join('');
  arSel.value=currentAr();
  const card=resolveDialectCard(cur),d=card&&card.dialect;
  const bh=document.getElementById('targetBuiltHint');
  if(bh)bh.textContent=(d&&d.confidence==='low')?'（该版本卡可信度低，仅作参考）':'';
}
function bindTargetBar(){
  const sel=document.getElementById('targetModelSel'),arSel=document.getElementById('targetArSel');
  if(!sel||!arSel)return;
  sel.onchange=()=>{
    ui.copyTarget=sel.value;S.copyTarget=sel.value;save();
    // 面板打开时同步预选
    const open=document.querySelector('.concept-card.copy-open');
    if(open&&ui.copyCard){renderCopyPanel(open,ui.copyCard)}
    renderTargetBar();toast('出卡将按 '+sel.options[sel.selectedIndex].text+' 写原文');
  };
  arSel.onchange=()=>{
    ui.copyAr=arSel.value;S.copyAr=arSel.value;save();
    const open=document.querySelector('.concept-card.copy-open');
    if(open&&ui.copyCard){renderCopyPanel(open,ui.copyCard)}
    renderTargetBar();
  };
}
// v3.7 一键复制：卡上主按钮「复制」一次点击即用当前目标+比例复制原文版，不弹面板。
function copyPrompt(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  // 一级界面目标/比例即当前选择
  ui.copyTarget=currentTarget();ui.copyAr=currentAr();
  doCopyWithTargets(id,[ui.copyTarget],{original:true});
}
// 次级入口：换个版本复制（弹贴卡面板；多版本复制保留在面板内）
function openCopyPanel(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  const cardEl=document.querySelector(`.concept-card[data-card="${id}"]`);
  const wasOpen=cardEl&&cardEl.classList.contains('copy-open');
  document.querySelectorAll('.concept-card.copy-open').forEach(x=>{x.classList.remove('copy-open');const p=x.querySelector('.copy-panel');if(p)p.remove()});
  if(wasOpen)return;
  ui.copyCard=id;
  ui.copyTarget=S.copyTarget||'generic';
  ui.copyAr=S.copyAr||'';
  ui.copySecond='';ui.copyTranslated=null;
  if(cardEl){cardEl.classList.add('copy-open');renderCopyPanel(cardEl,id)}
}
function targetChipHTML(t,selId,curVal){
  const stale=(t.dialect&&t.dialect.checkedAt&&isStaleDialect(t.dialect.checkedAt));
  return `<button type="button" class="cp-chip ${curVal===t.id?'on':''} ${stale?'review':''}" data-${selId}="${esc(t.id)}">${esc(t.model)}${t.dialect?' · '+DIALECT_FAM_CN[t.dialect.family]:''}</button>`;
}
function renderCopyPanel(cardEl,id){
  let panel=cardEl.querySelector('.copy-panel');
  if(!panel){panel=document.createElement('div');panel.className='copy-panel';cardEl.appendChild(panel)}
  const targets=dialectTargets();
  const chosen=targets.find(t=>t.id===ui.copyTarget)||targets[0];
  const c=P().cards.find(x=>x.id===id);
  const born=(c&&c.promptTarget)||'generic';
  const bornCard=resolveDialectCard(born);
  const bornName=born==='generic'?'通用版':(bornCard?bornCard.model:born);
  panel.innerHTML=`
    <div class="cp-hint">换个版本复制：和上面的目标同步。默认给 AI 原稿，也可要按模型改写的版本。</div>
    <div class="cp-hint">目标</div>
    <div class="chip-row" id="cpTargets">${targets.map(t=>targetChipHTML(t,'target',ui.copyTarget)).join('')}</div>
    <div class="cp-hint">比例</div>
    <div class="chip-row" id="cpArs">${AR_OPTIONS.map(a=>`<button type="button" class="cp-chip ${ui.copyAr===a?'on':''}" data-ar="${esc(a)}">${a||'不指定'}</button>`).join('')}</div>
    <div class="cp-actions">
      <button class="mini primary-act" id="cpDoCopy">⧉ 复制 AI 原稿</button>
      <button class="mini" id="cpDoCompiled">复制改写版</button>
      <button class="mini" id="cpAddSecond">＋ 再加一版</button>
    </div>
    <div class="cp-actions"><button class="mini" id="cpQuickDialect">＋ 把当前模型存成一种写法</button></div>
    <div id="cpDialectBox"></div>
    <div class="cp-hint" style="margin-top:2px">这张原文出生目标：${esc(bornName)}。换目标轻加工不重组句子；要大改请用「按当前目标重写」。</div>
    <div class="cp-actions"><button class="mini" id="cpRewrite">✎ 按当前目标重写原文</button></div>
    <div id="cpRewriteBox"></div>
    <div id="cpSecondBox">${ui.copySecond?(()=>{
      const others=dialectTargets().filter(t=>t.id!==ui.copyTarget);
      return `<div class="cp-hint">第二版目标</div><div class="chip-row" id="cpSecondTargets">${others.map(t=>targetChipHTML(t,'second',ui.copySecond)).join('')}</div>
        <div class="cp-actions"><button class="mini primary-act" id="cpDoBoth">⧉ 复制两版</button></div>`;
    })():''}</div>
    <div class="cp-other">
      <input id="cpOtherModel" placeholder="其他模型名（可选贴官方指南）">
      <button class="mini" id="cpTranslate">现翻这版</button>
    </div>
    <div id="cpTranslatedBox"></div>
    <div class="cp-hint">当前：${esc(chosen.model)} · ${chosen.dialect?DIALECT_FAM_CN[chosen.dialect.family]+' / '+(chosen.dialect.negativeKind||chosen.dialect.negative):'旧三档兜底'}${ui.copyAr?' · '+esc(ui.copyAr):''}</div>`;
  panel.querySelectorAll('#cpTargets [data-target]').forEach(b=>b.onclick=()=>{
    ui.copyTarget=b.dataset.target;S.copyTarget=ui.copyTarget;save();
    renderTargetBar();renderCopyPanel(cardEl,id);
  });
  panel.querySelectorAll('#cpArs [data-ar]').forEach(b=>b.onclick=()=>{
    ui.copyAr=b.dataset.ar;S.copyAr=ui.copyAr;save();
    renderTargetBar();renderCopyPanel(cardEl,id);
  });
  document.getElementById('cpDoCopy').onclick=()=>doCopyWithTargets(id,[ui.copyTarget],{original:true});
  document.getElementById('cpDoCompiled').onclick=()=>doCopyWithTargets(id,[ui.copyTarget],{original:false});
  // v3.16 P2#17：卡面复制面板（1 层）内直接存写法，确认也在同一面板内完成
  const qd=document.getElementById('cpQuickDialect');
  if(qd)qd.onclick=()=>quickDialectFromPanel(cardEl,id);
  document.getElementById('cpRewrite').onclick=()=>rewriteForTarget(id);
  if(ui.rewritePreview&&ui.rewritePreview.id===id){
    document.getElementById('cpRewriteBox').innerHTML=
      `<div class="compress-proposal"><div class="cp-label">${esc(ui.rewritePreview.model)} 版新原文 · 待替换</div>
       <pre style="white-space:pre-wrap;font-size:11px">${esc(ui.rewritePreview.text)}</pre>
       <div class="cp-actions"><button class="mini primary-act" id="cpRewriteApply">✓ 替换原文</button><button class="mini" id="cpRewriteCancel">取消</button></div></div>`;
    document.getElementById('cpRewriteApply').onclick=()=>applyRewrite(id);
    document.getElementById('cpRewriteCancel').onclick=()=>{ui.rewritePreview=null;renderCopyPanel(cardEl,id)};
  }
  document.getElementById('cpAddSecond').onclick=()=>{
    ui.copySecond=ui.copySecond?'':'generic';
    renderCopyPanel(cardEl,id);
  };
  if(ui.copySecond){
    panel.querySelectorAll('#cpSecondTargets [data-second]').forEach(b=>b.onclick=()=>{
      ui.copySecond=b.dataset.second;renderCopyPanel(cardEl,id);
    });
    document.getElementById('cpDoBoth').onclick=()=>doCopyWithTargets(id,[ui.copyTarget,ui.copySecond],{original:true});
  }
  document.getElementById('cpTranslate').onclick=()=>translateForModel(id);
  if(ui.copyTranslated){
    document.getElementById('cpTranslatedBox').innerHTML=
      `<div class="compress-proposal"><div class="cp-label">${esc(ui.copyTranslated.model)} 版（${esc(ui.copyTranslated.verified?'已按指南':'未核实：按通用写法')}）</div>
       <pre style="white-space:pre-wrap;font-size:11px">${esc(ui.copyTranslated.text)}</pre>
       <div class="cp-actions"><button class="mini" id="cpCopyTranslated">复制这版</button><button class="mini" id="cpSaveDialect">存成这个模型的写法</button></div></div>`;
    document.getElementById('cpCopyTranslated').onclick=()=>{
      copyTextRaw(ui.copyTranslated.text);
      const c=P().cards.find(x=>x.id===id);if(c)metricUse(c);
      showCompileNote(`已按 ${ui.copyTranslated.model} 版复制（现翻 · ${ui.copyTranslated.verified?'按指南':'未核实：按通用写法'}）`);
      toast('现翻版已复制 → 已取用');
    };
    document.getElementById('cpSaveDialect').onclick=()=>proposeDialectCard(id);
  }
}
const DIALECT_FAM_CN={prose:'自然句',tags:'标签权重',flags:'短语参数',hybrid:'混合'};
const DIALECT_NEG_CN={separate:'独立负面段',flag:'--no',positive:'正面改写',none:'结尾句'};
// 真正执行复制：targets 可 1 或 2 个；双版本带标注分段一次复制。
function doCopyWithTargets(id,targets,opts){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  opts=opts||{};
  const useOriginal=opts.original!==false; // 默认原文版
  const model=pImgModel();
  const parts=[],notes=[],labels=[];
  targets.forEach((t,i)=>{
    const r=useOriginal?compileExport(c,{target:t,ar:ui.copyAr,model}):compileResolved(c,{target:t,ar:ui.copyAr,model});
    const label=r.card?r.card.model:'通用版';
    labels.push(label);
    notes.push(compileNote(r.card,r.notes)+(useOriginal?'': '（改写版）'));
    parts.push(targets.length>1?`【版本 ${i+1} · ${label}】\n${r.text}`:r.text);
  });
  const text=parts.join('\n\n————\n\n');
  // v3.14.1 第14条：统一复制反馈（成功 toast / 失败可达降级）。这里标签用"提示词"，既有 showCompileNote 常驻说明保留。
  copyWithFeedback(text,'提示词');
  metricUse(c);advance(c,'used');
  // lastCompile 记到卡上；作品包导出带「导出目标」
  c.lastCompile={target:targets[0],ar:ui.copyAr,at:Date.now(),labels,mode:useOriginal?'原文版':'编译版'};
  save();
  // 编译说明常驻，覆盖实际发生的每项变换
  showCompileNote(notes.join(' ｜ ')+' → 已取用');
  // 收起面板
  const cardEl=document.querySelector(`.concept-card[data-card="${id}"]`);
  if(cardEl){cardEl.classList.remove('copy-open');const p=cardEl.querySelector('.copy-panel');if(p)p.remove()}
}
// v3.7：按当前目标重写原文——调语言段，按目标卡 writeNote 把这张卡原文重写成目标方言；一次一张、用户触发。
async function rewriteForTarget(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  const target=currentTarget(),card=resolveDialectCard(target),d=card&&card.dialect;
  const note=(d&&d.writeNote)||'用中性白话写一段连贯提示词。';
  const name=card?card.model:'通用版';
  if(S.mode!=='api'||!S.apiKey){
    // 演示模式：本地按目标口径把槽位洗一段原文，诚实标 demoOriginal
    const pt=demoOriginal(c.machine||machineFromProse(c.prose,c.title),target);
    ui.rewritePreview={id,text:pt,target,model:name,demo:true};
    const cardEl=document.querySelector(`.concept-card[data-card="${id}"]`);
    if(cardEl)renderCopyPanel(cardEl,id);
    toast('演示模式：已按 '+name+' 口径生成新原文（本地模板）');
    return;
  }
  toast('正在按 '+name+' 重写原文…');
  try{
    const base=c.promptText||localOriginal(c.prose,c.layers);
    const {data}=await routeChat((m,mb)=>({model:m,messages:[
      {role:'system',content:plainSystemBody(`你是提示词改写助手。按「${name}」的写法规范，把给定提示词改写成一段可直接粘贴的连贯提示词（散文、无标题行、无槽位痕迹）。写法规范：${note}\n不要解释，只输出改写后的提示词。`,m,mb)},
      {role:'user',content:base}],temperature:0.4,...extraChatParams(m)}));
    const text=(data.choices[0].message.content||'').trim();
    if(!text){toast('模型没返回内容，未替换');return}
    ui.rewritePreview={id,text,target,model:name,demo:false};
    const cardEl=document.querySelector(`.concept-card[data-card="${id}"]`);
    if(cardEl)renderCopyPanel(cardEl,id);
  }catch(e){notify('重写没成功，原文没动。',String(e&&e.message||e))}
}
// v3.8：记录一次原文版本（文本+来源+时间+改动一句话），供历程导图回溯
function recordVersion(c,source,note){
  if(!c)return;
  if(!Array.isArray(c.versions))c.versions=[{text:c.promptText||'',target:c.promptTarget||'generic',source:'原始出卡',at:c.createdAt||Date.now(),note:'早期卡，仅当前节点'}];
  c.versions.push({text:c.promptText||'',target:c.promptTarget||c.bornTarget||'generic',source:source||'原文变更',at:Date.now(),note:note||''});
}
function applyRewrite(id){
  const rp=ui.rewritePreview;if(!rp||rp.id!==id)return;
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  // v3.10：复制前若要改提示词，用户确认替换时记「原文→改后」摘要（默认关，开关开启才记）
  logCopyEdit(c.promptText,rp.text);
  // 原原文进历史（可撤销一次）
  ui.undoOriginal={id,text:c.promptText,target:c.promptTarget,at:Date.now()};
  recordVersion(c,'按目标重写','按 '+rp.model+' 重写原文');
  c.promptText=rp.text;c.promptTarget=rp.target;
  c.meta={...(c.meta||{}),rewrittenTo:rp.model};
  ui.rewritePreview=null;save();renderAll();
  toast('已替换为 '+rp.model+' 版原文（出生目标已更新；旧原文可撤销一次）');
}
function showCompileNote(text){
  const el=document.getElementById('compileNote');if(!el)return;
  el.textContent=text;el.classList.add('show');
}
// 方言卡核对日期距今 >180 天 → 目标 chip 上标「建议复核」（中性，不拦截）
function isStaleDialect(checkedAt){
  if(!checkedAt)return false;
  const t=Date.parse(checkedAt);if(!Number.isFinite(t))return false;
  return (Date.now()-t)>180*86400000;
}
// 无卡模型现翻：调语言段把这张卡翻成目标模型版。无指南按通用散文，头部注明「未核实」。
async function translateForModel(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  const cardEl=document.querySelector(`.concept-card[data-card="${id}"]`);
  const nameEl=cardEl&&cardEl.querySelector('#cpOtherModel');
  const model=(nameEl&&nameEl.value.trim())||'';
  if(!model){toast('先填模型名');return}
  const guide=(nameEl&&nameEl.dataset.guide)||'';
  const base=compileResolved(c,{target:ui.copyTarget,ar:ui.copyAr,model:pImgModel()}).text;
  let text,verified=false;
  if(S.mode==='api'&&S.apiKey){
    try{
      const {data}=await routeChat((m,mb)=>({model:m,messages:[
        {role:'system',content:plainSystemBody(`你是提示词编译助手。把下面的提示词改写成适合「${model}」的写法。${guide?'严格遵循这份官方指南：'+guide:'只做通用改写：连贯散文、重要信息靠前、去掉其他模型的专有参数。'}\n只输出改写后的提示词本身，不要解释。`,m,mb)},
        {role:'user',content:base}],temperature:0.3,...extraChatParams(m)}));
      text=(data.choices[0].message.content||'').trim();
      verified=!!guide;
    }catch(e){text=base;toast('现翻失败，已按通用写法兜底')}
  }else{
    text=base; // 演示模式：本地通用写法兜底，诚实标注未核实
  }
  if(!verified)text='未核实：按通用写法\n'+text;
  ui.copyTranslated={model,text,verified,guide};
  if(cardEl)renderCopyPanel(cardEl,id);
}
// 存为方言卡（提案制）：生成 dialect 卡草案，用户确认才存；confidence=低，来源标现翻+日期。
function proposeDialectCard(id){
  const tr=ui.copyTranslated;if(!tr)return;
  const box=document.getElementById('dialectProposal');
  const base=resolveDialectCard(ui.copyTarget);
  const fam=base&&base.dialect?base.dialect.family:'prose';
  const draft={profileVer:1,model:tr.model,match:[tr.model.toLowerCase()],family:'llm',
    source:'现翻 '+new Date().toISOString().slice(0,10),complexityDefault:2,
    dialect:{family:fam,negative:(base&&base.dialect?base.dialect.negative:'none'),suffix:'',textCeiling:null,
      langPref:(base&&base.dialect?base.dialect.langPref:'zh'),structure:'现翻通用写法',
      source:'现翻（未核实）',checkedAt:new Date().toISOString().slice(0,10),confidence:'low'}};
  const v=validateProfile(draft);
  if(!v.ok){notify('写法草案没建起来。'+v.error,v.error);return}
  const pf=v.profile;
  box.innerHTML=`<div class="compress-proposal"><div class="cp-label">存成这个模型的写法 · ${esc(pf.model)} · 待确认</div>
    <div class="pf-line">家族：${DIALECT_FAM_CN[pf.dialect.family]} · 负面：${DIALECT_NEG_CN[pf.dialect.negative]} · 可信度：低（不进方言体检）</div>
    <div class="note" style="font-size:11px">来源：${esc(pf.source)} · 资料少，可在档案页复核</div>
    <div class="cp-actions"><button class="mini" id="dialectSave">✓ 确认存卡</button><button class="mini" id="dialectCancel">取消</button></div></div>`;
  document.getElementById('dialectSave').onclick=()=>{
    if(S.modelProfiles.some(x=>x.model===pf.model)){toast('已有同名档案，请改模型名');return}
    S.modelProfiles.push(pf);save();box.innerHTML='';refreshProfileUI();
    toast('写法已保存（资料少，可在档案页复核）');
  };
  document.getElementById('dialectCancel').onclick=()=>{box.innerHTML=''};
}
// 预览机器面：编译结果先给人看，确认后再复制（不改状态、不计取用）
function previewMachine(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  const t=currentTarget(),ar=currentAr();
  const ro=compileExport(c,{target:t,ar,model:pImgModel()});
  const rc=compileResolved(c,{target:t,ar,model:pImgModel()});
  const txt=`【AI 原稿 · ${ro.card?ro.card.model:'通用版'}（默认）】\n${ro.text}\n${compileNote(ro.card,ro.notes)}\n\n————\n\n【改写版 · ${rc.card?rc.card.model:'通用版'}（备选）】\n${rc.text}\n${compileNote(rc.card,rc.notes)}`;
  if(S.mode==='api'&&S.apiKey&&confirm(txt+'\n\n复制「AI 原稿」？')){
    copyTextRaw(ro.text);toast('AI 原稿已复制');
  }else alert(txt);
}
function advance(c,state){
  const order={concept:0,used:1,imaged:2,reviewed:3,final:4,discarded:9};
  if(order[state]>=order[c.state]) c.state=state; save(); renderAll();
}
function toggleLock(id,dim){
  const c=P().cards.find(x=>x.id===id); if(!c)return;
  const i=c.locks.indexOf(dim);
  if(i>=0)c.locks.splice(i,1);else c.locks.push(dim);
  save(); renderCards();
}
function reroll(id){
  const c=P().cards.find(x=>x.id===id); if(!c)return;
  if(S.mode==='api'&&S.apiKey){
    apiRerollSync(c); // fire-and-forget handled below；原卡只读不写
    return;
  }
  // v3.11.1：演示分支与 API 分支同口径——原卡任何字段逐字不写，只产出一张完整新卡。
  const t=theme(document.getElementById('seed').value)||theme('');
  const keep=(c.locks||[]).map(d=>dimPhrase(d,t)).filter(Boolean).join('，');
  let prose=makeProse(t,c.slot==='surprise'?'surprise':c.slot==='explore'?'explore':'comfort');
  if(keep) prose=keep+'。'+prose;
  // 走与演示出卡相同的结构构造：layers/promptText/promptTarget/machine/tags/versions 齐全
  const title=c.title+' · 变体';
  const layers=layersFromProse(prose,title);
  const machine=machineFromProse(prose,title);
  const pt=demoOriginal(machine,currentTarget());
  const meta={...(c.meta||{}),locked:(c.locks||[]).slice()};
  P().cards.push({
    id:uid(),title,prose,batchId:c.batchId,slot:c.slot,layers,machine,promptText:pt,promptTarget:currentTarget(),
    versions:[{text:pt,target:currentTarget(),source:'锁定重随',at:Date.now(),note:'锁定：'+((c.locks||[]).join('、')||'无')}],
    bornTarget:currentTarget(),tags:deriveTags({machine,layers,promptText:pt,promptTarget:currentTarget(),slot:c.slot,meta}),
    meta,state:'concept',locks:[...(c.locks||[])],parentId:c.id,imageIds:[],review:null,createdAt:Date.now()
  });
  save(); renderAll(); toast('留住你选的，其余已重写（原卡未改动）');
}
function dimPhrase(d,t){return {主体:t,场景:'雨后的街角',氛围:'安静而潮湿',镜头:'低机位',光色:'黄昏的光',瞬间:'刚下过雨'}[d]||''}
async function apiRerollSync(c){
  // v3.11 P0-4：原卡只读不写——锁定的维度从 c.locks/c.meta 读取，绝不改 c 的任何字段。
  ensureLayers(c);
  const locks=(c.locks||[]).slice();
  const sourceText=String(c.promptText||c.layers.image||c.prose||'').trim();
  // 输出格式与初次生成一致（标题 + 钩子｜ + 画面｜ + 原文｜ 四段），与 SKILL.md §四对齐
  const user=`这是一张概念卡的「锁定重随」：保留锁定的维度【${locks.join('、')||'无'}】，其余重新发散。\n`+
    `请输出一张新卡，格式与初次生成完全相同，严格四段：\n`+
    `### 卡1·〔新短标题〕\n钩子｜〔10–18字：具体主体+一个看得见的反常点〕\n画面｜〔现在时、只写能看见的画面〕\n原文｜〔一段可直接粘进生图工具的连贯提示词〕\n`+
    `不要解释、不要总结。\n原卡（供参考，锁定项必须保留）：${sourceText}`;
  try{
    const {data}=await routeChat(model=>({
      model,messages:[{role:'system',content:chatSystemBody(model)},{role:'user',content:user}],...extraChatParams(model)
    }));
    const text=String(data.choices[0].message.content||'').trim();
    // 走与初次生成相同的解析路径，产出完整 layers + promptText + 槽位
    const parsed=parseCards(text,currentTarget(),'');
    const base=parsed.cards.find(x=>!x._fallback)||parsed.cards[0];
    if(!base||!String(base.promptText||'').trim())throw new Error('模型输出没有可解析的原文，未改动原卡');
    const child={...base,id:uid(),title:(base.title||c.title)+' · 变体',batchId:c.batchId,
      slot:c.slot,meta:{...(base.meta||{}),locked:locks},state:'concept',
      locks:[...locks],parentId:c.id,imageIds:[],review:null,createdAt:Date.now(),
      versions:[{text:base.promptText,target:base.promptTarget||currentTarget(),source:'锁定重随',at:Date.now(),note:'锁定：'+(locks.join('、')||'无')}]};
    P().cards.push(child);
    save(); renderAll(); toast('已按锁定项重随（原卡未改动）');
  }catch(e){toast('重随失败：'+e.message+'（原卡未改动）')}
}
// 相对调：点击"更X一点"，只给模型一条相对指令整段重写这张卡。
// 设计约束：不写偏好层、不进维度面板；生成子卡保留原卡（这次近那次远）；惊喜位允许（显式用户指令，非自动注入）。
async function relativeTune(id,key){
  const c=P().cards.find(x=>x.id===id); if(!c)return;
  const tune=REL_TUNES.find(t=>t.key===key); if(!tune)return;
  logInput('相对调',tune.label+(c.title?'（'+c.title+'）':''));
  let prose;
  if(S.mode==='api'&&S.apiKey){
    const user=`这是一张概念卡。请把它整段重写成新版，只做下面这一处"相对"调整，其余句子、主体和意象尽量保持不变，仍是三四句连贯 prose，不要解释、不要加标题。\n相对调整：比原来${tune.api}。\n原概念卡：${c.prose}`;
    try{
      const {data}=await routeChat(model=>({
        model,messages:[{role:'system',content:chatSystemBody(model)},{role:'user',content:user}],...extraChatParams(model)
      }));
      prose=(data.choices[0].message.content||'').trim();
      if(!prose)throw new Error('空返回');
    }catch(e){
      // API 失败时明标本地兜底，绝不伪装成模型产出（与 P0-2 一致）
      prose=c.prose+'（'+tune.demo+'）';
      toast('相对调失败，已用本地草稿：'+e.message);
      pushTuneCard(c,key,tune.label,prose,true);
      return;
    }
  }else{
    // 演示：把相对短语拼到原 prose，明确标出改了哪一处
    prose=c.prose+'（'+tune.demo+'）';
  }
  pushTuneCard(c,key,tune.label,prose,false);
}
function pushTuneCard(c,key,label,prose,fallback){
  const child={id:uid(),title:c.title.replace(/ · 更.+一点$/,'')+' · 更'+label.replace('更',''),prose,
    promptText:prose,promptTarget:c.promptTarget||c.bornTarget||'generic',bornTarget:c.bornTarget||c.promptTarget,
    versions:[{text:prose,target:c.promptTarget||c.bornTarget||'generic',source:'相对调：'+label,at:Date.now(),note:label}],
    batchId:c.batchId,slot:c.slot,meta:{...(c.meta||{}),relTune:key,relLabel:label,...(fallback?{fallback:true}:{})},
    state:'concept',locks:[...c.locks],parentId:c.id,imageIds:[],review:null,createdAt:Date.now()};
  P().cards.push(child);save();renderAll();
  toast('已生成「'+label+'」变体 · 原卡保留，可并排对比');
}
function discard(id){
  const p=P(),c=p.cards.find(x=>x.id===id);if(!c)return;
  const prev=c.state;c.state='discarded';c.discardedAt=Date.now();c.prevState=prev;
  // v3.8：废弃主攻/副攻卡沿用现有规则清焦点并出声
  let focusMsg='';
  if(p.focusId===id){p.focusId=null;if(ui.selected===id)ui.selected=null;focusMsg='（这张是主攻，已一并取消主攻）'}
  if(p.secondId===id){p.secondId=null;focusMsg+='（已一并取消副攻）'}
  // 工作台页签里若开着这张，移除页签
  ui.wbTabs=ui.wbTabs.filter(t=>t.id!==id);
  save();renderAll();if(ui.view==='wb')renderWorkbench();
  toast('这张卡已废弃 → 在设置页「卡片与图片」里能找回。'+focusMsg,
    {label:'撤销',fn:()=>restoreDiscarded(id,prev,true)});
}
// v3.8：恢复废弃卡（回原批次位置——卡片在 p.cards 里的位置从未变动，只改状态）
function restoreDiscarded(id,prev,silent){
  const p=P(),c=p.cards.find(x=>x.id===id);if(!c)return;
  c.state=(prev&&prev!=='discarded')?prev:'concept';
  delete c.discardedAt;delete c.prevState;
  save();renderAll();if(ui.view==='wb')renderWorkbench();
  if(!silent)toast('已恢复到原批次位置');
}
// v3.8：彻底删除一张废弃卡（含其图片、收藏、焦点引用，本地优先、数据不丢语义——删的是用户明确要删的废弃卡）
function purgeCard(id){
  const p=P();
  p.cards=p.cards.filter(x=>x.id!==id);
  const imgIds=p.images.filter(x=>x.cardId===id).map(x=>x.id);
  p.images=p.images.filter(x=>x.cardId!==id);
  S.favorites=(S.favorites||[]).filter(f=>f.cardId!==id);
  if(p.focusId===id)p.focusId=null;if(p.secondId===id)p.secondId=null;
  if(ui.selected===id)ui.selected=null;
  ui.wbTabs=ui.wbTabs.filter(t=>t.id!==id);
  imgIds.forEach(i=>{try{if(imgStoreReady)idbDel(i)}catch(e){}});
  save();renderAll();renderBin();if(ui.view==='wb')renderWorkbench();
  toast('已彻底删除这张卡');
}

// ===== v3.8：回收站渲染 =====
function renderBin(){
  const el=document.getElementById('binList');if(!el)return;
  const p=P();const disc=p.cards.filter(c=>c.state==='discarded').slice().sort((a,b)=>(b.discardedAt||0)-(a.discardedAt||0));
  if(!disc.length){el.innerHTML='<div class="bin-empty">回收站是空的。</div>';return}
  el.innerHTML=disc.map(c=>{
    const t=new Date(c.discardedAt||c.createdAt||Date.now()).toLocaleString('zh-CN');
    return `<div class="bin-row"><span class="br-title">${esc(c.title)}</span><span class="br-at">${esc(t)}</span>
      <button class="mini" data-bin="restore" data-id="${c.id}">恢复</button>
      <button class="mini danger" data-bin="purge" data-id="${c.id}">彻底删除</button></div>`;
  }).join('');
  el.querySelectorAll('[data-bin]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.id;
    if(b.dataset.bin==='restore'){const c=p.cards.find(x=>x.id===id);restoreDiscarded(id,c&&c.prevState,false)}
    else purgeCard(id);
    renderBin();
  });
}

// ===== v3.8：图片按需出现 =====
// 认领提示条：有待认领图（cardId 为空）时在流顶部出现
function renderClaimHint(){
  const p=P();const n=(p.images||[]).filter(i=>!i.cardId).length;
  const hint=document.getElementById('claimHint');if(!hint)return;
  hint.classList.toggle('hidden',n===0||ui.view!=='flow');
  const cnt=document.getElementById('claimHintCount');if(cnt)cnt.textContent=`有 ${n} 张图还没配到卡`;
}
// 一次性轻提示：项目内第一次有卡被取用后出，关掉或出现过都不再出现
function maybeFirstUseTip(){
  // metricUse 被调用即代表用户取用了一张卡（复制/生图等），此处就是"第一次取用后"的时机
  if(S.seenFirstUseTip)return;
  S.seenFirstUseTip=true;save();
  const tip=document.getElementById('firstUseTip');if(tip)tip.classList.remove('hidden');
}
// 卡身配图键：选图直接归这张卡（不走待认领托盘）
function attachToCard(id){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  ui.attachCardId=id;
  document.getElementById('fileInput').click();
}
// v3.9.1：统一入库函数（砍回流时被误删，按 v3.8.1 定义恢复；回流专属逻辑不恢复）
// 手动收图唯一入口：窗口 drop / paste / #fileInput / 抽屉拖放区 / 卡身与工作台配图键都走这里
function handleFiles(files,opt){
  const p=P();opt=opt||{};
  // 配图键指定了目标卡 → 直接归这张卡；否则进待认领托盘
  const targetId=opt.cardId||ui.attachCardId||null;
  [...files].forEach(f=>{
    if(!f.type.startsWith('image/'))return;
    const r=new FileReader();
    r.onload=e=>{
      const img=new Image();
      img.onload=async()=>{
        const max=900,sc=Math.min(1,max/Math.max(img.width,img.height));
        const cv=document.createElement('canvas');cv.width=img.width*sc;cv.height=img.height*sc;
        cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
        const rec=await makeImgRecord(cv.toDataURL('image/jpeg',.78),{name:f.name,cardId:targetId});
        if(targetId){const c=p.cards.find(x=>x.id===targetId);if(c&&c.state==='used')c.state='imaged'}
        p.images.push(rec);
        save();renderImages();renderClaimHint();if(ui.view==='wb')renderWorkbench();
      };
      img.src=e.target.result;
    };
    r.readAsDataURL(f);
  });
  ui.attachCardId=null;
  setTimeout(()=>toast(targetId?'已配到这张卡 → 已出图':'图片已收进来（去设置页「卡片与图片」配到卡上）'),200);
}
// 全局拖放：窗口任意处拖图进来提高亮，松手收图（走 handleFiles 现有链路）
(function bindGlobalDrop(){
  const gh=document.getElementById('globalDrop');let depth=0;
  window.addEventListener('dragenter',e=>{if(!e.dataTransfer||!Array.from(e.dataTransfer.types||[]).includes('Files'))return;e.preventDefault();depth++;if(gh)gh.classList.remove('hidden')});
  window.addEventListener('dragover',e=>{if(e.dataTransfer&&Array.from(e.dataTransfer.types||[]).includes('Files'))e.preventDefault()});
  window.addEventListener('dragleave',e=>{e.preventDefault();depth=Math.max(0,depth-1);if(depth===0&&gh)gh.classList.add('hidden')});
  window.addEventListener('drop',e=>{
    if(!e.dataTransfer||!e.dataTransfer.files||!e.dataTransfer.files.length)return;
    e.preventDefault();depth=0;if(gh)gh.classList.add('hidden');
    handleFiles(e.dataTransfer.files);
  });
  window.addEventListener('paste',e=>{
    const items=(e.clipboardData&&e.clipboardData.items)||[];const files=[];
    for(const it of items){if(it.type&&it.type.startsWith('image/')){const f=it.getAsFile();if(f)files.push(f)}}
    if(files.length){e.preventDefault();handleFiles(files);toast('已从剪贴板收图 → 去「卡片与图片」配到卡上')}
  });
})();

// ===== v3.8：批量出图队列 =====
// 收集已取用（used/concept 视作可取用？口径=已取用未出图：state==='used'）且无图的卡
function batchQueueCards(key){
  const p=P();
  let cards=p.cards.filter(c=>c.state==='used'&&!(p.images||[]).some(i=>i.cardId===c.id));
  if(key&&key!=='__older__'){
    const b=(p.batchLog||[]).find(x=>x.batchId===key);
    if(b)cards=cards.filter(c=>c.batchId===key);
  }
  return cards.filter(c=>c.state!=='discarded');
}
function imgConfigured(){return !!(S.imgKey||S.imgKey2)} // 未配置生图段时入口不出现
async function startBatchGen(key){
  if(!imgConfigured()){toast('还没配置生图段（在设置里填生图 Key）；演示模式可先单张出图试试');return}
  const cards=batchQueueCards(key);
  if(!cards.length){toast('本批没有「已取用且未出图」的卡');return}
  ui.batchQueue={total:cards.length,i:0,cancel:false,results:[]};
  // 进度浮层挂 body（流里/工作台里都能看到），带关闭按钮
  let box=document.getElementById('batchQueueBox');
  if(!box){
    box=document.createElement('div');box.id='batchQueueBox';box.className='wb-sec';
    box.style.cssText='position:fixed;right:20px;bottom:20px;z-index:95;width:340px;max-height:70vh;overflow:auto;box-shadow:var(--shadow)';
    const close=document.createElement('button');close.className='icon-btn';close.textContent='✕';close.style.cssText='float:right';
    close.onclick=()=>box.remove();box.appendChild(close);
    document.body.appendChild(box);
  }
  for(let i=0;i<cards.length;i++){
    if(ui.batchQueue.cancel)break;
    const c=cards[i];ui.batchQueue.i=i+1;
    renderQueue(box,c,'run');
    const before=(P().images||[]).filter(x=>x.cardId===c.id).length;
    let err=null;
    try{
      // 出图函数内部会吞掉自己的错（toast 提示），所以用"该卡是否真的多了图"判定成功与否
      if(S.mode==='api'&&S.imgKey)await apiGenImage(c);else await demoGenImage(c);
    }catch(e){err=e.message||'出图异常'}
    const after=(P().images||[]).filter(x=>x.cardId===c.id).length;
    if(!err&&after>before){
      ui.batchQueue.results.push({title:c.title,ok:true});renderQueue(box,c,'ok');
    }else{
      const msg=err||'无新图产生';
      ui.batchQueue.results.push({title:c.title,ok:false,err:msg});renderQueue(box,c,'fail');
      toast('队列：'+c.title+' 出图失败，已跳过继续：'+msg);
    }
  }
  const ok=ui.batchQueue.results.filter(r=>r.ok).length,fail=ui.batchQueue.results.length-ok;
  const done=document.createElement('div');done.className='ln-detail';
  done.innerHTML=`队列结束：成功 ${ok} 张${fail?'，失败 '+fail+' 张（已跳过）':''}${ui.batchQueue.cancel?'，已取消剩余':''}。`;
  box.appendChild(done);
  toast(`批量出图完成：成功 ${ok} 张${fail?'，失败 '+fail+' 张':''}`);
  ui.batchQueue=null;renderAll();
}
function renderQueue(box,card,status){
  const q=ui.batchQueue;if(!q)return;
  let head=box.querySelector('.q-head');
  if(!head){head=document.createElement('div');head.className='q-head';box.insertBefore(head,box.firstChild)}
  head.innerHTML=`<h3>批量出图队列 <span class="wb-sec-sub">第 ${q.i} / ${q.total} 张 · 当前：${esc(card.title)}</span></h3>
    <button class="mini" id="queueCancel">取消剩余</button>`;
  const cb=document.getElementById('queueCancel');if(cb)cb.onclick=()=>{if(ui.batchQueue)ui.batchQueue.cancel=true;toast('已请求取消：正在出的这张返回后停止')};
  const row=document.createElement('div');row.className='queue-row';
  const st={run:'⏳ 出图中',ok:'✓ 完成',fail:'✕ 失败（已跳过）',wait:'等待'}[status]||status;
  row.innerHTML=`<span>${esc(card.title)}</span><span class="q-st ${status==='ok'?'q-ok':status==='fail'?'q-fail':status==='run'?'q-run':'q-wait'}">${st}</span>`;
  box.appendChild(row);
}



function claimImage(imgId,cardId){
  const p=P(),im=p.images.find(x=>x.id===imgId);if(!im)return;
  // 解除该卡原有图片
  p.images.forEach(x=>{if(x.cardId===cardId)x.cardId=null});
  im.cardId=cardId;
  const c=p.cards.find(x=>x.id===cardId);
  if(c&&c.state==='used') c.state='imaged';
  save();renderAll();toast('已配到卡片 → 已出图');
}

// v3.16 P2#17：从卡面复制面板直接「存成这个模型的写法」——草案与确认都在同一面板内完成（≤2 层）。
function quickDialectFromPanel(cardEl,id){
  const box=cardEl.querySelector('#cpDialectBox');if(!box)return;
  const t=resolveDialectCard(ui.copyTarget||currentTarget());
  const name=(t&&t.model)||'未命名模型';
  const fam=(t&&t.dialect&&t.dialect.family)||'prose';
  const draft={profileVer:1,model:name,match:[String(name).toLowerCase()],family:'llm',
    source:'从卡片直接存（'+new Date().toISOString().slice(0,10)+'）',complexityDefault:2,
    dialect:{family:fam,negative:(t&&t.dialect&&t.dialect.negative)||'none',suffix:'',textCeiling:null,
      langPref:(t&&t.dialect&&t.dialect.langPref)||'zh',structure:'按当前模型写法',
      source:'卡片直接存（未核实）',checkedAt:new Date().toISOString().slice(0,10),confidence:'low'}};
  const v=validateProfile(draft);
  if(!v.ok){notify('写法草案没建起来。'+v.error,v.error);return}
  const pf=v.profile;
  box.innerHTML=`<div class="compress-proposal"><div class="cp-label">存成「${esc(pf.model)}」的写法 · 待确认</div>
    <div class="pf-line">表达：${DIALECT_FAM_CN[pf.dialect.family]} · 负面：${DIALECT_NEG_CN[pf.dialect.negative]} · 资料少（不进体检）</div>
    <div class="cp-actions"><button class="mini" id="cpDiaSave">✓ 存下</button><button class="mini" id="cpDiaCancel">取消</button></div></div>`;
  const sv=document.getElementById('cpDiaSave');
  if(sv)sv.onclick=()=>{
    if((S.modelProfiles||[]).some(x=>x.model===pf.model)){toast('已有同名档案，换个模型名再存');return}
    S.modelProfiles.push(pf);save();
    if(typeof refreshProfileUI==='function')refreshProfileUI();
    box.innerHTML='';toast('写法已存下（资料少，可在模型档案里复核）');
  };
  const cc=document.getElementById('cpDiaCancel');
  if(cc)cc.onclick=()=>{box.innerHTML=''};
}
