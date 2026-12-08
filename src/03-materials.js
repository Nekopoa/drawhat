// ---------- 演示素材库（按主题分池，供机制化生成） ----------
function pick(a){return a[Math.floor(Math.random()*a.length)]}
function pickN(a,n){const s=a.slice(),o=[];while(s.length&&o.length<n)o.push(s.splice(Math.floor(Math.random()*s.length),1)[0]);return o}

// v3.11.1：演示素材注册表——凡会拼进卡文本的素材池统一用 regMaterial 登记。
// 自检遍历本表（collectDemoMaterialSentences），新增素材池只要登记就自动纳入，测试不写死池名清单。
const DEMO_MATERIALS={};
function regMaterial(name,val){DEMO_MATERIALS[name]=val;return val}

const POOL=regMaterial('POOL',{
  rain:{match:['雨','湿','水','滴','潮'],open:['雨把整条街泡得发亮','雨刚停，屋檐还在滴水','雨水顺着玻璃往下爬'],light:['霓虹的红蓝反光溶在湿漉漉的地面上','雨后的空气悬着细碎水珠，光穿过时碎成七彩','灰白的云压得很低，天光平平地铺下来'],detail:['发梢滴落的水在积水里砸出小小的漩涡','伞骨折角处挂着一颗不肯落下的水','远处有人在雨里跑，脚印很快被填满']},
  cat:{match:['猫','娘','兽','耳','尾'],open:['它蹲在台阶上，尾巴有一搭没一搭地拍着地面','猫耳在风里轻轻转了转','她眯起眼，瞳孔在暗处缩成一条线'],light:['午后的光斜斜地铺在木地板上','傍晚的暖光把影子拉得很长','一束光从百叶窗缝里漏进来，切成条纹'],detail:['爪垫踩过的地方留下浅浅的湿印','耳尖有一小撮毛被风吹得立起来','它盯着什么，胡须微微前倾']},
  lone:{match:['孤独','孤','寂寞','空','一个人','寂'],open:['房间里只剩下钟摆的声音','她坐在靠窗的位置，很久没动','桌上摆着两副碗筷，一副没动过'],light:['天光一点点从墙上退下去','路灯把她的影子拉得很长很薄','昏黄的灯光只照亮桌子中央一小块'],detail:['椅子还朝着门口，但门已经很久没开过','窗玻璃上映着她，和身后空荡荡的房间','手机屏幕亮了一下，又暗下去']},
  city:{match:['城','霓虹','街','都','楼','夜'],open:['从高处看，城市灯火连成纵横的光带','天桥上有人逆着人流走','巷口那家店亮着唯一的灯'],light:['霓虹在雾里晕开，红一块蓝一块','车灯拖出长长的光轨','高楼的玻璃反射着将落未落的太阳'],detail:['广告牌的一角卷了起来，露出后面的水泥','电线交错划过天空','有人在天台上晾着一件褪色的衣服']},
  warm:{match:['暖','阳光','晨','黄昏','夕','金'],open:['光刚好斜进屋里，落在旧木桌上','清晨的光还没完全醒来','风里带着晒过太阳的味道'],light:['黄昏把一切都染成蜂蜜色','晨光透过窗帘，在地上画出一格格','金色的光落在她半边脸上'],detail:['灰尘在光柱里慢慢翻滚','茶杯冒着细细的热气','一只猫蜷在光最足的那块地板上']},
  cold:{match:['雪','冷','冬','灰','霜'],open:['雪无声地落下来','窗外的天是均匀的灰','呼出的白气很快散掉'],light:['雪光把夜照得发蓝','灰白的天光均匀铺下来，天地连成一片','冰面反射着一小块惨白的天'],detail:['脚印一路延伸到看不清的地方','树枝上压着一层薄薄的雪','玻璃上结着细密的霜花']}
});
// GENERAL.light 原「像还没决定要不要亮」= 比喻 +「不要」双高危，改写成可见的画面属性
const GENERAL=regMaterial('GENERAL',{open:['这个瞬间毫无预兆地撞进画面','没人规定它该是什么模样，但这一刻它终于显形','关于它的一切都藏在这一帧里'],light:['光从侧面斜斜地压过来，把一切都拉出长长的影子','空气里悬着细碎的东西，光穿过时碎成七彩','天色灰蒙蒙的，光弱得几乎摊平'],detail:['风掀起一角，露出藏在下面的细节','远处有什么东西在动，但看不清是人是影','一个不合时宜的小物件安静地待在那里']});
const SWAPS=regMaterial('SWAPS',['镜头压得极低，从地面往上看','视角抽离到很远，远处的景物都模糊成色块','时间被拉长，一滴水悬在半空','颜色被抽走一半，只剩一种主色在说话','画面被切成两半，一边是现实一边是倒影','焦点从主体移到背景那扇半开的窗']);
const EXPLODE=regMaterial('EXPLODE',['所有常识在这里失效——重力、比例、时间的方向','尺度突然错位，渺小的变成巨大的，反之亦然','颜色背叛了它本该属于的东西，树是紫的，天空是铁的','一个不该出现的元素安静地待在正中央，没人解释它','画面在真实与梦的裂缝上稳稳地站着','她走进画面，出来时身上多了一层不属于这里的霜']);
// 定向模式专用：保留锚点前提下的"微调"，不放飞。避免发散破坏用户已设定的构图/配色。
const TUNE=regMaterial('TUNE',['把光往暖一点挪，色调压低半档，主体与构图不动','时间从正午挪到黄昏，其余元素原样保留','镜头从平视微调到略低，主体的位置一丝未改','把背景那盏灯换成冷白，前景与人物保持不动','氛围从喧闹收成安静，画面里的物件一个不少','让光从另一侧进来，主体的姿态与朝向不变']);
// 相对调：绝对的"度"说不清，相对的"更X一点"人人会说。只给模型一条相对指令，整段重写这张卡。
// demo  demoPhrase 用于本地演示；api  指令用词面向模型。二者一一对应。
const REL_TUNES=regMaterial('REL_TUNES',[
  {key:'camera', label:'更镜头感', demo:'镜头压得更低更近，视角更有明确的机位感，其余不动', api:'让镜头感比原来更强一点——更明确的机位、景别与运镜，但主体和核心意象保持不变'},
  {key:'interact', label:'更互动', demo:'人物之间多了一个可见的呼应动作，关系更明显，其余不动', api:'让人物之间的互动比原来多一点——更可见的动作、对视或关系呼应，但主体和场景保持不变'},
  {key:'wild', label:'更野', demo:'常识开始松动，尺度错位，一个不合常理的元素出现，其余不动', api:'让画面比原来更不羁一点——常识略微失效、尺度或比例微妙错位，但保留主体，不要变成完全的抽象混乱'},
  {key:'quiet', label:'更安静', demo:'喧闹收成安静，动作变少，只剩细微的光与声，其余不动', api:'让氛围比原来更安静一点——更少的动作、更沉的光、更克制的表情，但画面里的物件一个不少'},
  {key:'light', label:'更光感', demo:'光从侧面斜斜压进来，把一切拉出长长的影子，其余不动', api:'让光的存在感比原来更强一点——更明确的光源方向与质地（逆光/侧光/丁达尔），但主体和构图保持不变'},
  {key:'close', label:'更近一点', demo:'镜头贴近主体，细节被放大，背景退远，其余不动', api:'让镜头比原来更贴近主体一点——取景更近、细节放大，但主体是什么、在做什么保持不变'}
]);
const CLOSE=regMaterial('CLOSE',['门缝里漏出一线光，地上有半开的影子','桌角那只杯子还冒着极细的热气','画面右下角有一处没收拾干净的痕迹','她指尖停在半空，指腹还留着刚按过的凹痕']);
const EMPTY_THEMES=regMaterial('EMPTY_THEMES',['雨夜的城市','一只流浪的猫','空荡的剧院','深海的车站','长满草的旧钢琴','黄昏的旧站台']);

