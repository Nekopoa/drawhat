// ---------- 方言编译出口（v2.9）----------
// 机器面与人类面同源不同文：钩子行的修辞绝不参与编译，只用 c.machine 槽位。
function machineFamily(model){
  const v=S.outDialect||'auto';
  if(v!=='auto')return v;
  // v3.1：按实际生图模型推断（生图段切备后用备用模型的名字）
  const m=(model||pImgModel()||'').toLowerCase();
  if(/sdxl|sd1|sd2|stable.diffusion/.test(m))return 'clip';
  if(/midjourney|mj/.test(m))return 'midjourney';
  return 'llm'; // GPT Image / Seedream / FLUX / SD3.5 都是 T5/LLM 编码器
}
function pImgModel(){return (ui.lastModelUse&&ui.lastModelUse.img&&ui.lastModelUse.img.model)||S.imgModel}
const FAMILY_NAME={llm:'LLM / T5 系（GPT Image · Seedream · FLUX）',clip:'CLIP 系（SD1.5 · SDXL）',midjourney:'Midjourney（短语+参数）'};
// v3.0 附则：机器面语言开关。auto 跟随界面语言（本工具为中文界面 → zh）。
function machineLang(){return S.machineLang==='en'?'en':'zh'}
// 常见槽位词的英汉对照，仅译结构词与常见值；人名/专名/用户自填内容保留原样（诚实，不硬翻）。
const EN_MAP={
  '主体居中':'subject centered','居中':'centered','自然光':'natural light','侧光':'side light','暗光':'dim light',
  '逆光':'backlight','暖':'warm','冷':'cool','中性':'neutral','写实':'photorealistic','超现实':'surreal',
  '侧面':'side view','暖色':'warm tone','冷色':'cool tone','黄金时刻':'golden hour','黄昏':'dusk',
  '雨后的街角':'rainy street corner','安静而潮湿':'quiet and damp','低机位':'low angle','黄昏的光':'dusk light',
  '刚下过雨':'just after rain','单人特写':'single-subject close-up','多人互动':'two people interacting',
  '群像':'group portrait','空镜':'empty scene','室内':'indoors','街巷':'street alley','自然':'outdoors in nature',
  '幻想世界':'fantasy world','宇宙':'outer space','近景':'close-up','中景':'medium shot','远景':'wide shot','俯拍':'high angle',
  '晨光':'morning light','正午':'noon light','夜霓虹':'neon night','高饱和':'high saturation','低饱和':'low saturation',
  '安静':'quiet','紧张':'tense','梦幻':'dreamlike','孤独':'lonely','壮丽':'majestic','摄影':'photography',
  '插画':'illustration','3D':'3D render','电影感':'cinematic','水彩':'watercolor','海报':'poster','头像':'avatar',
  '概念图':'concept art','故事板':'storyboard','一群':'a crowd','主体':'subject'
};
function enTerm(x){return EN_MAP[x]||x}
// v3.7：compileMachine 接收 ar。返回 {body, ratioLine, ratioWhere}——正文与比例行分离，收尾不截比例行。
// MJ 兜底也用所选比例，废除写死 --ar 1:1 / --stylize 250。
function compileMachine(c,family,ar){
  ensureLayers(c);
  const m=c.machine||{},subj=m.subject||'主体',act=m.action||'',space=m.space||'主体居中';
  const light=m.light||'',color=m.color||'',style=m.style||'',cons=m.constraint||'';
  const f=family||machineFamily(),en=machineLang()==='en';
  const ratioLine=ar?`\n（比例请在生成工具里设置：${ar}）`:'';
  const ratioWhere=ar?'附提示行':'未选比例';
  if(f==='clip'){
    const tags=[subj,act,space,light,color,style].filter(Boolean).map(x=>(en?enTerm(x):x).replace(/[。，；、]/g,' '));
    const positive=tags.join(', ')+', (best quality:1.1)';
    const negative='lowres, bad anatomy, text, watermark, ((worst quality)), blurry';
    return {body:`${en?'Positive':'正向'}：${positive}\n${en?'Negative':'负面'}：${negative}`,ratioLine,ratioWhere};
  }
  if(f==='midjourney'){
    const phrase=[subj,act,space,light,color,style].filter(Boolean).map(x=>en?enTerm(x):x).join(', ').replace(/[。]/g,'');
    const arSeg=ar?` --ar ${ar}`:'';
    return {body:`${phrase}${arSeg}${cons?' --no '+enTerm(cons):''}`,ratioLine:'',ratioWhere:ar?'参数 --ar '+ar:'未选比例'};
  }
  let body;
  if(en){
    const parts=[`Subject: ${enTerm(subj)}`,act?`action: ${enTerm(act)}`:'',space?`environment & composition: ${enTerm(space)}`:'',
      light?`lighting: ${enTerm(light)}`:'',style?`style: ${enTerm(style)}`:'',color?`dominant color: ${enTerm(color)}`:'',
      cons?`avoid: ${enTerm(cons)}`:''].filter(Boolean);
    body=parts.join(', ')+'.';
  }else{
    const parts=[`画面主体是${subj}`,act?`正在${act}`:'',space?`环境构图为${space}`:'',light?`光线为${light}`:'',
      style?`整体风格为${style}`:'',color?`主色调为${color}`:'',cons?`注意：${cons}`:''].filter(Boolean);
    body=parts.join('，')+'。';
  }
  return {body,ratioLine,ratioWhere};
}
// v3.5：maxWordsOverride 让方言卡按自己的 maxWords（与档案同源值）收尾；不传则按当前档案。
function clampByProfile(out,maxWordsOverride){
  const pf=matchProfile(pImgModel())||matchProfile(S.apiModel);
  const limit=(Number.isFinite(+maxWordsOverride)&&+maxWordsOverride>0)?+maxWordsOverride:(pf&&pf.maxWords);
  if(!limit)return out;
  const units=String(out).replace(/[\s，。、；,.;：:]/g,'').length;
  if(units<=limit)return out;
  const cut=Math.ceil(Math.min(String(out).length,limit*1.6));
  const stops=[out.lastIndexOf('，',cut),out.lastIndexOf('。',cut),out.lastIndexOf('、',cut),out.lastIndexOf('；',cut),out.lastIndexOf(',',cut)];
  const p=Math.max(...stops);
  const tail=p>=Math.floor(limit*0.6)?out.slice(0,p+1):out.slice(0,cut);
  return tail.replace(/[，,、；;。]+$/,'')+'。'; // 收尾只留一个句号，不留「，。」
}
function promptUnits(s){return String(s||'').replace(/[\s，。、；,.;：:]/g,'').length}

