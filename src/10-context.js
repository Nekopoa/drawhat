// ===== v3.3 上下文预算与装箱 =====
// 预算：偏好全带 → 失败记录最近 10 条（在用的） → 自由记忆（放不下用压缩版，再放不下截断并留超限标记）
// 返回 {text, overflow, injectedIds}。overflow=true 时治理区给人话提示。
function countLen(x){return String(x||'').length}
function buildContextBlock(){
  ui.ctxInfo={over:false,parts:{pref:0,fail:0,mem:0,tired:0},budget:S.ctxBudget||800};
  if(S.whitespace)return '本次忽略全部上下文，按全域生成。';
  const p=P(),budget=Number(S.ctxBudget)||800,info=ui.ctxInfo;
  const lines=[];let used=0;
  // ① 偏好全带（一行式）
  const onPrefs=p.prefs.filter(x=>x.on);
  if(onPrefs.length){
    onPrefs.forEach(x=>{if(!ui.prefHitThisGen.includes(x.id))ui.prefHitThisGen.push(x.id)}); // 命中追踪
    const one='用户偏好：'+onPrefs.map(x=>`${x.name}(强度${x.strength}%)`).join('、')+'。滑条是概率倾向不是过滤器。';
    lines.push(one);used+=countLen(one);
  }
  // ①·五 v3.9 腻了清单：低优先级软避让，排在偏好之后、失败记录之前，计入预算；超限出声不静默丢弃
  const tired=tiredAvoidLine();
  if(tired){
    const room=budget-used;
    if(countLen(tired)<=room){lines.push(tired);used+=countLen(tired);info.parts.tired=countLen(tired)}
    else{info.over=true;ui.ctxOverflow=true;ui.ctxTiredDropped=true;
      lines.push('腻了避让：清单超出上下文预算，明细未发送（本机已出声提示，请调大预算或删几条）。')}
  }
  // ② 失败记录：最近 10 条在用（非归档、非待复核）
  const active=(p.memFails||[]).filter(x=>!x.review&&!x.archived).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,10);
  if(active.length){
    const f='历史经验：'+active.map(x=>x.text).join('；')+'。';
    const room=budget-used;
    if(countLen(f)<=room){lines.push(f);used+=countLen(f);info.parts.fail=countLen(f)}
  }
  // ③ 自由记忆：原文 → 压缩版 → 截断并留标记
  let mem=(p.memory||'').trim();
  if(mem){
    const room=budget-used;
    if(countLen(mem)<=room){lines.push('用户记忆（观察，非法律，可无视）：\n'+mem);used+=countLen(mem);info.parts.mem=countLen(mem)}
    else{
      const compact=(p.memCompressed||'').trim();
      if(compact&&countLen(compact)<=room){lines.push('用户记忆（要点）：\n'+compact);used+=countLen(compact);info.parts.mem=countLen(compact);info.usedCompact=true}
      else{
        const cut=mem.slice(0,Math.max(0,room));
        lines.push('用户记忆（要点，已按预算截断）：\n'+cut);info.parts.mem=countLen(cut);info.over=true;
        ui.ctxOverflow=true;
      }
    }
  }
  // 超限标记（给压缩流程/界面处理，不静默失效）
  if(info.over||archivedCount(p)>0||mem.length>budget){info.over=true}
  return lines.join('\n')||'无偏好与记忆。';
}
function archivedCount(p){return (p.memFails||[]).filter(x=>x.archived).length}
// 失败记录封顶：每模型最多 10 条「在用」，最旧的转归档（不删、不发送、治理区可见可恢复）
function archiveOverflowFails(){
  const p=P(),changed=archiveOverflowIn(p);if(changed){save();renderGovernance();toast('有旧的失败记录已转为留档（不再发给模型，可在记忆区恢复）')}
  return changed;
}
function archiveOverflowIn(p){
  const by={};(p.memFails||[]).forEach(x=>{if(x.archived)return;const k=x.model||'未指定模型';(by[k]=by[k]||[]).push(x)});
  let changed=false;
  Object.values(by).forEach(arr=>{
    if(arr.length<=10)return;
    arr.sort((a,b)=>(a.createdAt||0)-(b.createdAt||0)); // 旧在前
    arr.slice(0,arr.length-10).forEach(x=>{x.archived=true;changed=true});
  });
  return changed;
}
// 恢复归档为在用
function memFailRestore(id){const x=P().memFails.find(y=>y.id===id);if(!x)return;x.archived=false;archiveOverflowIn(P());save();renderGovernance();toast('已恢复为在用（若该模型超过 10 条，最旧的会再转留档）')}
// 原文留档：查看/恢复
function viewArchive(id){const a=P().memArchive.find(x=>x.id===id);if(!a)return;
  alert('留档原文（'+new Date(a.at).toLocaleString('zh-CN')+'）：\n\n'+a.text)}
