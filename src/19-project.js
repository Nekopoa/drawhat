// ===== v3.3 项目管理器 =====
const projModal=document.getElementById('projModal');
// v3.17 Y6：当前项目置顶明示；其余减负成列表（名字+一项状态）；危险操作独立分区。
function renderProjList(){
  const cur=document.getElementById('projCurrent'),el=document.getElementById('projList'),dg=document.getElementById('projDanger');
  if(!el)return;
  const cnt=i=>((S.projects[i].cards||[]).filter(c=>c.state!=='discarded').length);
  if(cur&&S.projects[S.current])cur.innerHTML=`<div class="proj-item cur" data-pi="${S.current}"><span class="pj-cur">当前</span><span class="pj-name">${esc(S.projects[S.current].name)}</span><span class="pj-stat">卡 ${cnt(S.current)}</span></div>`;
  el.innerHTML=S.projects.map((pr,i)=>i===S.current?'':`<div class="proj-item" data-pi="${i}">
    <span class="pj-name">${esc(pr.name)}</span><span class="pj-stat">卡 ${cnt(i)}</span>
    <button class="mini" data-pact="switch" data-pi="${i}">切换</button>
    <button class="mini" data-pact="rename" data-pi="${i}">改名</button>
  </div>`).filter(Boolean).join('')||'<div class="note">还没有别的项目；上面新建一个。</div>';
  if(dg)dg.innerHTML='<div class="note">危险操作 · 清空后不可撤销</div>'+S.projects.map((pr,i)=>`<button class="mini danger" data-pact="clear" data-pi="${i}" style="margin:4px 6px 0 0">清空「${esc(pr.name)}」</button>`).join('');
}
// v3.16 P2#4：项目切换升到页眉——点项目名 / 设置页顶层按钮都直接打开同一个切换面（1 层，无弹窗套弹窗）
function openProjSheet(){renderProjList();document.getElementById('projNewName').value='';projModal.classList.add('open')}
if(document.getElementById('projMgrBtn'))document.getElementById('projMgrBtn').onclick=openProjSheet;
if(document.getElementById('curProjName'))document.getElementById('curProjName').onclick=openProjSheet;
document.getElementById('projClose').onclick=()=>projModal.classList.remove('open');
document.getElementById('projCreate').onclick=()=>{
  const n=document.getElementById('projNewName').value.trim();if(!n){toast('先给项目起个名字');return}
  if(S.projects.some(p=>p.name===n)){toast('已有同名项目，换个名字');return}
  S.projects.push(newProject(n));switchProject(S.projects.length-1);projModal.classList.remove('open');toast('已新建并切到「'+n+'」');
};
function projListClick(e){
  const b=e.target.closest('button[data-pact]');if(!b)return;const i=+b.dataset.pi,act=b.dataset.pact;
  if(act==='switch'){if(switchProject(i)){projModal.classList.remove('open');toast('已切到「'+S.projects[i].name+'」')}}
  else if(act==='rename'){
    const row=b.closest('.proj-item');if(!row)return;
    if(row.querySelector('.pj-rename-form'))return;
    const form=document.createElement('div');form.className='pj-rename-form';
    form.style.cssText='display:flex;gap:6px;margin-top:8px;width:100%';
    form.innerHTML=`<input class="pj-rn-input" value="${escAttrVal(S.projects[i].name)}" style="flex:1;min-width:0;background:var(--card2);border:1px solid var(--border);border-radius:8px;padding:6px 9px"><button class="mini" data-rn="ok">保存</button><button class="mini" data-rn="cancel">取消</button>`;
    row.appendChild(form);
    const inp=form.querySelector('.pj-rn-input');if(inp&&inp.focus)inp.focus();
    form.querySelectorAll('button[data-rn]').forEach(x=>x.onclick=()=>{
      if(x.dataset.rn==='cancel'){form.remove();return}
      const nn=(inp&&inp.value||'').trim();
      if(!nn){toast('名字不能为空');return}
      if(S.projects.some((p,j)=>j!==i&&p.name===nn)){toast('已有同名项目');return}
      S.projects[i].name=nn;save();renderProjList();document.getElementById('curProjName').textContent=P().name;toast('已改名');
    });
  }
  else if(act==='clear'){
    if(!confirm('清空项目「'+S.projects[i].name+'」的全部卡片、图片和偏好？此操作不可撤销。'))return;
    if(imgStoreReady){allImageRefs(S.projects[i]).forEach(({obj})=>{if(obj.id)idbDel(obj.id)})}
    S.projects[i]=newProject(S.projects[i].name);save();switchProject(i);toast('项目已清空');
  }
}
['projList','projCurrent','projDanger'].forEach(id=>{const n=document.getElementById(id);if(n&&n.addEventListener)n.addEventListener('click',projListClick)});