// ===== v3.5 出口适配：按方言卡编译 =====
// 目标卡：'' / 'generic' = 通用版（走旧三档，按生图模型推断）；否则按档案 id 或 model 名找带 dialect 段的卡。
function resolveDialectCard(target){
  const t=String(target||'');
  if(!t||t==='generic'||t==='auto')return null;
  return (S.modelProfiles||[]).find(pf=>pf.id===t||pf.model===t)||null;
}
// 方言目标列表：通用版 + 所有带 dialect 段的档案（内置卡 + 用户卡 + 自定义卡）。
function dialectTargets(){
  // v3.7：版本卡清单；旧版（v3.5 的 8 张，已标 legacy）与弃用卡不进目标列表，避免重复/误导；通用版恒在。
  const cards=(S.modelProfiles||[]).filter(pf=>pf&&pf.dialect&&!pf.legacy&&!pf.deprecated);
  return [{id:'generic',model:'通用版',dialect:null}].concat(cards);
}
// 负面项：机器面 constraint 槽 + 卡上用户填写的负面（c.negatives / meta.negatives）。去重保序。
function negativeItems(c){
  const out=[];
  const cons=(c&&c.machine&&c.machine.constraint)||'';
  String(cons).split(/[,，、;；\n]+/).map(x=>x.trim()).filter(Boolean).forEach(x=>out.push(x));
  const extra=(c&&c.negatives)||(c&&c.meta&&c.meta.negatives);
  if(Array.isArray(extra))extra.forEach(x=>{const s=String(x||'').trim();if(s&&!out.includes(s))out.push(s)});
  return [...new Set(out)];
}
// positive 策略：负面改正面表述的简单对照表；改不动返回 null（调用方丢弃并点名）。
const POSITIVE_REWRITE=[
  [/不要文字|无文字|画面文字|\btext\b/i,'画面无任何文字'],
  [/水印|watermark/i,'画面无水印'],
  [/畸形|坏手|bad anatomy|多余手指|多指/i,'手部结构正常'],
  [/模糊|blurry|lowres|低清|低分辨率/i,'画面清晰锐利'],
  [/低质量|worst quality|画质差|劣质/i,'画面干净规整'],
  [/多余的人|extra people|多人重叠/i,'画面只有主体一人']
];
function toPositive(neg){
  const s=String(neg||'').trim();
  for(const [re,rep] of POSITIVE_REWRITE)if(re.test(s))return rep;
  return null;
}
// FLUX 等 prose 卡剔除的质量填充词（剔除进编译说明）。
const FILLER_RE=/\b(masterpiece|8k|best quality|highest quality|ultra[- ]?detailed|4k|highres)\b/gi;
function stripFillers(s){
  const hits=String(s||'').match(FILLER_RE)||[];
  return {text:String(s||'').replace(FILLER_RE,'').replace(/[，,]{2,}/g,',').replace(/\s{2,}/g,' ').trim(),hits:[...new Set(hits)]};
}
function slotVals(c){
  const m=(c&&c.machine)||{};
  return {subj:m.subject||'主体',act:m.action||'',space:m.space||'主体居中',
    light:m.light||'',color:m.color||'',style:m.style||'',cons:m.constraint||''};
}
// prose 骨架（沿用现顺序）；seedream=true 时用途/主体置前。tr=true 时结构词走 EN_MAP。
function proseBody(v,tr,seedream){
  const T=x=>tr?enTerm(x):x;
  if(tr){
    return [`Subject: ${T(v.subj)}`,v.act?`action: ${T(v.act)}`:'',v.space?`environment & composition: ${T(v.space)}`:'',
      v.light?`lighting: ${T(v.light)}`:'',v.style?`style: ${T(v.style)}`:'',v.color?`dominant color: ${T(v.color)}`:''].filter(Boolean).join(', ')+'.';
  }
  const parts=seedream
    ?[v.subj,v.act?('正在'+v.act):'',v.space?('位于'+v.space):'',v.light?('光线'+v.light):'',v.style?('画风'+v.style):'',v.color?('色调'+v.color):''].filter(Boolean)
    :[`画面主体是${v.subj}`,v.act?`正在${v.act}`:'',v.space?`环境构图为${v.space}`:'',v.light?`光线为${v.light}`:'',v.style?`整体风格为${v.style}`:'',v.color?`主色调为${v.color}`:''].filter(Boolean);
  return parts.join('，')+'。';
}

