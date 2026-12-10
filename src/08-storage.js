// ---------- v3.1 IndexedDB 图片存储（二进制/大图；localStorage 只存小状态）----------
const IDB_NAME='drawhat_images', IDB_STORE='images';
let idb=null;
function openIDB(){
  return new Promise((resolve,reject)=>{
    try{
      if(!window.indexedDB){reject(new Error('浏览器不支持 IndexedDB'));return}
      const rq=indexedDB.open(IDB_NAME,1);
      rq.onupgradeneeded=()=>{const db=rq.result;if(!db.objectStoreNames.contains(IDB_STORE))db.createObjectStore(IDB_STORE)};
      rq.onsuccess=()=>resolve(rq.result);
      rq.onerror=()=>reject(rq.error||new Error('IndexedDB 打开失败'));
      rq.onblocked=()=>reject(new Error('IndexedDB 被其他标签页占用'));
    }catch(e){reject(e)}
  });
}
function idbPut(id,src){
  return new Promise((resolve,reject)=>{
    if(!idb){reject(new Error('图片存储不可用'));return}
    const tx=idb.transaction(IDB_STORE,'readwrite');
    tx.objectStore(IDB_STORE).put({id,src,at:Date.now()},id);
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error||new Error('图片写入失败'));
    tx.onabort=()=>reject(tx.error||new Error('图片写入中断（可能空间不足）'));
  });
}
function idbGet(id){
  return new Promise((resolve,reject)=>{
    if(!idb){reject(new Error('图片存储不可用'));return}
    const rq=idb.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(id);
    rq.onsuccess=()=>resolve(rq.result||null);rq.onerror=()=>reject(rq.error||new Error('图片读取失败'));
  });
}
function idbGetAll(){
  return new Promise((resolve,reject)=>{
    if(!idb){reject(new Error('图片存储不可用'));return}
    const rq=idb.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).getAll();
    rq.onsuccess=()=>resolve(rq.result||[]);rq.onerror=()=>reject(rq.error||new Error('图片读取失败'));
  });
}
function idbDel(id){
  return new Promise((resolve)=>{
    if(!idb){resolve();return}
    const tx=idb.transaction(IDB_STORE,'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete=()=>resolve();tx.onerror=()=>resolve();tx.onabort=()=>resolve();
  });
}
function idbClear(){
  return new Promise((resolve)=>{
    if(!idb){resolve();return}
    const tx=idb.transaction(IDB_STORE,'readwrite');
    tx.objectStore(IDB_STORE).clear();
    tx.oncomplete=()=>resolve();tx.onerror=()=>resolve();tx.onabort=()=>resolve();
  });
}
function blobBytes(s){try{return new Blob([s]).size}catch(e){return (s||'').length}}
// v3.17 Y8：连接未就绪类错误判定（连接正在关闭 / 已关闭 / 事务无法创建等）。
function isConnStateError(e){
  const name=String((e&&e.name)||''),msg=String((e&&e.message)||'').toLowerCase();
  if(/InvalidStateError|InvalidAccessError|AbortError/.test(name))return true;
  return /connection is closing|connection is closed|database is closing|database is closed|transaction.*(active|create|closing)|connection unavailable|not open/i.test(msg);
}
// 重开数据库连接（连接类错误后重试前调用），落在连接管理口径内，不在调用方散落重试。
async function reopenIDB(){
  try{if(idb&&typeof idb.close==='function')idb.close()}catch(e){}
  idb=null;
  try{idb=await openIDB()}catch(e){}
}
// v3.17 Y8 重试核心（纯逻辑，可测）：put(src)=>Promise，reopen=()=>Promise。
// 连接类失败自动重试一次（先重开连接），成功返回；非连接类不重试；两次失败只抛一次带publicMsg的错。
async function storeImageWithRetry(put,src,reopen){
  let err,retried=false;
  for(let attempt=0;attempt<2;attempt++){
    try{await put(src);return {ok:true}}
    catch(e){
      err=e;
      if(attempt===0&&isConnStateError(e)){retried=true;if(typeof reopen==='function')await reopen();continue}
      break;
    }
  }
  const pubMsg='⚠ 这张图没存上，但卡还在、没丢；可以再点一次出图重试。'
    +(isConnStateError(err)?'（本地图库连接没就绪，已自动重试一次仍失败）':'');
  const pe=new Error(pubMsg);pe.publicMsg=pubMsg;pe.cause=err;pe.retried=retried;
  throw pe;
}
// 新图片入库：写 IDB（就绪时）后再落小状态。
async function storeImage(src){
  if(!imgStoreReady)return {id:null}; // 兜底路径：src 留在内存，save 写完整快照
  const id=uid();
  await storeImageWithRetry(s=>idbPut(id,s),src,()=>reopenIDB());
  return {id};
}
// 迁移状态：idle / migrating / done / failed / unavailable（供 UI 提示与重试）
let migrateStatus='idle', migrateMsg='';
function setMigrateUI(status,msg){
  migrateStatus=status;migrateMsg=msg||'';
  const el=document.getElementById('migrateWarn');
  if(el){
    if(status==='done'||status==='idle'){el.style.display='none'}
    else{
      el.style.display='block';
      el.textContent=status==='migrating'?'⏳ 正在迁移图片到本地图片库，请勿关闭页面…':
        (status==='unavailable'?'⚠ 浏览器图片存储不可用，已保留原有图片（继续用本地存储兜底，未删除任何数据）':
         '⚠ 图片迁移失败，原有图片已保留未删除。'+msg+'（可刷新重试）');
    }
  }
}
// 首次打开 v3.1：自动迁移。顺序 = 写入 IDB → 逐张读回校验（数量/字节长度/id）→ 全通过才改写 localStorage 并删旧内容。
// 任何一步失败都保留旧 localStorage 数据，不先删后迁。可重复执行：已迁移的无 dataURL，不重复造图。
async function initImageStore(){
  try{idb=await openIDB()}
  catch(e){
    imgStoreError=e.message||String(e);
    // 不支持/被禁用：绝不删旧数据，保留 localStorage 兜底路径
    setMigrateUI('unavailable','');
    return;
  }
  setMigrateUI('migrating','');
  try{
    // 1) 收集当前内存状态里所有仍内嵌 dataURL 的图片（老格式；v3.6 含预设）
    const pending=[];
    allImageRefsGlobal(S).forEach(({obj})=>{
      if(typeof obj.src==='string'&&/^data:image\//.test(obj.src)){
        if(!obj.id)obj.id=uid(); // 稳定 ID：无 ID 的生成并写回引用
        pending.push({id:obj.id,src:obj.src,obj});
      }
    });
    // 2) 先全部写入 IDB
    for(const it of pending)await idbPut(it.id,it.src);
    // 3) 逐张读回校验：数量、每张字节长度、ID 关联
    const stored=await idbGetAll();
    const byId={};stored.forEach(x=>byId[x.id]=x);
    for(const it of pending){
      const back=byId[it.id];
      if(!back)throw new Error('图片 '+it.id+' 未写入图片库');
      if(blobBytes(back.src)!==blobBytes(it.src))throw new Error('图片 '+it.id+' 校验不一致');
    }
    // 4) 校验全过：把已在 IDB 的图片回到内存（新格式下内存也保留 src 供渲染），再改写 localStorage（剥离 dataURL）
    const all=await idbGetAll(), map={};all.forEach(x=>map[x.id]=x.src);
    allImageRefsGlobal(S).forEach(({obj})=>{if(!obj.src&&obj.id&&map[obj.id])obj.src=map[obj.id]});
    imgStoreReady=true;imgStoreError='';
    save(); // 现在 save 会剥离 dataURL，只留 id + 元数据
    setMigrateUI('done','');
  }catch(e){
    // 失败：保留旧 localStorage（此前未 save 剥离版），保持兜底
    imgStoreReady=false;imgStoreError=e.message||String(e);
    setMigrateUI('failed',imgStoreError);
  }
}
// 供设置页“重试迁移”手动触发
async function retryMigration(){if(!idb){try{idb=await openIDB()}catch(e){imgStoreError=e.message;setMigrateUI('unavailable','');return}}await initImageStore();toast(migrateStatus==='done'?'图片库就绪':'图片库仍不可用，已保留原有图片')}
function bytesUsed(){try{return new Blob([localStorage.getItem(STORAGE_KEY)||'']).size}catch(e){return 0}}
function fmtBytes(b){return b<1024*1024?(b/1024).toFixed(0)+' KB':(b/1024/1024).toFixed(2)+' MB'}
function updateStorageWarning(){
  let w=document.getElementById('storageWarn');
  if(!w){w=document.createElement('div');w.id='storageWarn';w.style.cssText='position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:98;background:#d94b55;color:#fff;padding:9px 16px;border-radius:10px;font-size:12px;max-width:92vw;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.2);display:none';document.body.appendChild(w)}
  if(storageFull){w.style.display='block';w.textContent='⚠ 本地空间已满，最新内容未保存。请在「设置」导出备份或清理旧图。'}
  else w.style.display='none';
}
function P(){if(!S.projects.length) S.projects.push(newProject('我的探索')); return S.projects[S.current]||S.projects[0]}
// v3.3：切换项目——恢复该项目的卡/图/参考图/偏好/记忆，清掉上一个项目的瞬时状态
function switchProject(idx){
  if(!S.projects[idx])return false;
  S.current=idx;const p=P();
  ui.selected=null;ui.reviewOf=null;ui.reviewData=null;ui.adopted=[];ui.revisedProse=null;ui.compare=null;
  ui.checkOpen={};ui.checkHits={};ui.checkDismissed={};ui.retain={};ui.retainEdit=null;
  // 有参考图则默认展开，不许「图在、区域藏着」
  if(hasAnchors()){ui.anchorOn=true;document.getElementById('anchorBox').classList.remove('hidden');
    document.getElementById('anchorToggle').textContent='− 收起参考图';document.getElementById('anchorToggle').classList.add('active')}
  else{ui.anchorOn=false;document.getElementById('anchorBox').classList.add('hidden');
    document.getElementById('anchorToggle').textContent='＋ 钉一张参考图（可选）';document.getElementById('anchorToggle').classList.remove('active')}
  document.getElementById('projNewName').value=p.name;
  document.getElementById('projName').value=p.name;
  document.getElementById('curProjName').textContent=p.name;
  updatePresetChip();
  save();renderAll();renderGovernance();applyStageVisibility();
  renderProjList();
  return true;
}
// v3.0：项目新增 anchors（参考图锚点：style/role 两类，各存 {id,name,src}）
function newProject(name){return {id:uid(),name,createdAt:Date.now(),cards:[],images:[],prefs:[],memory:'',memFails:[],memArchive:[],focusId:null,secondId:null,seriesOn:false,seriesStyle:'',batches:0,lastModels:{},batchLog:[],anchors:{style:[],role:[]},persona:'',presetId:null,presetName:''}}
function ensureAnchors(p){if(!p.anchors)p.anchors={style:[],role:[]};if(!Array.isArray(p.anchors.style))p.anchors.style=[];if(!Array.isArray(p.anchors.role))p.anchors.role=[];return p.anchors}
function uid(){return Math.random().toString(36).slice(2,10)}
function esc(s){return (s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}

const STATE_LABEL={concept:'概念',used:'已取用',imaged:'已出图',reviewed:'已复盘',final:'定案',discarded:'废弃'};
const SLOT_LABEL={comfort:'稳妥',explore:'换思路',surprise:'✦ 放飞'};
const DIMS=['主体','场景','氛围','镜头','光色','瞬间'];

// ---------- Toast ----------
let toastT;
function toast(msg,action){
  const el=document.getElementById('toast'); el.innerHTML='';
  const span=document.createElement('span');span.textContent=msg;el.appendChild(span);
  if(action){
    const b=document.createElement('button');b.className='toast-undo';b.textContent=action.label||'撤销';
    b.onclick=()=>{el.classList.remove('show');action.fn()};el.appendChild(b);
  }
  el.classList.add('show');
  clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),action?6000:1800);
}
// v3.14.1 第14条：全站复制统一入口。copyTextRaw 只管复制+失败可达降级（成功静默，供已有自定义 toast 的点复用）；
// copyWithFeedback 在其上补一条成功 toast「已复制」。失败时弹出可选中文本框让用户手动复制，不再静默无声。
function copyTextRaw(text,onDone){
  const fallback=()=>{
    notify('自动复制没成功，请手动复制下面的文本。','浏览器没给自动复制权限。请选中下面文本框里的文字，按 Ctrl/Cmd+C 复制。');
    const box=document.getElementById('noticeCopyFallback');
    if(box){box.classList.remove('hidden');const ta=box.querySelector('textarea');if(ta){ta.value=String(text||'');ta.focus();ta.select()}}
  };
  try{
    if(navigator&&navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(String(text||'')).then(()=>{if(typeof onDone==='function')onDone()}).catch(fallback);
    }else fallback();
  }catch(e){fallback()}
}
function copyWithFeedback(text,label){
  copyTextRaw(text,()=>toast('已复制'+(label?'「'+label+'」':'')));
}
// 重要反馈留在原地，不靠一闪而过的 toast
function notify(main,detail){
  const bar=document.getElementById('noticeBar');
  document.getElementById('noticeMain').textContent=main;
  document.getElementById('noticeDetail').textContent=detail||'（暂无更多技术信息）';
  bar.classList.remove('hidden');
}
document.getElementById('noticeClose').onclick=()=>document.getElementById('noticeBar').classList.add('hidden');

