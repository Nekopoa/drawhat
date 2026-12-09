// ===== v3.7 方言卡按版本重建（初值照《方言卡调研附录_v2》，2026-12-08 调研）=====
// 顶层 family=llm/clip/midjourney（读提示词家族，供旧兜底）；dialect.family=prose/tags/flags/hybrid（出口编译骨架）。
// encoderFamily 更细（vlm-prose/t5-prose/clip-tags/hybrid/flags/json），供写作注脚与体检用，不改编译骨架。
// negative=dialect.negative（怎么处理：separate/flag/positive/none）；negativeKind（能不能用：native/ignored/rejected）。
const DIALECT_SOURCE='官方指南/社区速查卡（见方言卡调研附录 v2）';
const VC_SRC='方言卡调研附录 v2（2026-12-08）';
// v3.13 注脚重写（依据《prompt-audit-文字问题_2026-12-08》结论1/2+建议1/2/3/5/6 与《优秀提示词调研_2026-12-08》§二）：
// 涉画面文字一律改条件句——默认不发明可读文字；涉文字句必含「仅当用户明确要求」。
// 文字载体（招牌/屏幕/名牌）不拦截（已定口径），只管字面内容默认不写。
const WN={
  // Seedream：结构按官方口径「主体+行为+环境连贯成句、美学短语附后」重写，删自创的「文字与保留项」默认节；
  // v3.14 D 项：用途从默认动作改条件式——仅用户已点选用途时才把用途与主体置前，未选不写、写卡模型不得自拟用途。
  // 专业术语用源语言、简洁胜堆砌；≤300 汉字口径见 seedream-55 卡 lengthCeiling。
  seedream:'主体 + 行为 + 环境连贯成句，美学短语（风格/色彩/光影/构图）附后；重要信息靠前（后半段权重下降）；仅当用户已点选具体用途时，才把用途与主体一起置前（条件成立才做），用户未点选用途时不写用途、也不要自拟用途；专业术语用其源语言（英文术语响应更准）；简洁精确胜于华丽辞藻堆砌；保留项按需出现；仅当用户明确要求画面文字时，才用双引号写明内容、位置与字体，用户没有明确要求时不写任何可读文字；中英皆可；比例走参数、不写进正文；负面写成正文尾一句简短排除句。',
  // Qwen：删文末悬空「；」（调研 §二数据质量项）；补写卡检查清单（单主动作/点名光源/词序复述不用权重语法）。
  qwen:'中文散文句，不要 Markdown；物件类型与主体置前；数量用中文文字不用阿拉伯数字；写卡前自查：一个主动作、1–2 个点名光源并写方向、强调靠词序与复述不用 (词:权重) 语法；仅当用户明确要求画面文字时，才用引号逐串写明内容、位置、字体与颜色，用户没有明确要求时不写任何可读文字',
  // GPT：补短标签分段、人物写法细则、原文宁可分两轮迭代（调研 §二 GPT 行）。
  gpt:'指令／简报体，不是关键词；顺序：场景→主体→关键细节→约束；复杂请求可用短标签分段或换行，不必一整段；人物写法：身体取景、相对尺度、视线、与物体的互动逐项写清；原文宁可分两轮迭代、单点小改，不一次塞满；无负面字段，把否定写成 "no watermark" 式约束句；仅当用户明确要求画面文字时，才用引号或全大写并注明字体大小、颜色与位置，用户没有明确要求时不写任何可读文字；比例走 size 参数。',
  // Nano Banana：v3.14 E 项——官方五段公式是「推荐结构」不是硬顺序，软化「顺序固定」；补「简单图 1–3 句足够」。
  nano:'叙事散文「描述场景，别列关键词」；官方建议的五段公式 Subject + Action + Location/context + Composition + Style 是推荐结构、供参考，不必逐段照抄或锁定顺序，按画面需要可灵活增删合并；简单图 1–3 句足够，长结构化提示只留给确实需要大面积排版的场景；语义负面（写正向的空缺，不写 no X）；写成连贯段落；比例走 image_config 参数。',
  // FLUX.3：补风格开篇法与相机模拟具体参数；FLUX.2 补 JSON 字段名与 hex 绑定物体；FLUX.1 补官方结构公式。
  flux3:'短提示起步，模型内部会自动扩写；只写需要控制的细节；风格开篇法：第一句先定媒介与观感，再写内容；相机模拟写具体参数（机型/胶片型号与其颗粒、色偏、闪光感）；无负面／seed／guidance 字段，别写权重语法；可附 bbox 元素表布局。',
  flux2:'30–80 词散文+细节；支持 JSON 结构化，字段名用 scene / subjects / style / color_palette / lighting / camera；hex 颜色要绑定到具体物体（如「只把其中一只鸟改成 #e01075」）；Klein 版无扩写，写什么得什么；权重语法无效。',
  flux1:'T5 编码器，30–80 词甜区；短句英文为主；结构公式 [Subject] + [Action] + [Style] + [Context] + [Lighting] + [Technical]；光线是对质量影响最大的一项，写具体；别堆质量词；权重语法无效。',
  // MJ：文字必须双引号（单引号无效、只放单词或短语）；补七要素缺项检查表与「--no 是压权重不是删除」。
  // ⚠️ V8 的 --q 存废冲突未裁定，卡上维持现状（见交付说明）。
  mj:'短中句散文在前、参数在尾，参数后不许再有正文；七要素缺项检查表（Subject/Medium/Environment/Lighting/Color/Mood/Composition）；仅当用户明确要求画面文字时，文字才入画且必须用双引号、单引号无效、只放单词或短语，用户没有明确要求时不写任何可读文字；--no 为逗号表，且是压权重不是删除，关键排除项别只靠它。',
  // SDXL：体检话术改硬——77 token 是含起止标记的硬窗口，超限段落元素等于没写。
  sdxl:'标签／短语逗号堆叠，质量词有效，(词:1.3) 权重语法可用；双 CLIP 各 77 token（含起止标记的硬窗口，超限段落的元素等于没写），主体词进前段；负面单独且承重。',
  // SD 3.5：补「T5 段装散文、CLIP 段装主体词」双段分工。
  sd35:'散文+标签混合：T5 段装散文、CLIP 段装主体词，主体词须进前 77 CLIP token；T5 甜区≤256 token；负面保留但优先用正文具体化。',
  // Ideogram：文字元素只在用户要求时进 JSON，字段名按调研 §二 Ideogram 行细化。
  ideogram:'结构化 JSON（描述+风格+元素 bbox）；重要元素置前；纯文本会被 Magic Prompt 改写成 JSON；文字能力强，但仅当用户明确要求画面文字时才加入 text 元素，格式 {"type":"text","bbox":[…],"text":"literal","desc":"…"}，须写明字面内容与 bbox，用户没有明确要求时 JSON 里不放 text 元素。',
  // v3.14 G 项：风格以参数/UI 为正道、文本主体先行；仅无风格参数可用时才用官方风格先行文本式。
  recraft:'逗号序散文，前重后轻；V4 起无负面字段，写正向；调色走 controls.colors 参数而非正文；风格以参数 / UI 设置为正道，文本保持主体先行；仅当无风格参数可用时，才用官方的风格先行文本式「A <style> of <content>…」。',
  // Imagen：v3.14 E 项——「≥30 词压制改写器」改条件表述，标明仅在该平台自动改写机制开启时有意义。
  imagen:'主体→环境→风格散文；480 token 上限；可参照官方摄影分支细化词表写镜头、光线、人像参数；仅当该平台默认的自动改写器处于开启状态时，把提示写到 ≥30 词才可压制它（改写器关闭时这条无意义，不必为凑词数拉长）；仅当用户明确要求画面文字时文字才入画，上限 ≤25 字符、≤3 短语，用户没有明确要求时不写任何可读文字；负面不支持，写正向；比例走参数。'
};
// 紧凑构造：o.d 为方言段差异，inherits 指向父卡 id（解析时只补缺字段）。
function mkProfile(o){
  const d=o.d||{};
  return {
    id:o.id, builtin:true, source:'内置版本方言卡 · '+(d.source||VC_SRC), createdAt:0,
    profileVer:1, model:o.model, vendor:o.vendor||'', version:o.version||'', match:o.match||[o.model.toLowerCase()],
    family:o.family||'llm', readLength:o.readLength||'medium', maxWords:o.maxWords||150,
    style:o.style||'sentences', leadWeight:o.leadWeight||'high',
    negative:d.negative||'none', chinese:o.chinese||'unknown', textRender:o.textRender||'weak',
    complexityDefault:o.complexityDefault||2,
    dialect:{
      family:d.family||'prose', encoderFamily:d.encoderFamily||'vlm-prose',
      negative:d.negative||'none', negativeKind:d.negativeKind||'native',
      rewriter:d.rewriter||'none', transparency:d.transparency||'no',
      lengthCeiling:d.lengthCeiling||'', textCeiling:(d.textCeiling===undefined?null:d.textCeiling),
      langPref:d.langPref||'either', suffix:d.suffix||'', structure:d.structure||'',
      writeNote:d.writeNote||'', vendor:o.vendor||'', version:o.version||'', inherits:o.inherits||null,
      source:d.source||VC_SRC, checkedAt:d.checkedAt||'2026-12-08', confidence:d.confidence||'low',
      maxWords:o.maxWords||150
    },
    strengths:o.strengths||[], weaknesses:o.weaknesses||[], wasted:o.wasted||[],
    notes:o.notes||'', deprecated:!!o.deprecated, researchedBy:'汇总，2026-12-08'
  };
}
const VERSION_CARDS=[
  // —— Seedream（字节）——
  mkProfile({id:'seedream-55',model:'Seedream 5.5',vendor:'Seedream',version:'5.5',match:['seedream 5.5','seedream5.5','doubao-seedream-5-5'],family:'llm',maxWords:600,chinese:'good',textRender:'weak',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'none',negativeKind:'ignored',rewriter:'optional',transparency:'conditional',lengthCeiling:'<600 英文词 / ≤300 汉字',langPref:'zh',writeNote:WN.seedream,confidence:'low',structure:'主体+行为+环境连贯成句、美学短语附后，比例走参数'}}),
  mkProfile({id:'seedream-45',model:'Seedream 4.5',vendor:'Seedream',version:'4.5',match:['seedream 4.5','seedream4.5','doubao-seedream-4-5'],family:'llm',maxWords:100,inherits:'seedream-55',
    d:{lengthCeiling:'30–100 词',transparency:'no',writeNote:WN.seedream+' 主体+风格+构图+光线+技术参数，海报级可读、4K 原生。',confidence:'low'}}),
  mkProfile({id:'seedream-40',model:'Seedream 4.0',vendor:'Seedream',version:'4.0',match:['seedream 4.0','seedream4.0'],family:'llm',maxWords:80,inherits:'seedream-55',
    d:{lengthCeiling:'20–80 词',transparency:'no',textCeiling:20,writeNote:WN.seedream+' 短而简单优于长，复杂文字不行、2K 上限。',confidence:'low'}}),
  // —— Qwen-Image（阿里）——
  mkProfile({id:'qwen-30',model:'Qwen-Image 3.0',vendor:'Qwen-Image',version:'3.0',match:['qwen-image 3.0','qwen image 3','qwen-image3'],family:'llm',maxWords:4500,chinese:'good',textRender:'strong',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'none',negativeKind:'ignored',rewriter:'default-on',transparency:'no',lengthCeiling:'4500 token',textCeiling:10,langPref:'zh',writeNote:WN.qwen,confidence:'low',structure:'无公开指南，按通用写法；平台改写器默认开'}}),
  mkProfile({id:'qwen-21',model:'Qwen-Image 2.1',vendor:'Qwen-Image',version:'2.1',match:['qwen-image 2.1','qwen image 2.1','wanx2.1','通义 2.1'],family:'llm',maxWords:150,inherits:'qwen-30',
    d:{lengthCeiling:'散文句',transparency:'yes',rewriter:'none',writeNote:WN.qwen+' CFG≈1 时负面无效（社区实测 CFG≈3 可用，按忽略编译并注明条件），原生 2K、真 RGBA。',confidence:'mid'}}),
  mkProfile({id:'qwen-2512',model:'Qwen-Image 2512',vendor:'Qwen-Image',version:'2512',match:['qwen-image 2512','qwen 2512'],family:'llm',maxWords:200,inherits:'qwen-30',
    d:{lengthCeiling:'约 200 词',negative:'separate',negativeKind:'native',rewriter:'none',transparency:'no',writeNote:WN.qwen+' 幻灯片／海报／多面板，EN+CN 强；官方负面词针对「AI 感」。',confidence:'mid'}}),
  // —— GPT Image（OpenAI）——
  mkProfile({id:'gpt-image-26',model:'GPT Image 2.6',vendor:'GPT Image',version:'2.6',match:['gpt-image-2.6','gpt image 2.6','gpt-image-2'],family:'llm',maxWords:700,chinese:'good',textRender:'mid',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'none',negativeKind:'ignored',rewriter:'none',transparency:'yes',lengthCeiling:'≤7000 字符',langPref:'either',writeNote:WN.gpt,confidence:'mid',structure:'场景→主体→细节→约束；比例走 size 参数'}}),
  mkProfile({id:'gpt-image-25',model:'GPT Image 2.5',vendor:'GPT Image',version:'2.5',match:['gpt-image-2.5','gpt image 2.5'],family:'llm',inherits:'gpt-image-26',
    d:{lengthCeiling:'同 2 家族',transparency:'yes',writeNote:WN.gpt,confidence:'low',structure:'继承 2.6 语法，透明支持有冲突报道（标中偏低）'}}),
  mkProfile({id:'gpt-image-15',model:'GPT Image 1.5',vendor:'GPT Image',version:'1.5',match:['gpt-image-1.5','gpt image 1.5'],family:'llm',inherits:'gpt-image-26',
    d:{lengthCeiling:'≤7000 字符',textCeiling:60,transparency:'yes',writeNote:WN.gpt+' 尺寸仅 1024×1024／1024×1536／1536×1024／auto。',confidence:'low'}}),
  mkProfile({id:'gpt-image-1',model:'GPT Image 1',vendor:'GPT Image',version:'1',match:['gpt-image-1','gpt image 1','gptimage'],family:'llm',inherits:'gpt-image-26',
    d:{textCeiling:50,transparency:'yes',writeNote:WN.gpt+' 尺寸仅 1024×1024／1024×1536／1536×1024／auto。',confidence:'low'}}),
  // —— Nano Banana（Google Gemini 生图）——
  mkProfile({id:'nano-21',model:'Nano Banana 2.1',vendor:'Nano Banana',version:'2.1',match:['nano banana 2.1','nano banana','nanobanana','gemini 3.6 flash image'],family:'llm',maxWords:150,chinese:'good',textRender:'mid',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'positive',negativeKind:'ignored',rewriter:'optional',transparency:'no',lengthCeiling:'叙事段落',langPref:'either',writeNote:WN.nano+' Gemini 3.6 Flash 图，14 种比例、1K/2K/4K，官方推荐默认。',confidence:'mid'}}),
  mkProfile({id:'nano-pro',model:'Nano Banana Pro',vendor:'Nano Banana',version:'Pro',match:['nano banana pro','gemini 3 pro image'],family:'llm',inherits:'nano-21',
    d:{lengthCeiling:'段落级',textCeiling:96,writeNote:WN.nano+' Gemini 3 Pro 图，10 种比例、1K/2K/4K；段落级文字约 94–96%、多语言；可带镜头／光线／事实约束段。',confidence:'mid'}}),
  mkProfile({id:'nano-2',model:'Nano Banana 2（已弃用）',vendor:'Nano Banana',version:'2',match:['nano banana 2','gemini 3.1 flash image'],family:'llm',inherits:'nano-21',deprecated:true,
    d:{lengthCeiling:'叙事段落',textCeiling:50,writeNote:WN.nano+' API 已于 2026-10 弃用，卡保留供老项目，勿用于新接入。',confidence:'mid'}}),
  mkProfile({id:'nano-1',model:'Nano Banana 初代',vendor:'Nano Banana',version:'初代',match:['nano banana 初代','gemini 2.5 flash image'],family:'llm',inherits:'nano-21',
    d:{lengthCeiling:'短段落',textCeiling:3,writeNote:WN.nano+' 2.5 Flash 图，10 种比例、仅 1024px；早期版本忽略 API 比例配置（历史坑）。',confidence:'mid'}}),
  // —— FLUX（BFL）——
  mkProfile({id:'flux-3',model:'FLUX 3 Image',vendor:'FLUX',version:'3',match:['flux 3','flux.3','flux3'],family:'llm',maxWords:60,chinese:'weak',textRender:'weak',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'positive',negativeKind:'ignored',rewriter:'default-on',transparency:'no',lengthCeiling:'短提示起步',langPref:'en',writeNote:WN.flux3,confidence:'low',structure:'内部自动扩写，只写要控制的'}}),
  mkProfile({id:'flux-2-pro',model:'FLUX.2 Pro / Max',vendor:'FLUX',version:'2 Pro/Max',match:['flux.2 pro','flux.2 max','flux 2 pro'],family:'llm',maxWords:80,inherits:'flux-3',
    d:{lengthCeiling:'30–80 词',rewriter:'none',writeNote:WN.flux2,confidence:'mid'}}),
  mkProfile({id:'flux-2-klein',model:'FLUX.2 Klein',vendor:'FLUX',version:'2 Klein',match:['flux.2 klein','flux klein'],family:'llm',inherits:'flux-3',
    d:{lengthCeiling:'叙事散文',rewriter:'none',writeNote:WN.flux2+' 结尾可附 Style/Mood 行；无 prompt upsampling。',confidence:'mid'}}),
  mkProfile({id:'flux-1-dev',model:'FLUX.1 Dev',vendor:'FLUX',version:'1 Dev',match:['flux.1 dev','flux dev'],family:'llm',maxWords:80,inherits:'flux-3',
    d:{lengthCeiling:'T5 512 token',rewriter:'none',writeNote:WN.flux1+' guidance≈3.5。',confidence:'mid'}}),
  mkProfile({id:'flux-1-schnell',model:'FLUX.1 Schnell',vendor:'FLUX',version:'1 Schnell',match:['flux.1 schnell','flux schnell','schnell','flux.1','flux'],family:'llm',maxWords:80,inherits:'flux-3',
    d:{lengthCeiling:'T5 256 token',rewriter:'none',writeNote:WN.flux1,confidence:'mid'}}),
  // —— Midjourney ——
  mkProfile({id:'mj-v8',model:'Midjourney V8',vendor:'Midjourney',version:'V8',match:['midjourney v8','mj v8','midjourney','mj','discord'],family:'midjourney',maxWords:80,chinese:'weak',textRender:'weak',
    d:{family:'flags',encoderFamily:'flags',negative:'flag',negativeKind:'native',rewriter:'none',transparency:'no',lengthCeiling:'短中句',textCeiling:10,langPref:'en',suffix:'--ar {ar} --stylize 250',writeNote:WN.mj+' V8：--q、:: 权重、--oref、--cref 已移除，写了静默失效（编译时剔除并提醒）。',confidence:'mid',structure:'短语+参数后置，参数后不接正文'}}),
  mkProfile({id:'mj-v7',model:'Midjourney V7',vendor:'Midjourney',version:'V7',match:['midjourney v7','mj v7'],family:'midjourney',inherits:'mj-v8',
    d:{writeNote:WN.mj+' V7：--oref 可用（独有），:: 已移除，--q 1/2/4 可用。',confidence:'mid'}}),
  mkProfile({id:'mj-v61',model:'Midjourney V6.1',vendor:'Midjourney',version:'V6.1',match:['midjourney v6.1','mj v6'],family:'midjourney',inherits:'mj-v8',
    d:{writeNote:WN.mj+' V6.1：:: 权重、--cref、--q 0.5/1/2 可用。',confidence:'mid'}}),
  // —— Stability ——
  mkProfile({id:'sdxl',model:'SDXL',vendor:'Stability',version:'SDXL',match:['sdxl','sd-xl','stable diffusion xl'],family:'clip',maxWords:80,chinese:'unknown',textRender:'weak',
    d:{family:'tags',encoderFamily:'clip-tags',negative:'separate',negativeKind:'native',rewriter:'none',transparency:'no',lengthCeiling:'双 CLIP 各 77 token',langPref:'en',writeNote:WN.sdxl,confidence:'mid',structure:'标签靠前权重高，超 77 token 分段（只提示不自动切）'}}),
  mkProfile({id:'sd35-large',model:'SD 3.5 Large',vendor:'Stability',version:'3.5 Large',match:['sd 3.5 large','sd3.5 large','sd 3.5','sd3.5','sd3'],family:'llm',maxWords:256,inherits:'sdxl',
    d:{family:'hybrid',encoderFamily:'hybrid',negative:'separate',negativeKind:'native',lengthCeiling:'T5 ≤256 token',writeNote:WN.sd35,confidence:'mid'}}),
  mkProfile({id:'sd35-turbo',model:'SD 3.5 Turbo',vendor:'Stability',version:'3.5 Turbo',match:['sd 3.5 turbo','sd3.5 turbo'],family:'llm',inherits:'sd35-large',
    d:{negative:'none',negativeKind:'ignored',writeNote:WN.sd35+' Turbo：CFG≈1，负面基本无效，按忽略编译。',confidence:'mid'}}),
  // —— 其他 ——
  mkProfile({id:'ideogram-46',model:'Ideogram 4.6',vendor:'Ideogram',version:'4.6',match:['ideogram 4.6','ideogram'],family:'llm',maxWords:200,chinese:'good',textRender:'strong',
    d:{family:'prose',encoderFamily:'json',negative:'none',negativeKind:'ignored',rewriter:'default-on',transparency:'no',lengthCeiling:'≤10000 字符',langPref:'either',writeNote:WN.ideogram,confidence:'low',structure:'结构化 JSON，重要元素置前'}}),
  mkProfile({id:'recraft-v41',model:'Recraft V4.1',vendor:'Recraft',version:'V4.1',match:['recraft v4.1','recraft'],family:'llm',maxWords:150,chinese:'good',textRender:'mid',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'positive',negativeKind:'ignored',rewriter:'none',transparency:'no',lengthCeiling:'逗号序散文',langPref:'either',writeNote:WN.recraft,confidence:'mid',structure:'前重后轻，调色走参数'}}),
  mkProfile({id:'imagen-4',model:'Imagen 4',vendor:'Imagen',version:'4',match:['imagen 4','imagen'],family:'llm',maxWords:480,chinese:'good',textRender:'mid',
    d:{family:'prose',encoderFamily:'vlm-prose',negative:'positive',negativeKind:'ignored',rewriter:'default-on',transparency:'no',lengthCeiling:'≤480 token',textCeiling:25,langPref:'either',writeNote:WN.imagen,confidence:'low',structure:'主体→环境→风格，比例走参数'}})
];
const BUILTIN_PROFILES=VERSION_CARDS;
// v3.7：inherits 解析——父卡字段打底、子卡差异覆盖（只补 dialect 段缺失的新字段，不覆盖已有值）。
function expandInherits(list){
  const byId={};(list||[]).forEach(p=>{if(p&&p.id)byId[p.id]=p});
  const resolve=(p,seen)=>{
    if(!p||!p.dialect||!p.dialect.inherits||seen[p.id])return;
    const par=byId[p.dialect.inherits];if(!par)return;
    seen[p.id]=1;resolve(par,seen);
    const pd=par.dialect||{},cd=p.dialect;
    ['family','encoderFamily','negative','negativeKind','rewriter','transparency','lengthCeiling','textCeiling','langPref','suffix','writeNote','source','checkedAt','confidence','maxWords'].forEach(k=>{
      if(cd[k]===undefined||cd[k]===null||cd[k]==='')cd[k]=pd[k];
    });
  };
  (list||[]).forEach(p=>resolve(p,{}));
  return list;
}
expandInherits(BUILTIN_PROFILES);