// v3.7：Midjourney V8 已移除参数——原文里出现就剔除并出声。:: 权重、--q、--oref、--cref。
function stripMJRemoved(text){
  const s=String(text||'');const hits=[];
  let out=s;
  const qrem=/\s*--q(?:\s+\d+(?:\.\d+)?)?/gi;
  if(qrem.test(out)){hits.push('--q');out=out.replace(qrem,'')}
  const orem=/\s*--oref(?:\s+\S+)?/gi;
  if(orem.test(out)){hits.push('--oref');out=out.replace(orem,'')}
  const c=/\s*--cref(?:\s+\S+)?/gi;
  if(c.test(out)){hits.push('--cref');out=out.replace(c,'')}
  if(/::/.test(out)){hits.push('::');out=out.replace(/\s*::\s*[\d.]*/g,' ')}
  return {text:out.replace(/\s{2,}/g,' ').trim(),hits:[...new Set(hits)]};
}
// 按负面策略处理（编译版用）。v3.7 加 negativeKind 三态门控：
// rejected=剔除并出声 / ignored=不 emit 负面段，改正面改写或约束句 / native=按 negative 策略走。
function applyNegStrategy(negs,d,tr,notes,body){
  if(!negs.length)return {body,block:''};
  const T=x=>tr?enTerm(x):x;
  const nk=d.negativeKind||'native';
  if(nk==='rejected'){
    notes.push('该目标不接受负面，已剔除并提示：'+negs.map(T).join('、'));
    return {body,block:''};
  }
  if(nk==='ignored'){
    // 无原生负面：改正面改写 / 附约束句，绝不出负面段
    const good=[],drop=[];
    negs.forEach(n=>{const p=toPositive(n);if(p)good.push(p);else drop.push(n)});
    let b=body;
    if(good.length){b=b.replace(/[。.]$/,'')+'；'+good.join('，')+'。';notes.push('负面改为正面约束')}
    if(drop.length){
      b=b.replace(/[。.]$/,'')+'；确保画面完整、无多余元素。';
      notes.push('无法正面改写的负面已转为正向约束：'+drop.map(T).join('、'));
    }
    return {body:b,block:''};
  }
  // native：按 negative 策略
  const sep=()=>{notes.push('负面单独分段');return {body,block:'\n'+(tr?'Negative':'负面')+'：'+negs.map(T).join(', ')}};
  if(d.negative==='separate'||d.negative==='flag')return sep();
  if(d.negative==='positive'){
    const good=[],drop=[];
    negs.forEach(n=>{const p=toPositive(n);if(p)good.push(p);else drop.push(n)});
    if(good.length){notes.push('负面改为正面并入正文');body=body.replace(/[。.]$/,'')+'；'+good.join('，')+'。'}
    if(drop.length)notes.push('丢弃无法改写的负面：'+drop.map(T).join('、'));
    return {body,block:''};
  }
  notes.push('约束写成结尾句，无独立负面段');
  return {body:body.replace(/[。.]$/,'')+'；注意避免：'+negs.map(T).join('、')+'。',block:''};
}
// 编译版（备选出口）：按方言卡组装机器面。返回 {text, notes, card, family}。
// v3.7：比例全目标必达（兜底也带比例）、negativeKind 三态、rewriter 提醒、MJ V8 剔除移除参数。
function compileResolved(c,opts){
  opts=opts||{};ensureLayers(c);
  const target=opts.target||'',model=opts.model||pImgModel(),ar=opts.ar||'';
  const card=resolveDialectCard(target),d=card&&card.dialect,notes=[];
  const maxWords=d&&d.maxWords;
  // 旧兜底：通用版或无 dialect 段的旧档案/自定义档案 → 走三档旧编译（比例仍必达）
  if(!d){
    const fam=(card&&{midjourney:'midjourney',clip:'clip',llm:'llm'}[card.family])||machineFamily(model);
    const cm=compileMachine(c,fam,ar);
    const before=promptUnits(cm.body);
    let body=clampByProfile(cm.body);
    if(promptUnits(body)<before)notes.push(`长度已收尾到 ${promptUnits(body)} 字`);
    else notes.push(`长度 ${before} 字在建议内`);
    notes.push('比例'+cm.ratioWhere+(ar?'（'+ar+'）':''));
    return {text:body+cm.ratioLine,notes,card,family:fam};
  }
  const v=slotVals(c),fam=d.family;
  const tr=(d.langPref==='en'&&machineLang()==='zh');
  if(tr)notes.push('已按目标偏好译为英文（专名保留原文）');
  const negs=negativeItems(c);
  let body='',block='',tail='';
  if(fam==='flags'){
    const phrase=[v.subj,v.act,v.space,v.light,v.color,v.style].filter(Boolean).map(x=>tr?enTerm(x):x).join(', ').replace(/[。]/g,'');
    body=phrase;
    const nk=d.negativeKind||'native';
    if(negs.length){
      if(nk==='rejected'){notes.push('该目标不接受负面，已剔除：'+negs.map(x=>tr?enTerm(x):x).join('、'))}
      else if(nk==='ignored'){
        const good=[];negs.forEach(n=>{const p=toPositive(n);if(p)good.push(p)});
        if(good.length){body=body.replace(/[。.]$/,'')+', '+good.map(x=>tr?enTerm(x):x).join(', ');notes.push('负面改为正面约束')}
      }
      else{tail+=' --no '+negs.map(x=>tr?enTerm(x):x).join(', ');notes.push('负面并入 --no')}
    }
    const sfx=String(d.suffix||''),hadAr=/\{ar\}/.test(sfx);
    let outSfx=sfx;
    if(ar){outSfx=outSfx.replace(/\{ar\}/g,ar);if(hadAr)notes.push('比例 --ar '+ar)}
    else if(hadAr){outSfx=outSfx.replace(/--ar\s*\{ar\}/g,'');notes.push('未指定比例，已去掉 --ar 段')}
    outSfx=outSfx.replace(/\s{2,}/g,' ').trim();
    if(outSfx)tail=' '+outSfx+tail;
    // MJ V8 剔除已移除参数
    if(/v8/i.test(card.model||'')){const st=stripMJRemoved(body+' '+tail);if(st.hits.length){body=st.text;tail='';notes.push('已剔除 V8 移除的参数 '+st.hits.join('/'))}}
  }else if(fam==='tags'){
    const tags=[v.subj,v.act,v.space,v.light,v.color,v.style].filter(Boolean).map(x=>(tr?enTerm(x):x).replace(/[。，；、]/g,' '));
    body=(tr?'Positive':'正向')+'：'+tags.join(', ')+', (best quality:1.1)';
    const r=applyNegStrategy(negs,d,tr,notes,body);body=r.body;block=r.block;
  }else if(fam==='hybrid'){
    body=proseBody(v,tr,false);
    const tags=[v.light,v.color,v.style].filter(Boolean).map(x=>tr?enTerm(x):x);
    if(tags.length){body=body.replace(/[。.]$/,'')+'；关键标签：'+tags.join(', ')+'。';notes.push('附关键标签')}
    const r=applyNegStrategy(negs,d,tr,notes,body);body=r.body;block=r.block;
  }else{ // prose
    // v3.14 D 项：Seedream 系仅在用户已点选用途时才把"用途与主体前置"，未选则不写用途、不自拟。
    const seedream=/seedream|即梦|豆包/i.test(card.model)||/用途|重要信息靠前|主体.*前/.test(d.structure||'');
    body=proseBody(v,tr,seedream);
    if(seedream){
      const pu=(typeof purposeCompile==='function')?purposeCompile(c,card,d):{prefix:'',note:''};
      if(pu.prefix){body=pu.prefix+body;notes.push(pu.note||'已按你选的用途把用途与主体前置')}
    }
    const st=stripFillers(body);
    if(st.hits.length){body=st.text;notes.push('已剔除质量填充词：'+st.hits.join('/'))}
    const r=applyNegStrategy(negs,d,tr,notes,body);body=r.body;block=r.block;
  }
  // 长度收尾（正文与尾巴/负面段分开）
  const before=promptUnits(body);
  body=clampByProfile(body,maxWords);
  if(promptUnits(body)<before)notes.push(`长度已收尾到 ${promptUnits(body)} 字`);
  else notes.push(`长度 ${before} 字在建议内`);
  // 比例：flags 进尾巴，其余家族附提示行（拼进复制文本）；每次写明去向
  let ratioLine='';
  if(ar&&fam!=='flags'){ratioLine=`\n（比例请在生成工具里设置：${ar}）`;notes.push('比例附提示行（不进正文）')}
  else if(!ar)notes.push('未选比例');
  // rewriter 提醒
  if(d.rewriter==='default-on')notes.push('该平台会再改写一遍提示词');
  const text=body+block+tail+ratioLine;
  return {text,notes,card,family:fam};
}
// 原文版（默认出口）：正文逐字不动，只做参数尾巴+比例（flags）或比例提示行；换目标做负面三态/语言/超长出声，绝不重组句子。
function compileExport(c,opts){
  opts=opts||{};ensureLayers(c);
  const target=opts.target||'',model=opts.model||pImgModel(),ar=opts.ar||'';
  const card=resolveDialectCard(target),d=card&&card.dialect,notes=[];
  const raw=String(c.promptText||'').trim();
  // 老卡无原文 → 回退编译版，出声
  if(!raw){
    const r=compileResolved(c,{target,ar,model});
    return {...r,isOriginal:false,notes:['老卡没有 AI 原稿，已用改写版',...r.notes]};
  }
  let body=raw,block='',tail='',ratioLine='';
  const fam=d?d.family:(card&&card.dialect?card.dialect.family:'prose');
  // v3.14 D 项：用途是用户点选的出口标注——仅 Seedream 系且已选用途时，在原文最前加一个用途短语；
  // 正文其余部分逐字不动（用途不改画面内容）。未选用途则这里什么也不加。
  const pu=(typeof purposeCompile==='function')?purposeCompile(c,card,d):{prefix:'',note:''};
  if(pu.prefix){body=pu.prefix+body;notes.push(pu.note||'已按你选的用途把用途前置（正文未改）')}
  // 换目标轻加工（出生目标 != 当前目标 时才有意义）；负面项按目标卡三态处理
  const negs=negativeItems(c);
  if(negs.length){
    const nk=d?d.negativeKind:'native',nstrategy=d?d.negative:'none';
    if(nk==='rejected'){
      notes.push('该目标不接受负面，已剔除：'+negs.join('、'));
    }else if(nk==='ignored'){
      const good=[],drop=[];
      negs.forEach(n=>{const p=toPositive(n);if(p)good.push(p);else drop.push(n)});
      if(good.length){block+='\n约束：'+good.join('，')+'。';notes.push('负面改为正面约束')}
      if(drop.length)notes.push('无法正面改写的负面已剔除：'+drop.join('、'));
    }else{
      if(nstrategy==='flag'&&fam==='flags'){tail+=' --no '+negs.join(', ');notes.push('负面并入 --no')}
      else if(nstrategy==='separate'){block+='\n负面：'+negs.join('，');notes.push('负面单独分段')}
      else if(nstrategy==='positive'){
        const good=[],drop=[];negs.forEach(n=>{const p=toPositive(n);if(p)good.push(p);else drop.push(n)});
        if(good.length){block+='\n约束：'+good.join('，')+'。';notes.push('负面改为正面约束')}
        if(drop.length)notes.push('无法正面改写的负面已剔除：'+drop.join('、'));
      }else{block+='\n注意避免：'+negs.join('、')+'。';notes.push('负面写成约束句')}
    }
  }
  // 换目标语言提示：不就地翻译（保正文逐字），只出声建议重写
  if(d&&d.langPref==='en'&&machineLang()==='zh'&&!/[A-Za-z]{4}/.test(body.slice(0,60)))notes.push('目标偏好英文；如需英文原文请用「按当前目标重写」');
  // rewriter 提醒
  if(d&&d.rewriter==='default-on')notes.push('该平台会再改写一遍提示词');
  // MJ V8：剔除原文中的已移除参数并出声
  if(card&&/v8/i.test(card.model||'')){const st=stripMJRemoved(body);if(st.hits.length){body=st.text;notes.push('已剔除 V8 移除参数 '+st.hits.join('/'))}}
  // 比例必达：flags 进尾巴 --ar，其余家族附提示行拼进文本
  if(ar){
    if(fam==='flags'){tail+=' --ar '+ar;notes.push('比例 --ar '+ar)}
    else{ratioLine=`\n（比例请在生成工具里设置：${ar}）`;notes.push('比例附提示行（不进正文）')}
  }else notes.push('未选比例');
  // 超长只提示不截断
  const ceil=d&&(d.lengthCeiling||'');
  if(ceil){
    const m=String(ceil).match(/(\d+)/);
    if(m&&promptUnits(body)>Math.min(+m[1]*2,2000))notes.push('原文可能超目标长度上限（'+ceil+'），未截断，请按需精简');
  }
  const text=body+block+tail+ratioLine;
  return {text,notes,card,family:fam,isOriginal:true};
}
// 一次复制的编译说明（人话，写进批次信息区常驻位）
// 一次复制的编译说明（人话，写进批次信息区常驻位）
function compileNote(card,notes){
  const name=card?card.model:'通用版';
  return `已按 ${name} 版复制：`+(notes.length?notes.join(' · '):'按通用写法');
}
// 编译版取文本（面板备选出口；兼容旧调用：返回字符串）
function compiledPrompt(c,model,opts){
  const r=compileResolved(c,{...(opts||{}),model:model||pImgModel()});
  const sx=seriesInjection(c);
  return r.text+(sx?'；'+sx:'');
}
// v3.7 原文版取文本（默认出口）：正文逐字不动，仅尾巴/比例/负面/语言轻加工
function exportedPrompt(c,model,opts){
  const r=compileExport(c,{...(opts||{}),model:model||pImgModel()});
  const sx=seriesInjection(c);
  return r.text+(sx?'；'+sx:'');
}
// 当前一级界面目标+比例（全局复制/出图共用；沿 lastCopyTarget 语义）
function currentTarget(){return ui.copyTarget!==undefined?ui.copyTarget:(S.copyTarget||'generic')}
function currentAr(){return ui.copyAr!==undefined?ui.copyAr:(S.copyAr||'')}
// 送出图：Image API 用原文版（当前目标+比例），与复制共用选择；CLIP 两段只取正向
function apiPrompt(c,model){
  const out=exportedPrompt(c,model,{target:currentTarget(),ar:currentAr()});
  const m=out.match(/^(正向|Positive)：([\s\S]*?)\n(负面|Negative)：/);
  return m?m[2]:out;
}
// v3.11 P0-3：采纳一条体检建议——只替换命中所在那一句，其余句子逐字保留；同步原文 promptText 对应片段。
// 策略（交付说明写明）：命中在原文(promptText)就替换原文那句；命中在人类面(image/hook)就替换该面那句，
// 并尝试在原文里同步同一句；若原文里找不到对应句（中英不同源），不整段替换原文，只在卡上标"原文需手动同步"
// 让用户自己处理——绝不静默毁掉整段原文。
function replaceOneSentence(text,sentence,replacement){
  const t=String(text||'');if(!sentence||!t.includes(sentence))return {text:t,hit:false};
  return {text:t.replace(sentence,replacement),hit:true};
}
function adoptCheckFix(id,idx){
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  const hits=checkCard(c);const h=hits[idx];if(!h)return;
  ensureLayers(c);
  const scope=h.scope||'image',sentence=h.sentence||h.quote,fixed=h.fixedSentence||h.fix;
  let changedWhere=[],syncNote='';
  if(scope==='promptText'||scope==='prose'){
    const r=replaceOneSentence(c.promptText,sentence,fixed);
    if(r.hit){c.promptText=r.text;changedWhere.push('原文')}
    // 原文缺失时 prose 也要同步（回退路径）
    if(!c.promptText&&c.prose){const rp=replaceOneSentence(c.prose,sentence,fixed);if(rp.hit)c.prose=rp.text}
    // 人类面里若有同一句也同步
    if(c.layers.image&&c.layers.image.includes(sentence))c.layers.image=replaceOneSentence(c.layers.image,sentence,fixed).text;
  }else{
    const field=(scope==='hook'?'hook':'image');
    const r=replaceOneSentence(c.layers[field],sentence,fixed);
    if(r.hit){c.layers[field]=r.text;changedWhere.push(field==='hook'?'钩子':'画面句')}
    // 尽力同步原文同一句；同步不了就明示，不整段替换原文
    if(c.promptText){
      if(c.promptText.includes(sentence)){c.promptText=replaceOneSentence(c.promptText,sentence,fixed).text;changedWhere.push('原文')}
      else syncNote='原文需手动同步：人类面已改，但原文（真正出图的那段）里没有对应句，未做整段替换。';
    }
  }
  c.meta={...(c.meta||{}),checked:true};
  if(syncNote)c.meta.checkSyncNote=syncNote;
  // 采纳改动记一条版本记录（recordVersion 已存在），保留改前快照
  if(typeof recordVersion==='function')recordVersion(c,'体检采纳',`${h.kind}：${h.quote} → ${fixed}`);
  save();renderAll();
  toast('已采纳：只改了命中那一句，其余句子保留'+(syncNote?' · ⚠ '+syncNote:''));
  return {changedWhere,syncNote};
}
