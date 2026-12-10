// ---------- v3.0 改图保留清单模板（"只改 X" + 每轮重申保留清单，防漂移）----------
// 按卡片机器槽位预填六项；ui.retain[cardId] = {on:{key:bool}, text:{key:string}}，用户可勾选/改措辞。
const RETAIN_KEYS=[
  {key:'subject',label:'主体',get:c=>c.machine&&c.machine.subject},
  {key:'action',label:'动作',get:c=>c.machine&&c.machine.action},
  {key:'space',label:'空间布局',get:c=>c.machine&&c.machine.space},
  {key:'light',label:'光线',get:c=>c.machine&&c.machine.light},
  {key:'color',label:'色彩',get:c=>c.machine&&c.machine.color},
  {key:'style',label:'风格',get:c=>c.machine&&c.machine.style}
];
function initRetain(c){
  if(ui.retain[c.id])return ui.retain[c.id];
  const on={},text={};
  RETAIN_KEYS.forEach(k=>{const v=k.get(c);if(v){on[k.key]=true;text[k.key]=v}});
  return ui.retain[c.id]={on,text};
}
// 拼出指令骨架："只改 X" + 保留清单。changeOnly 为用户填的"要改的那一处"，X 为空则提示先填。
function buildRetainInstruction(c,changeOnly){
  const r=initRetain(c),kept=RETAIN_KEYS.filter(k=>r.on[k.key]&&(r.text[k.key]||k.get(c)));
  const lines=kept.map(k=>`保留${k.label}：${r.text[k.key]||k.get(c)}`);
  const head=changeOnly?`只改这一处：${changeOnly}（其余一律不动）`:'只改这一处：〔在此填要改的那一处〕（其余一律不动）';
  return `${head}\n必须保留：\n${lines.map((x,i)=>`${i+1}. ${x}`).join('\n')}\n一次只改这一处，不要改动上面列出的保留项。`;
}
// 每轮改图都重新带上完整保留清单（用户填了"只改 X"才启用），防漂移的关键就是反复声明
function effectiveEditProse(c){
  const change=(ui.retainEdit&&ui.retainEdit[c.id])||'';
  if(change.trim())return buildRetainInstruction(c,change.trim());
  return ui.revisedProse||c.prose;
}
function renderReview(){
  const c=P().cards.find(x=>x.id===ui.reviewOf);
  const content=document.getElementById('reviewContent');
  const empty=document.getElementById('reviewEmpty');
  if(!content||!empty)return; // v3.8：复盘容器在工作台内动态生成；不在工作台时无容器，安全返回
  if(!c||!S.features.review){
    content.classList.add('hidden'); empty.classList.remove('hidden');
    if(!S.features.review) empty.textContent='复盘还没开启。去设置 → 我的偏好 → 开关里打开。';
    return;
  }
  empty.classList.add('hidden'); content.classList.remove('hidden');
  // v3.11 P0-2：API 失败态——常驻报错 + 重试入口，绝不渲染三栏假评语
  if(ui.reviewError&&ui.reviewOf===c.id){
    content.innerHTML=`<div style="padding:18px;border:1px solid var(--accent2);border-radius:10px;background:rgba(255,90,90,.06)">
      <div style="font-weight:600;color:var(--accent2);margin-bottom:8px">⚠ 这次复盘没成功，没有模型点评</div>
      <div class="note" style="margin-bottom:12px">${esc(ui.reviewError.message||'请求失败')}。为了不误导你，这里不会显示任何"点评"——演示数据也不会来顶替。</div>
      <button class="mini" id="reviewRetryInline">↻ 重试复盘</button>
    </div>`;
    const ri=document.getElementById('reviewRetryInline');if(ri)ri.onclick=retryReview;
    return;
  }
  // v3.14.1 第15条：前置条件不满足时给明示状态+下一步，不再无限「正在请求…」
  if(!ui.reviewData){
    const hasImg=(P().images||[]).some(i=>i.cardId===c.id);
    const rc=rvCfg(),apiReady=S.mode==='api'&&!!rc.key;
    let msg,next;
    if(!hasImg){msg='复盘需要先有一张配图';next='点②区的「🎨 生图」出一张，或「⊕ 配图」把外面的图归进来，再复盘。'}
    else if(!apiReady){msg='复盘需要多模态 API';next='去 ⚙ 设置 → ①连接 填一个支持看图（多模态）的视觉模型，或切回演示模式看示例点评。'}
    else{msg='正在请求多模态复盘…';next='模型看图需要一点时间；若长时间没响应会显示错误并给重试入口。'}
    content.innerHTML=`<div class="empty" style="line-height:1.7"><b>${esc(msg)}</b><br><span style="font-size:11.5px">${esc(next)}</span></div>`;
    return;
  }
  const d=ui.reviewData;
  // v3.11 P0-2：演示数据常驻标注（可见文本），与真实模型产出明确区分
  const demoBanner=d._demo?'<div class="note" style="color:var(--accent2);border:1px dashed var(--accent2);border-radius:8px;padding:8px 10px;margin-bottom:12px">演示数据 · 非模型产出（下面是固定示例，未看你的图，别据此锁定下一轮）</div>':'';
  const isAdopted=(kind,txt)=>ui.adopted.some(a=>a.key===kind+':'+txt)?' on':'';
  // v3.0：复盘锚点并排——把本批锚点图摆出来，让"有没有漂移"看得见
  let anchorHtml='';
  const ans=c.meta&&c.meta.anchors;
  const allAnchors=ans?[...(ans.style||[]).map(a=>({...a,kind:'style'})),...(ans.role||[]).map(a=>({...a,kind:'role'}))]:[];
  if(allAnchors.length){
    anchorHtml=`<div class="rb-title" style="margin-top:6px">本批参考图（对照看有没有跑偏）</div><div class="anchor-review">${
      allAnchors.map(a=>`<div class="ar-cell ${a.kind==='style'?'style-anchor':'role-anchor'}"><img src="${a.src}" alt="${esc(a.name)}"><span>${a.kind==='style'?'风格':'角色'}·${esc((a.name||'').slice(0,10))}</span></div>`).join('')
    }</div>`;
  }
  // 修订提示词对比区
  const revise=ui.revisedProse?`
    <div class="revise-box">
      <div class="rb-title">✎ 修订版提示词 <span style="font-weight:400;color:var(--faint)">· 一次只改一处，据你采纳的点评</span></div>
      <div class="revise-cmp">
        <div class="rc-col"><h5>原版</h5><p>${esc(c.prose)}</p></div>
        <div class="rc-col new"><h5>修订版</h5><p>${esc(ui.revisedProse)}</p></div>
      </div>
    </div>`:'<div class="note" style="margin-top:12px">点「跑偏的」或「意外好的」里的采纳按钮，系统会据此生成修订版提示词。</div>';
  // v3.0 改图保留清单模板（可勾选增删、改措辞；每轮改图都重申，防漂移）
  ensureLayers(c);
  const rr=initRetain(c);
  const changeOnly=ui.retainEdit&&ui.retainEdit[c.id]!=null?ui.retainEdit[c.id]:'';
  const retainHtml=`<div class="retain-box">
    <div class="rb-title">📋 改图保留清单 <span style="font-weight:400;color:var(--faint)">· 只改 X + 逐条保留，每轮都重申，防越改越漂</span></div>
    <div class="form-row"><label>只改这一处（X）</label><input id="retainChange" placeholder="例：把背景那盏灯换成冷白" value="${esc(changeOnly)}"></div>
    <div class="retain-items">${RETAIN_KEYS.map(k=>{
      const v=rr.text[k.key]||k.get(c);if(!v)return '';
      return `<label class="retain-item"><input type="checkbox" data-rkey="${k.key}" ${rr.on[k.key]?'checked':''}> ${k.label} <input type="text" data-rtext="${k.key}" value="${esc(v)}" title="可改措辞"></label>`;
    }).join('')||'<span class="note">这张卡还没有可用的保留项。</span>'}</div>
    <div class="edit-instruction" id="retainInstruction">${esc(buildRetainInstruction(c,changeOnly))}</div>
    <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
      <button class="mini" id="retainCopy">⧉ 复制这份改图指令（给外部软件手改也能直接用）</button>
      <button class="mini" id="retainIntoPrompt">↧ 用作修订提示词</button>
    </div>
    <div class="note" style="margin-top:6px">清单可以直接改，不会自动发送——确认后才走改图或复制。</div>
  </div>`;
  // 并排对比区（原图为基准，累积多个改图变体）
  let compareHtml='';
  if(ui.compare){
    const p=P();
    const baseIm=p.images.find(x=>x.cardId===ui.compare.baseId);
    const cells=[];
    if(baseIm)cells.push(`<div class="cmp"><span class="cmp-tag">原 · ${esc(ui.compare.baseTitle)}</span><img src="${baseIm.src}" alt="原图"></div>`);
    (ui.compare.variants||[]).forEach(v=>{
      const vi=p.images.find(x=>x.cardId===v.id);
      if(vi)cells.push(`<div class="cmp new"><span class="cmp-tag">${esc(v.label)}</span><img src="${vi.src}" alt="${esc(v.label)}"></div>`);
    });
    if(cells.length>1)compareHtml=`
      <div class="rb-title" style="margin-top:16px">⚖ 改图并排比 <span style="font-weight:400;color:var(--faint)">· 每张新图都单独留着，原图没被覆盖</span></div>
      <div class="compare-row${cells.length>2?' multi':''}">${cells.join('')}</div>`;
  }
  const depth=chainDepth(c);
  const brake=depth>=S.maxRounds;
  const method=ui.editMethod||'reout';
  const methodHint={
    reout:'抛开原图，用修订提示词从头重出一张——改动彻底，适合大方向不对。',
    img2img:'以原图为底图，让模型在保留构图的前提下改写——适合整体氛围/风格微调。',
    inpaint:'在原图上涂抹要改的区域，只重绘那一块——适合改手、改物件、改局部光色。'
  }[method];
  // 局部重绘：遮罩笔刷画布
  let maskHtml='';
  if(method==='inpaint'){
    const bsrc=baseImageSrc(c);
    maskHtml=`<div class="mask-stage" id="maskStage">
      ${bsrc?`<canvas id="maskCanvas" width="1024" height="1024"></canvas>`:'<div class="note" style="padding:16px">这张卡还没有底图，请先「🎨 生图」出一张，再做局部重绘。</div>'}
    </div>
    ${bsrc?`<div class="mask-tools">
      <span>笔刷</span><input type="range" id="maskBrush" min="30" max="220" value="110">
      <button class="mini" id="maskUndo">撤销一笔</button>
      <button class="mini" id="maskClear">清空</button>
      <span style="color:var(--accent2)">白色区域 = 要改的地方</span>
    </div>`:''}`;
  }
  content.innerHTML=`
    <div style="margin-bottom:14px;font-size:12px;color:var(--muted)">针对：<b style="color:var(--text)">${esc(c.title)}</b> · 已改图 ${depth}/${S.maxRounds} 轮</div>
    ${demoBanner}
    ${anchorHtml}
    <div class="review-grid">
      <div class="rev-col good"><h4>✓ 对上的</h4><ul>${d.good.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="rev-col bad"><h4>✕ 跑偏的</h4><ul>${d.bad.map((x,i)=>`<li>${esc(x)} <button class="adopt${isAdopted('bad',x)}" data-adopt="bad" data-i="${i}" style="padding:2px 6px">采纳</button> <button class="adopt" data-logfail="${i}" style="padding:2px 6px" title="记为失败记忆，绑定当前模型">记失败</button></li>`).join('')}</ul></div>
      <div class="rev-col gem"><h4>✦ 意外好的</h4><ul>${d.gem.map((x,i)=>`<li>${esc(x)} <button class="adopt${isAdopted('gem',x)}" data-adopt="gem" data-i="${i}" style="padding:2px 6px">锁定进下一轮</button></li>`).join('')}</ul></div>
    </div>
    ${revise}
    ${retainHtml}
    <div class="rb-title" style="margin-top:16px">🛠 改图方式 <span style="font-weight:400;color:var(--faint)">· 一次只改一处，可多种方式各出一张并排比</span></div>
    <div class="edit-methods">
      <button data-method="reout" class="${method==='reout'?'active':''}">🎨 文生图重出</button>
      <button data-method="img2img" class="${method==='img2img'?'active':''}">🖼 图生图</button>
      <button data-method="inpaint" class="${method==='inpaint'?'active':''}">✏️ 局部重绘</button>
    </div>
    <div class="note" style="margin-top:8px">${methodHint}</div>
    ${maskHtml}
    <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
      <button class="mini" id="revCopy">⧉ 复制修订版提示词</button>
      <button class="primary" data-edit="${method}" ${brake?'disabled title="已到循环刹车上限"':''} style="padding:8px 16px">${method==='reout'?'🎨 重出一张':method==='img2img'?'🖼 图生图一张':'✏️ 局部重绘一张'}</button>
    </div>
    ${brake?'<div class="note" style="color:var(--accent2)">已到循环刹车上限（'+S.maxRounds+' 轮）。在设置 → 我的偏好 → 开关里可调高。</div>':''}
    ${compareHtml}`;
  content.querySelectorAll('[data-adopt]').forEach(b=>b.onclick=()=>adoptReview(b.dataset.adopt,+b.dataset.i||0));
  content.querySelectorAll('[data-logfail]').forEach(b=>b.onclick=()=>logBadAsMemFail(+b.dataset.logfail));
  content.querySelectorAll('[data-method]').forEach(b=>b.onclick=()=>{ui.editMethod=b.dataset.method;ui.maskStrokes=[];renderReview()});
  content.querySelector('[data-edit]').onclick=()=>editVariant(method);
  document.getElementById('revCopy').onclick=revisedPrompt;
  // v3.0 保留清单事件：勾选/改措辞/填要改处 → 实时重拼指令；复制；用作修订提示词
  const chg=document.getElementById('retainChange');
  if(chg){
    chg.oninput=()=>{ui.retainEdit=ui.retainEdit||{};ui.retainEdit[c.id]=chg.value;
      document.getElementById('retainInstruction').textContent=buildRetainInstruction(c,chg.value)};
    content.querySelectorAll('[data-rkey]').forEach(cb=>cb.onchange=()=>{rr.on[cb.dataset.rkey]=cb.checked;
      document.getElementById('retainInstruction').textContent=buildRetainInstruction(c,chg.value)});
    content.querySelectorAll('[data-rtext]').forEach(tx=>tx.oninput=()=>{rr.text[tx.dataset.rtext]=tx.value;
      document.getElementById('retainInstruction').textContent=buildRetainInstruction(c,chg.value)});
    document.getElementById('retainCopy').onclick=()=>{
      const out=document.getElementById('retainInstruction').textContent;
      copyTextRaw(out);toast('改图指令已复制（含保留清单，可直接粘到外部软件）');
    };
    document.getElementById('retainIntoPrompt').onclick=()=>{
      const out=document.getElementById('retainInstruction').textContent;
      ui.retainEdit=ui.retainEdit||{};ui.retainEdit[c.id]=chg.value||ui.retainEdit[c.id];
      ui.revisedProse=out;renderReview();toast('已用作修订提示词 → 可重出/图生图，指令每轮都带完整保留清单');
    };
  }
  if(method==='inpaint'&&document.getElementById('maskCanvas'))setupMaskBrush();
}
// 局部重绘遮罩笔刷：在底图上叠加半透明白色笔迹，轨迹存入 ui.maskStrokes（1024 坐标系）
function setupMaskBrush(){
  const cv=document.getElementById('maskCanvas');if(!cv)return;
  const src=baseImageSrc(P().cards.find(x=>x.id===ui.reviewOf));
  const x=cv.getContext('2d');
  const paint=(showMask)=>{
    x.clearRect(0,0,1024,1024);
    if(showMask&&src){const im=new Image();im.onload=()=>x.drawImage(im,0,0,1024,1024);im.src=src}
    else{x.fillStyle='rgba(20,18,30,.92)';x.fillRect(0,0,1024,1024)}
    // 画已有笔迹（半透明白）
    x.fillStyle='rgba(255,255,255,.55)';x.strokeStyle='rgba(255,255,255,.55)';x.lineCap='round';x.lineJoin='round';
    (ui.maskStrokes||[]).forEach(s=>{
      x.lineWidth=s.w;
      if(s.pts.length>1){x.beginPath();x.moveTo(s.pts[0].x,s.pts[0].y);for(let i=1;i<s.pts.length;i++)x.lineTo(s.pts[i].x,s.pts[i].y);x.stroke()}
      else{x.beginPath();x.arc(s.pts[0].x,s.pts[0].y,s.w/2,0,7);x.fill()}
    });
  };
  paint(true);
  let drawing=false,cur=null;
  const pos=(e)=>{const r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*1024,y:(e.clientY-r.top)/r.height*1024}};
  cv.addEventListener('pointerdown',e=>{
    drawing=true;cv.setPointerCapture(e.pointerId);
    cur={w:+(document.getElementById('maskBrush')?.value||110),pts:[pos(e)]};
    ui.maskStrokes.push(cur);paint(true);e.preventDefault();
  });
  cv.addEventListener('pointermove',e=>{if(drawing&&cur){cur.pts.push(pos(e));paint(true);e.preventDefault()}});
  cv.addEventListener('pointerup',()=>{drawing=false;cur=null});
  cv.addEventListener('pointercancel',()=>{drawing=false;cur=null});
  document.getElementById('maskUndo')?.addEventListener('click',()=>{ui.maskStrokes.pop();paint(true)});
  document.getElementById('maskClear')?.addEventListener('click',()=>{ui.maskStrokes=[];paint(true)});
}
// ---------- 成功指标看板 ----------
function metricStats(){
  const m=S.metrics,gen=SLOT_KEYS.reduce((s,k)=>s+(m.gen[k]||0),0),used=SLOT_KEYS.reduce((s,k)=>s+(m.used[k]||0),0);
  const useRate=gen?Math.round(used/gen*100):0;
  const surpriseGen=m.gen.surprise||0,surpriseUsed=m.used.surprise||0;
  // 惊喜位被选率：被取用的卡里惊喜位占比；对比它在生成里的占比，看是否真的"更常被选"
  const surpriseShareUsed=used?Math.round(surpriseUsed/used*100):0;
  const surpriseShareGen=gen?Math.round(surpriseGen/gen*100):0;
  const lift=gen&&used&&surpriseShareGen?((surpriseShareUsed/surpriseShareGen-1)*100):null;
  const medSec=median(m.firstUseMs);
  return {gen,used,useRate,surpriseGen,surpriseUsed,surpriseShareUsed,surpriseShareGen,lift,medSec,sessions:m.sessions||0,firstUseN:m.firstUseMs.length};
}
function renderMetrics(){
  const s=metricStats();
  const liftTxt=s.lift===null?'—':`${s.lift>=0?'+':''}${Math.round(s.lift)}%`;
  const low=sampleN=>sampleN<10?'<small>样本少，仅供参考</small>':'';
  const out=`
    <div class="metric-row"><span class="mk">累计会话</span><span class="mv">${s.sessions} <small>次打开</small></span></div>
    <div class="metric-row"><span class="mk">生成概念卡</span><span class="mv">${s.gen} <small>张</small></span></div>
    <div class="metric-row">
      <span class="mk">挑中比例 <small>复制过 / 生成过</small></span>
      <span class="mv">${s.useRate}% <small>${s.used}/${s.gen}</small></span>
      <div class="mbar" style="width:100%"><i style="width:${s.useRate}%"></i></div>
    </div>
    <div class="metric-row">
      <span class="mk">放飞那张被挑中 ${low(s.used)}</span>
      <span class="mv">${s.surpriseShareUsed}% <small>出现占比 ${s.surpriseShareGen}% · 偏差 ${liftTxt}</small></span>
      <div class="mbar" style="width:100%"><i style="width:${s.surpriseShareUsed}%;background:var(--warm)"></i></div>
    </div>
    <div class="metric-row"><span class="mk">打开到第一次挑中 · 中位 ${low(s.firstUseN)}</span><span class="mv">${s.medSec===null?'—':s.medSec+' <small>秒</small>'}</span></div>
    <p class="mdsub" style="margin:16px 0 0;font-size:11px;line-height:1.7">
      这些数字来自你本机真实点击，只存在浏览器里，不上传。<br>
      <b>挑中比例</b>=复制过的卡 / 生成的卡；<b>放飞那张被挑中</b>越高、且高于它出现的比例，说明你越偏爱放飞的那张；<b>偏差</b>为正表示它被挑得比出现得更勤。<br>
      样本太少时数字波动大，攒够 10 次以上再看。
    </p>`;
  let mm=document.getElementById('metricsModal');
  if(!mm){
    mm=document.createElement('div');mm.className='modal-back';mm.id='metricsModal';
    mm.innerHTML=`<div class="modal"><h3>使用记录</h3><p class="mdsub">只记你本机真实点过什么 · 可清空</p><div id="metricsBody"></div>
      <div class="modal-foot"><button class="mini" id="metricsExport">⧉ 导出 JSON</button><button class="mini danger" id="metricsClear">清空数据</button><button class="mini" id="metricsClose">关闭</button></div></div>`;
    document.body.appendChild(mm);
    document.getElementById('metricsClose').onclick=()=>mm.classList.remove('open');
    document.getElementById('metricsExport').onclick=()=>{
      const blob=new Blob([JSON.stringify(S.metrics,null,2)],{type:'application/json'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='使用记录.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000); toast('记录已导出');
    };
    document.getElementById('metricsClear').onclick=()=>{
      if(!confirm('清空本机所有使用记录？不可恢复。'))return;
      S.metrics={gen:{comfort:0,explore:0,surprise:0},used:{comfort:0,explore:0,surprise:0},firstUseMs:[],sessions:0};
      firstUseDone=false;save();renderMetrics();toast('记录已清空');
    };
  }
  document.getElementById('metricsBody').innerHTML=out;
  mm.classList.add('open');
}
document.getElementById('metricsBtn').onclick=renderMetrics;

// ---------- P2: 快速开始引导 + 高级选项折叠 ----------
const QS_KEY='aigenlab_quickstart_seen';
(function(){
  const qs=document.getElementById('quickstart');
  try{if(localStorage.getItem(QS_KEY)==='1')qs.classList.add('hidden')}catch(e){}
  document.getElementById('qsClose').onclick=()=>{qs.classList.add('hidden');try{localStorage.setItem(QS_KEY,'1')}catch(e){}};
  const adv=document.getElementById('advancedBox'),tog=document.getElementById('advToggle');
  let open=false;
  tog.onclick=()=>{open=!open;adv.classList.toggle('hidden',!open);tog.textContent=(open?'−':'＋')+' 更多玩法（套餐 · 留意方向 · 放飞程度 · 参考图）'};
})();
// v3.4.1：三档=预设位（点一下把滑条拨到对应字数）；滑条自己拖即进入自定义
document.querySelectorAll('#cxSeg label').forEach(l=>l.onclick=()=>{
  ui.complexity=+l.dataset.cx;ui.cxCustom=false;ui.wordTarget=COMPLEXITY[ui.complexity].words;updateComplexityUI();
  if(typeof renderGenBehavior==='function')renderGenBehavior(); // v3.17 Y4：面板行内显示同步
  toast(`画面复杂度：${COMPLEXITY[ui.complexity].name} · ${ui.wordTarget} 字${S.rememberComplexity?'（已记住）':'（本次会话生效，刷新后回档案建议档）'}`);
});
(function(){
  const sl=document.getElementById('cxSlider');if(!sl)return;
  sl.addEventListener('input',e=>{
    // 拖动按 10 字跳；三档预设（45/75/110）由程序直接设值，不受此规整影响
    ui.wordTarget=Math.max(20,Math.min(400,Math.round(+e.target.value/10)*10));
    e.target.value=String(ui.wordTarget);ui.cxCustom=true;updateComplexityUI();
  });
  sl.addEventListener('change',()=>toast(`画面句目标：自定义 ${ui.wordTarget} 字（软目标，不会截断句子）`));
})();

// ---------- Init ----------
initMetrics();
decayPrefs(); // v2.4：启动时结算偏好褪色与过期
recheckMemFails(); // v2.4：模型变更后把旧失败记忆标灰待复核
applyPresetUI();
syncDimUI();
applySurpriseModeUI();
document.getElementById('batchSizeSel').value=String(batchSize());
document.getElementById('divergence').value=S.divergence;
document.getElementById('divLabel').textContent=`稳 ↔ 野 · ${divText(S.divergence)}`;
if(!S.projects.length)S.projects.push(newProject('我的探索')),save();
document.getElementById('projName').value=P().name;
document.getElementById('curProjName').textContent=P().name;
updatePresetChip();
document.getElementById('ctxBudget').value=S.ctxBudget||800;
// v3.4：复杂度控件初值 + 档案区 + 收藏夹
updateComplexityUI();refreshProfileUI();renderFavorites();
// v3.7：一级界面目标/比例二级条（选择器不计入按钮预算）
ui.copyTarget=S.copyTarget||'generic';ui.copyAr=S.copyAr||'';
bindTargetBar();renderTargetBar();
// v3.8：工作台返回按钮
document.getElementById('wbBackBtn').onclick=leaveWorkbench;
// v3.4.1：服务商预设下拉（设置面板打开时还会再刷一次，这里先备好）
initPresetUI('lang','langPreset','lang','langPresetHint',S.langPreset,'apiBase','apiModel');
initPresetUI('img','imgPreset','img','imgPresetHint',S.imgPreset,'imgBase','imgModel');
initPresetUI('lang','apiPreset2','api2','api2PresetHint',S.langPreset2,'apiBase2','apiModel2');
initPresetUI('img','imgPreset2','img2','img2PresetHint',S.imgPreset2,'imgBase2','imgModel2');
// v3.3：参考图存在时默认展开（刷新后不许图在、区域藏着）
if(hasAnchors()){ui.anchorOn=true;document.getElementById('anchorBox').classList.remove('hidden');
  document.getElementById('anchorToggle').textContent='− 收起参考图';document.getElementById('anchorToggle').classList.add('active')}
archiveOverflowIn(P());
// v3.3：数据损坏常驻横幅
if(corruptDetected)notify('本地数据读取异常，已从空白开始；旧数据原文已保留，可在设置里导出查看。',corruptKeys.join('、'));
applyTheme();
applyEntryMode();
syncBiasUI();syncCollisionUI();
renderAll();renderGovernance();renderProjList();
// v3.1：启动后自动迁移/校验图片到 IndexedDB（异步，不阻塞首屏）；失败保留旧数据并提示
initImageStore();