// ===== v3.4.1 API 服务商预设（一张可增删的表）=====
// 模型名只给耐用的少数，长尾靠「拉取模型列表」；名字仅供参考，以拉取结果为准。
const API_PRESETS={
  lang:[
    {id:'custom',name:'自定义（照旧手填）',base:'',models:[]},
    {id:'openrouter',name:'OpenRouter',base:'https://openrouter.ai/api/v1',models:['openrouter/free','deepseek/deepseek-chat']},
    {id:'deepseek',name:'DeepSeek',base:'https://api.deepseek.com/v1',models:['deepseek-chat']},
    {id:'openai',name:'OpenAI',base:'https://api.openai.com/v1',models:['gpt-4o-mini','gpt-4o']},
    {id:'siliconflow',name:'硅基流动',base:'https://api.siliconflow.cn/v1',models:['Qwen/Qwen2.5-72B-Instruct']},
    {id:'moonshot',name:'Moonshot',base:'https://api.moonshot.cn/v1',models:['moonshot-v1-8k']},
    {id:'zhipu',name:'智谱',base:'https://open.bigmodel.cn/api/paas/v4',models:['glm-4-flash']},
    {id:'dashscope',name:'通义千问兼容端',base:'https://dashscope.aliyuncs.com/compatible-mode/v1',models:['qwen-plus']},
    {id:'gemini',name:'Google Gemini 兼容端',base:'https://generativelanguage.googleapis.com/v1beta/openai/',models:['gemini-2.0-flash']},
    {id:'cloudflare',name:'Cloudflare Workers AI',base:'https://api.cloudflare.com/client/v4/accounts/{账号ID}/ai/v1',models:['@cf/meta/llama-3.3-70b-instruct-fp8-fast','@cf/zai-org/glm-4.7-flash'],placeholder:'{账号ID}'},
    {id:'ollama',name:'Ollama 本地',base:'http://localhost:11434/v1',models:[],noKey:true},
    {id:'lmstudio',name:'LM Studio 本地',base:'http://localhost:1234/v1',models:[],noKey:true}
  ],
  img:[
    {id:'custom',name:'自定义（照旧手填）',base:'',models:[]},
    {id:'openai',name:'OpenAI',base:'https://api.openai.com/v1',models:['gpt-image-1','gpt-image-1.5']},
    // v3.7：生图预设补厚——模型名仅供参考、以拉取为准（口径不变）
    {id:'ark',name:'火山方舟',base:'https://ark.cn-beijing.volces.com/api/v3',models:['doubao-seedream-5-5','doubao-seedream-4-5']},
    {id:'gemini-img',name:'Google Gemini 生图',base:'https://generativelanguage.googleapis.com/v1beta/openai/',models:['gemini-3.6-flash-image','gemini-3-pro-image','gemini-2.5-flash-image']},
    {id:'siliconflow',name:'硅基流动',base:'https://api.siliconflow.cn/v1',models:['black-forest-labs/FLUX.1-schnell','black-forest-labs/FLUX.1-dev','Kwai-Kolors/Kolors']},
    {id:'cloudflare',name:'Cloudflare Workers AI',base:'https://api.cloudflare.com/client/v4/accounts/{账号ID}/ai/v1',models:['@cf/black-forest-labs/flux-1-schnell'],placeholder:'{账号ID}'},
    {id:'openrouter',name:'OpenRouter',base:'https://openrouter.ai/api/v1',models:['google/gemini-3-pro-image-preview','black-forest-labs/flux-schnell']},
    {id:'dashscope',name:'通义千问兼容端',base:'https://dashscope.aliyuncs.com/compatible-mode/v1',models:['wanx2.1-t2i-turbo','qwen-image-2.1']},
    {id:'ollama',name:'Ollama 本地',base:'http://localhost:11434/v1',models:[],noKey:true}
  ]
};
function presetById(kind,id){return (API_PRESETS[kind]||[]).find(p=>p.id===id)||API_PRESETS[kind][0]}
function suggestionHTML(models){return (models||[]).map(m=>`<option value="${esc(m)}"></option>`).join('')}
function presetHint(pr){
  if(pr.placeholder)return `地址含 ${pr.placeholder} 占位，请换成你自己的账号 ID 再用；Key 自己填。模型名仅供参考，以拉取结果为准。`;
  if(pr.noKey)return '本地服务一般不用 Key，留空即可；地址和模型名都能改。模型名仅供参考，以拉取结果为准。';
  return '预设只填地址和建议名，Key 仍自己填；所有字段都能改。模型名仅供参考，以拉取结果为准。';
}
// 打开设置时只恢复下拉与建议列表，不覆盖用户已填的地址/模型名/Key
function initPresetUI(kind,selId,prefix,hintId,savedId,baseId,modelId){
  const sel=document.getElementById(selId);if(!sel)return;
  sel.innerHTML=API_PRESETS[kind].map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
  const pr=presetById(kind,savedId);sel.value=pr.id;
  const dl=document.getElementById(prefix+'Models');if(dl)dl.innerHTML=suggestionHTML(pr.models);
  const hint=document.getElementById(hintId);if(hint)hint.textContent=presetHint(pr);
  if(typeof renderModelChips==='function')renderModelChips(prefix,pr.models);
  sel.onchange=()=>{
    const p=presetById(kind,sel.value),base=document.getElementById(baseId),model=document.getElementById(modelId);
    const d=document.getElementById(prefix+'Models'),h=document.getElementById(hintId);
    if(base)base.value=p.base||'';
    if(d)d.innerHTML=suggestionHTML(p.models);
    if(model&&p.models&&p.models.length&&!model.value.trim())model.value=p.models[0];
    if(h)h.textContent=presetHint(p);
    if(typeof renderModelChips==='function')renderModelChips(prefix,p.models);
    if(p.placeholder)toast('记得把地址里的 '+p.placeholder+' 换成你自己的账号 ID');
  };
  const btn=document.getElementById(prefix+'FetchBtn');
  if(btn)btn.onclick=()=>fetchModels(prefix,kind==='lang'?'写提示词模型':'画图模型',baseId);
}
// v3.7：拉取/预设建议的模型名渲染成可点选 chips，点一下精确填入输入框（不用手打长字符串）
const MODEL_INPUT_ID={lang:'apiModel',img:'imgModel',api2:'apiModel2',img2:'imgModel2'};
function renderModelChips(prefix,list){
  const inputId=MODEL_INPUT_ID[prefix];const input=document.getElementById(inputId);
  if(!input)return;
  let box=document.getElementById(prefix+'ModelChips');
  if(!box){box=document.createElement('div');box.className='model-chips';box.id=prefix+'ModelChips';input.parentNode.insertBefore(box,input.nextSibling)}
  const arr=(list||[]).slice(0,120);
  box.innerHTML=arr.length?('<span class="cp-hint" style="margin:0;width:100%">点一个精确填入：</span>'+arr.map(m=>`<button type="button" class="model-chip" data-model="${esc(m)}">${esc(m)}</button>`).join('')):'';
  box.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>{
    input.value=b.dataset.model;input.focus();toast('已填入：'+b.dataset.model);
  });
}
// 拉取模型列表：GET {base}/models；失败给人话提示，手填照旧可用；Key 留空也放行（本地服务）
async function fetchModels(prefix,label,baseId){
  const baseEl=document.getElementById(baseId),keyEl=document.getElementById(baseId.replace('Base','Key'));
  const dl=document.getElementById(prefix+'Models'),btn=document.getElementById(prefix+'FetchBtn');
  const base=(baseEl&&baseEl.value||'').trim(),key=(keyEl&&keyEl.value||'').trim();
  if(!base){toast('先填接口地址，再拉取模型列表');return}
  if(btn){btn.disabled=true;btn.textContent='拉取中…'}
  try{
    const headers={};if(key)headers.Authorization='Bearer '+key;
    const res=await timedFetch(base.replace(/\/$/,'')+'/models',{method:'GET',headers});
    const data=await res.json();
    const raw=Array.isArray(data)?data:(data&&data.data)||[];
    const list=raw.map(x=>typeof x==='string'?x:(x&&x.id)).filter(Boolean);
    if(!list.length){toast(label+'这次没返回可用模型名，手填照旧可用');return}
    if(dl)dl.innerHTML=suggestionHTML(list.slice(0,300));
    renderModelChips(prefix,list.slice(0,300));
    toast(label+'拉到 '+list.length+' 个模型，可在下方点选精确填入，也可继续手填');
  }catch(e){
    notify('没拉到模型列表也不影响，模型名照旧可以手填。',label+'拉取失败：'+(e.status?('HTTP '+e.status):(e.message||e.name||'接口不支持或网络不通')));
  }finally{if(btn){btn.disabled=false;btn.textContent='⇩ 拉取模型列表'}}
}

