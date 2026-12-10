// ---------- Generate ----------
async function generate(){
  const seed=document.getElementById('seed').value.trim();
  // v3.17 W1：提交那一刻的输入快照定格——之后改输入框不回写。含原文/模式/用途/roll 词组/当批维度标签。
  const rollWords=(ui.seedFromRoll&&ui.roll&&Array.isArray(ui.roll.pieces))?ui.roll.pieces.map(p=>p&&p.w).filter(Boolean):[];
  const snapForBatch={seed,mode:S.entryMode,purpose:'',roll:rollWords,tags:[],at:Date.now()};
  ui.genSnap=snapForBatch; // W3：本批点名压过用（生成期间有效）
  // v3.10：每批用户输入原文进流水（只记录、不注入；相对调/复盘意见另记）
  // v3.12：来自 Roll 骰子的种子标注来源，便于流水里区分（词组即用户输入原文）
  if(seed)logInput('输入原文',seed,ui.seedFromRoll?{from:'roll'}:null);
  ui.seedFromRoll=false;
  // v3.14.1 第7条：流水写入后候选区若可见则即时重算（新词当场浮上来，不等刷新）
  if(typeof refreshCandidateIfVisible==='function')refreshCandidateIfVisible();
  const anchor=anchorText();
  const anchors=hasAnchors()?anchorSnap():null; // v3.0：文字锚点之外的参考图锚点
  const btn=document.getElementById('genBtn');
  btn.disabled=true; btn.textContent='发散中…';
  ui.prefHitThisGen=[];
  // v3.9：每批抽一次灵感配料与落点（纯随机，含惊喜位；配料是用户亲手存的元素，属显式意愿）
  ui.collisionPick=pickCollision();
  ui.collisionLanding=ui.collisionPick?(1+Math.floor(Math.random()*slotPlan().length)):null;
  ui.ctxTiredDropped=false;
  // v3.15：每批开写前抽一次轻偏向与惊喜位分歧源（偏向可关；定向任务不走分歧源）
  ui.currentBias=pickBatchBias();
  ui.surpriseDiv=pickSurpriseDivergence();
  // v3.0：单维受控随机 —— 每批开跑前纯随机挑一个维度（不读偏好/记忆/维度面板）
  ui.singleDim=(S.surpriseMode==='single')?pickSingleDim():null;
  try{
    let cards;
    if(S.mode==='api'&&S.apiKey){
      cards=await apiGenerate(seed,anchor,anchors,ui.singleDim);
    }else{
      cards=demoGenerate(seed,anchor,anchors);
    }
    const batchId=uid(), p=P();
    const plan=slotPlan();
    const normSlots=cards.map((c,i)=>c.slot||plan[i]||'comfort');
    const dimLabels=Object.entries(ui.batchDims).map(([g,l])=>`${g}:${l}`);
    cards.forEach((c,i)=>{
      // 快照：demo 走 composeCard 已带 preset/dims；API 模式在此兜底，保证两种模式机制可见且一致
      let meta=c.meta?{...c.meta}:null;
      if(!meta)meta={};
      // v3.10：出生比例写入 meta，供 tag 派生（来源=比例）
      if(ui.copyAr&&!meta.ar)meta.ar=ui.copyAr;
      if(S.preset&&PRESETS[S.preset])meta.preset=PRESETS[S.preset].name;
      // 维度快照：惊喜位免疫，不标记 dims；其余卡记录本批维度
      if(dimLabels.length&&normSlots[i]!=='surprise')meta.dims=dimLabels;
      // v3.9：灵感配料来源只标随机落点的那张卡（含惊喜位），其余卡不冒充用了配料
      if(ui.collisionPick&&ui.collisionLanding===i+1)meta.inspiration=ui.collisionPick.map(x=>x.text);
      // v3.0：单维受控随机——把本批挑中的维度标到惊喜卡上（免疫偏好/记忆/维度设置不变）
      if(ui.singleDim&&normSlots[i]==='surprise')meta.singleDim=ui.singleDim.group;
      // v3.15：本批偏向可见、惊喜位分歧源小字标注、出生档位快照（供密度校验用出生档）
      if(ui.currentBias)meta.batchBias=ui.currentBias;
      if(ui.surpriseDiv&&normSlots[i]==='surprise')meta.surpriseSource={kind:ui.surpriseDiv.kind,detail:ui.surpriseDiv.detail};
      meta.cxLevel=currentComplexity();
      // v3.0：参考图锚点快照写入卡 meta（锚点不是偏好/记忆/维度，惊喜位也带，免疫规则不冲突）
      if(anchors)meta.anchors=anchors;
      // 三层文字规格：优先用生成器给的 layers/machine；API 解析只给 prose 时现场补齐
      const layers=c.layers||layersFromProse(c.prose,c.title);
      const machine=c.machine||machineFromProse(c.prose,c.title);
      // v3.7：原文优先——存 promptText 与出生目标 promptTarget；无原文则本地兜底（演示/兜底卡也必须有原文）
      const promptText=c.promptText||localOriginal(c.prose,layers);
      const promptTarget=c.promptTarget||currentTarget();
      p.cards.push({
        id:uid(),title:c.title,prose:c.prose,batchId,layers,machine,promptText,promptTarget,
        // v3.8：原文版本史（出生即一条）；老卡无此字段，导图只显示当前节点
        versions:[{text:promptText,target:promptTarget,source:'原始出卡',at:Date.now(),note:'本批生成'}],bornTarget:promptTarget,
        slot:normSlots[i],
        meta:Object.keys(meta).length?meta:null,
        tags:deriveTags({machine,layers,promptText,promptTarget,slot:normSlots[i],meta}), // v3.10：生成即派生 tag（纯本地）
        state:'concept',locks:[],parentId:null,imageIds:[],review:null,createdAt:Date.now()
      });
    });
    p.batches++;
    // v3.1：记录本批真实 token 用量（按模型分别记，没给 usage 就空），与实际使用模型一起留痕
    const batchUsage={};
    if(ui.batchUsage){Object.keys(ui.batchUsage).forEach(k=>{const u=ui.batchUsage[k];if(u.seg==='lang'&&u.total>0)batchUsage[k]={seg:u.seg,model:u.model,prompt:u.prompt,completion:u.completion,total:u.total}})}
    ui.batchUsage={};
    const models={};
    if(ui.lastModelUse){['lang','img'].forEach(s=>{if(ui.lastModelUse[s])models[s]={role:ui.lastModelUse[s].role,model:ui.lastModelUse[s].model}})}
    const switched=!!(ui.lastModelUse&&((ui.lastModelUse.lang&&ui.lastModelUse.lang.role==='backup')||(ui.lastModelUse.img&&ui.lastModelUse.img.role==='backup')));
    (p.batchLog||(p.batchLog=[])).push({batchId,at:Date.now(),count:cards.length,usage:batchUsage,models,switched,retried:!!ui.batchRetried});
    // v3.17 W1：把提交快照与批次绑定保存（快照只存本地，梳理时才随既有通道发送），并淘汰超窗配对。
    saveInputSnapshot(batchId,ui.genSnap,dimLabels,p);
    // v3.15：生成后本地统计（零请求）与出口相似标记（只标记，不删卡不重抽），须在 batchLog 落定后跑
    const inserted=p.cards.filter(c=>c.batchId===batchId);
    const simCount=markSimilarities(inserted,batchId);
    recomputeAvoidStats();
    unlockPresets(); // v3.0：第一批初稿之后才呈现套餐（示例固着实验结论）
    // 偏好命中追踪：demo 用卡片 meta.prefId，API 用 buildPrefBlock 记录的 id
    const hitMetas=cards.map(c=>c.meta||null);
    ui.prefHitThisGen.forEach(id=>hitMetas.push({prefId:id}));
    markPrefsHit(hitMetas);
    const dimsWereUsed=dimLabels.length>0;
    const hadFallback=cards.some(c=>c.meta&&c.meta.fallback);
    // v3.17 Y7：新批生成后，之前的批自动折叠成批头（清掉旧的手工展开记忆，新批默认展开）
    if(typeof batchFoldReset==='function')batchFoldReset();
    ui.cardPage=0; // 新批落在最新一页
    metricGen(normSlots); save(); renderAll();
    // 提议制：检测到重复主题时提议钉成偏好
    maybePropose(seed);
    // 维度改为手动清空：生成后保留选择，方便连续几批复用同一组维度；不写偏好层
    const fbCount=cards.filter(c=>c.meta&&c.meta.fallback).length;
    const retriedNote=ui.batchRetried?'（模型格式对不上，已重试一次）':'';
    // v3.9：碰撞配料可见、腻了段超预算出声（不静默丢弃）
    const collNote=ui.collisionPick?`（已撞入灵感配料：${ui.collisionPick.map(x=>x.text).join('、')}）`:'';
    const tiredNote=ui.ctxTiredDropped?' ⚠腻了清单超出上下文预算，明细未发送（去记忆区调大预算或删几条）':'';
    const simNote=simCount?'（'+simCount+' 张和最近的卡有点像，已标记，你想重抽再点）':'';
    ui.batchRetried=false;
    if(fbCount===cards.length)toast('⚠ 这一批没能从模型拿到卡'+retriedNote+'，显示的是本地兜底（已标注），不代表模型真实水平'+tiredNote+simNote);
    else if(fbCount>0)toast('⚠ 部分卡是本地兜底（已标注）'+retriedNote+'，不代表模型真实水平'+tiredNote+simNote);
    else toast((dimsWereUsed?`已生成一批 ${cards.length} 张（维度持续生效，点「清空维度」才失效）`:`已生成一批 ${cards.length} 张概念卡`)+retriedNote+collNote+tiredNote+simNote);
  }catch(err){
    notify('这一批没能生成。先看下设置里的接口地址、密钥和模型名填对没有；也可以切回演示模式先玩一遍。',err&&err.message?err.message:String(err));
  }finally{
    btn.disabled=false; btn.textContent='给我一批 ✦';
  }
}
// ---------- 生图段（出图 API：OpenAI 兼容 /images/generations）----------
// 把任意来源的图片（data URL / base64 / 远程 url）压缩后入库，并认领到概念卡、推进到「已出图」
function commitGeneratedImage(rawSrc,card,label,note,origin){
  return new Promise((resolve)=>{
    const finish=(src)=>{
      const p=P();
      const im=new Image();
      im.onload=async()=>{
        const max=900,sc=Math.min(1,max/Math.max(im.width,im.height));
        const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.width*sc));cv.height=Math.max(1,Math.round(im.height*sc));
        cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
        const jpeg=cv.toDataURL('image/jpeg',.8);
        // v3.1：先把图片内容写进 IDB 拿到稳定 id，再落小状态（src 仅留内存供渲染）
        let id=uid();
        if(imgStoreReady){try{const r=await storeImage(jpeg);id=r.id||id}catch(e){toast(e&&e.publicMsg?e.publicMsg:('图片未入库：'+(e&&e.message||e)));resolve(null);return}}
        const rec={id,src:jpeg,name:label||('生图 · '+(card.title||'')),cardId:null,createdAt:Date.now(),origin:origin||'api',reflowNote:note||'生图 API 直出'};
        p.images.push(rec);
        // 认领到该卡：解除该卡原有图片，推进状态
        p.images.forEach(x=>{if(x.cardId===card.id&&x.id!==rec.id)x.cardId=null});
        rec.cardId=card.id;
        if(card.state==='used'||card.state==='concept')card.state='imaged';
        save();renderAll();resolve(rec);
      };
      im.onerror=()=>{toast('图片解码失败');resolve(null)};
      im.src=src;
    };
    if(/^data:image\//.test(rawSrc))return finish(rawSrc);
    if(/^https?:\/\//.test(rawSrc)){
      // 远程 url：用 fetch 转 blob 再读为 data URL（同源或允许 CORS 的端点）
      fetch(rawSrc).then(r=>r.blob()).then(blob=>{
        const fr=new FileReader();fr.onload=()=>finish(fr.result);fr.onerror=()=>{toast('图片下载失败（可能是跨域限制）');resolve(null)};fr.readAsDataURL(blob);
      }).catch(()=>{toast('图片下载失败（可能是跨域限制）');resolve(null)});
      return;
    }
    // 裸 base64
    finish('data:image/png;base64,'+rawSrc.replace(/\s/g,''));
  });
}
async function genImage(id){
  const p=P();if(!id&&p.focusId)id=p.focusId; // v3.3：无显式卡时默认主攻卡（副攻卡按钮自带 id，指向自己）
  const c=p.cards.find(x=>x.id===id);if(!c)return;
  if(!S.features.generate){toast('还没开启出图：去设置 → 我的偏好 → 开关里打开');return}
  if(S.mode==='api'&&S.imgKey)await apiGenImage(c);
  else demoGenImage(c);
}
function demoGenImage(c){
  // 演示占位图：canvas 画一张带概念标题的图，走同一条入库/认领链路，零 API 成本
  const cv=document.createElement('canvas');cv.width=1024;cv.height=1024;
  const x=cv.getContext('2d');
  const g=x.createLinearGradient(0,0,1024,1024);g.addColorStop(0,'#6d5efc');g.addColorStop(1,'#b86bff');
  x.fillStyle=g;x.fillRect(0,0,1024,1024);
  x.fillStyle='rgba(255,255,255,.10)';for(let i=0;i<8;i++){x.beginPath();x.arc(120+i*110,200+(i%3)*260,60+(i%4)*30,0,7);x.fill()}
  x.fillStyle='#fff';x.font='bold 54px sans-serif';x.textAlign='center';
  const t=(c.title||'概念').slice(0,10);x.fillText(t,512,470);
  x.font='28px sans-serif';x.fillStyle='rgba(255,255,255,.85)';x.fillText('演示占位图 · 接生图 API 可出真图',512,540);
  toast('演示图已生成并配到这张卡 → 已出图');
  return commitGeneratedImage(cv.toDataURL('image/png'),c,'演示图 · '+t,'演示占位图（未调用生图 API）','demo');
}
// v3.0：取卡片锚点快照里的一张参考图（优先角色锚，其次风格锚），用于图生图式参考生成
function cardAnchorImage(c){
  const a=c.meta&&c.meta.anchors;if(!a)return null;
  const pickOne=arr=>arr&&arr.length&&arr[0].src?arr[0]:null;
  return pickOne(a.role)||pickOne(a.style)||null;
}
async function apiGenImage(c){
  const btn=document.querySelector(`.concept-card [data-act="gen"][data-id="${c.id}"]`);
  if(btn){btn.disabled=true;btn.textContent='⏳ 出图中'}
  try{
    const ref=cardAnchorImage(c);
    let src,note,usedModel;
    // v3.1：机器面方言按实际调用的生图模型推断（切备后用备用模型）
    const promptFor=model=>apiPrompt(c,model);
    if(ref){
      // 有参考图锚点：走 /images/edits，把锚点图作为 image 一并送出（按接口能力做参考图生成）
      const {res,cfg}=await routeImage('edits',mcfg=>{
        const fd=new FormData();
        fd.append('image',dataUrlToBlob(ref.src),'anchor.png');
        fd.append('prompt',promptFor(mcfg.model)+'。参考附图以保持风格/角色一致。');
        fd.append('model',mcfg.model);fd.append('n','1');fd.append('size',S.imgSize);
        return {method:'POST',headers:{'Authorization':'Bearer '+mcfg.key},body:fd};
      });
      usedModel=cfg.model;
      const data=await res.json();const item=data.data&&data.data[0];if(!item)throw new Error('响应中没有图片');
      src=item.b64_json?('data:image/png;base64,'+item.b64_json):(item.url||'');
      note=`生图 API（${usedModel}）· 带参考图（${ref.name}）`;
    }else{
      const {res,cfg}=await routeImage('generations',mcfg=>({
        method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+mcfg.key},
        body:JSON.stringify({model:mcfg.model,prompt:promptFor(mcfg.model),n:1,size:S.imgSize,response_format:'b64_json'})
      }));
      usedModel=cfg.model;
      const data=await res.json();const item=data.data&&data.data[0];if(!item)throw new Error('响应中没有图片');
      src=item.b64_json?('data:image/png;base64,'+item.b64_json):(item.url||'');
      note=`生图 API（${usedModel}）直出`;
    }
    if(!src)throw new Error('响应中没有 b64_json 或 url');
    await commitGeneratedImage(src,c,'生图 · '+(c.title||''),note);
    toast('出图成功 → 已配到概念卡'+(ref?'（已带参考图）':''));
  }catch(e){
    toast('生图失败：'+e.message);
  }finally{
    if(btn){btn.disabled=false;btn.textContent='🎨 生图'}
  }
}
function demoGenerate(seed,anchor,anchors){
  const directed=S.entryMode==='directed';
  // v3.0：演示模式不读图片内容，但显式标注锚点已带入，让机制可见（诚实：未真正解析图像）
  const anchorHint=(anchors&&(anchors.style.length+anchors.role.length)>0)?`（参考图：${anchors.style.length?'风格'+anchors.style.length+'张 ':''}${anchors.role.length?'角色'+anchors.role.length+'张':''}——演示模式只是占位，接上 API 后才会真正读图）`:'';
  const T=directed?{
    comfort:['守住主体','原样保留','稳住构图','那一刻','不动如山'],
    explore:['只换光色','微调时间','换个瞬间','挪一寸','换一档'],
    surprise:['小幅意外','微调有惊喜','差一点','第七版','几乎一样']
  }:{
    comfort:['静物与光','那一刻','寻常的日子','停靠','落在实处'],
    explore:['换个角度看','如果时间停一拍','另一种可能','偏移','挪一寸'],
    surprise:['不合逻辑的美','意外','越界','野生','走了神']
  };
  // v3.1：按批大小出卡（惊喜位恒 1）；标题各自从候选里取未用过的，避免同批钩子行撞开头。
  const slots=slotPlan();
  const usedTitles=new Set(),usedOpenings=new Set(),usedTpls=new Set();
  return slots.map(slot=>{
    // 标题：优先取本槽位没用过的；池子不够时按槽位补可见细节，绝不直接复制上一张
    let pool=T[slot].filter(t=>!usedTitles.has(t));
    if(!pool.length)pool=T[slot];
    const title=pick(pool);usedTitles.add(title);
    let composed=composeCard(slot,seed,anchor,S.entryMode);
    // v3.1 钩子去重：同一批内不让开头片段/模板片段重复；素材不够时用槽位-specific 细节做可见变化
    const openKey=(composed.prose.split(/[。！？]/)[0]||'').slice(0,10);
    if(usedOpenings.has(openKey)||usedTpls.has(title)){
      const detail=SOLOT_DETAIL[slot]&&pick(SOLOT_DETAIL[slot]);
      composed.prose=(detail?detail+'，':'')+composed.prose;
      composed.meta={...(composed.meta||{}),hookVaried:true};
    }
    usedOpenings.add(openKey);usedTpls.add(title);
    // 演示模式不读图片，显式标注锚点已带入（诚实，不伪造"已读图"）
    if(anchorHint){composed.prose+=anchorHint;composed.meta={...(composed.meta||{}),anchorRef:'占位·未读图'}}
    const layers=layersFromProse(composed.prose,title);
    // 钩子行兜底去重：若与前面某张完全相同，追加槽位细节保证不整批雷同
    if(usedTitles.has('hook:'+layers.hook)){
      layers.hook=layers.hook+(SOLOT_DETAIL[slot]?pick(SOLOT_DETAIL[slot]):''); // v3.4.1：整句保留，不截断
    }
    usedTitles.add('hook:'+layers.hook);
    // v3.7：演示模式也按当前目标出一段带注脚口径的本地原文（模板散文，诚实标注由 meta.demoOriginal 体现）
    const machine=machineFromProse(composed.prose,title);
    const pt=demoOriginal(machine,currentTarget());
    return {slot,title,...composed,layers,machine,promptText:pt,promptTarget:currentTarget(),meta:{...(composed.meta||{}),demoOriginal:true}};
  });
}
// v3.7：演示模式原文——按槽位拼一段连贯散文，按目标口径微调（MJ 短语参数式 / 标签系 / 散文系）
function demoOriginal(m,target){
  const card=resolveDialectCard(target),d=card&&card.dialect;
  const fam=d?d.family:'prose';
  const parts=[m.subject||'主体',m.action||'',m.space||'',m.light||'',m.style||'',m.color||''].filter(Boolean);
  if(fam==='flags'){
    return parts.join(', ')+(m.constraint?' --no '+m.constraint:'')+(currentAr()?' --ar '+currentAr():'');
  }
  if(fam==='tags'){
    return parts.join(', ')+', sharp focus, detailed'+(m.constraint?', no '+m.constraint:'');
  }
  const prose=parts.length>1?parts.slice(0,-1).join('，')+'，'+parts[parts.length-1]:(parts[0]||'一个主体');
  return prose+'。整体画面清晰、细节可见'+(m.constraint?'，且'+m.constraint.replace(/^不要|^无/,'避免'):'')+'。';
}
// v3.1：钩子去重用的槽位-specific 可见细节（不是抽象词，能落进画面）
const SOLOT_DETAIL=regMaterial('SOLOT_DETAIL',{comfort:['窗台积着薄灰','桌角一只旧杯','光线停在半空'],explore:['视角悄悄偏了一寸','影子比人先到','一滴水悬着没落'],surprise:['多出一道不该有的门','颜色背叛了它','静物忽然转过身']});
// v3.0：多模态模型检测（用于判断能否把参考图直接发给文本模型）
function isMultimodal(model){const m=(model||'').toLowerCase();return /gpt-4o|gpt-4\.1|gpt-4v|vision|gemini|claude|qwen.*vl|qwen-vl|glm-4v/i.test(m)}
// v3.6：参考图发送版——长边压到 ≤1568（JPEG 质量 0.85），原图存储/显示不变；即时生成不落库。
// 非 dataURL（如 http 链接）或已小于上限 → 原样返回；开关关闭 → 原样返回。
const SEND_MAX_EDGE=1568, SEND_QUALITY=0.85;
function sendVersionOf(src){
  return new Promise(resolve=>{
    if(!S.sendCompress || typeof src!=='string' || !/^data:image\//.test(src)){resolve(src);return}
    const img=new Image();
    img.onload=()=>{
      try{
        const long=Math.max(img.width||0,img.height||0);
        if(!long||long<=SEND_MAX_EDGE){resolve(src);return} // 已够小，原样发
        const scale=SEND_MAX_EDGE/long;
        const cv=document.createElement('canvas');
        cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
        cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
        resolve(cv.toDataURL('image/jpeg',SEND_QUALITY));
      }catch(e){resolve(src)} // 压缩失败不阻断发送，原样发
    };
    img.onerror=()=>resolve(src);
    img.src=src;
  });
}
// 参考图锚点的文字描述（降级用：模型不支持图，或演示模式）
function anchorDesc(){
  const a=ensureAnchors(P());
  const parts=[];
  if(a.style.length)parts.push(`风格锚 ${a.style.length} 张：整体画风/色调/质感以参考图为准`);
  if(a.role.length)parts.push(`角色锚 ${a.role.length} 张：角色长相/造型须与参考图一致`);
  return parts.join('；');
}
function hasAnchors(){const a=ensureAnchors(P());return a.style.length+a.role.length>0}
// 参考图锚点快照：写入每张卡的 meta，供复盘/作品包/生图使用
function anchorSnap(){
  const a=ensureAnchors(P());
  return {style:a.style.map(x=>({id:x.id,name:x.name,src:x.src})),role:a.role.map(x=>({id:x.id,name:x.name,src:x.src}))};
}