// ---------- Divergence ----------
function divText(v){return v<33?'偏稳':v>66?'偏野':'居中'}
document.getElementById('divergence').addEventListener('input',e=>{
  S.divergence=+e.target.value;
  document.getElementById('divLabel').textContent=`稳 ↔ 野 · ${divText(S.divergence)}`;
  save();
});

// ---------- 入口套餐（零必答题下的轻量定向）----------
// 一句倾向 = 一组素材池偏好 + 发散度建议。选它只是"先铺个底"，输入框内容优先，随时可清空。
// v3.0：套餐改到"有初稿之后"呈现，数量少、选品偏冷门（示例固着实验：越少越冷门增益越大）
const PRESETS={
  odd:    {name:'反常规', pools:[],                    div:78, hint:'常识松动、比例错位——冷门方向，先有小稿再试'},
  quiet:  {name:'极静',   pools:['lone'],              div:30, hint:'动作极少、光很沉的安静画面'},
  texture:{name:'材质感', pools:['warm','cat'],        div:38, hint:'把注意力放在质感与光斑，而非叙事'}
};
function setPreset(id){
  S.preset=(S.preset===id)?'':id;
  if(S.preset&&PRESETS[id].div!=null){
    S.divergence=PRESETS[id].div;
    document.getElementById('divergence').value=S.divergence;
    document.getElementById('divLabel').textContent=`稳 ↔ 野 · ${divText(S.divergence)}`;
  }
  save(); applyPresetUI();
  toast(S.preset?`入口套餐：${PRESETS[id].name}（放飞建议 ${PRESETS[id].div}，可再调）`:'已清除入口套餐');
}
function applyPresetUI(){
  document.querySelectorAll('.preset-chip').forEach(b=>b.classList.toggle('active',b.dataset.preset===S.preset));
  // v3.0：首屏与第一次生成前不呈现套餐；第一批之后才解锁并重提示
  const unlocked=!!S.presetsUnlocked;
  const wrap=document.getElementById('presetLockedWrap');if(wrap)wrap.classList.toggle('hidden',!unlocked);
  const teaser=document.getElementById('presetTeaser');if(teaser)teaser.classList.toggle('hidden',!unlocked);
  // 展开态：有选中项或用户已手动展开时显示 chips
  document.getElementById('presetChips').style.display=(ui.presetOpen||S.preset)?'flex':'none';
  document.getElementById('presetTog').textContent=(ui.presetOpen||S.preset)?'− 入口套餐':'＋ 入口套餐（可选 · 一键倾向）';
}
// 第一批生成后解锁套餐（语义不变：与维度同层、只作用舒适/探索、惊喜位免疫）
function unlockPresets(){
  if(S.presetsUnlocked)return;
  S.presetsUnlocked=true;save();applyPresetUI();
}
document.getElementById('presetTog').onclick=()=>{ui.presetOpen=!ui.presetOpen;applyPresetUI()};
document.getElementById('presetTeaserOpen').onclick=()=>{
  document.getElementById('advancedBox').classList.remove('hidden');
  document.getElementById('advToggle').textContent='− 更多玩法（套餐 · 留意方向 · 放飞程度 · 参考图）';
  ui.presetOpen=true;applyPresetUI();
  document.getElementById('presetChips').scrollIntoView({behavior:'smooth',block:'center'});
};
document.getElementById('presetChips').innerHTML=Object.entries(PRESETS).map(([k,v])=>
  `<button class="preset-chip" data-preset="${k}" title="${v.hint}"><b>${v.name}</b></button>`).join('');