// v3.11.1：遍历素材注册表，抽出所有会拼进卡文本的句子（含演示相对调的 demo 文本）。
// 返回 {集合名: [句子...]}；新增池只要 regMaterial 登记即自动纳入，自检不写死池名。
function collectDemoMaterialSentences(){
  const out={};
  const push=(name,s)=>{if(typeof s==='string'&&s.trim()){(out[name]||(out[name]=[])).push(s.trim())}};
  const walk=(name,v)=>{
    if(typeof v==='string'){push(name,v);return}
    if(Array.isArray(v)){v.forEach(x=>walk(name,x));return}
    if(v&&typeof v==='object'){
      // 相对调候选对象：demo 走本地演示（会拼进卡文本），api 只发给模型，不入卡
      if(typeof v.demo==='string'){push(name,v.demo);return}
      // 嵌套对象（POOL：主题 → {match,open,light,detail}）：下钻；match 关键词不直接拼句
      for(const k of Object.keys(v)){if(k==='match'||k==='demo'||k==='api'||k==='key'||k==='label')continue;walk(name,v[k])}
    }
  };
  for(const name of Object.keys(DEMO_MATERIALS))walk(name,DEMO_MATERIALS[name]);
  // v3.12 观察项：DIM_GROUPS 维度短语也是会注入生成的文本来源，纳入自检覆盖。
  // 结构 {组名:[{label,phrase}]}；walk 已跳过 label，只收集会进提示词的 phrase。
  if(typeof DIM_GROUPS!=='undefined'){
    for(const g of Object.keys(DIM_GROUPS))walk('DIM_GROUPS',DIM_GROUPS[g]);
  }
  return out;
}

