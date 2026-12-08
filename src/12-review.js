// ---------- Review ----------
// 复盘 API 配置：复用写提示词组，或用独立配置
function rvCfg(){
  const reuse=!!S.rvReuse;
  return {
    base:(reuse?S.apiBase:S.rvBase)||DEFAULT.apiBase,
    key:reuse?S.apiKey:S.rvKey,
    model:(reuse?S.apiModel:S.rvModel)||DEFAULT.apiModel
  };
}
function startReview(){
  const p=P();const target=ui.selected||p.focusId; // v3.3：默认对着主攻卡
  const c=p.cards.find(x=>x.id===target);
  if(!c){toast('先在概念卡上圈主攻或点「继续改这张」');return}
  const imgs=P().images.filter(x=>x.cardId===c.id);
  if(!imgs.length){toast('这张卡还没有配上的图片');return}
  // 换卡复盘：清空上一张的采纳/修订/对比，避免串味
  if(ui.reviewOf!==c.id){ui.adopted=[];ui.revisedProse=null;ui.compare=null}
  ui.reviewOf=c.id;
  const rc=rvCfg();
  // v3.8.1：先发手动复盘并置在途标记，后面的 enterWorkbench/renderWorkbench 不再重复补发
  ui.reviewData=null;ui.reviewError=null;
  if(S.mode==='api'&&rc.key)apiReview(c,rc,true);
  else ui.reviewData=demoReview(c);
  // v3.8：复盘 UI 在工作台复盘区；若不在工作台则进入
  if(ui.view!=='wb')enterWorkbench(c.id);else renderWorkbench();
}
// v3.11 P0-2：演示复盘数据保留，但必须自证"A2 · 演示数据 · 非模型产出"，渲染层据此打常驻标注。
function demoReview(c){
  return {
    good:[`「${DIMS[0]}」基本落到了画面里`,'整体氛围与概念方向一致'],
    bad:[`「${DIMS[4]}」与描述的略有出入`,'构图比概念里更居中了一些'],
    gem:['画面角落出现了一处概念里没写的细节，意外地更有故事感——建议锁定进下一轮','光线的质感比预设更冷，反而强化了疏离感'],
    _demo:true
  };
}
// v3.8.1：复盘在途去重——同一卡同一张图同一时刻只允许一个在途请求。
// 自动复盘遇到任何在途都跳过；手动可抢占在途的「自动」请求（手动优先），但连点两次手动不叠发。
let reviewInFlight=null,reviewSeq=0;
function reviewKeyOf(c){
  const im=(P().images||[]).find(x=>x.cardId===c.id);
  return c.id+'|'+(im?(im.id||String(im.src).slice(0,80)):'');
}
function isReviewInFlight(c){return !!reviewInFlight&&reviewInFlight.key===reviewKeyOf(c)}
async function apiReview(c,rc,manual){
  rc=rc||rvCfg();
  const key=reviewKeyOf(c);
  if(reviewInFlight&&reviewInFlight.key===key){
    if(manual&&!reviewInFlight.manual)reviewInFlight=null; // 手动优先：作废在途自动请求（旧 seq 随即失效）
    else return; // 同源在途不叠发（自动遇自动 / 手动连点）
  }
  const seq=++reviewSeq;
  reviewInFlight={key,seq,manual:!!manual};
  const im=P().images.find(x=>x.cardId===c.id);
  try{
    // v3.11 P0-1：真正多模态——user content 用结构化数组，图片走发送版压缩（与 sendVersionOf 同逻辑），
    // 概念文本用该卡原文 promptText（缺省回退画面句 layers.image），绝不把 base64 拼进文本。
    ensureLayers(c);
    const conceptText=String(c.promptText||c.layers.image||c.prose||'').trim()||'（这张卡没有概念文本）';
    const imgUrl=await sendVersionOf(im.src);
    const {data}=await routeReviewChat((model,base)=>({
      model,messages:[{role:'system',content:plainSystemBody(REVIEW_PROMPT + (detectDialect(model)==='gemini'?' 你擅长多模态，请仔细看图中的细节光影。':'') + '\n\n用户偏好（软提示，仅作参考）：' + (function(){const b=buildContextBlock();return b.replace(/用户记忆[\s\S]*$/,'')})(),model,base)},
        {role:'user',content:[
          {type:'text',text:'下面是概念卡原文，请对照随后这张图片，按三栏（对上的/跑偏的/意外好的）点评。\n概念卡原文：'+conceptText},
          {type:'image_url',image_url:{url:imgUrl}}
        ]}],...extraChatParams(model)
    }));
    const parsed=JSON.parse(data.choices[0].message.content.replace(/```json|```/g,''));
    if(reviewInFlight&&reviewInFlight.seq===seq){ui.reviewError=null;ui.reviewData=parsed;renderReview()}
  }catch(e){
    // v3.11 P0-2：失败就显示失败（常驻报错横幅+重试入口），绝不用 demoReview 顶替。
    if(reviewInFlight&&reviewInFlight.seq===seq){
      ui.reviewData=null; ui.reviewError={message:e.message||'复盘失败'};
      notify('复盘没成功，这次没有模型点评——下面的演示数据不会来顶替。','原因：'+(e.message||e)+'。可点复盘区的「重试」再试一次，或去设置检查复盘接口。');
      renderReview();
    }
  }finally{
    if(reviewInFlight&&reviewInFlight.seq===seq)reviewInFlight=null;
  }
}
// v3.11 P0-2：手动重试复盘入口（失败后由复盘区按钮触发）
function retryReview(){
  const c=P().cards.find(x=>x.id===ui.reviewOf);if(!c)return;
  ui.reviewError=null;ui.reviewData=null;renderReview();
  const rc=rvCfg();
  if(S.mode==='api'&&rc.key)apiReview(c,rc,true);
  else{ui.reviewData=demoReview(c);renderReview()}
}
function adoptReview(kind,i){
  const c=P().cards.find(x=>x.id===ui.reviewOf);if(!c)return;
  const txt=(ui.reviewData&&ui.reviewData[kind]&&ui.reviewData[kind][i])||'';
  // 记录采纳项（bad / gem 进修订，good 只标记已读）；同一条不重复
  if(kind!=='good'){
    const key=kind+':'+txt;
    if(!ui.adopted.some(a=>a.key===key))ui.adopted.push({kind,text:txt,key});
  }
  if(kind==='gem'){ // 锁定意外之好进下一轮
    toast('已锁定「意外之好」到修订版，并记入记忆草稿');
    const p=P(); p.memory+=`\n- 意外之好：${txt}`; save(); renderGovernance();
  }
  c.state='reviewed'; save();
  // 采纳后即时重算修订提示词（异步），完成后局部刷新
  genRevisedProse(c).finally(()=>renderReview());
  toast(kind==='good'?'已标记为对上的':'已采纳 → 修订提示词已更新，可重出一张');
}
// 依据采纳项生成修订版 prose：一次只改一处。API 用写提示词组整段重写；demo 拼软指令
async function genRevisedProse(c){
  const notes=ui.adopted.map(a=>a.text);
  if(!notes.length){ui.revisedProse=null;return null}
  // v3.10：复盘时用户采纳/填写的意见进流水（只记录、不回灌生成）
  logInput('复盘意见',notes.join('；')+(c.title?'（'+c.title+'）':''));
  if(S.mode==='api'&&S.apiKey){
    try{
      const user=`下面是一张概念卡，以及复盘时用户采纳的点评。请据此重写概念卡为修订版：一次只改一处（选最关键的一条点评），其余句子保持原样，仍是三四句连贯 prose，不要解释、不要加标题。\n原概念卡：${c.prose}\n采纳的点评：\n${notes.map((n,i)=>`${i+1}. ${n}`).join('\n')}`;
      const {data}=await routeChat(model=>({
        model,messages:[{role:'system',content:chatSystemBody(model)},{role:'user',content:user}],...extraChatParams(model)
      }));
      ui.revisedProse=(data.choices[0].message.content||'').trim();
    }catch(e){ui.revisedProse=demoRevised(c,notes);toast('修订生成失败，已用本地草稿：'+e.message)}
  }else{
    ui.revisedProse=demoRevised(c,notes);
  }
  return ui.revisedProse;
}
function demoRevised(c,notes){
  // demo：取最关键一条点评，作为"这一处"的微调后缀，其余原样
  const pick1=notes.find(n=>/光|色|构图|机位|氛围|瞬间/.test(n))||notes[0];
  return c.prose+'（这一处调整：'+pick1.slice(0,24)+'）';
}
function revisedPrompt(){
  const c=P().cards.find(x=>x.id===ui.reviewOf);if(!c)return;
  const text=effectiveEditProse(c); // v3.0：复制的修订提示词也带保留清单
  navigator.clipboard?.writeText(text).catch(()=>{});
  toast('修订提示词已复制');
}
// 循环刹车：沿 parentId 往上数这是第几轮重出（原卡算第 0 轮）
function chainDepth(c){
  const all=P().cards, byId={};all.forEach(x=>byId[x.id]=x);
  let d=0,cur=c,guard=0;
  while(cur&&cur.parentId&&byId[cur.parentId]&&guard++<100){d++;cur=byId[cur.parentId]}
  return d;
}
// 重出一张并排比：用修订提示词生成子卡 + 子图，回到分支树成为新节点
async function reoutCard(){
  const c=P().cards.find(x=>x.id===ui.reviewOf);if(!c)return;
  if(!S.features.generate){toast('还没开启出图：去设置 → 我的偏好 → 开关里打开');return}
  const depth=chainDepth(c);
  if(depth>=S.maxRounds){toast(`这轮先停：已到 ${S.maxRounds} 次上限（当前第 ${depth} 次）。想继续去设置 → 我的偏好 → 开关里调高`);return}
  // 确保有修订提示词
  if(!ui.revisedProse)await genRevisedProse(c);
  const prose=effectiveEditProse(c); // v3.0：每轮都带完整保留清单
  const btn=document.getElementById('revReout');
  if(btn){btn.disabled=true;btn.textContent='⏳ 重出中'}
  try{
    const child=createVariantCard(c,'reout',depth+1,prose);
    // 出图：复用生图链路，把新图认领到子卡
    if(S.mode==='api'&&S.imgKey){
      await apiGenImage(child);
    }else{
      demoGenImage(child);
    }
    // 并排对比累积（原图为基准，可再加图生图/局部重绘变体）
    pushCompare(c,child,'重出'+(depth+1));
    save();renderAll();
    toast(`已重出第 ${depth+1} 张 → 原图还在，可并排比`);
  }catch(e){
    toast('重出失败：'+e.message);
  }finally{
    if(btn){btn.disabled=false;btn.textContent='重出一张并排比'}
  }
}
