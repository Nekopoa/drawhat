// ---------- 改图循环：文生图重出 / 图生图 / 局部重绘 ----------
const METHOD_LABEL={reout:'重出',img2img:'图生图',inpaint:'局部重绘'};
// 统一创建改图子卡：parentId 指向原卡 → 成为分支节点；meta 标注改图方式与来源
function createVariantCard(c,method,round,prose){
  const p=P(),newId=uid();
  const clean=c.title.replace(/ · (重出|图生图|局部重绘).*$/,'');
  const child={id:newId,title:clean+' · '+METHOD_LABEL[method]+round,prose,batchId:c.batchId,
    promptText:prose,promptTarget:c.promptTarget||c.bornTarget||'generic',bornTarget:c.bornTarget||c.promptTarget,
    versions:[{text:prose,target:c.promptTarget||c.bornTarget||'generic',source:'改图第'+round+'轮 · '+METHOD_LABEL[method],at:Date.now(),note:'只改 X + 保留清单'}],
    slot:c.slot,meta:{...(c.meta||{}),revised:true,fromCard:c.id,editMethod:method},state:'used',locks:[...c.locks],
    parentId:c.id,imageIds:[],review:null,createdAt:Date.now()};
  p.cards.push(child);save();
  return child;
}
// 取原卡已认领的图（data URL），作为图生图/inpaint 的输入底图
function baseImageSrc(c){
  const im=P().images.find(x=>x.cardId===c.id&&/^data:image\//.test(x.src));
  return im?im.src:null;
}
// data URL → Blob（供 FormData 上传）
function dataUrlToBlob(dataUrl){
  const [head,b64]=dataUrl.split(',');
  const mime=(head.match(/:(.*?);/)||[])[1]||'image/png';
  const bin=atob(b64),arr=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
  return new Blob([arr],{type:mime});
}
// OpenAI 兼容 /images/edits：图生图(image+prompt)，局部重绘(image+mask+prompt)
async function apiEditImage(card,method,maskDataUrl){
  const src=baseImageSrc(P().cards.find(x=>x.id===card.parentId)||card);
  if(!src)throw new Error('原卡没有可用底图');
  const {res,cfg}=await routeImage('edits',mcfg=>{
    const fd=new FormData();
    fd.append('image',dataUrlToBlob(src),'source.png');
    fd.append('prompt',card.prose);
    fd.append('model',mcfg.model);
    fd.append('n','1');
    fd.append('size',S.imgSize);
    if(method==='inpaint'){
      if(!maskDataUrl)throw new Error('局部重绘需要先涂抹要改的区域');
      fd.append('mask',dataUrlToBlob(maskDataUrl),'mask.png');
    }
    return {method:'POST',headers:{'Authorization':'Bearer '+mcfg.key},body:fd};
  });
  const data=await res.json();
  const item=data.data&&data.data[0];if(!item)throw new Error('响应中没有图片');
  const out=item.b64_json?('data:image/png;base64,'+item.b64_json):(item.url||'');
  if(!out)throw new Error('响应中没有 b64_json 或 url');
  await commitGeneratedImage(out,card,'改图 · '+(card.title||''),`${METHOD_LABEL[method]}（${cfg.model}）`,'api');
}
// 演示改图：基于原图做可感知的变化（图生图换调色 + 叠文字；局部重绘在遮罩区涂半透明色块）
function demoEditImage(card,method,maskDataUrl){
  return new Promise((resolve)=>{
    const src=baseImageSrc(P().cards.find(x=>x.id===card.parentId)||card);
    const cv=document.createElement('canvas');cv.width=1024;cv.height=1024;
    const x=cv.getContext('2d');
    const draw=()=>{
      if(src&&method==='inpaint'&&maskDataUrl){x.drawImage(demoImg,0,0,1024,1024);x.drawImage(demoMask,0,0,1024,1024)}
      else if(src){x.drawImage(demoImg,0,0,1024,1024);x.fillStyle='rgba(120,90,240,.22)';x.fillRect(0,0,1024,1024)}
      else{x.fillStyle='#4a3f8f';x.fillRect(0,0,1024,1024)}
      x.fillStyle='rgba(0,0,0,.42)';x.fillRect(0,900,1024,124);
      x.fillStyle='#fff';x.font='bold 34px sans-serif';x.textAlign='left';
      x.fillText(METHOD_LABEL[method]+' · '+(card.title||'').slice(0,14),24,978);
      resolve(commitGeneratedImage(cv.toDataURL('image/png'),card,'演示改图 · '+(card.title||''),`演示${METHOD_LABEL[method]}（未调用生图 API）`,'demo'));
    };
    let pending=0;
    const demoImg=new Image();
    if(src){pending++;demoImg.onload=()=>{if(--pending===0)draw()};demoImg.onerror=()=>{if(--pending===0)draw()};demoImg.src=src}
    let demoMask=null;
    if(method==='inpaint'&&maskDataUrl){pending++;demoMask=new Image();demoMask.onload=()=>{if(--pending===0)draw()};demoMask.onerror=()=>{if(--pending===0)draw()};demoMask.src=maskDataUrl}
    if(pending===0)draw();
  });
}
// 统一入口：循环刹车 → 建子卡 → 按方式与模式出图 → 累积并排对比
async function editVariant(method){
  const c=P().cards.find(x=>x.id===ui.reviewOf);if(!c)return;
  if(!S.features.generate){toast('还没开启出图：去设置 → 我的偏好 → 开关里打开');return}
  const depth=chainDepth(c);
  if(depth>=S.maxRounds){toast(`循环刹车：已到 ${S.maxRounds} 轮上限（当前第 ${depth} 轮）`);return}
  if(!ui.revisedProse)await genRevisedProse(c);
  const prose=effectiveEditProse(c); // v3.0：每轮都带完整保留清单
  let maskDataUrl=null;
  if(method==='inpaint'){
    if(!ui.maskStrokes||!ui.maskStrokes.length){toast('请先在底图上涂抹要改的区域');return}
    maskDataUrl=makeMaskPng();
  }
  const child=createVariantCard(c,method,depth+1,prose);
  const btn=document.querySelector(`[data-edit="${method}"]`);
  if(btn){btn.disabled=true;btn.textContent='⏳ 生成中'}
  try{
    if(S.mode==='api'&&S.imgKey)await apiEditImage(child,method,maskDataUrl);
    else await demoEditImage(child,method,maskDataUrl);
    pushCompare(c,child,METHOD_LABEL[method]+(depth+1));
    save();renderAll();
    if(method!=='inpaint')ui.maskStrokes=[];
    toast(`已${METHOD_LABEL[method]} → 原图还在，可在并排对比里看`);
  }catch(e){
    toast(METHOD_LABEL[method]+'失败：'+e.message);
  }finally{
    if(btn){btn.disabled=false;btn.textContent=METHOD_LABEL[method]}
  }
}
// 把用户的笔刷轨迹画成黑白遮罩 PNG：白=要改的区域（inpaint 通用约定）
function makeMaskPng(){
  const cv=document.createElement('canvas');cv.width=1024;cv.height=1024;
  const x=cv.getContext('2d');
  x.fillStyle='#000';x.fillRect(0,0,1024,1024);
  x.fillStyle='#fff';x.strokeStyle='#fff';x.lineCap='round';x.lineJoin='round';
  (ui.maskStrokes||[]).forEach(s=>{
    x.lineWidth=s.w||80;
    if(s.pts&&s.pts.length>1){
      x.beginPath();x.moveTo(s.pts[0].x,s.pts[0].y);
      for(let i=1;i<s.pts.length;i++)x.lineTo(s.pts[i].x,s.pts[i].y);
      x.stroke();
    }else if(s.pts&&s.pts.length===1){
      x.beginPath();x.arc(s.pts[0].x,s.pts[0].y,(s.w||80)/2,0,7);x.fill();
    }
  });
  return cv.toDataURL('image/png');
}
