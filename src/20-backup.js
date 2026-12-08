// ---------- 全量备份 / 恢复（P1）----------
function downloadText(name,text,type){const b=new Blob([text],{type:type||'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
// v3.1：导出前把 IDB 里的真实图片内容嵌入状态（备份/作品包都要带真图，不能只导 id）
async function embedImages(state){
  const d=JSON.parse(JSON.stringify(state));
  const refs=[];
  allImageRefsGlobal(d).forEach(({obj})=>{if(obj.id&&!obj.src)refs.push(obj)});
  if(refs.length&&idb){
    const all=await idbGetAll(),map={};all.forEach(x=>map[x.id]=x.src);
    refs.forEach(obj=>{if(map[obj.id])obj.src=map[obj.id]});
  }
  return d;
}
// v3.1：导入后把内嵌的图片写入 IDB（旧备份 dataURL / 新备份都走这里），恢复关联
async function hydrateImagesToIDB(state){
  if(!imgStoreReady||!idb)return; // 兜底路径：src 已在内存/S 里，无需迁移
  const jobs=[];
  allImageRefsGlobal(state).forEach(({obj})=>{
    if(typeof obj.src==='string'&&/^data:image\//.test(obj.src))jobs.push({id:obj.id||uid(),src:obj.src,obj});
  });
  for(const j of jobs){if(!j.obj.id)j.obj.id=j.id;await idbPut(j.id,j.src)}
}
document.getElementById('backupExport').onclick=async()=>{
  const d=await embedImages(S);
  // 安全默认：导出剥离所有 API Key（含 v3.1 新增的语言段/生图段备用 Key）
  delete d.apiKey;delete d.imgKey;delete d.rvKey;delete d.apiKey2;delete d.imgKey2;
  d.__backup={app:'aigenlab',ver:2,exportedAt:new Date().toISOString()};
  downloadText('生图探索台_全量备份.json',JSON.stringify(d,null,2));
  toast('已导出全量备份（含真实图片，不含 API Key）');
};
document.getElementById('backupImportBtn').onclick=()=>document.getElementById('backupFile').click();
document.getElementById('backupFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const fr=new FileReader();
  fr.onload=async()=>{
    let d;
    try{d=JSON.parse(fr.result)}catch(err){toast('文件不是合法 JSON');return}
    const bk=d&&d.__backup;
    if(!bk||bk.app!=='aigenlab'||!Array.isArray(d.projects)){toast('无法识别的备份文件');return}
    // 保留当前浏览器里的全部 Key（含主备）
    const keys={apiKey:S.apiKey,imgKey:S.imgKey,rvKey:S.rvKey,apiKey2:S.apiKey2,imgKey2:S.imgKey2};
    const overwrite=confirm('确定 = 覆盖当前全部数据；取消 = 只把备份里的项目追加进来（保留当前项目与设置）。');
    let next;
    if(overwrite){
      d.apiKey=keys.apiKey;d.imgKey=keys.imgKey;d.rvKey=keys.rvKey;d.apiKey2=keys.apiKey2;d.imgKey2=keys.imgKey2;next=d;
    }else{
      next=JSON.parse(JSON.stringify(S));
      // v3.4：追加时合并档案（按 model 去重）与收藏（按 cardId 去重）
      const pm=new Set(next.modelProfiles.map(x=>x.model));
      (d.modelProfiles||[]).forEach(pf=>{if(!pm.has(pf.model)){next.modelProfiles.push(pf);pm.add(pf.model)}});
      const fm=new Set(next.favorites.map(x=>x.cardId));
      (d.favorites||[]).forEach(f=>{if(!fm.has(f.cardId)){next.favorites.push(f);fm.add(f.cardId)}});
      // v3.6：追加时合并角色预设（按 id 去重）
      if(!Array.isArray(next.presets))next.presets=[];
      const pm2=new Set(next.presets.map(x=>x.id));
      (d.presets||[]).forEach(pf=>{if(!pm2.has(pf.id)){next.presets.push(pf);pm2.add(pf.id)}});
      const ids=new Set(next.projects.map(p=>p.id));
      let firstAdded=-1;
      (d.projects||[]).forEach(p=>{if(!ids.has(p.id)){next.projects.push(p);ids.add(p.id);if(firstAdded<0)firstAdded=next.projects.length-1}});
      next.current=firstAdded>=0?firstAdded:0; // v3.3：切到第一个追加项目，保证可达（其图片也在）
    }
    // v3.1：覆盖导入时清掉 IDB 里不再被引用的旧图；再把备份里的真图写入 IDB（v3.6 含预设）
    if(overwrite&&imgStoreReady){
      const keep=new Set();
      allImageRefsGlobal(next).forEach(({obj})=>{if(obj.id)keep.add(obj.id)});
      const all=await idbGetAll().catch(()=>[]);
      for(const rec of all){if(!keep.has(rec.id))await idbDel(rec.id)}
    }
    // v3.1：先把备份里的真图（next 仍内嵌 src）写入 IDB，再剥离写小状态、重新 load
    await hydrateImagesToIDB(next);
    localStorage.setItem(STORAGE_KEY,JSON.stringify(imgStoreReady?stripImagesForStorage(next):next));
    S=load();
    // 内存回填 src（从 IDB），供渲染（v3.6 含预设）
    if(imgStoreReady){const all=await idbGetAll().catch(()=>[]),map={};all.forEach(x=>map[x.id]=x.src);
      allImageRefsGlobal(S).forEach(({obj})=>{if(!obj.src&&obj.id&&map[obj.id])obj.src=map[obj.id]});
    }
    decayPrefs();recheckMemFails();archiveOverflowIn(P());
    document.getElementById('projName').value=P().name;
    document.getElementById('curProjName').textContent=P().name;
    setModal.classList.remove('open');
    renderAll();renderGovernance();renderProjList();refreshProfileUI();applyProfileDefaults();
    toast(overwrite?'备份已恢复（覆盖）':'项目已追加，已切到导入的项目');
  };
  fr.readAsText(f);e.target.value='';
};

// package
const pkgModal=document.getElementById('pkgModal');
document.getElementById('pkgBtn').onclick=()=>{
  const p=P();
  const finals=p.cards.filter(c=>c.state==='final');
  const dirN=p.cards.filter(c=>c.meta&&c.meta.directed).length;
  document.getElementById('pkgPreview').innerHTML=`项目：${esc(p.name)}<br>概念卡：${p.cards.length} 张（探索 ${p.cards.length-dirN} · 定向 ${dirN}）· 定案：${finals.length} 张 · 图片：${p.images.length} 张<br>偏好：${p.prefs.filter(x=>x.on).length} 条 · 记忆：${p.memory.trim()?p.memory.trim().split('\n').length+' 行':'空'}`;
  pkgModal.classList.add('open');
};
document.getElementById('pkgClose').onclick=()=>pkgModal.classList.remove('open');
document.getElementById('pkgDownload').onclick=downloadPackage;
function downloadPackage(){
  const p=P();
  const claimed=p.images.filter(i=>i.cardId);
  // 机器可读快照：定案卡 + 已认领成图 + 偏好 + 记忆，供再次导入作锚点（__pkg 标记用于校验来源）
  const snap={__pkg:{app:'aigenlab',ver:2,name:p.name,exportedAt:Date.now(),
    series:p.seriesOn?{on:true,focusId:p.focusId,secondId:p.secondId,style:ensureSeriesStyle()}:null,
    // v3.5：导出目标（各卡最近一次复制的编译目标），回流时可追溯
    exportTargets:p.cards.filter(c=>c.lastCompile).map(c=>({cardId:c.id,target:c.lastCompile.target,ar:c.lastCompile.ar,labels:c.lastCompile.labels||[],at:c.lastCompile.at}))},
    cards:p.cards.filter(c=>c.state==='final'||claimed.some(i=>i.cardId===c.id)).map(c=>({id:c.id,title:c.title,prose:c.prose,slot:c.slot,meta:c.meta||null,state:c.state,lastCompile:c.lastCompile||null,tags:c.tags||[]})), // v3.10：携带 tag
    images:claimed.map(i=>({src:i.src,name:i.name,cardId:i.cardId,origin:i.origin||'api',reflowNote:i.reflowNote||''})),
    // v3.0：参考图锚点进作品包，回流时可读回
    anchors:ensureAnchors(p),
    prefs:p.prefs.filter(x=>x.on).map(x=>({name:x.name,strength:x.strength})),
    memory:p.memory||'',
    favorites:(S.favorites||[]).map(f=>({title:f.title,fromProject:f.fromProject,at:f.at}))};
  const html=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>导出作品 · ${esc(p.name)}</title>
  <style>body{font-family:system-ui,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#222;line-height:1.7}
  h1{font-size:22px}.card{border:1px solid #ddd;border-radius:12px;padding:16px;margin:14px 0}
  img{max-width:100%;border-radius:8px}.meta{color:#777;font-size:12px}pre{white-space:pre-wrap;background:#f5f5f7;padding:12px;border-radius:8px}</style></head><body>
  <h1>导出作品 · ${esc(p.name)}</h1><p class="meta">导出于 ${new Date().toLocaleString('zh-CN')} · 再导入就能当作下一批的参考</p>
  ${(()=>{const a=ensureAnchors(p),all=[...(a.style||[]).map(x=>({...x,k:'风格参考'})),...(a.role||[]).map(x=>({...x,k:'角色参考'}))];
    return all.length?`<h2>参考图（${all.length}）</h2><div style="display:flex;gap:10px;flex-wrap:wrap">${all.map(x=>`<div style="text-align:center;font-size:11px;color:#777"><img src="${x.src}" style="width:90px;height:90px;object-fit:cover;border-radius:8px;border:2px solid ${x.k==='风格参考'?'#4fc3f7':'#f2a65a'}"><br>${x.k} · ${esc(x.name)}</div>`).join('')}</div>`:''})()}
  ${claimed.map(im=>{const c=p.cards.find(x=>x.id===im.cardId);
    const mode=c&&c.meta&&c.meta.directed?'<span style="background:#eef0ff;color:#5a4fd6;padding:2px 8px;border-radius:6px;font-size:11px">◎ 定向变体</span>':'<span style="background:#fff3e8;color:#b8702a;padding:2px 8px;border-radius:6px;font-size:11px">✦ 探索发散</span>';
    const slot=c?({comfort:'稳妥',explore:'换思路',surprise:'✦ 放飞'}[c.slot]||c.slot):'';
    return `<div class="card"><img src="${im.src}"><h3>${esc(c?c.title:'未配图')} ${mode} <span class="meta">${slot}</span></h3><pre>${esc(c?c.prose:'')}</pre><p class="meta">图片：${esc(im.name)}</p></div>`}).join('')}
  <h2>生效偏好</h2><pre>${esc(p.prefs.filter(x=>x.on).map(x=>x.name+' '+x.strength+'%'+(x.faded?'（褪色中）':'')).join('\n')||'无')}</pre>
  <h2>记忆</h2><pre>${esc(p.memory||'无')}</pre>
  <h2>失败记忆（绑定模型）</h2><pre>${esc((p.memFails||[]).map(x=>`[${x.review?'待复核':'有效'}] ${x.text}（${x.model}）`).join('\n')||'无')}</pre>
  <script id="pkgData" type="application/json">${JSON.stringify(snap).replace(/</g,'\\u003c')}<\/script></body></html>`;
  const blob=new Blob([html],{type:'text/html'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download=`导出作品_${p.name}_${Date.now()}.html`;a.click();
  URL.revokeObjectURL(a.href);
  toast('作品文件已导出（含可回流的参考图）');
}
async function importPackage(text){
  const m=text.match(/<script id="pkgData" type="application\/json">([\s\S]*?)<\/script>/);
  if(!m){toast('这不是本应用导出的作品文件');return}
  let d;try{d=JSON.parse(m[1])}catch(e){toast('作品文件数据损坏');return}
  if(!d.__pkg||d.__pkg.app!=='aigenlab'||!Array.isArray(d.cards)){toast('认不出的作品文件');return}
  const overwrite=confirm('确定 = 把参考读进当前项目；取消 = 新建一个项目存放（推荐，保留现有内容）。');
  let p;
  if(overwrite){p=P()}
  else{const np=newProject((d.__pkg.name||'导入')+' · 参考');S.projects.push(np);S.current=S.projects.length-1;p=np}
  // 卡片：保留原文与定案态，作为下一批的锚点素材
  const idMap={};
  (d.cards||[]).forEach(c=>{
    const nid=uid();idMap[c.id]=nid;
    p.cards.push({id:nid,title:c.title,prose:c.prose,batchId:null,slot:c.slot||'comfort',meta:c.meta||null,
      tags:Array.isArray(c.tags)?c.tags.slice():[], // v3.10：导入恢复 tag（含检索回写来的）
      state:c.state==='final'?'final':'used',locks:[],parentId:null,imageIds:[],review:null,createdAt:Date.now(),
      lastCompile:c.lastCompile||null}); // v3.5：读回导出目标
  });
  // 图片：重新认领到对应新卡 id；v3.1 先写入 IDB
  for(const i of (d.images||[])){
    let rec;
    try{rec=await makeImgRecord(i.src,{name:i.name,cardId:idMap[i.cardId]||null,origin:i.origin||'api',reflowNote:i.reflowNote||'',createdAt:Date.now()})}
    catch(e){continue}
    p.images.push(rec);
  }
  // 偏好：合并同名则不重复添加，标为手动长期有效（来自已确认的作品包）
  (d.prefs||[]).forEach(x=>{
    if(!x||!x.name)return;
    if(p.prefs.some(pr=>pr.name===x.name))return;
    p.prefs.push({id:uid(),name:x.name,src:'导入作品',on:true,strength:x.strength||50,baseStrength:x.strength||50,permanent:true,createdAt:Date.now(),lastHitAt:Date.now(),faded:false,expired:false});
  });
  if(d.memory&&d.memory.trim()&&d.memory!=='无')p.memory=(p.memory?p.memory+'\n':'')+'【导入作品的记忆】'+d.memory;
  // v3.0：读回参考图锚点（作品包可回作下一批锚点）；v3.1 写入 IDB
  if(d.anchors){const a=ensureAnchors(p);
    for(const x of (d.anchors.style||[])){if(!x.src)continue;try{a.style.push(await makeImgRecord(x.src,{name:x.name||'风格参考'}))}catch(e){}}
    for(const x of (d.anchors.role||[])){if(!x.src)continue;try{a.role.push(await makeImgRecord(x.src,{name:x.name||'角色参考'}))}catch(e){}}
    if(ui.anchorOn)renderAnchors();
  }
  save();renderAll();renderGovernance();renderProjList();
  document.getElementById('projName').value=p.name;
  document.getElementById('curProjName').textContent=p.name;
  // v3.4：读回系列字段（按导入后的新卡 id 重连）
  if(d.__pkg&&d.__pkg.series&&d.__pkg.series.on){
    const s=d.__pkg.series;
    p.seriesOn=true;p.seriesStyle=s.style||'';
    p.focusId=idMap[s.focusId]||null;p.secondId=idMap[s.secondId]||null;
  }
  // v3.4：读回收藏（全局快照，跨项目）
  (d.favorites||[]).forEach(f=>{if(!f||!f.title)return;
    if((S.favorites||[]).some(x=>x.title===f.title&&x.fromProject===f.fromProject))return;
    S.favorites.push({id:uid(),title:f.title,prose:'',slot:'comfort',layers:{hook:'',image:'',tags:{}},machine:null,fromProject:f.fromProject||'导入作品',at:f.at||Date.now()});
  });
  save();
  const anchorN=d.anchors?((d.anchors.style||[]).length+(d.anchors.role||[]).length):0;
  toast(`已导入 ${(d.cards||[]).length} 张卡 / ${(d.images||[]).length} 张图${anchorN?' / '+anchorN+' 张参考图':''}`);
}
document.getElementById('pkgImportBtn').onclick=()=>document.getElementById('pkgImportFile').click();
document.getElementById('pkgImportFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const fr=new FileReader();fr.onload=()=>importPackage(fr.result);fr.readAsText(f);e.target.value='';
};

// file / drop
document.getElementById('fileInput').onchange=e=>{handleFiles(e.target.files);e.target.value=''};
const dz=document.getElementById('dropzone');
if(dz){
  dz.onclick=e=>{if(e.target.tagName!=='LABEL')document.getElementById('fileInput').click()};
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('drag')};
  dz.ondragleave=()=>dz.classList.remove('drag');
  dz.ondrop=e=>{e.preventDefault();dz.classList.remove('drag');e.stopPropagation();handleFiles(e.dataTransfer.files)};
}
// v3.8：认领条入口 → 打开治理抽屉的「图片」tab；轻提示关闭（v3.9 已无选文件夹入口）
const claimOpenBtn=document.getElementById('claimOpenBtn');
if(claimOpenBtn)claimOpenBtn.onclick=()=>{drawer.classList.add('open');switchDrawerTab('img')};
const tipClose=document.getElementById('tipClose');
if(tipClose)tipClose.onclick=()=>{document.getElementById('firstUseTip').classList.add('hidden')};
