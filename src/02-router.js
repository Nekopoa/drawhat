// ---------- v3.1 模型主备路由（语言段 / 生图段各主备，故障切换一次，可见提示，真实 usage）----------
const REQ_TIMEOUT=25000; // 单次请求超时（毫秒），超时纳入切换条件
// 取语言段当前可用配置。role='main'|'backup'；backup 只在三项齐全时视为启用。
function langCfg(role){
  const b=role==='backup';
  return {
    base:(b?S.apiBase2:S.apiBase)||'',
    key:(b?S.apiKey2:S.apiKey)||'',
    model:(b?S.apiModel2:S.apiModel)||'',
    price:(b?S.apiPrice2:S.apiPrice)||'',
    label:(b?'备用':'主')
  };
}
function langBackupReady(){const c=langCfg('backup');return !!(c.base&&c.key&&c.model)}
function imgCfg(role){
  const b=role==='backup';
  return {base:(b?S.imgBase2:S.imgBase)||'',key:(b?S.imgKey2:S.imgKey)||'',model:(b?S.imgModel2:S.imgModel)||'',label:(b?'备用':'主')};
}
function imgBackupReady(){const c=imgCfg('backup');return !!(c.base&&c.key&&c.model)}
// 只在这些情况切换：HTTP 报错 / 429 限流 / 网络错误 / 超时。400/401 等也算 HTTP 报错，一并切。
function switchableError(e){
  if(e&&e.name==='AbortError')return true;
  if(e&&e.__network)return true;
  if(e&&typeof e.status==='number')return e.status>=400;
  return !!(e&&/fetch|network|timeout|abort|failed to fetch/i.test(String(e.message||e)));
}
// 统一的 fetch（带超时）。网络层错误打 __network，HTTP 非 2xx 抛带 status 的错误。
async function timedFetch(url,init){
  const ctl=new AbortController();
  const t=setTimeout(()=>ctl.abort(),REQ_TIMEOUT);
  try{
    let res;
    try{res=await fetch(url,{...init,signal:ctl.signal})}
    catch(e){e.__network=true;throw e}
    if(!res.ok){const err=new Error(res.status+' '+(await res.text().catch(()=>'')).slice(0,120));err.status=res.status;throw err}
    return res;
  }finally{clearTimeout(t)}
}
// 切换可见提示：写清哪一段、主模型失败原因、已改用哪个备用模型重试；绝不回显 Key。
function announceSwitch(seg,reason,model){
  const segName={lang:'语言段',img:'生图段'}[seg]||seg;
  const msg=`${segName}主模型调用失败（${reason}），已切换到备用模型 ${model} 重试。`;
  notify('刚才主模型没成功，已自动换备用模型重试。要是还不行，去设置里检查一下接口地址、密钥和模型名。',msg);
  recordModelUse(seg,'backup',model); // 留痕：本批实际用了备用模型
}
// 记录本批/本轮实际使用的模型（批次状态行可读），不写 Key
function recordModelUse(seg,role,model){
  ui.lastModelUse=ui.lastModelUse||{};
  ui.lastModelUse[seg]={role,model,at:Date.now()};
  const p=P();
  p.lastModels=p.lastModels||{};
  p.lastModels[seg]={role,model,at:Date.now()};
}
// 提取真实 usage，绝不估算。返回 {prompt,completion,total} 或 null（响应没给就不显示）。
function extractUsage(data){
  const u=data&&data.usage;if(!u)return null;
  const total=typeof u.total_tokens==='number'?u.total_tokens:null;
  const prompt=typeof u.prompt_tokens==='number'?u.prompt_tokens:null;
  const completion=typeof u.completion_tokens==='number'?u.completion_tokens:null;
  if(total===null&&prompt===null&&completion===null)return null;
  return {prompt,completion,total:total!==null?total:((prompt||0)+(completion||0))};
}
// 累计到当前批次的真实用量（按模型分别记）。失败且无 usage 的那次不计。
function accumulateUsage(seg,model,u){
  if(!u)return;
  ui.batchUsage=ui.batchUsage||{};
  const key=seg+':'+model;
  const cur=ui.batchUsage[key]||{seg,model,prompt:0,completion:0,total:0};
  cur.prompt+=u.prompt||0;cur.completion+=u.completion||0;cur.total+=u.total||0;
  ui.batchUsage[key]=cur;
}
// 金额：只有该模型填了单价才算，公式固定 total/1e6*price；没填返回 null（不显示金额）
function usageAmount(model,total){
  const c=[langCfg('main'),langCfg('backup')].find(x=>x.model===model);
  const price=c&&parseFloat(c.price);
  if(!price||isNaN(price)||!total)return null;
  return {amount:total/1000000*price,price};
}
// 语言段统一聊天路由：主失败→切备重试一次；返回 {data,cfg,usage,switched}，两次都失败抛错。
// makeBody(model) 按“实际调用的模型”生成请求体（方言/DeepSeek thinking 都按它算）。
async function routeChat(makeBody){
  const main=langCfg('main'),backup=langCfg('backup');
  if(!main.base||!main.key||!main.model)throw new Error('语言段主模型未配置完整（Base URL / Key / 模型名）');
  let firstErr;
  try{
    const res=await timedFetch(main.base.replace(/\/$/,'')+'/chat/completions',{
      method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+main.key},
      body:JSON.stringify(makeBody(main.model,main.base))
    });
    const data=await res.json();
    recordModelUse('lang','main',main.model);
    const usage=extractUsage(data);accumulateUsage('lang',main.model,usage);
    return {data,cfg:main,usage,switched:false};
  }catch(e){firstErr=e}
  if(!switchableError(firstErr))throw firstErr;
  // 主配置失败且属于可切换错误：备用未启用则明确报错，不假装切换
  if(!langBackupReady()){
    throw new Error('语言段主模型调用失败（'+(firstErr.message||firstErr.name||'错误')+'）；备用模型未启用（需填齐 Base URL / Key / 模型名），未重试。');
  }
  const reason=firstErr.status==='429'?('HTTP '+firstErr.status+' 限流'):(firstErr.name==='AbortError'?'请求超时':(firstErr.status?('HTTP '+firstErr.status):(firstErr.__network?'网络错误':(firstErr.message||'错误'))));
  announceSwitch('lang',reason,backup.model);
  try{
    const res=await timedFetch(backup.base.replace(/\/$/,'')+'/chat/completions',{
      method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+backup.key},
      body:JSON.stringify(makeBody(backup.model,backup.base))
    });
    const data=await res.json();
    const usage=extractUsage(data);accumulateUsage('lang',backup.model,usage);
    return {data,cfg:backup,usage,switched:true};
  }catch(e2){
    throw new Error('语言段主、备模型均失败：主（'+reason+'）；备（'+(e2.status?('HTTP '+e2.status):(e2.message||e2.name||'错误'))+'）。未产生模型输出。');
  }
}
// 生图段统一路由：支持 JSON（generations）与 FormData（edits）两种请求，切换一次，可见提示。
async function routeImage(kind,buildInit){
  const main=imgCfg('main'),backup=imgCfg('backup');
  if(!main.base||!main.key||!main.model)throw new Error('生图段主模型未配置完整（Base URL / Key / 模型名）');
  const urlFor=c=>c.base.replace(/\/$/,'')+(kind==='edits'?'/images/edits':'/images/generations');
  let firstErr;
  try{
    const res=await timedFetch(urlFor(main),buildInit(main));
    recordModelUse('img','main',main.model);
    return {res,cfg:main,switched:false};
  }catch(e){firstErr=e}
  if(!switchableError(firstErr))throw firstErr;
  if(!imgBackupReady()){
    throw new Error('生图段主模型调用失败（'+(firstErr.message||firstErr.name||'错误')+'）；备用模型未启用（需填齐 Base URL / Key / 模型名），未重试。');
  }
  const reason=firstErr.status==='429'?('HTTP '+firstErr.status+' 限流'):(firstErr.name==='AbortError'?'请求超时':(firstErr.status?('HTTP '+firstErr.status):(firstErr.__network?'网络错误':(firstErr.message||'错误'))));
  announceSwitch('img',reason,backup.model);
  try{
    const res=await timedFetch(urlFor(backup),buildInit(backup));
    return {res,cfg:backup,switched:true};
  }catch(e2){
    throw new Error('生图段主、备模型均失败：主（'+reason+'）；备（'+(e2.status?('HTTP '+e2.status):(e2.message||e2.name||'错误'))+'）。未产生模型输出。');
  }
}
// 定向模式附加指令：来自 v0 真实实验的发现——守则的"惊喜位放飞"在定向任务下是干扰
const DIRECTED_RULE = `\n\n【本次为定向模式】用户已有明确设定（构图/配色/主体）。\n- 把用户点名要保留的元素视为不可漂移项，每张卡都必须严格保留。\n- 惊喜位（本批最后一张）不要放飞：改为"在保留全部约束前提下的单点微调"（换光色/时间/氛围之一），不做超现实发散。这是为了不破坏用户已设定的东西。\n- 本批每张卡都应让用户认得出是同一个设定的变体。`;
// v3.6：固定人设段（来自当前项目人设字段；套用预设时写入）。逐字稳定、位于上下文块之前。
// 自由记忆里的人设类内容不自动搬家——只有 project.persona 进这段。
function personaLine(){
  const t=((P()||{}).persona||'').trim();
  return t?('\n\n【固定人设 · 身份锚（全程不漂移，逐字固定）】：\n'+t):'';
}
// v3.7 适配前置：把当前一级界面目标卡的写作注脚（writeNote）注入生成请求，
// 让「原文｜」出生即目标方言。人读面（钩子/画面/标签）不受影响，注脚只管原文段。
function targetWriteNoteLine(){
  const t=currentTarget();
  if(!t||t==='generic'||t==='auto'){
    return '\n\n【本次出卡·写作目标：通用版】原文行用中性白话写一段连贯提示词：主体具体、细节看得见、重要信息靠前，不带任何模型的专有参数。';
  }
  const card=resolveDialectCard(t),d=card&&card.dialect;
  const name=card?card.model:t;
  const note=(d&&d.writeNote)||'用中性白话写一段连贯提示词。';
  return '\n\n【本次出卡·写作目标：'+name+'】\n'+note+'\n「原文｜」这一行严格按上面的写法写成一段连贯提示词；钩子/画面/标签三行仍是中性白话，不受此目标影响。';
}
// 系统提示分段：stable=慢变前缀（守则+方言+写作目标注脚+模式+人设+复杂度），fast=快变尾段（上下文块+免疫声明）。
// 组装顺序（v3.7）：导演守则 + 写作方言 + 写作目标注脚 + 模式 + 人设段 + 复杂度 + 上下文块 + 免疫声明。
function systemSegments(model){
  // v3.1：按“实际正在调用的模型”识别方言；主备切换后备模型用自己的注脚
  const actual=model||S.apiModel;
  const d = S.dialectOverride && DIALECTS[S.dialectOverride] ? S.dialectOverride : detectDialect(actual);
  const modeRule = S.entryMode==='directed' ? DIRECTED_RULE : '';
  const stable = DIRECTOR_PROMPT + '\n\n' + DIALECTS[d] + targetWriteNoteLine() + modeRule + personaLine() + complexityRuleLine();
  // v3.3：慢变内容放前缀，快变内容（偏好/记忆/失败记录）放尾段，以利前缀缓存。
  // 惊喜位免疫语义在 DIRECTOR_PROMPT 与本段都保留，不得削弱。
  const ctx=buildContextBlock();
  // v3.17 W3/W4：避让行只来自已采用的梳理清单（b/c 类），本批点名的元素压过它。
  // 本批命名文本只在生成新批时（ui.genSnap）有值；其余调用（复盘/复制）为空，不误伤。
  const named=(typeof currentBatchNamedText==='function')?currentBatchNamedText():'';
  const avoid=(typeof avoidLine==='function')?avoidLine(model||S.apiModel,named):'';
  // v3.17 W5：模型习性记忆软提醒，三层开关 + 本批点名压过，都在 habitLine 内判定。
  const habit=(typeof habitLine==='function')?habitLine(model||S.apiModel,named):'';
  const immune='\n\n【上下文适用范围】上述偏好/记忆/历史经验、腻了避让与近期高频避让都是软提示，仅作参考；惊喜位对它们完全免疫，须按结构性分歧源选题，不要让它受影响。';
  return {stable, fast:'\n\n'+ctx+(avoid?'\n\n'+avoid:'')+(habit?'\n\n'+habit:'')+immune};

}
// 当前生效的系统提示词（完整字符串）——非 Anthropic 原样使用，一字不变
function systemPrompt(model){const {stable,fast}=systemSegments(model);return stable+fast}
// v3.6：Anthropic 系识别（模型名含 claude 或 base 含 anthropic），主备按各自实际 endpoint/model 判断
function isAnthropic(model,base){
  const m=String(model||'').toLowerCase(), b=String(base||'').toLowerCase();
  return /claude/.test(m)||/anthropic/.test(b);
}
// 生成段 system：非 Anthropic 返回字符串（一字不变）；Anthropic 返回分段数组，稳定前缀段末尾加缓存断点
function chatSystemBody(model,base){
  const {stable,fast}=systemSegments(model);
  if(!isAnthropic(model,base))return stable+fast;
  return [{type:'text',text:stable,cache_control:{type:'ephemeral'}},{type:'text',text:fast}];
}
// 复盘/压缩等固定 system：非 Anthropic 字符串；Anthropic 整段做成带缓存断点的单段数组
function plainSystemBody(text,model,base){
  if(!isAnthropic(model,base))return text;
  return [{type:'text',text,cache_control:{type:'ephemeral'}}];
}
const REVIEW_PROMPT = `你是复盘助手。对比概念卡与图片，输出严格JSON：{good:[],bad:[],gem:[]}。
- good：图里实现了概念的地方。
- bad：缺失或偏离核心表达的地方。
- gem：图中出现但概念没写、却明显更好的东西——这是第一职责，优先找它并描述为什么更好。
只输出JSON，不要markdown代码块包裹。`;

const STORAGE_KEY = 'aigenlab_v0';