function restoreArchive(id){const p=P(),a=p.memArchive.find(x=>x.id===id);if(!a)return;
  if(!confirm('把这段留档原文恢复到「记忆」末尾？当前记忆会保留，原文追加在后。'))return;
  p.memory=(p.memory?p.memory+'\n':'')+a.text;save();renderGovernance();toast('已恢复留档原文到记忆')}

// ===== v3.3 自动压缩（提案制）=====
let compressProposal=null; // {id,oldText,newText,kind:'memory'|'fails',demo:bool}
function compressionNeeded(){
  const p=P(),budget=Number(S.ctxBudget)||800;
  return (p.memory||'').length>budget*0.6 || archivedCount(p)>0 || (p.memFails||[]).filter(x=>!x.review&&!x.archived).length>10;
}
// 演示模式本地拼接占位压缩，诚实标注「非模型产出」
function demoCompress(text){
  const sentences=text.split(/[\n。；;]/).map(x=>x.trim()).filter(Boolean);
  const picked=sentences.filter((x,i)=>i%2===0).slice(0,8).map(x=>x.length>26?x.slice(0,26):x);
  return (picked.join('；')||'（原文过短，无可压缩要点）')+'\n〔本地要点拼接 · 非模型产出，仅演示占位〕';
}
async function startCompress(){
  const p=P();
  if(archivedCount(p)>0){
    // 归档的失败记录 → 压成要点，先展示提案
    const olds=(p.memFails||[]).filter(x=>x.archived);
    const oldText=olds.map(x=>x.text).join('；');
    const demo=S.mode!=='api'||!S.apiKey;
    let compressed;
    if(demo)compressed=demoCompress(oldText);
    else{try{
      const {data}=await routeChat((model,base)=>({model,messages:[
        {role:'system',content:plainSystemBody('把下面多条「模型失败经验」压成不超过 5 条要点，保留每个具体症状，去掉重复。只输出要点，每条一行，用「- 」开头。',model,base)},
        {role:'user',content:oldText}],temperature:0.2,...extraChatParams(model)}));
      compressed=data.choices[0].message.content.trim();
    }catch(e){compressed=demoCompress(oldText)+'\n〔模型压缩失败，已用本地兜底〕'}}
    compressProposal={kind:'fails',oldText,newText:compressed,demo,ids:olds.map(x=>x.id)};
  }else{
    const oldText=(p.memory||'').trim();
    const demo=S.mode!=='api'||!S.apiKey;
    let compressed;
    if(demo)compressed=demoCompress(oldText);
    else{try{
      const {data}=await routeChat((model,base)=>({model,messages:[
        {role:'system',content:plainSystemBody('把下面的「记忆笔记」压缩成要点，保留所有具体观察/配方/一致性要点，去掉重复和空话，不超过原文一半字数。只输出要点，每条一行，用「- 」开头。',model,base)},
        {role:'user',content:oldText}],temperature:0.2,...extraChatParams(model)}));
      compressed=data.choices[0].message.content.trim();
    }catch(e){compressed=demoCompress(oldText)+'\n〔模型压缩失败，已用本地兜底〕'}}
    compressProposal={kind:'memory',oldText,newText:compressed,demo};
  }
  renderCompressProposal();
}
function renderCompressProposal(){
  const el=document.getElementById('compressProposal');if(!el)return;
  if(!compressProposal){el.innerHTML='';return}
  const cp=compressProposal;
  el.innerHTML=`<div class="compress-proposal">
    <div class="cp-label">${cp.demo?'本地占位压缩（演示模式 · 非模型产出）':'模型压缩提案'} · 待你确认</div>
    <div class="note" style="font-size:11px">原文（留档后可恢复）：</div><pre>${esc(cp.oldText.slice(0,400)||'（空）')}</pre>
    <div class="note" style="font-size:11px">压缩后要点：</div><pre>${esc(cp.newText)}</pre>
    <div class="cp-actions"><button class="mini" id="cpConfirm">✓ 确认替换</button><button class="mini" id="cpCancel">取消</button></div>
  </div>`;
  document.getElementById('cpConfirm').onclick=()=>confirmCompress();
  document.getElementById('cpCancel').onclick=()=>{compressProposal=null;renderCompressProposal()};
}
function confirmCompress(){
  if(!compressProposal)return;const p=P(),cp=compressProposal;
  p.memArchive.push({id:uid(),kind:cp.kind,text:cp.oldText,at:Date.now(),demo:cp.demo});
  if(cp.kind==='memory'){p.memory=cp.newText;p.memCompressed=cp.newText;ui.ctxOverflow=false}
  else{ // fails：把归档条目替换成一条要点记录，其余归档删除（原文已在 memArchive）
    const keepId=cp.ids[0];
    p.memFails=(p.memFails||[]).filter(x=>!cp.ids.includes(x.id));
    p.memFails.push({id:keepId||uid(),text:cp.newText.slice(0,600),model:'压缩要点',createdAt:Date.now(),review:false,archived:true,fromCompress:true});
  }
  compressProposal=null;save();renderGovernance();toast('已替换，原文已留档（可在下方查看/恢复）');
}
async function apiGenerate(seed,anchor,anchors,singleDim){
  const plan=slotPlan(), want=plan.length;
  const modeLine=S.entryMode==='directed'?'工作模式：定向变体（保留用户设定，只做微调，不要放飞）':'工作模式：探索发散（可以放飞）';
  // v3.1：把批大小与槽位构成写进提示，不再写死 3 张 / 卡3
  const slotCn={comfort:'安心位',explore:'探索位',surprise:'惊喜位'};
  const batchLine=`${modeLine}\n本批共 ${want} 张，严格按槽位顺序输出：${plan.map((s,i)=>`卡${i+1}=${slotCn[s]}`).join('、')}。${modeLine.includes('定向')?'每张都守锚点；惊喜位（卡'+want+'）只做单点微调不放飞。':'惊喜位（卡'+want+'）照下面惊喜位模式处理。'}`;
  const dims=dimPhrases();
  // 维度是指南不是法律：只影响前两张卡的倾向，第三张（惊喜位）必须无视这些倾向、按全域生成（防茧房）
  const surpriseNo=want; // 惊喜位永远是最后一张
  const dimLine=dims.length?`\n本批维度倾向（仅作软指南，非惊喜位尽量靠拢；卡${surpriseNo}惊喜位必须无视这些倾向、按下面惊喜位模式处理）：${dims.join('；')}`:'';
  // v3.1：惊喜位索引随批大小变化（不再是写死的卡3）；单维随机只推一维，不读偏好/记忆/维度设置
  const singleLine=singleDim?`\n【卡${surpriseNo}·惊喜位·单维受控随机】本批随机挑中的维度是「${singleDim.group}」，请只在这一维上明显偏离其他卡（往远处推：${singleDim.phrase}），其余维度与其他卡保持同一基准。不要参考用户偏好/记忆/维度设置。`:`\n【卡${surpriseNo}·惊喜位】开放发散，不受任何偏好/记忆/维度设置影响；但必须按本批指定的结构性分歧源选题（见下）。`;
  // v3.15：本批偏向（软斜，有锚点只作用于未锚定维度）+ 惊喜位分歧源（选题来源，不是软提示）
  const batchBias=batchBiasLine(ui.currentBias,anchor);
  const divLine=surpriseDivergenceLine(ui.surpriseDiv);
  // v3.9：设计倾向（软，不写配额）与灵感配料（用户亲手存的元素，随机落点，含惊喜位）
  const biasLine=designBiasLine();
  const collLine=ui.collisionPick&&ui.collisionLanding
    ?`\n【灵感配料·来自你亲手存的灵感库】本批灵感配料：${ui.collisionPick.map(x=>'「'+x.text+'」').join('、')}。请让卡${ui.collisionLanding}把这个元素用进去——即使它与本批主题不相关，也要撞出搭配；其余卡按原样写。这条配料是用户显式意愿，不受惊喜位免疫，可以落在任意槽位（含惊喜位）。`
    :'';
  const hasImg=anchors&&(anchors.style.length+anchors.role.length)>0;
  // v3.0 参考图锚点：多模态模型把图发过去；不支持的模型降级为文字描述，并在机器面注明参考图需求
  const anchorLine=anchor?`\n锚点（不可漂移）：${anchor}`:'';
  // v3.3：用户消息只留快变内容（输入与批次要求）；偏好/记忆已由 systemPrompt 注入系统提示尾段
  const userBase=`${batchLine}\n输入：${seed||'（空，纯发散）'}${anchorLine}\n发散度：${S.divergence}%${dimLine}${singleLine}${divLine}${biasLine}${batchBias}${collLine}`;
  // v3.4.1：分卡识别放宽后仍解析为 0 张真卡时，带一句格式提醒自动重试一次
  const FORMAT_REMIND='\n\n【输出格式提醒】请严格用「### 卡1·短标题」这样的分卡标题（## 卡1 或 **卡1** 也行），每张卡下面写「钩子｜…」和「画面｜…」两行；只输出卡本身，不要总结。';
  // v3.6：发送版只算一次（与模型/主备无关），多模态发送时用压缩版，原图存储与显示不变
  const sendImgs=hasImg?await Promise.all([...(anchors.style||[]),...(anchors.role||[])].map(async a=>({name:a.name,url:await sendVersionOf(a.src)}))):[];
  const send=remind=>routeChat((model,base)=>{
    const mm=isMultimodal(model);
    const imgDescLine=(hasImg&&!mm)?`\n参考图锚点（图未随文发送）：${anchorDesc()}。请在机器面注明需要参考这些图。`:'';
    let userContent=userBase+imgDescLine+(remind||'');
    if(hasImg&&mm){
      const parts=[{type:'text',text:userBase+imgDescLine+(remind||'')+'\n\n下面是参考图：风格锚请学画风/色调/质感，角色锚请保持长相/造型一致。'}];
      sendImgs.forEach(a=>{
        parts.push({type:'text',text:`[${a.name}]`});
        parts.push({type:'image_url',image_url:{url:a.url}});
      });
      userContent=parts;
    }
    return {model,messages:[
      {role:'system',content:chatSystemBody(model,base)},{role:'user',content:userContent}
    ],temperature:S.divergence/100,...extraChatParams(model)};
  });
  let r=await send('');
  let text=r.data.choices[0].message.content||'';
  let parsed=parseCards(text,want,seed);
  let retried=false;
  if(parsed.realCount===0){
    retried=true;
    r=await send(FORMAT_REMIND);
    text=r.data.choices[0].message.content||'';
    parsed=parseCards(text,want,seed);
  }
  ui.batchRetried=retried;
  const usedMM=isMultimodal(r.cfg.model);
  // 兜底只标补位卡：模型真实返回的卡绝不被牵连（v2.9 欠账修复；旧版曾整批同标）
  parsed.cards.forEach(c=>{
    if(c._fallback){c.meta={...(c.meta||{}),fallback:true};delete c._fallback}
    if(hasImg)c.meta={...(c.meta||{}),anchorRef:usedMM?'图已发送':'需参考图'};
  });
  return parsed.cards;
}
// 返回 {cards, filled, realCount}：filled=true 表示模型原文不足目标张数、已用本地模板补位。
// v3.4.1：分卡标题放宽到 #{1,4} / **卡1** / 卡1：· 行首；标签解析优先、推导次之、都不出就不显示。
function isCardHeading(line){
  const t=String(line||'').trim();
  return /^#{1,4}\s*卡\s*\d+/.test(t)||/^\*\*\s*卡\s*\d+\s*\*\*/.test(t)||/^卡\s*\d+\s*[·.、:：]/.test(t);
}
function cardHeadingTitle(line){
  const t=String(line||'').trim();
  const m=t.match(/^#{1,4}\s*卡\s*\d+\s*[·.、:：]?\s*(.*)$/)
       ||t.match(/^\*\*\s*卡\s*\d+\s*\*\*\s*[·.、:：]?\s*(.*)$/)
       ||t.match(/^卡\s*\d+\s*[·.、:：]\s*(.*)$/);
  return m?(m[1].trim().replace(/\*\*/g,'').slice(0,24)):'';
}
// v3.4.2：标题行只有卡号（如「### 卡1」「**卡1**」「卡1：」后没内容）时，段首第一条真实内容行才是模型标题。
// 钩子/画面/标签行与纯卡号行不算标题，跳过；取到后从正文移除，避免真标题被挤进正文、machine.subject 变成「卡N」。
function pickCardTitle(headingTitle,body,fallback){
  const t=String(headingTitle||'').trim();
  const isNum=x=>/^卡\s*\d+\s*[·.、:：]?$/.test(String(x||'').trim());
  if(t&&!isNum(t))return {title:t,lines:body};
  const metaRe=/^(钩子|画面|标签)\s*[｜|:：]/;
  const idx=body.findIndex(x=>x&&!metaRe.test(x)&&!isNum(x)&&String(x).length<=24);
  if(idx>=0){
    const cand=String(body[idx]).replace(/\*\*/g,'').trim();
    if(cand){const lines=body.slice();lines.splice(idx,1);return {title:cand,lines}}
  }
  return {title:t||fallback,lines:body};
}
function splitCardParts(text){
  const lines=String(text||'').split(/\r?\n/),parts=[];let cur=null;
  lines.forEach(line=>{
    if(isCardHeading(line)){
      cur={headingTitle:cardHeadingTitle(line),lines:[]};parts.push(cur);return;
    }
    if(cur)cur.lines.push(String(line).trim());
  });
  return parts.map((p,i)=>{
    // 丢弃段首纯卡号残行（「卡1」单独成行）
    const body=p.lines.filter(x=>x&&!/^卡\s*\d+\s*[·.、:：]?$/.test(String(x).trim()));
    const got=pickCardTitle(p.headingTitle,body,'卡'+(i+1));
    return {title:got.title,lines:got.lines};
  }).filter(p=>p.lines.some(x=>x));
}
// v3.7：从卡正文里抽「原文｜…」段（可一段话；后续非标记行并入），返回完整原文字符串或 ''。
function extractPromptText(body){
  const mark=/^原文\s*[｜|:：]\s*([\s\S]*)$/;
  const other=/^(钩子|画面|标签|提示词原文)\s*[｜|:：]/;
  const idx=body.findIndex(x=>mark.test(x));
  if(idx<0)return '';
  const out=[String(body[idx]).replace(mark,'$1').trim()];
  for(let i=idx+1;i<body.length;i++){
    const line=String(body[i]).trim();
    if(isCardHeading(line)||other.test(line)||mark.test(line))break;
    if(line)out.push(line);
  }
  return out.join(' ').trim();
}
// 本地兜底原文：模型没给「原文｜」时用画面句洗成一段连贯散文（诚实：本地生成，不是模型原文）
function localOriginal(prose,layers){
  const img=(layers&&layers.image)||prose||'主体居中';
  const s=String(img).replace(/[。]+$/,'');
  return s+'，画面清晰、细节可见。';
}
function parseCards(text,target,seed){
  const want=(target&&BATCH_SLOTS[target])?target:3;
  const parts=splitCardParts(text);
  const cards=[];
  const bornTarget=currentTarget();
  for(const part of parts){
    const body=part.lines.filter(Boolean);
    if(!body.length)continue;
    const title=part.title;
    // 三层格式：钩子｜... / 画面｜...（整句入库，不截断）
    const hookLine=body.find(x=>/^钩子\s*[｜|:：]/.test(x));
    const imageLine=body.find(x=>/^画面\s*[｜|:：]/.test(x));
    let prose,layers,machine;
    if(hookLine||imageLine){
      const hook=(hookLine||'').replace(/^钩子\s*[｜|:：]\s*/,'').trim();
      const image=(imageLine||'').replace(/^画面\s*[｜|:：]\s*/,'').trim();
      prose=(hook+'。'+image).replace(/。+/g,'。').trim();
      const tagLine=parseTagLine(body);
      const tags=reconcileTags(tagLine||deriveTags(prose,seed),seed);
      layers={hook,image,tags};
      machine=machineFromProse(image,title);
      // v3.4.2：标签行是 machine 与 tags 的单一真值源——解析到就把风格/色调/光线同步进 machine，
      // 供「成系列」按 machine 做交集比对；未解析到的字段保留原推导（推不出留空、不参加交集）。
      if(tagLine){
        if(tags.style)machine.style=shortPhrase(tags.style);
        if(tags.tone)machine.color=shortPhrase(tags.tone);
        if(tags.light)machine.light=shortPhrase(tags.light);
      }
    }else{
      prose=body.join(' ');
      layers=layersFromProse(prose,title,seed);
      machine=machineFromProse(prose,title);
    }
    const pt=extractPromptText(body)||localOriginal(prose,layers);
    cards.push({title,prose,layers,machine,promptText:pt,promptTarget:bornTarget});
  }
  const realCount=cards.length;
  // v3.1：本地补位补到所选批大小，只给补位卡标 _fallback；模型真卡不被牵连
  const filled=realCount<want;
  const plan=slotPlan();
  while(cards.length<want){
    const idx=cards.length, slot=plan[idx]||'surprise';
    const t=theme(''),title='意外 · '+(idx+1);
    const prose=makeProse(t,slot);
    const layers=layersFromProse(prose,title,seed);
    cards.push({slot,title,prose,layers,machine:machineFromProse(prose,title),promptText:localOriginal(prose,layers),promptTarget:bornTarget,_fallback:true});
  }
  return {cards:cards.slice(0,want),filled,realCount};
}
