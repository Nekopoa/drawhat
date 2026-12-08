// ===== v3.9：灵感库 / 腻了清单 的治理界面（全可见可改可删，无静默学习）=====
function escAttrVal(s){return esc(s).replace(/"/g,'&quot;')}
function renderInspiration(){
  const box=document.getElementById('inspList');if(!box)return;
  const cat=document.getElementById('inspFilter').value;
  const list=inspItems().filter(x=>!cat||x.category===cat).slice().reverse();
  box.innerHTML=list.length?list.map(x=>`<div class="pref-item">
    <div class="pref-head"><span class="pref-src">${esc(x.category)}</span><button class="mini-del" data-act="insp-del" data-id="${x.id}">✕</button></div>
    <input class="insp-edit" data-id="${x.id}" value="${escAttrVal(x.text)}" style="width:100%">
    <div style="margin-top:6px"><select class="insp-cat-edit" data-id="${x.id}">${INSPIRATION_CATS.map(c=>`<option${c===x.category?' selected':''}>${c}</option>`).join('')}</select>
    <button class="mini" data-act="insp-save" data-id="${x.id}">保存</button></div>
  </div>`).join(''):'<div class="note">还没有元素。在卡上「存进灵感库」，或在上面手打添加。</div>';
}
function renderTired(){
  const box=document.getElementById('tiredList');if(!box)return;
  const list=tiredItems().slice().reverse();
  box.innerHTML=list.length?list.map(x=>{
    const exp=tiredIsExpired(x),scopeText=x.scope==='project'?'本项目':'全局';
    const when=x.expiresAt?new Date(x.expiresAt).toLocaleString('zh-CN'):'长期有效';
    return `<div class="pref-item" style="${exp?'opacity:.55':''}">
      <div class="pref-head"><span class="pref-src">${scopeText} · ${x.term==='long'?'长期':'暂时'}</span>${exp?'<span class="pref-src" style="color:var(--accent2)">已过期</span>':''}<button class="mini-del" data-act="tired-del" data-id="${x.id}">✕</button></div>
      <input class="tired-edit" data-id="${x.id}" value="${escAttrVal(x.text)}" style="width:100%">
      <div class="note">到期：${when}${x.scope==='project'?'（切到别的项目不注入）':''}</div>
      <div style="margin-top:6px"><select class="tired-term-edit" data-id="${x.id}"><option value="temp"${x.term==='temp'?' selected':''}>暂时（7天）</option><option value="long"${x.term==='long'?' selected':''}>长期</option></select>
      <select class="tired-scope-edit" data-id="${x.id}"><option value="global"${x.scope==='global'?' selected':''}>全局</option><option value="project"${x.scope==='project'?' selected':''}>只限本项目</option></select>
      <button class="mini" data-act="tired-save" data-id="${x.id}">保存</button>
      ${exp?'':`<button class="mini" data-act="tired-lift" data-id="${x.id}">提前解除</button>`}</div>
    </div>`;
  }).join(''):'<div class="note">还没有腻了清单。可在卡的「更多」里标记，或在上面手打添加。</div>';
}
const inspAddBtn=document.getElementById('inspAdd');
if(inspAddBtn)inspAddBtn.onclick=()=>{
  const t=document.getElementById('inspText').value,cat=document.getElementById('inspCat').value;
  if(addInspiration(t,cat)){document.getElementById('inspText').value='';renderInspiration();toast('已存进灵感库')}
};
const inspFilterEl=document.getElementById('inspFilter');
if(inspFilterEl)inspFilterEl.onchange=renderInspiration;
const inspListEl=document.getElementById('inspList');
if(inspListEl)inspListEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const id=b.dataset.id;
  if(b.dataset.act==='insp-del'){removeInspiration(id);renderInspiration();toast('已删除')}
  else if(b.dataset.act==='insp-save'){
    const txt=inspListEl.querySelector(`.insp-edit[data-id="${id}"]`).value;
    const cat=inspListEl.querySelector(`.insp-cat-edit[data-id="${id}"]`).value;
    updateInspiration(id,txt,cat);renderInspiration();toast('已保存')}
});
const tiredAddBtn=document.getElementById('tiredAdd');
if(tiredAddBtn)tiredAddBtn.onclick=()=>{
  const t=document.getElementById('tiredText').value,term=document.getElementById('tiredTerm').value,scope=document.getElementById('tiredScope').value;
  if(addTired(t,term,scope)){document.getElementById('tiredText').value='';renderTired();toast('已记入腻了清单')}
};
const tiredClearBtn=document.getElementById('tiredClearExpired');
if(tiredClearBtn)tiredClearBtn.onclick=()=>{
  const exp=tiredItems().filter(tiredIsExpired);
  if(!exp.length){toast('没有已过期的条目');return}
  exp.forEach(x=>removeTired(x.id));renderTired();toast(`已清除 ${exp.length} 条已过期记录`);
};
const tiredListEl=document.getElementById('tiredList');
if(tiredListEl)tiredListEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const id=b.dataset.id;
  if(b.dataset.act==='tired-del'){removeTired(id);renderTired();toast('已删除')}
  else if(b.dataset.act==='tired-save'){
    const txt=tiredListEl.querySelector(`.tired-edit[data-id="${id}"]`).value;
    const term=tiredListEl.querySelector(`.tired-term-edit[data-id="${id}"]`).value;
    const scope=tiredListEl.querySelector(`.tired-scope-edit[data-id="${id}"]`).value;
    updateTired(id,txt,term,scope);renderTired();toast('已保存')}
  else if(b.dataset.act==='tired-lift'){
    const x=tiredItems().find(y=>y.id===id);if(x){x.term='temp';x.expiresAt=Date.now();save();renderTired();toast('已提前解除：这条不再注入')}
  }
});