document.getElementById('presetChips').addEventListener('click',e=>{
  const b=e.target.closest('[data-preset]'); if(b)setPreset(b.dataset.preset);
});

// ---------- 批次级维度指令（软倾向、手动清空前持续生效、惊喜位免疫）----------
// 维度集依据《生图关键维度调研.md》：跨 Midjourney/阿里/PromptMake/LumiYing/AIWiki 交叉验证 + 产品定义独有维度。
// 每项是 {label, phrase}：phrase 是注入生成时的中文软指令，写"偏向"不写"必须"。
const DIM_GROUPS={
  '主体姿态':[
    {label:'单人特写',phrase:'画面聚焦单人、靠近主体'},
    {label:'多人互动',phrase:'两个人之间有可见的互动或关系'},
    {label:'群像',phrase:'一群人构成画面主体'},
    {label:'空镜',phrase:'景物或物件作为画面主体，画面里不见人'},
    {label:'追逐瞬间',phrase:'主体处在奔跑或追逐的动态瞬间'}
  ],
  '场景':[
    {label:'室内',phrase:'场景在室内'},
    {label:'街巷',phrase:'场景在街道或巷子里'},
    {label:'自然',phrase:'场景在自然或野外'},
    {label:'幻想世界',phrase:'场景是幻想或超现实世界'},
    {label:'宇宙',phrase:'场景在太空或星际空间'}
  ],
  '镜头景别':[
    {label:'近景',phrase:'镜头贴近主体，取近景'},
    {label:'中景',phrase:'镜头取中景，主体与环境平衡'},
    {label:'远景',phrase:'镜头拉远，取远景，强调环境'},
    {label:'俯拍',phrase:'镜头从高处俯拍'},
    {label:'低机位',phrase:'镜头放低，从下往上看'}
  ],
  '光线时段':[
    {label:'晨光',phrase:'清晨的光，柔和微凉'},
    {label:'正午',phrase:'正午的光，强烈而清晰'},
    {label:'黄昏',phrase:'黄昏的光，温暖偏金'},
    {label:'夜霓虹',phrase:'夜晚，霓虹或人造光源'},
    {label:'逆光',phrase:'逆光，主体边缘被光勾出轮廓'}
  ],
  '色彩基调':[
    {label:'暖色',phrase:'整体偏暖色调'},
    {label:'冷色',phrase:'整体偏冷色调'},
    {label:'单色',phrase:'接近单色或limited palette'},
    {label:'高饱和',phrase:'色彩鲜明饱和'},
    {label:'低饱和',phrase:'色彩克制、低饱和'}
  ],
  '氛围情绪':[
    {label:'安静',phrase:'氛围安静'},
    {label:'紧张',phrase:'氛围紧张、有张力'},
    {label:'梦幻',phrase:'氛围梦幻、不真实'},
    {label:'孤独',phrase:'氛围疏离、清冷、形单影只'},
    {label:'壮丽',phrase:'氛围壮丽、宏大'}
  ],
  '风格媒介':[
    {label:'摄影',phrase:'写实摄影质感'},
    {label:'插画',phrase:'插画风格'},
    {label:'3D',phrase:'3D渲染质感'},
    {label:'电影感',phrase:'电影画面质感'},
    {label:'水彩',phrase:'水彩画质感'}
  ],
  '叙事时刻':[
    {label:'发生前',phrase:'取事件即将发生前的那一刻'},
    {label:'决定性瞬间',phrase:'取事件的决定性瞬间'},
    {label:'发生后',phrase:'取事件发生之后的余韵'},
    {label:'循环时刻',phrase:'一个不断重复的时刻'}
  ],
  '用途':[
    {label:'海报',phrase:'适合做海报，主体突出、有视觉重心'},
    {label:'头像',phrase:'适合做头像，主体居中清晰'},
    {label:'概念图',phrase:'适合做概念设定图，信息丰富'},
    {label:'故事板',phrase:'适合做故事板的一帧，叙事感强'}
  ],
  // v3.9：设计向补强（针对"卡普遍只抽场景"）。与其他组同机制：软倾向、惊喜位免疫、不写偏好。
  '人物设计':[
    {label:'身份',phrase:'人物身份设定清晰可见：职业、来历或社会位置'},
    {label:'发型',phrase:'发型与发色作为人物设定重点，形状明确'},
    {label:'体态',phrase:'体态与姿态是设计重点：站姿、身形比例、动作习惯'},
    {label:'标志特征',phrase:'人物有一处克制的标志特征（疤、饰物、机械件等），一眼可辨'},
    {label:'表情气质',phrase:'表情与气质具体到可画：克制、警惕、倦怠等，不用抽象词'}
  ],
  '服装设计':[
    {label:'品类',phrase:'服装品类明确：外套、制服、长裙、护甲等'},
    {label:'结构',phrase:'服装结构说清：层次、开合、廓形、剪裁线'},
    {label:'材质',phrase:'材质可辨：皮革、棉麻、金属、薄纱，给出触感'},
    {label:'配色',phrase:'服装配色给主辅两色，主色明确、辅色克制'},
    {label:'饰品',phrase:'饰品宁少勿堆，只留一两件，能看出材质与佩戴位置'}
  ]
};
// ============ v3.9 生成侧：灵感库 / 碰撞 / 设计倾向 / 腻了清单 ============
// 灵感库与腻了清单跨项目保存在 S 顶层（收藏、预设同级），全可见可改可删，无静默学习。
const INSPIRATION_CATS=['人物','服装','场景','配色','其他'];
function inspItems(){return S.inspiration||(S.inspiration=[])}
function addInspiration(text,cat){
  const t=String(text||'').trim();if(!t){toast('先写一句元素再存');return false}
  inspItems().push({id:uid(),text:t.slice(0,120),category:INSPIRATION_CATS.includes(cat)?cat:'其他',createdAt:Date.now()});
  save();if(typeof syncCollisionUI==='function')syncCollisionUI();return true;
}
function updateInspiration(id,text,cat){
  const x=inspItems().find(y=>y.id===id);if(!x)return;
  const t=String(text||'').trim();if(!t){toast('内容不能为空');return}
  x.text=t.slice(0,120);x.category=INSPIRATION_CATS.includes(cat)?cat:'其他';save();
}
function removeInspiration(id){S.inspiration=(S.inspiration||[]).filter(x=>x.id!==id);save();if(typeof syncCollisionUI==='function')syncCollisionUI()}
function tiredItems(){return S.tiredList||(S.tiredList=[])}
function tiredIsExpired(x){return x.term==='temp'&&x.expiresAt&&x.expiresAt<=Date.now()}
function tiredActive(){
  const p=P();
  return tiredItems().filter(x=>!tiredIsExpired(x)&&(x.scope!=='project'||x.projectId===p.id));
}
function addTired(text,term,scope){
  const t=String(text||'').trim();if(!t){toast('先写清是哪个组合');return false}
  const days=7*86400000;
  tiredItems().push({id:uid(),text:t.slice(0,120),term:term==='long'?'long':'temp',
    scope:scope==='project'?'project':'global',projectId:scope==='project'?P().id:null,
    createdAt:Date.now(),expiresAt:term==='long'?null:Date.now()+days});
  save();return true;
}
function updateTired(id,text,term,scope){
  const x=tiredItems().find(y=>y.id===id);if(!x)return;
  const t=String(text||'').trim();if(!t){toast('内容不能为空');return}
  x.text=t.slice(0,120);x.term=term==='long'?'long':'temp';x.scope=scope==='project'?'project':'global';
  x.projectId=x.scope==='project'?P().id:null;x.expiresAt=x.term==='long'?null:(x.createdAt||Date.now())+7*86400000;
  save();
}
function removeTired(id){S.tiredList=(S.tiredList||[]).filter(x=>x.id!==id);save()}
// 每批开跑前纯随机抽配料（用户亲手存的元素才算，不做 AI 提议/扩充）；落点也随机，含惊喜位
function pickCollision(){
  if(!S.collision)return null;
  const lib=inspItems();if(!lib.length)return null;
  const n=Math.max(1,Math.min(+S.collisionCount||1,2,lib.length));
  return pickN(lib,n).map(x=>({id:x.id,text:x.text,category:x.category}));
}
// 设计倾向：软指令，不写配额数字、不约束单卡发挥
function designBiasLine(){
  if(S.genBias==='persona')return '\n【本批设计倾向·软指令】本批多安排几张以人物设计为主角的卡：身份、发型、体态、标志性特征要具体到能照着画，场景退为衬托。不是每张都必须，也不设配额数字。';
  if(S.genBias==='outfit')return '\n【本批设计倾向·软指令】本批多安排几张以服装设计为主角的卡：品类、结构、材质、配色要具体，饰品克制有数，场景退为衬托。不是每张都必须，也不设配额数字。';
  return '';
}
// 腻了避让段：低优先级软避让，排在偏好之后；惊喜位免疫与现有声明合并处理
function tiredAvoidLine(){
  const list=tiredActive();if(!list.length)return '';
  return '以下组合用户最近看腻了，本批避开：'+list.map(x=>x.text).join('、')+'。这是低优先级软避让，不是硬禁；放飞卡（惊喜位）不受这条约束。';
}
// 卡上取候选片段（用户确认或改字后才入库/入单，绝不整卡自动拆解）
function inspirationCandidate(c){
  const m=c.machine||{},im=(c.layers&&c.layers.image)||'',first=(im.split(/[，,。]/)[0]||'').trim();
  return String(m.subject||m.style||first||c.title||'').slice(0,24);
}
function tiredCandidate(c){
  const m=c.machine||{},s=String(m.subject||'').trim(),sp=String(m.space||'').trim();
  return (s&&sp)?(s+' × '+sp):String(s||c.title||'').slice(0,30);
}