// settings
const setModal=document.getElementById('setModal');
let setOpenedBefore=false;
document.getElementById('setBtn').onclick=()=>{
  document.getElementById('projName').value=P().name;
  // v3.4.1：服务商预设下拉与建议列表（只恢复下拉，不覆盖手填内容）
  initPresetUI('lang','langPreset','lang','langPresetHint',S.langPreset,'apiBase','apiModel');
  initPresetUI('img','imgPreset','img','imgPresetHint',S.imgPreset,'imgBase','imgModel');
  initPresetUI('lang','apiPreset2','api2','api2PresetHint',S.langPreset2,'apiBase2','apiModel2');
  initPresetUI('img','imgPreset2','img2','img2PresetHint',S.imgPreset2,'imgBase2','imgModel2');
  // 写提示词组
  document.getElementById('apiBase').value=S.apiBase;
  document.getElementById('apiKey').value=S.apiKey;
  document.getElementById('apiModel').value=S.apiModel;
  // 语言段备用 + 单价
  document.getElementById('apiBase2').value=S.apiBase2||'';
  document.getElementById('apiKey2').value=S.apiKey2||'';
  document.getElementById('apiModel2').value=S.apiModel2||'';
  document.getElementById('apiPrice').value=S.apiPrice||'';
  document.getElementById('apiPrice2').value=S.apiPrice2||'';
  // 生图组
  document.getElementById('imgBase').value=S.imgBase;
  document.getElementById('imgKey').value=S.imgKey;
  document.getElementById('imgModel').value=S.imgModel;
  document.getElementById('imgBase2').value=S.imgBase2||'';
  document.getElementById('imgKey2').value=S.imgKey2||'';
  document.getElementById('imgModel2').value=S.imgModel2||'';
  document.getElementById('imgSize').value=S.imgSize;
  document.getElementById('outDialect').value=S.outDialect||'auto';
  document.getElementById('machineLang').value=S.machineLang||'auto';
  document.getElementById('claimThreshold').value=S.claimThreshold;
  document.getElementById('ctxBudget').value=S.ctxBudget||800;
  document.getElementById('sendCompress').checked=S.sendCompress!==false;
  document.getElementById('corruptBox').classList.toggle('hidden',!corruptDetected&&!Object.keys(localStorage).some(k=>k.startsWith(CORRUPT_PREFIX)));
  // 复盘组
  document.getElementById('rvReuse').checked=!!S.rvReuse;
  document.getElementById('rvBase').value=S.rvBase;
  document.getElementById('rvKey').value=S.rvKey;
  document.getElementById('rvModel').value=S.rvModel;
  document.getElementById('rvFields').classList.toggle('hidden',!!S.rvReuse);
  updateDialectHint();
  document.querySelectorAll('.mode-pill button').forEach(b=>b.classList.toggle('active',b.dataset.mode===S.mode));
  const used=bytesUsed();
  let imgN=0,imgBytes=0;
  (S.projects||[]).forEach(pr=>allImageRefs(pr).forEach(({obj})=>{if(obj.id){imgN++;imgBytes+=blobBytes(obj.src||'')}}));
  const storeLine=imgStoreReady
    ?`本地图片库：<b>${imgN} 张 / ≈${fmtBytes(imgBytes)}</b>`
    :`图片：<b>${imgN} 张</b>（暂用兼容模式保存，图片都还在${imgStoreError?'，本地图片库暂不可用':''}）`;
  document.getElementById('storageStat').innerHTML=
    `设置与偏好占用：<b>${fmtBytes(used)}</b><br>${storeLine}<br>`+
    `<button class="mini" id="retryMigrate" style="margin-top:6px">重新检查本地图片库</button>`;
  document.getElementById('retryMigrate').onclick=()=>retryMigration().then(()=>document.getElementById('setBtn').click());
  document.getElementById('cxRemember').checked=!!S.rememberComplexity;
  refreshProfileUI();
  // v3.4：chinese:weak 只给建议徽标，不替用户切换
  const cw=document.getElementById('cnWeakHint');
  const lpf=profileForLang();
  if(cw){if(lpf&&lpf.chinese==='weak'&&S.machineLang==='auto'){
    cw.classList.remove('hidden');cw.textContent=`档案提示：${lpf.model} 的中文服从度偏弱，给 AI 的提示词建议改用英文（来源：${lpf.source||'未标'}）。要改就在上面「提示词语言」里选英文，不会自动替你切。`;
  }else cw.classList.add('hidden')}
  setModal.classList.add('open');
  if(!setOpenedBefore){setOpenedBefore=true;['setLayer2','setLayer3'].forEach(id=>{const d=document.getElementById(id);if(d)d.open=false})}
};
['govBtn','metricsBtn','pkgBtn','projMgrBtn'].forEach(id=>{
  const b=document.getElementById(id);
  if(b)b.addEventListener('click',()=>setModal.classList.remove('open'));
});
document.getElementById('setClose').onclick=()=>setModal.classList.remove('open');
setModal.addEventListener('click',e=>{if(e.target===setModal)setModal.classList.remove('open')});
projModal.addEventListener('click',e=>{if(e.target===projModal)projModal.classList.remove('open')});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){setModal.classList.remove('open');projModal.classList.remove('open');pkgModal.classList.remove('open')}});
document.getElementById('exportCorrupt').onclick=exportCorrupt;
function updateDialectHint(){
  const sel=document.getElementById('outDialect').value;
  const hint=document.getElementById('formatHint');
  if(!hint)return;
  hint.textContent=sel==='auto'?'默认按你填的模型自动判断格式。':'已手动指定格式，复制提示词和出图都会按它来。';
}
document.getElementById('outDialect').addEventListener('change',updateDialectHint);
document.getElementById('rvReuse').addEventListener('change',e=>{
  document.getElementById('rvFields').classList.toggle('hidden',e.target.checked);
});
document.querySelectorAll('.mode-pill button').forEach(b=>b.onclick=()=>{
  S.mode=b.dataset.mode;save();
  document.querySelectorAll('.mode-pill button').forEach(x=>x.classList.remove('active'));b.classList.add('active');
});
document.getElementById('saveSet').onclick=()=>{
  // v3.4.1：只记下拉选择，地址/模型名/Key 照旧读输入框
  S.langPreset=document.getElementById('langPreset').value||'custom';
  S.imgPreset=document.getElementById('imgPreset').value||'custom';
  S.langPreset2=document.getElementById('apiPreset2').value||'custom';
  S.imgPreset2=document.getElementById('imgPreset2').value||'custom';
  // 写提示词组
  S.apiBase=document.getElementById('apiBase').value||DEFAULT.apiBase;
  S.apiKey=document.getElementById('apiKey').value;
  S.apiModel=document.getElementById('apiModel').value||DEFAULT.apiModel;
  S.dialectOverride='';
  S.apiBase2=document.getElementById('apiBase2').value.trim();
  S.apiKey2=document.getElementById('apiKey2').value.trim();
  S.apiModel2=document.getElementById('apiModel2').value.trim();
  S.apiPrice=document.getElementById('apiPrice').value.trim();
  S.apiPrice2=document.getElementById('apiPrice2').value.trim();
  // 生图组
  S.imgBase=document.getElementById('imgBase').value||DEFAULT.imgBase;
  S.imgKey=document.getElementById('imgKey').value;
  S.imgModel=document.getElementById('imgModel').value||DEFAULT.imgModel;
  S.imgBase2=document.getElementById('imgBase2').value.trim();
  S.imgKey2=document.getElementById('imgKey2').value.trim();
  S.imgModel2=document.getElementById('imgModel2').value.trim();
  S.imgSize=document.getElementById('imgSize').value||DEFAULT.imgSize;
  S.outDialect=document.getElementById('outDialect').value||'auto';
  S.machineLang=document.getElementById('machineLang').value||'auto';
  S.rememberComplexity=document.getElementById('cxRemember').checked;
  S.sendCompress=document.getElementById('sendCompress').checked;
  S.wordTarget=ui.wordTarget; // 「记住我的选择」记住的是滑条字数
  const th=parseFloat(document.getElementById('claimThreshold').value);
  S.claimThreshold=(!isNaN(th)&&th>=0&&th<=1)?th:DEFAULT.claimThreshold;
  const cb=parseInt(document.getElementById('ctxBudget').value,10);
  S.ctxBudget=(!isNaN(cb)&&cb>=200&&cb<=4000)?cb:DEFAULT.ctxBudget;
  // 复盘组
  S.rvReuse=document.getElementById('rvReuse').checked;
  S.rvBase=document.getElementById('rvBase').value||DEFAULT.rvBase;
  S.rvKey=document.getElementById('rvKey').value;
  S.rvModel=document.getElementById('rvModel').value||DEFAULT.rvModel;
  const n=document.getElementById('projName').value.trim();if(n)P().name=n;
  recheckMemFails(); // 模型名可能变了，重新结算失败记忆的待复核状态
  save();setModal.classList.remove('open');renderAll();toast('设置已保存');
};
document.getElementById('resetProj').onclick=async()=>{
  if(!confirm('清空当前项目的全部卡片、图片和偏好？此操作不可撤销。'))return;
  // v3.1：同步删掉该项目不再被引用的 IDB 图片，避免孤儿
  if(imgStoreReady){allImageRefs(P()).forEach(({obj})=>{if(obj.id)idbDel(obj.id)});}
  S.projects[S.current]=newProject(P().name);save();setModal.classList.remove('open');renderAll();toast('项目已清空');
};