function detectPools(seed){const s=(seed||'').trim(),hit=[];for(const k in POOL){if(POOL[k].match.some(w=>s.includes(w)))hit.push(POOL[k])}return hit}
function theme(seed){const s=(seed||'').trim();if(!s)return pick(EMPTY_THEMES);return s.split(/[，,、。\s]+/).filter(Boolean).slice(0,3).join('与')||s}
function activePrefPools(){
  if(S.whitespace)return [];
  const out=[];
  P().prefs.forEach(x=>{if(!x.on)return;detectPools(x.name).forEach(k=>out.push({pool:k,strength:x.strength,id:x.id}))});
  return out;
}
// 偏好命中：生成一批后，对本批实际注入的偏好记 lastHitAt（学习来的偏好"被选中"才续命，手动的永久有效）
function markPrefsHit(cardMetas){
  const ids=new Set();
  (cardMetas||[]).forEach(m=>{if(m&&m.prefId)ids.add(m.prefId)});
  if(!ids.size)return;
  const prefs=P().prefs;let touched=false;
  prefs.forEach(x=>{if(ids.has(x.id)){x.lastHitAt=Date.now();x.faded=false;x.expired=false;touched=true}});
  if(touched)save();
}
// 偏好褪色：学到的偏好长期没被选中，强度按天衰减；到上限自动关闭待复核。手动设置的永久有效。
const FADE_DAYS=14, EXPIRE_DAYS=30;
function decayPrefs(){
  const now=Date.now(),DAY=86400000;
  let changed=false;
  P().prefs.forEach(x=>{
    if(x.permanent||x.expired)return; // 手动设置 / 已过期关闭的，不再处理
    const days=(now-(x.lastHitAt||x.createdAt))/DAY;
    if(days<FADE_DAYS)return;
    if(days>=EXPIRE_DAYS){
      x.on=false;x.expired=true;x.faded=true;x.strength=Math.max(5,Math.round(x.baseStrength*0.2));changed=true;
    }else{
      // 14–30 天：从基准强度线性衰减到 20%
      const t=(days-FADE_DAYS)/(EXPIRE_DAYS-FADE_DAYS);
      x.strength=Math.max(5,Math.round(x.baseStrength*(1-0.8*t)));x.faded=true;changed=true;
    }
  });
  if(changed)save();
  return changed;
}
// 合成一张卡，返回 {prose, meta}。meta 让机制可见：偏好是否注入、锚点、惊喜位免疫、发散度、模式。
// entryMode='explore'：惊喜位完全放飞；'directed'：锚点不可漂移，惊喜位只做微调（不放飞）。
function composeCard(slot,seed,anchor,entryMode){
  const em=entryMode||S.entryMode||'explore';
  const div=S.divergence,hit=detectPools(seed),prefs=activePrefPools();
  // 入口套餐：仅作"无种子/未命中池"时的兜底素材池，不覆盖用户输入（软注入，不抬高默认路径）
  const pr=S.preset&&PRESETS[S.preset]?PRESETS[S.preset]:null;
  const presetPools=pr?pr.pools.map(k=>POOL[k]).filter(Boolean):[];
  const directed=em==='directed';
  // 批次级维度指令：惊喜位免疫（防茧房），只作用于舒适位/探索位
  const dims=(slot==='surprise')?[]:dimPhrases();
  const dimSuffix=dims.length?`（本批倾向：${dims.join('；')}）`:'';
  // 定向模式：锚点 = seed 里用户点名要保的设定（若没填锚点框， seed 本身就是约束）
  const keep=anchor||(directed&&seed?seed:'');
  const anchorPhrase=keep?`严格保留「${keep}」，`:'';
  // 惊喜位
  if(slot==='surprise'){
    if(directed){
      // 定向：惊喜位改为"微调"，在保留锚点前提下换一个维度，不放飞
      return {prose:`${anchorPhrase}${pick(TUNE)}，${pick(CLOSE)}。`,meta:{immune:!directed,anchor:!!keep,pref:null,div,tuned:true,directed:true}};
    }
    // v3.0 单维受控随机：每批只把 ui.singleDim 选中的那一维推远，其余用普通基准素材（不读偏好/记忆/维度面板）
    if(S.surpriseMode==='single'&&ui.singleDim){
      const all=Object.values(POOL),base=pick([...all,GENERAL]);
      return {prose:`${anchorPhrase}${pick(base.open||GENERAL.open)}。${pick(base.light||GENERAL.light)}。${ui.singleDim.phrase}，${pick(CLOSE)}。`,
        meta:{immune:true,anchor:!!anchor,pref:null,div,singleDim:ui.singleDim.group}};
    }
    const all=Object.values(POOL),base=pick([...all,GENERAL]);
    const wildN=div>66?2:1,wilds=pickN(EXPLODE,wildN).join('；');
    return {prose:`${anchorPhrase}${pick(base.open||GENERAL.open)}。${pick(base.light||GENERAL.light)}。${wilds}，${pick(CLOSE)}。`,meta:{immune:true,anchor:!!anchor,pref:null,div}};
  }
  // 舒适位/探索位：按偏好强度把偏好主题素材混入；无命中时用套餐池兜底
  let usePool=hit.length?pick(hit):(presetPools.length?pick(presetPools):GENERAL),usedPref=null,usedPrefId=null;
  // 定向模式下偏好影响也要收敛（避免偏好把用户已设定的构图带偏）
  if(prefs.length&&!directed&&Math.random()*100<Math.max(...prefs.map(x=>x.strength))){
    const chosen=pick(prefs);usePool=chosen.pool;usedPref=chosen.strength;usedPrefId=chosen.id;
  }
  if(slot==='explore'){
    const swap=directed?pick(TUNE):pick(SWAPS);
    return {prose:`${anchorPhrase}${pick(usePool.open||GENERAL.open)}。${pick(usePool.light||GENERAL.light)}。${swap}，${pick(usePool.detail||GENERAL.detail)}。${dimSuffix}`,meta:{immune:false,anchor:!!keep,pref:usedPref,prefId:usedPrefId,div,swapped:true,directed,preset:pr?pr.name:null,...(dims.length?{dims}:{})}};
  }
  return {prose:`${anchorPhrase}${pick(usePool.open||GENERAL.open)}。${pick(usePool.light||GENERAL.light)}。${pick(usePool.detail||GENERAL.detail)}，${pick(CLOSE)}。${dimSuffix}`,meta:{immune:false,anchor:!!keep,pref:usedPref,prefId:usedPrefId,div,directed,preset:pr?pr.name:null,...(dims.length?{dims}:{})}};
}
function makeProse(t,mode){return composeCard(mode==='surprise'?'surprise':mode==='explore'?'explore':'comfort',t,'').prose}