// 家族默认：缺项按家族补，不编造来源
const PROFILE_FAMILY_DEFAULT={
  llm:{readLength:'medium',maxWords:120,style:'sentences',leadWeight:'high',negative:'inline',chinese:'unknown',textRender:'weak',complexityDefault:2},
  clip:{readLength:'short',maxWords:80,style:'phrases',leadWeight:'high',negative:'field',chinese:'unknown',textRender:'weak',complexityDefault:1},
  midjourney:{readLength:'short',maxWords:80,style:'phrases',leadWeight:'high',negative:'inline',chinese:'unknown',textRender:'weak',complexityDefault:2}
};
const PROFILE_FIELDS=['family','readLength','maxWords','style','leadWeight','negative','chinese','textRender','complexityDefault'];
// v3.5：按档案顶层 family 推断方言卡默认值（旧档案/自定义档案无 dialect 段时的兜底）
function dialectDefaults(fam){
  if(fam==='midjourney')return {family:'flags',negative:'flag',suffix:'--ar {ar}',langPref:'en'};
  if(fam==='clip')return {family:'tags',negative:'separate',suffix:'',langPref:'en'};
  return {family:'prose',negative:'none',suffix:'',langPref:'either'}; // llm
}
// 规范化 dialect 段。字段缺失不报错、按家族兜底；maxWords 与档案同源（复用档案值，不另设第二套）。
// v3.7：保留版本卡新字段（negativeKind/rewriter/transparency/lengthCeiling/encoderFamily/version/vendor/inherits/writeNote），
//       并按 negativeKind 兜底旧 negative 策略，保证老卡/现翻卡不丢字段。
function normalizeDialect(raw,fam,maxWords){
  const def=dialectDefaults(fam);
  const r=(raw&&typeof raw==='object')?raw:{};
  const fams=['prose','tags','flags','hybrid'];
  const negs=['separate','flag','positive','none'];
  const langs=['zh','en','either'];
  const family=fams.includes(r.family)?r.family:def.family;
  const negative=negs.includes(r.negative)?r.negative:def.negative;
  const langPref=langs.includes(r.langPref)?r.langPref:def.langPref;
  const suffix=typeof r.suffix==='string'?r.suffix:def.suffix;
  const textCeiling=(r.textCeiling===null||r.textCeiling===undefined||r.textCeiling==='')?null
    :(Number.isFinite(+r.textCeiling)&&+r.textCeiling>0?Math.round(+r.textCeiling):null);
  const conf=['high','mid','low'].includes(r.confidence)?r.confidence:'low';
  const nk=['native','ignored','rejected'].includes(r.negativeKind)?r.negativeKind
    :(negative==='flag'||negative==='separate'?'native':negative==='positive'?'ignored':'native');
  const rw=['none','optional','default-on'].includes(r.rewriter)?r.rewriter:'none';
  const tr=['yes','no','conditional'].includes(r.transparency)?r.transparency:'no';
  const enc=['vlm-prose','t5-prose','clip-tags','hybrid','flags','json'].includes(r.encoderFamily)?r.encoderFamily
    :(family==='tags'?'clip-tags':family==='flags'?'flags':family==='hybrid'?'hybrid':'vlm-prose');
  const out={family,negative,suffix,langPref,textCeiling,
    structure:typeof r.structure==='string'?r.structure:'',
    source:typeof r.source==='string'?r.source:'',
    checkedAt:typeof r.checkedAt==='string'?r.checkedAt:'',
    confidence:conf,maxWords:maxWords,
    negativeKind:nk,rewriter:rw,transparency:tr,encoderFamily:enc,
    version:typeof r.version==='string'?r.version:'',
    vendor:typeof r.vendor==='string'?r.vendor:'',
    lengthCeiling:typeof r.lengthCeiling==='string'?r.lengthCeiling:'',
    writeNote:typeof r.writeNote==='string'?r.writeNote:'',
    inherits:typeof r.inherits==='string'?r.inherits:null};
  return out;
}
// 校验必填 + 补全默认。返回 {ok,error,profile}。只接受 profileVer=1、model 非空、match 非空数组、family 合法。
function validateProfile(raw){
  if(!raw||typeof raw!=='object')return {ok:false,error:'档案不是合法的 JSON 对象'};
  if(raw.profileVer!==1)return {ok:false,error:'profileVer 必须是 1（当前只认这个版本）'};
  if(!raw.model||typeof raw.model!=='string'||!raw.model.trim())return {ok:false,error:'model（模型显示名）不能为空'};
  if(!Array.isArray(raw.match)||!raw.match.length)return {ok:false,error:'match（模型名匹配串）至少填一个'};
  const fam=String(raw.family||'').toLowerCase();
  if(!['llm','clip','midjourney'].includes(fam))return {ok:false,error:'family 只能是 llm / clip / midjourney 之一'};
  const def=PROFILE_FAMILY_DEFAULT[fam];
  const pf={...raw,id:raw.id||uid(),builtin:!!raw.builtin,source:raw.source||'调研导入',createdAt:raw.createdAt||Date.now(),
    model:raw.model.trim(),match:raw.match.map(x=>String(x).toLowerCase()),
    family:fam,
    strengths:Array.isArray(raw.strengths)?raw.strengths:[],
    weaknesses:Array.isArray(raw.weaknesses)?raw.weaknesses.filter(w=>w&&w.claim):[],
    wasted:Array.isArray(raw.wasted)?raw.wasted:[],
    notes:typeof raw.notes==='string'?raw.notes:'',researchedBy:raw.researchedBy||''};
  PROFILE_FIELDS.forEach(k=>{if(pf[k]===undefined||pf[k]===''||pf[k]===null)pf[k]=def[k]});
  pf.complexityDefault=([1,2,3].includes(+pf.complexityDefault))?+pf.complexityDefault:def.complexityDefault;
  pf.maxWords=Math.max(20,Math.min(600,parseInt(pf.maxWords,10)||def.maxWords));
  // 弱项可信度规范化：非法值一律按 low（low 不进体检）
  pf.weaknesses.forEach(w=>{if(!['high','mid','low'].includes(w.confidence))w.confidence='low'});
  // v3.5：dialect 段（生图方言卡）——只有原本带这段才规范化；旧档案/自定义档案没有就保持没有，走三档兜底
  if(raw.dialect)pf.dialect=normalizeDialect(raw.dialect,fam,pf.maxWords);
  return {ok:true,profile:pf};
}
// 按模型名匹配档案：match 串大小写不敏感，命中任一则为激活档案
function matchProfile(model){
  const m=String(model||'').toLowerCase();if(!m)return null;
  return (S.modelProfiles||[]).find(pf=>(pf.match||[]).some(x=>m.includes(String(x).toLowerCase())))||null;
}
function profileForLang(){return matchProfile(S.apiModel)}
function profileForImg(){return matchProfile(S.imgModel)}
// 人话摘要：档案导入预览用
function profileSummary(pf){
  const fam={llm:'自然句大模型',clip:'标签+权重模型',midjourney:'短语+参数模型'}[pf.family]||pf.family;
  const len={short:'偏短',medium:'中等',long:'偏长'}[pf.readLength]||pf.readLength;
  const neg={field:'独立负面栏',inline:'正文里改述',none:'基本不生效'}[pf.negative]||pf.negative;
  const cn={good:'好',weak:'偏弱',unknown:'未查到'}[pf.chinese]||pf.chinese;
  const cx={1:'简单',2:'标准',3:'丰富'}[pf.complexityDefault]||pf.complexityDefault;
  return {fam,len,neg,cn,cx,
    weaknesses:(pf.weaknesses||[]).map(w=>`${w.claim}（可信度：${{high:'高',mid:'中',low:'低'}[w.confidence]||'低'}${w.source?' · '+w.source:''}）`)};
}
// ===== v3.4 复杂度三档 =====
// 复杂度是能力约束（物理），全批生效含放飞卡；放飞卡只豁免"口味收窄"，不豁免模型读不懂的复杂度。
const COMPLEXITY={
  1:{name:'简单',maxImage:45,maxTags:3,maxElements:2,words:45,totalMin:3,totalMax:5,hint:'单主体、单动作、背景干净'},
  2:{name:'标准',maxImage:75,maxTags:4,maxElements:4,words:75,totalMin:6,totalMax:9,hint:'现行规格：主体动作→空间→光色'},
  3:{name:'丰富',maxImage:110,maxTags:6,maxElements:9,words:110,totalMin:10,totalMax:15,hint:'允许多元素、多关系、背景叙事'}
};
// v3.15 E 项：总量＝细节簇数＋服装层数＋场景元素数。区间依据：细节组织法要求 2–3 簇、
// 服装六层栈挑 2–3 处工艺细节（约 2–4 层）、场景元素数沿用旧档 2/4/9 的量级，三段相加取档位上下沿。
// 总量是封顶区间，不是分项配额；字数只作参考信息。
// 当前档：记住开关开→用设置默认；否则会话级 ui 选择；都没选→命中档案的复杂度默认；再没有→标准
function currentComplexity(){
  if(S.rememberComplexity&&[1,2,3].includes(+S.complexityDefault))return +S.complexityDefault;
  if(ui&&ui.complexity&&COMPLEXITY[ui.complexity])return ui.complexity;
  const pf=matchProfile(S.imgModel)||matchProfile(S.apiModel);
  return pf&&COMPLEXITY[pf.complexityDefault]?pf.complexityDefault:2;
}
// v3.4.1：画面句目标字数——记住开关开→记住的滑条值；拖过滑条→自定义值；否则→档位预设值
function currentWordTarget(){
  if(S.rememberComplexity&&+S.wordTarget>=20)return Math.min(400,Math.max(20,+S.wordTarget));
  if(ui&&ui.cxCustom&&+ui.wordTarget>=20)return Math.min(400,Math.max(20,+ui.wordTarget));
  return COMPLEXITY[currentComplexity()].words;
}
function complexityRuleLine(){
  const lv=currentComplexity(),cx=COMPLEXITY[lv],t=currentWordTarget(),r=cxRange(lv);
  // v3.15 E 项：只给总量区间与分配自由，不拆分项配额；字数降为参考信息（软目标口径不变，不当截断刀）。
  return `\n【本批复杂度·总量制】所选档位「${cx.name}」的总量区间为 ${r.min}–${r.max}。总量＝细节簇数＋服装层数＋场景元素数之和，按可数结构粗计；这是封顶区间不是配额，不必凑满、也不按每个维度定额。分配自由、鼓励有主攻维度：可把结构集中在主体或某一簇，不要平均摊开。字数约 ${t} 字仅作参考信息（方向感，不是截断刀，不要为凑字数切半句）。槽位标签只写判断得出的，写不出就省略、不要凑默认值，最多 ${cx.maxTags} 个。复杂度是模型读得懂读不懂的能力约束，不是口味偏好——惊喜位豁免的是偏好/记忆的收窄，不豁免本档位。`;
}