// ============ v3.10：数据链（输入流水 → 提案箱 → 建议框/检索）============
// 网页轻量原则：流水只记录不注入；梳理/语义第二层须手动点击才发一次请求；建议框与打 tag 全本地零请求。
// ① 输入流水：跨项目全局一份，三类来源分开标注；只记录、不用作静默注入。
function logInput(type,text,extra){
  if(!text||!String(text).trim())return;
  const t=String(text).trim();
  S.inputLog=S.inputLog||[];
  S.inputLog.push({id:uid(),type,text:t.slice(0,400),at:Date.now(),projectId:(P()||{}).id||null,projectName:(P()||{}).name||'',reviewed:false,...(extra||{})});
  if(S.inputLog.length>300)S.inputLog=S.inputLog.slice(-300); // 有上限，防无限膨胀
  save();
  if(typeof renderInputLog==='function')renderInputLog();
}
// 复制前手改 diff：默认关（S.recordCopyEdit=false）；开启且确实手改过才记「原文→改后」摘要
function logCopyEdit(before,after){
  if(!S.recordCopyEdit)return;
  const b=String(before||'').trim(),a=String(after||'').trim();
  if(!b||!a||b===a)return;
  logInput('手改','原文：'+b.slice(0,120)+' → 改后：'+a.slice(0,120));
}
// ② Tag 派生：生成/导入时自动，纯本地零请求。来源=槽位标签/目标模型/比例/画面句关键词。
const TAG_SOURCE_CN={slot:'画面构成',model:'模型',ar:'比例',kw:'画面词',search:'检索回写',manual:'手动'};
function deriveTags(c){
  const out=[],m=c.machine||{},img=(c.layers&&c.layers.image)||'';
  // v3.10.1：剥掉槽位值尾随的 / ／ 、 , ， ; ； 等分隔残渣；清洗后为空的不生成
  const add=(t,src)=>{t=cleanTagName(cleanTagName(t).slice(0,24));if(t&&!out.some(x=>x.name===t))out.push({name:t,src})};
  // 槽位标签：机器槽位里已有的主体/场景/服装/风格值
  ['subject','space','style','light','color'].forEach(k=>{if(m[k])add(m[k],'slot')});
  // 目标模型（出生目标）与比例
  const born=c.promptTarget||c.bornTarget||c.meta&&c.meta.target;
  if(born&&born!=='generic'){const card=typeof resolveDialectCard==='function'?resolveDialectCard(born):null;add(card?card.model:born,'model')}
  const ar=(c.meta&&c.meta.ar)||(c.meta&&c.meta.copyAr)||null;if(ar)add(ar,'ar');
  // 画面句关键词：对照维度词池标签匹配（纯本地），最多取 3 个
  let kwn=0;
  for(const g in DIM_GROUPS){for(const it of DIM_GROUPS[g]){if(img.includes(it.label)){add(it.label,'kw');if(++kwn>=3)break}}if(kwn>=3)break}
  return out;
}
// 全库 tag 计数（按项目隔离展示入口，但计数走当前项目；改名/合并按全局所有卡）
function allTags(){
  const map={};
  (S.projects||[]).forEach(pr=>(pr.cards||[]).forEach(c=>(c.tags||[]).forEach(t=>{
    const n=t.name;if(!map[n])map[n]={name:n,count:0,srcs:{}};map[n].count++;map[n].srcs[t.src||'manual']=(map[n].srcs[t.src||'manual']||0)+1;
  })));
  return Object.values(map).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh'));
}
// 建议框候选池：灵感库元素/偏好/历史流水片段/维度词/tag，纯本地构造，NO fetch
function suggestPool(){
  const out=[];
  (S.inspiration||[]).forEach(x=>out.push({text:x.text,src:'灵感库'}));
  (P().prefs||[]).filter(x=>!x.proposed&&x.on).forEach(x=>out.push({text:x.name,src:'偏好'}));
  (S.inputLog||[]).slice(-60).forEach(x=>out.push({text:x.text.slice(0,40),src:'历史输入'}));
  for(const g in DIM_GROUPS)(DIM_GROUPS[g]||[]).forEach(it=>out.push({text:it.label,src:'画面维度'}));
  allTags().forEach(t=>out.push({text:t.name,src:'标签'}));
  return out;
}
// 前缀优先+包含匹配；排序规则：先前缀命中、再包含命中，同源内短的在前；上限 12
function suggestMatch(q){
  q=String(q||'').trim();if(!q)return [];
  const pool=suggestPool(),pre=[],inc=[];
  pool.forEach(x=>{const t=x.text||'';if(t.startsWith(q))pre.push(x);else if(t.includes(q))inc.push(x)});
  const uniq=a=>{const seen=new Set();return a.filter(x=>{if(seen.has(x.text))return false;seen.add(x.text);return true})};
  return uniq(pre).sort((a,b)=>a.text.length-b.text.length).concat(uniq(inc).sort((a,b)=>a.text.length-b.text.length)).slice(0,12);
}
// ③ 语义检索第一层：本地 tag 精确/包含筛选（NO fetch）
function localTagSearch(q){
  q=String(q||'').trim().toLowerCase();if(!q)return [];
  const p=P();return (p.cards||[]).filter(c=>c.state!=='discarded'&&(c.tags||[]).some(t=>t.name.toLowerCase().includes(q)));
}
// v3.10.1：tag 名清洗——剥首尾空白与 / ／ 、 , ， ; ； 等分隔残渣；清洗后为空返回 ''
function cleanTagName(t){
  return String(t==null?'':t).replace(/^[\s\/／、,，;；]+/,'').replace(/[\s\/／、,，;；]+$/,'').trim();
}
// 提案冲突检测：候选文本与已有偏好/全局雷点/腻了清单/已采纳提案明显矛盾（同一指代 + 反向词）
// v3.10.1：比对范围从「提案箱内已采纳」扩到四处；命中返回冲突对象原文，供 UI 标注。
function proposalConflict(cand){
  const neg=/不要|避免|别|禁用|去掉|不要有|不用|禁止/;
  const core=t=>String(t||'').replace(neg,'').trim().slice(0,10);
  const target=core(cand.text||'');
  if(!target)return null;
  const isNeg=neg.test(cand.text||'');
  const p=P(),src=[];
  (p.prefs||[]).forEach(x=>{if(x&&x.name)src.push({text:x.name,neg:false})});        // 偏好区：正向「要」
  (S.globalAvoid||[]).forEach(x=>{if(x)src.push({text:String(x),neg:true})});        // 全局雷点：反向「不要」
  (typeof tiredItems==='function'?tiredItems():[]).forEach(x=>{if(x&&x.text)src.push({text:x.text,neg:true})}); // 腻了清单：反向
  (S.proposalBox||[]).forEach(x=>{if(x.status==='accepted'&&x.id!==cand.id&&x.text)src.push({text:x.text,neg:neg.test(x.text)})});
  for(const s of src){
    const c=core(s.text);
    if(c&&(c.includes(target)||target.includes(c))&&s.neg!==isNeg)return s.text.slice(0,30);
  }
  return null;
}
// 维度选择：运行时状态，不入 localStorage 持久化（刷新页面即重置），不写偏好层；生成后保留，直到手动清空
ui.batchDims={};
function dimPhrases(){const out=[];for(const g in ui.batchDims){const it=DIM_GROUPS[g]?.find(x=>x.label===ui.batchDims[g]);if(it)out.push(it.phrase)}return out}
// ---------- v3.0 惊喜位「单维受控随机」----------
// 9 组（与 DIM_GROUPS 同划分）各给一条"往远处随机"的短语；挑中哪组只推这一维，其余跟本批基准。
const SINGLE_DIM_FAR={
  '主体姿态':['主体换成一个意外的人物类型','主体数量从单人变成一小群','主体处在极不寻常的姿态里'],
  '场景':['场景跳到一个完全不相干的地方','场景变成相反的室内/室外','场景换成极端天气或异星地貌'],
  '镜头景别':['镜头拉到极远的俯视全景','镜头贴到极近的微距细节','镜头换成一个刁钻的低角度'],
  '光线时段':['光线换成深夜的冷人造光','光线换成正午的硬光','光线换成逆光的剪影'],
  '色彩基调':['色彩压成单一色调','色彩换成高饱和撞色','色彩换成近乎黑白'],
  '氛围情绪':['氛围从安静翻转成喧闹','氛围换成荒诞幽默','氛围换成紧张的压迫感'],
  '风格媒介':['质感换成粗糙的胶片颗粒','质感换成超现实插画','质感换成极简的剪纸风'],
  '叙事时刻':['取一个最不合时宜的时刻','取事件彻底结束后的空场','取循环回到起点的那一帧'],
  '用途':['当成一张怪诞海报来构图','当成一张私人日记的插图','当成一部怪片的定格画面']
};
// 每批开跑前随机挑一个维度（不读偏好/记忆/维度面板，纯随机），惊喜位单维模式用
function pickSingleDim(){
  const keys=Object.keys(SINGLE_DIM_FAR),group=pick(keys);
  return {group,phrase:pick(SINGLE_DIM_FAR[group])};
}
function applySurpriseModeUI(){
  const sel=document.getElementById('surpriseModeSel');if(!sel)return;
  sel.value=S.surpriseMode||'free';
  document.getElementById('surpriseModeHint').textContent=S.surpriseMode==='single'
    ?'每批只把一个维度推远，其余跟本批基准——仍不读偏好/记忆/维度设置'
    :'完全放飞，不受偏好/记忆/维度影响';
}
function renderDimPanel(){
  const box=document.getElementById('dimGroups');
  if(!box.dataset.built){
    box.innerHTML=Object.entries(DIM_GROUPS).map(([g,opts])=>
      `<div class="dim-group"><span class="dim-label">${g}</span><span class="dim-opts">${opts.map(o=>`<button class="dim-opt" data-group="${g}" data-label="${o.label}">${o.label}</button>`).join('')}</span></div>`).join('');
    box.dataset.built='1';
    box.addEventListener('click',e=>{
      const b=e.target.closest('[data-group]');if(!b)return;
      const g=b.dataset.group;
      ui.batchDims[g]=ui.batchDims[g]===b.dataset.label?undefined:b.dataset.label;
      if(!ui.batchDims[g])delete ui.batchDims[g];
      syncDimUI();
    });
  }
  syncDimUI();
}
function syncDimUI(){
  document.querySelectorAll('.dim-opt').forEach(b=>b.classList.toggle('active',ui.batchDims[b.dataset.group]===b.dataset.label));
  const n=Object.keys(ui.batchDims).length;
  document.getElementById('dimClear').textContent=n?`清空维度（已选 ${n}）`:'清空维度';
  document.getElementById('dimTog').textContent=ui.dimOpen?'− 收起更多调整':`＋ 更多调整项${n?`（已选 ${n}）`:'（可选 · 清空为止）'}`;
  // P1-6：手动清空保持不变，但把"维度生效中"常驻可见，随时可点掉，杜绝隐形状态
  const bar=document.getElementById('dimActive');
  if(bar){
    bar.classList.toggle('hidden',n===0);
    if(n)document.getElementById('dimActiveText').textContent=`这次留意：${Object.values(ui.batchDims).map(esc).join(' / ')}（放飞那张不受影响）`;
  }
}
document.getElementById('dimTog').onclick=()=>{
  ui.dimOpen=!ui.dimOpen;
  document.getElementById('dimPanel').classList.toggle('hidden',!ui.dimOpen);
  if(ui.dimOpen)renderDimPanel(); else syncDimUI();
};
document.getElementById('dimClear').onclick=()=>{ui.batchDims={};syncDimUI();toast('已清空维度')};
document.getElementById('dimActiveClear').onclick=()=>{ui.batchDims={};syncDimUI();toast('已清空维度，后续批次不再带倾向')};
// v3.9：设计倾向三档 + 灵感碰撞开关（库空置灰，不弹窗）
function syncBiasUI(){
  document.querySelectorAll('#biasSeg label').forEach(l=>l.classList.toggle('active',l.dataset.bias===(S.genBias||'balanced')));
}
document.getElementById('biasSeg').addEventListener('click',e=>{
  const l=e.target.closest('[data-bias]');if(!l)return;
  S.genBias=l.dataset.bias;save();syncBiasUI();
  toast(S.genBias==='balanced'?'设计倾向：均衡':'设计倾向：'+l.textContent.trim()+'（软指令，不是配额）');
});
function syncCollisionUI(){
  const n=inspItems().length,chk=document.getElementById('collisionChk'),sel=document.getElementById('collisionCountSel'),hint=document.getElementById('collisionHint');
  if(!chk||!sel||!hint)return;
  chk.checked=!!S.collision&&n>0;chk.disabled=n===0;sel.disabled=n===0;sel.value=String(S.collisionCount||1);
  hint.textContent=n===0?'灵感库还是空的：先去「我的偏好 → 灵感库」存几个元素。':`库里 ${n} 个元素；配料随机落点（含放飞那张），是你亲手给的意愿。`;
}
document.getElementById('collisionChk').onchange=e=>{S.collision=e.target.checked;save();syncCollisionUI();toast(S.collision?'碰撞已开：本批会撞进你存的元素':'碰撞已关')};
document.getElementById('collisionCountSel').onchange=e=>{S.collisionCount=+e.target.value;save()};
document.getElementById('surpriseModeSel').onchange=e=>{
  S.surpriseMode=e.target.value;save();applySurpriseModeUI();
  toast(S.surpriseMode==='single'?'放飞那张：只推远一个点，其余照旧':'放飞那张：完全放飞');
};
document.getElementById('batchSizeSel').onchange=e=>{
  S.batchSize=parseInt(e.target.value,10)||3;save();
  toast(`每批 ${S.batchSize} 张（放飞的始终 1 张）`);
};