// ---------- 三层文字规格（v2.9）----------
// 人类面：钩子行(10-18字) + 画面句(45-75字/固定语序) + ≤4槽位标签；总可见≤90字。
// 机器面：同一份槽位数据 machine，出口处按方言编译；钩子行的修辞绝不回喂模型。
const SLOT_TAG_ORDER=['style','composition','tone','light'];
const SLOT_TAG_CN={style:'风格',composition:'构图',tone:'色调',light:'光线'};
// 从 prose 里提取一个机器面槽位草稿（启发式，够用；API 模式若给了 machine 则用模型的）
// v3.4.1：light/color/style 只收短语级内容，抽不到就留空；整句画面文本不得污染机器槽位。
const PHRASE_MAX=14;
function shortPhrase(v){
  const s=String(v||'').trim().replace(/^[，。；、\s]+|[，。；、\s]+$/g,'');
  return (!s||s.length>PHRASE_MAX||/[。！？；]/.test(s))?'':s;
}
function machineFromProse(prose,title){
  const s=(prose||'').replace(/（本批倾向：[^）]*）/g,'').trim();
  const subject=(title||'').replace(/ · .*$/,'').slice(0,12)||'画面主体';
  const first=s.split(/[。！？]/).filter(Boolean);
  const lightM=s.match(/(逆光|侧光|顶光|顺光|自然光|暖光|冷光|柔光|强光|昏暗|暗光|天光)/);
  const colorM=s.match(/(暖色调|冷色调|暖橙|灰蓝|金色|冷白|低饱和|高饱和|黑白|单色)/);
  const styleM=s.match(/(写实|现实|动画|动漫|超现实|手绘|水彩|油画|3D|摄影|二次元)/i);
  return {subject, action:first[0]||s.slice(0,24), space:first[1]||'主体居中',
    light:shortPhrase(lightM?lightM[0]:''), color:shortPhrase(colorM?colorM[0]:''),
    style:shortPhrase(styleM?styleM[0]:''), constraint:''};
}
// v3.4.1 槽位标签：只写有把握的，推导不出就留空，绝不盖默认值。seed 是用户原话，用于冲突修正。
function deriveTags(s,seed){
  const text=String(s||''),input=String(seed||'');
  const anime=/动画|动漫|二次元|插画|手绘|illustration|anime|cartoon/i;
  const real=/写实|现实|真实|摄影|照片|photo/i;
  let style='';
  if(anime.test(input))style='动画';
  else if(real.test(input))style='写实';
  else if(anime.test(text))style='动画';
  else if(/超现实|梦境|不合常理/.test(text))style='超现实';
  else if(real.test(text))style='写实';
  const composition=/中央|居中|正中/.test(text)?'居中':(/远景|俯|低机位|侧面|侧边/.test(text)?'侧面':'');
  const tone=/暖|黄昏|金|橙/.test(text)?'暖':(/冷|灰|蓝|雪/.test(text)?'冷':'');
  const light=/逆光|侧光/.test(text)?'侧光':(/昏|暗|夜/.test(text)?'暗光':(/自然光|天光/.test(text)?'自然光':''));
  return {style,composition,tone,light};
}
// 解析模型给的标签行：兼容「标签｜风格：动画、构图：居中、色调：冷、光线：侧光」等写法
// v3.4.2：字段值在遇到下一个「字段名：」之前截断，与分隔符无关（顿号/逗号/空格/无分隔均可）。
function parseTagLine(lines){
  const line=(lines||[]).find(x=>/^标签\s*[｜|:：]/.test(String(x||'').trim()));
  if(!line)return null;
  const body=String(line).replace(/^标签\s*[｜|:：]\s*/,'');
  const names={style:['风格'],composition:['构图'],tone:['色调'],light:['光线','光']};
  const nextField='风格|构图|色调|光线|光'; // 遇到下一个字段名即截断，不依赖分隔符
  const out={style:'',composition:'',tone:'',light:''};
  Object.keys(names).forEach(k=>{
    const re=new RegExp('(?:'+names[k].join('|')+')\\s*[：:]\\s*((?:(?!\\s*(?:'+nextField+')\\s*[：:])[^，、；,;])+)','i');
    const m=body.match(re);
    // v3.5：剥掉字段值首尾标点与空白（真模型曾把「色调：温暖。」原样存成「温暖。」）
    if(m)out[k]=m[1].trim().replace(/^(是|为)/,'').replace(/^[。．.、，,；;：:\s]+|[。．.、，,；;：:\s]+$/g,'').slice(0,12);
  });
  return Object.values(out).some(Boolean)?out:null;
}
// 标签与用户输入正面冲突时以用户为准（用户要动画风，标签绝不能是写实）
function reconcileTags(tags,seed){
  const t={...(tags||{})},input=String(seed||'');
  if(/动画|动漫|二次元|插画|手绘|anime|cartoon/i.test(input)&&/写实|真实|摄影/.test(t.style||''))t.style='动画';
  if(/写实|真实|摄影|照片/i.test(input)&&/动画|动漫|二次元/.test(t.style||''))t.style='写实';
  return t;
}
// 把一段 prose 拆成三层人类面。整句保留，永不切词切句；10-18 字是写作要求，不是截断刀。超长交给体检提示。
function layersFromProse(prose,title,seed){
  const s=(prose||'').replace(/（本批倾向：[^）]*）/g,'').trim();
  const sentences=s.split(/[。！？]/).map(x=>x.trim()).filter(Boolean);
  const baseTitle=(title||'').replace(/ · .*$/,'').trim();
  // 钩子行：标题 + 一个可见反常点，整句保留
  let hook=baseTitle;
  const first=sentences[0]||'';
  if(hook.length<10&&first)hook=hook?hook+first:first;
  const imgOpen=first.slice(0,6);
  if(imgOpen.length>=4&&hook.includes(imgOpen)){
    const alt=sentences.slice(1).find(x=>x&&!x.includes(imgOpen))||'';
    if(alt)hook=baseTitle?baseTitle+alt:alt;
  }
  const wholeHit=sentences.find(x=>x&&x.length>=6&&x===hook);
  if(wholeHit){
    const alt=sentences.find(x=>x&&x!==wholeHit&&!x.includes(wholeHit.slice(0,6)))||'';
    hook=(baseTitle?baseTitle+alt:alt)||hook+'·另';
  }
  // 画面句：固定语序，整句保留——不截断、不加省略号
  const act=first||'主体在画面中';
  const sp=sentences[1]||'主体位于画面中央';
  const li=sentences.find(x=>x!==act&&x!==sp&&/光|影|亮|暗|色|霓虹/.test(x))||'天光斜切过窗框，在地面留下一道亮边';
  const image=`${act}。${sp}。${li}。`;
  return {hook,image,tags:deriveTags(s,seed)};
}
// 现场兼容：老卡只有 prose 时补齐 layers/machine，不修改存储（渲染时算），必要时可写回
function ensureLayers(c){
  if(!c.layers||!c.layers.hook||!c.layers.image)c.layers=layersFromProse(c.prose,c.title);
  if(!c.machine)c.machine=machineFromProse(c.prose,c.title);
  return c;
}
// 人类面总字数（钩子+画面句），用于验收显示
function humanCharCount(c){ensureLayers(c);return (c.layers.hook+c.layers.image).replace(/[。！？，、\s]/g,'').length}
