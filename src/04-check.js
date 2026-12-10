// ---------- 可执行性体检（v2.9）----------
// 只报"画不出来"的风险，不评内容好坏。规则优先，结果是可拒绝的建议卡。
// level: high/mid/low；每条 {level, kind, quote, why, fix}
const CHECK_RULES=[
  // v3.11 P1-5：否定规则去误报——删除裸「非」分支（它会命中"非常/并非/不是"等正常词），
  // 只保留明确的"禁止画某物"结构；"并非/不是"整体不再命中。
  {kind:'negation', level:'high', re:/(没有|不要|不含|无[一人]|别画)/g,
    why:'否定句模型基本不抑制，反而可能把被否定的东西画出来',
    // v3.0 修复：不再把被排除物留在正文（旧模板"空荡的帽子"仍含帽子，方向正相反）
    fix:s=>s.replace(/(没有|不要|不含|别画)([\u4e00-\u9fa5]{1,8})/g,'画面里只留干净的空处')},
  // v3.11 P1-5 + v3.12 观察项：比喻规则排除非比喻用法——「好像/画像/偶像/雕像/图像/想象/头像/塑像/蜡像/铜像/石像」等词里的"像"不是比喻。
  {kind:'simile', level:'high', re:/(?<![好画偶神影图雕想头塑蜡铜石陶泥])像|仿佛|宛如|好似|犹如|如同/g,
    why:'比喻会被字面化——喻体会被画成真物体',
    // v3.0 修复：旧模板只加"般的质感"、喻体仍在；这里整段删掉比喻，落回可见属性
    fix:s=>s.replace(/(?<![好画偶神影图雕想头塑蜡铜石陶泥])(像|仿佛|宛如|好似|犹如|如同)[^，。；]{1,16}/g,'轮廓清楚、质地可辨')},
  {kind:'abstract', level:'high', re:/(孤独|救赎|命运|悲伤|希望|自由|正义|永恒|虚无)的?(人|身影|女孩|男孩|脸)?/g,
    why:'抽象词不能当主体，模型无从画起',
    fix:s=>s.replace(/孤独的人|孤独的身影|悲伤的脸/g,'独自坐着、垂着眼的人')},
  {kind:'medium', level:'high', re:/(摄影.{0,6}(水彩|油画|3D|动漫)|水彩.{0,6}(摄影|3D)|写实.{0,4}卡通)/g,
    why:'同一提示里多个媒介大类会互相打架',
    fix:s=>s.replace(/(摄影|水彩|油画|3D|动漫)(风格|感)?\s*[+和、]\s*(摄影|水彩|油画|3D|动漫)/,'$1')},
  {kind:'persona', level:'high', re:/(莎士比亚|宫崎骏|梵高|皮克斯|迪士尼|卓别林)/g,
    why:'在世艺术家/IP/品牌名会被拒或画不准',
    // v3.0 修复：旧模板拼出"具有的版本"病句；换成可画的风格特征描述
    fix:s=>s.replace(/宫崎骏(风格|风)?/g,'柔和的手绘动画质感')
            .replace(/梵高(风格|风)?/g,'浓烈的笔触与鲜明的色彩')
            .replace(/皮克斯(风格|风)?/g,'圆润的三维动画质感')
            .replace(/迪士尼(风格|风)?/g,'明快的动画质感')
            .replace(/莎士比亚(风格|风)?/g,'古典戏剧化的服装与氛围')
            .replace(/卓别林(风格|风)?/g,'黑白默片时代的礼帽与手杖')},
  {kind:'process', level:'mid', re:/(变成|化为|逐渐|慢慢|四季|轮替|节律|同步|从.{1,8}到.{1,8})/g,
    why:'静图只有一个瞬间，过程/变化画不出来',
    fix:s=>s.replace(/(逐渐|慢慢)/g,'）。定格在').replace(/(变成|化为)/g,'已是')},
  {kind:'overload', level:'mid', re:/(\d+[个座只条张辆]|三座|十只|三只|四[个座只条]|五[个座只条]|六[个座只条]|七[个座只条]|八[个座只条]|九[个座只条]|十[个座只条]|几十[个座只条]|数[个座只条])/g,
    why:'多主体与精确计数容易糊成一坨或数错（含中文数字写法）',
    fix:s=>s.replace(/(\d+)([个座只条张辆])/g,(m,n,u)=>+n>=4?('一群'):m)
            .replace(/(三|四|五|六|七|八|九|十|几十)([个座只条张辆])/g,'一群')
            .replace(/数([个座只条张辆])/g,'一群')},
  {kind:'cause', level:'mid', re:/(因为|为了|所以|她心想|她记得|他明白|意识到)/g,
    why:'因果/心理从句是模型画不出的累赘，会稀释权重',
    fix:s=>s.replace(/(因为|为了|所以)[^，。]{1,20}[，。]/g,'').replace(/(她心想|她记得|他明白|意识到)[^，。]{1,20}/g,'')},
  {kind:'effect', level:'mid', re:/(光环|辉光|光晕|粒子光效|体积光|圣光|发光轮廓|光柱|bling|glow|bloom)/gi,
    why:'难实现特效：光环/辉光/粒子光效等常被模型加得过火或画崩（第二轮模型评审的主要失分点）',
    fix:s=>s.replace(/(光环|辉光|光晕|粒子光效|体积光|圣光|发光轮廓|光柱|glow|bloom)/gi,'清晰的自然光')},
  {kind:'sense', level:'low', re:/(发出声响|响声|气味|香|味道|声音|轰鸣|低语|钟声|铃声|歌声|脚步声|涛声|雷声|焦味|腥味|刺鼻)/g,
    why:'非视觉感官大概率是死词（可能承载氛围，开放项；材质/触感是可见属性，不在打击面）',
    // v3.1 修复：旧模板把"钟声/铃声/脚步声"一律换成"轻磕墙面"、气味换成"悬浮细屑"，
    // 都是与原句无关的物件（语义不成立）。现在按子类分别处理：能给出贴合的可见"声源/痕迹"
    // 才给替换；泛化的声音/气味词无稳定对应，明确建议删除，绝不发明无关人物或动作。
    fix:s=>{
      let t=s;
      // 声音类 → 可见的"发声之物"，与原词同源（不再张冠李戴）
      const sound={'钟声':'悬着的一口铜钟','铃声':'一只轻轻摇晃的铃铛','歌声':'张口歌唱的人',
        '脚步声':'一串浅浅的脚印','涛声':'翻涌的浪','雷声':'划过的闪电与低垂的乌云',
        '低语':'俯身贴近、嘴唇微动的两人','轰鸣':'剧烈震动的金属结构'};
      for(const k in sound)t=t.split(k).join(sound[k]);
      // 气味类 → 可见的"来源/痕迹"
      const smell={'焦味':'焦黑冒烟的物体','腥味':'湿润泛红的痕迹','刺鼻':'浓烈呛人的烟雾'};
      for(const k in smell)t=t.split(k).join(smell[k]);
      // 泛化词无稳定可见对应：明确建议删除，不发明无关物件
      t=t.replace(/发出声响|响声|声音|气味|香|味道/g,'建议删除这处非视觉描写');
      return t.replace(/\s{2,}/g,' ').trim();
    }},
  {kind:'praise', level:'low', re:/(绝美|震撼|令人窒息|美轮美奂|极致|jaw.?dropping)/gi,
    why:'质量赞美词不增加画面信息（可删）',
    // v3.1 修复：删除赞美词时连同其后紧跟的"的"一起吃掉（"绝美震撼的画面"→"画面"），
    // 再清掉悬空的"的"、多余标点与空白，不留"，的画面"这类病句。
    fix:s=>s.replace(/(绝美|震撼|令人窒息|美轮美奂|极致|jaw.?dropping)\s*的?/gi,'')
            .replace(/^\s*的\s*|\s*的\s*$/g,'')
            .replace(/\s{2,}/g,' ').trim()
            .replace(/^[，、。\s]+|[，、。\s]+$/g,'')},
  // v3.13 注脚兜底（审计建议5）：机器面命中引号字面串 /「写着|写有…字」/「显示着…信息|时间|日期」句式且用户未要求画面文字时
  // 出声提示、可一键删改该句。gate:'noText' 表示仅 c.wantsText!==true 时生效（用户明确要求文字时不打扰）。
  // 注意：这里只删掉字面串/句式、保留载体形态，绝不往正文尾巴补「无文字」守卫（会与已写字自相矛盾）。
  // v3.14 F 项：禁止对象从"字面串"扩到"指定某表面显示某类信息内容"。
  // 载体本身不拦截（硬线1）：只有动词后接「信息/时刻表/价格/金额/介绍/菜单/班次…」等信息类词才命中；
  // 「墙上贴着一张褪色的海报」这类只写载体形态的句子不含信息词，不误报。
  {kind:'screenText', level:'mid', gate:'noText',
    re:/(写着|写有|印着|标着|题着)[^，。；]{0,24}(字样|字)|(显示着|显示出|显示|贴着)[^，。；]{0,24}(信息|时刻表|价格|金额|介绍|菜单|班次|时间|日期|时刻|目的地|到发信息)((和|与|、|及)(信息|时刻表|价格|金额|介绍|菜单|班次|时间|日期|时刻|目的地))?|[「『"“][^」』"”]{1,12}[」』"”]/g,
    why:'默认不发明可读文字：模型会把字面串/屏幕上的信息内容直接画成字，容易糊；如非用户明确要求，建议只保留载体形态、删掉显示的信息内容',
    fix:s=>s
      .replace(/(用[^，。；]{0,6}?(字体|字)?\s*)?(写着|写有|印着|标着|题着)[^，。；]{0,24}(字样|字)/g,'')
      .replace(/(显示着|显示出|显示|贴着)[^，。；]{0,24}(信息|时刻表|价格|金额|介绍|菜单|班次|时间|日期|时刻|目的地|到发信息)((和|与|、|及)(信息|时刻表|价格|金额|介绍|菜单|班次|时间|日期|时刻|目的地))?/g,'')
      .replace(/[「『"“][^」』"”]{1,12}[」』"”]\s*(几个字|的字样|字样)?/g,'')
      .replace(/[，,]{2,}/g,',').replace(/\s{2,}/g,' ').trim()
      .replace(/^[，、。\s]+|[，、。\s]+$/g,'')}
];
// v3.11 P0-3：把一段文本切成句子数组（按中英文句末标点），保留标点，供"只替换命中那一句"。
function splitSentences(text){return String(text||'').split(/(?<=[。！？!?；;])|\n+/).filter(s=>s.trim())}
function checkCard(c){
  ensureLayers(c);
  // v3.11 P0-3：以最终送去出图的原文 promptText 为主，人类面（钩子/画面句）为辅；原文缺失时回退现状 prose。
  // 分字段检查，命中落在哪一段就记 scope，采纳时只改那一句、并同步原文对应片段。
  const main=String(c.promptText||'').trim();
  const scopes=[];
  if(main)scopes.push({scope:'promptText',text:main});
  scopes.push({scope:'image',text:String(c.layers.image||'')});
  scopes.push({scope:'hook',text:String(c.layers.hook||'')});
  if(!main)scopes.push({scope:'prose',text:String(c.prose||'')});
  const hits=[];
  // v3.15 F 项：同批/近窗多卡连续套同一「前景…中景…背景」版式时出声提示（只提示，不自动改写）
  const layoutHit=layoutRepeatHit(c);
  if(layoutHit)hits.push(layoutHit);
  for(const sc of scopes){
    const text=sc.text;if(!text)continue;
    for(const r of CHECK_RULES){
    // v3.13：noText 门控——仅当用户未明确要求画面文字时才提示（c.wantsText=true 时不打扰）。
    if(r.gate==='noText'&&c&&c.wantsText===true)continue;
    r.re.lastIndex=0;
    const m=text.match(r.re);
    if(!m)continue;
    const quote=m[0].slice(0,24);
    // v3.11 P0-3：记住命中所在整句与所属字段，采纳时只替换这一句。
    const sentence=(splitSentences(text).find(s=>s.includes(m[0]))||m[0]);
    let fix=r.fix(m[0]).trim();
    if(!fix||fix===m[0])fix=r.fix(sentence).trim()||'（建议改写为可见的物象与动作）';
    // v3.0：高等级命中先用规则模板打底，随后由 enrichCheckLLM 尝试换成模型改写；
    // 中低等级沿用模板。fixSrc 让改写来源对用户诚实可见。
    hits.push({level:r.level,kind:r.kind,quote,why:r.why,fix,fixSrc:'template',needsLLM:r.level==='high',scope:sc.scope,sentence,fixedSentence:r.fix(sentence).trim()||fix});
  }
  }
  // v3.4.1：文字超长——软目标按滑条 1.5 倍判；档案 maxWords 是另一层硬上限，两者都超才硬提示
  const cx=COMPLEXITY[currentComplexity()];
  const target=currentWordTarget();
  const imgLen=(c.layers&&c.layers.image||'').replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g,'').length;
  const pfImg=matchProfile(S.imgModel);
  const hardLimit=pfImg&&pfImg.maxWords?pfImg.maxWords:0;
  const softLong=imgLen>Math.round(target*1.5);
  const hardLong=hardLimit>0&&imgLen>hardLimit;
  if(softLong||hardLong){
    hits.push({level:hardLong?'high':'mid',kind:'textlen',quote:(c.layers.image||'').slice(0,24),
      why:hardLong
        ?`已超过「${pfImg.model}」档案的硬上限 ${hardLimit} 词，模型很可能读不全后半段。`
        :`画面句目标约 ${target} 字（软目标，不是硬约束）；这句 ${imgLen} 字偏长，后半段可能被忽略。`,
      fix:hardLong
        ?`压到 ${hardLimit} 词内：主体动作 → 一处空间 → 一处光线，删掉次要元素；卡面原文不会被截断，这里只给建议。`
        :`可压到约 ${target} 字：主体动作 → 一处空间 → 一处光线，删掉次要元素；不压也行，卡面不会截断。`,
      fixSrc:'template',needsLLM:false});
  }
  const tagN=c.layers&&c.layers.tags?Object.values(c.layers.tags).filter(Boolean).length:0;
  if(tagN>cx.maxTags){
      hits.push({level:'mid',kind:'complexity',quote:`画面元素标签 ${tagN} 个`,
        why:`「${cx.name}」档建议最多 ${cx.maxTags} 个画面元素标签，多了会稀释模型注意力。`,
      fix:`只保留最关键的 ${cx.maxTags} 个标签（风格/构图/色调/光线里挑）。`,fixSrc:'template',needsLLM:false});
  }
  // v3.4：模型档案门控弱项——只取 confidence high/mid，中性措辞；low 只在档案页展示，不进体检
  const pf=matchProfile(S.imgModel);
  if(pf){
    (pf.weaknesses||[]).forEach(w=>{
      if(!['high','mid'].includes(w.confidence))return;
      hits.push({level:'low',kind:'profile',quote:(w.claim||'').slice(0,24),
        why:`你的模型档案提示（来源：${pf.model} · ${w.source||'未标来源'}）：${w.claim}。这是模型特性提醒，不是写法错误。`,
        fix:'按你的模型实测判断即可；需要时可在设置里调整该模型的档案。',fixSrc:'template',needsLLM:false});
    });
  }
  // v3.5：方言体检——目标已选且卡可信度≥中才出中性提示；低可信/通用版不出（沿用模型门控规矩）
  const dTarget=resolveDialectCard(ui.copyTarget||S.copyTarget);
  if(dTarget&&dTarget.dialect&&['high','mid'].includes(dTarget.dialect.confidence)){
    const d=dTarget.dialect;
    // ①画面文字内容：钩子/画面里引号内的文字，或 constraint 提及的文字，字数 > textCeiling
    if(d.textCeiling){
      const quoted=[];const src=c.layers?(String(c.layers.hook||'')+String(c.layers.image||'')):'';
      const qRe=/[「『"“]([^」』"”]{1,80})[」』"”]/g;let mq;
      while((mq=qRe.exec(src)))quoted.push(mq[1]);
      const consText=(c.machine&&c.machine.constraint)||'';
      const textBits=[...quoted,consText].filter(Boolean).join('');
      if(promptUnits(textBits)>d.textCeiling){
        hits.push({level:'low',kind:'dialectText',quote:textBits.slice(0,24),
          why:`给「${dTarget.model}」用的话，这个模型画面文字可靠上限约 ${d.textCeiling} 字，这张卡里的文字可能糊。`,
          fix:'把要出现在画面里的文字压短（只留关键词），或改到画面外用说明写。',fixSrc:'template',needsLLM:false});
      }
    }
    // ②权重语法混入不吃它的家族（prose/flags）
    const machineStr=JSON.stringify(c.machine||{});
    if(['prose','flags'].includes(d.family)&&/\([^)]*:\s*1\.[0-9]+\)/.test(machineStr)){
      hits.push({level:'low',kind:'dialectWeight',quote:'(词:1.3)',
        why:`「${dTarget.model}」按 ${DIALECT_FAM_CN[d.family]} 写法读提示词，不认 (词:1.3) 这种权重语法，复制时建议展开。`,
        fix:'把权重语法改写成普通描述，重要信息直接放前面。',fixSrc:'template',needsLLM:false});
    }
  }
  const order={high:0,mid:1,low:2};
  hits.sort((a,b)=>order[a.level]-order[b.level]);
  return hits;
}
// v3.0：高等级命中的改写走一次 LLM 重写（检测仍是规则、零成本；只有生成改写文案用模型）。
// 改写要求写进指令：否定项搬负向或改成正向空缺、专名换成可画的风格特征、比喻拆成可见属性。
// 演示模式/调用失败：fixSrc=unavailable，改写位诚实标注，绝不拿模板冒充模型改写。
async function enrichCheckLLM(id){
  const hits=ui.checkHits[id]||[];
  const high=hits.map((h,i)=>({h,i})).filter(x=>x.h.needsLLM);
  if(!high.length)return;
  const rc=rvCfg();
  if(!(S.mode==='api'&&(rc.key||langBackupReady()))){
    high.forEach(({h})=>h.fixSrc='unavailable');
    renderCards();return;
  }
  const c=P().cards.find(x=>x.id===id);if(!c)return;
  const items=high.map(({h},j)=>`${j+1}. [${h.kind}] 「${h.quote}」 —— ${h.why}`).join('\n');
  const user=`下面是一张概念卡的可执行性体检结果。请为每一条风险各给一句改写，把有问题的句子改成"能画出来"的写法。\n改写铁律：\n- 否定句：不要把被否定的东西留在正文；改成正向的空缺描述（空着/裸露/干净的空处）或可画的正向替代表述。\n- 专名/IP：换成可画的风格特征描述（笔触、色调、质感、服装），不要出现人名或品牌。\n- 比喻：拆成可见属性（形体、质感、颜色、光线），不要出现"像/仿佛"和喻体。\n- 抽象词作主体：落到可见的人物姿态或物件代理。\n只输出与风险条数相同的改写句，每句一行，不要编号、不要解释、不要加引号。\n\n概念卡：${c.prose}\n风险条：\n${items}`;
  try{
    const {data}=await routeReviewChat((model,base)=>({
      model,messages:[{role:'system',content:plainSystemBody('你是生图提示词编辑，只把难画的写法改成能画出来的可见描述。',model,base)},{role:'user',content:user}],...extraChatParams(model)
    }));
    const lines=(data.choices[0].message.content||'').split('\n').map(x=>x.trim()).filter(Boolean);
    high.forEach(({h},j)=>{
      if(lines[j]){h.fix=lines[j].replace(/^[\d.、)]+\s*/,'').slice(0,90);h.fixSrc='llm'}
      else h.fixSrc='unavailable';
    });
  }catch(e){
    high.forEach(({h})=>h.fixSrc='unavailable');
  }
  renderCards();
}
// 复盘/体检 LLM 调用：复用语言段时走同一主备路由；独立复盘 API 本轮不配主备，按现有方式单次请求。
async function routeReviewChat(makeBody){
  if(S.rvReuse)return await routeChat(makeBody);
  const rc=rvCfg();
  if(!rc.base||!rc.key||!rc.model)throw new Error('复盘 API 未配置完整（Base URL / Key / 模型名）');
  const res=await timedFetch(rc.base.replace(/\/$/,'')+'/chat/completions',{
    method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+rc.key},
    body:JSON.stringify(makeBody(rc.model,rc.base))
  });
  const data=await res.json();
  const usage=extractUsage(data);accumulateUsage('review',rc.model,usage);
  return {data,cfg:rc,usage,switched:false};
}