// ---------- Entry mode（探索 / 定向）----------
const ENTRY_COPY={
  explore:{sub:'不知道画什么，就从帽子里抽一批；挑中一张按你的生图模型写成提示词，再在工作台里磨到定案。不替你决定，也不限制发散。',btn:'给我一批 ✦'},
  directed:{sub:'已经有角色、构图或配色？钉住不变的部分，系统只变其余——写成提示词后再磨到定案。',btn:'给我变体 ✦'}
};
function applyEntryMode(){
  const em=S.entryMode||'explore';
  document.querySelectorAll('.entry-pill').forEach(b=>b.classList.toggle('active',b.dataset.entry===em));
  document.getElementById('composerSub').textContent=ENTRY_COPY[em].sub;
  document.getElementById('genBtn').textContent=ENTRY_COPY[em].btn;
  // 定向模式自动展开锚点框（用户既然"有设定"，锚点应可见）
  if(em==='directed'&&!ui.anchorOn){
    ui.anchorOn=true;
    document.getElementById('anchorBox').classList.remove('hidden');
    document.getElementById('anchorToggle').textContent='− 收起参考图';
  }
}
document.querySelectorAll('.entry-pill').forEach(b=>b.onclick=()=>{
  S.entryMode=b.dataset.entry; save(); applyEntryMode();
  toast(S.entryMode==='directed'?'定向模式：钉住不变项，只变其余':'探索模式：放心发散');
});
