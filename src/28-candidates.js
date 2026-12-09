// ---------- v3.14 B 项：输入候选三件套（全本地，零请求）----------
// 与打字建议框（suggestBar）是两回事：这里是输入框上方/旁的常驻候选区。
// 三路候选：①使用记录高频片段（本地 inputLog 统计，可关）②用户固定框（只由用户增删改）③预置常用短语（静态种子）。
// 硬线：内容只由用户改——本片段没有任何自动写入/自动增删/AI 建议覆盖固定框的路径；
//      全本地零请求；候选区整体可关闭且持久化；点选填入沿用建议框 applySuggestion 的边界口径（不叠字）。

// 静态种子（不是"默认用途/默认值"，只是可点的候选短语；用户可忽略，不构成必答）
const CANDIDATE_SEEDS=['雨后','霓虹夜市','海边日出','胶片质感','逆光','低角度机位','冷暖对比','留白构图'];

// 使用记录候选：从 S.inputLog 里按"片段频次优先"统计。切分口径简单可解释：按空白/逗号/顿号/斜杠切，长度 2–16 字，按出现次数降序。
// 只统计、不改写流水；返回 [{text,count}]。
function historyCandidateFreq(){
  const out={};
  (S.inputLog||[]).forEach(entry=>{
    const t=String(entry&&entry.text||'');
    if(!t)return;
    t.split(/[\s,，、/／|｜]+/).forEach(piece=>{
      const p=piece.trim();
      if(p.length>=2&&p.length<=16&&!/^\d+$/.test(p))out[p]=(out[p]||0)+1;
    });
  });
  return Object.keys(out).map(k=>({text:k,count:out[k]})).sort((a,b)=>b.count-a.count||a.text.localeCompare(b.text,'zh'));
}

// 汇总当前可见候选：固定框（用户自设）+ 使用记录（开关开时，取高频前 N）+ 静态种子。
// 每条带 src 标注来源；去重（同文本只留一条，固定框优先）。
function candidateList(){
  const out=[],seen=Object.create(null);
  const push=(text,src,extra)=>{
    const t=String(text||'').trim();if(!t||seen[t])return;seen[t]=1;
    out.push({text:t,src,...(extra||{})});
  };
  (S.fixedCandidates||[]).forEach(x=>push(typeof x==='string'?x:(x&&x.text),'固定框'));
  if(S.candidateHistoryOn!==false){
    historyCandidateFreq().slice(0,8).forEach(x=>push(x.text,'常用',{count:x.count}));
  }
  CANDIDATE_SEEDS.forEach(x=>push(x,'示例'));
  return out;
}

// 固定框 CRUD——只由用户操作路径调用（renderCandidateBox 的事件绑定）。纯数据操作，便于测试断言写入口唯一。
function candidateFixedAdd(text){
  const t=cleanTagName(String(text||''));if(!t)return false;
  S.fixedCandidates=S.fixedCandidates||[];
  if(S.fixedCandidates.some(x=>(typeof x==='string'?x:(x&&x.text))===t))return false;
  S.fixedCandidates.push(t);save();
  if(typeof renderCandidateBox==='function')renderCandidateBox();
  return true;
}
function candidateFixedEdit(idx,text){
  const t=cleanTagName(String(text||''));if(!t)return false;
  const arr=S.fixedCandidates||[];if(!(idx>=0&&idx<arr.length))return false;
  const item=arr[idx],key=(typeof item==='string')?null:'text';
  if(key===null)arr[idx]=t;else arr[idx]={...item,text:t};
  save();if(typeof renderCandidateBox==='function')renderCandidateBox();
  return true;
}
function candidateFixedDel(idx){
  const arr=S.fixedCandidates||[];if(!(idx>=0&&idx<arr.length))return false;
  arr.splice(idx,1);save();
  if(typeof renderCandidateBox==='function')renderCandidateBox();
  return true;
}

// 点选候选填入输入框：沿用 applySuggestion 的替换/追加边界口径（输"猫"点"猫娘"得"猫娘"，不叠字）。
function candidateApply(text){
  const seed=document.getElementById('seed');if(!seed)return;
  const cur=String(seed.value||''),pos=seed.selectionStart==null?cur.length:seed.selectionStart,end=seed.selectionEnd==null?pos:seed.selectionEnd;
  let value,caret;
  if(typeof applySuggestion==='function'){
    const r=applySuggestion(cur,pos,end,text);value=r.value;caret=r.pos;
  }else{
    const lead=cur&&!/\s$/.test(cur)?' ':'';
    value=cur.slice(0,pos)+lead+text+cur.slice(end);caret=pos+lead.length+text.length;
  }
  seed.value=value;
  try{seed.setSelectionRange(caret,caret)}catch(e){}
  seed.focus();
  // 候选填入不写输入流水（流水只在 generate/相对调/复盘意见等真实生成动作记，见 logInput）——这里只改输入框。
}

function renderCandidateBox(){
  const box=document.getElementById('candidateBox');if(!box)return;
  if(S.candidateBoxOn===false){box.classList.add('hidden');return}
  box.classList.remove('hidden');
  const list=candidateList();
  const chips=list.map((x,i)=>{
    const src=x.src==='固定框'?'<b class="cd-src cd-fixed">固定</b>':x.src==='常用'?`<b class="cd-src">常用×${x.count||1}</b>`:'<b class="cd-src">示例</b>';
    return `<span class="cd-chip ${x.src==='固定框'?'fixed':''}" data-cd="${i}" role="button" tabindex="0" title="点一下填入输入框：${esc(x.text)}">${esc(x.text)} ${src}</span>`;
  }).join('');
  const fixed=(S.fixedCandidates||[]).map((x,i)=>{
    const t=(typeof x==='string'?x:(x&&x.text))||'';
    return `<span class="cd-fixed-item" data-fx="${i}">${esc(t)}<button class="cd-fx-edit" data-fedit="${i}" title="编辑这条">改</button><button class="cd-fx-del" data-fdel="${i}" title="删除这条">×</button></span>`;
  }).join('')||'<span class="cd-empty">还没有固定短语，点右侧「＋加固定短语」自己加</span>';
  box.innerHTML=`
    <div class="cd-head">
      <span class="cd-title">✨ 常用来点一下就填进输入框的词</span>
      <label class="cd-toggle"><input type="checkbox" id="cdHistoryOn" ${S.candidateHistoryOn!==false?'checked':''}> 用我输入过的常用词</label>
      <button class="mini" id="cdAddFixed">＋ 加固定短语</button>
      <button class="mini" id="cdClose" title="收起候选区">×</button>
    </div>
    <div class="cd-chips">${chips||'<span class="cd-empty">暂无候选</span>'}</div>
    <div class="cd-fixed">
      <span class="cd-fixed-label">我的固定短语：</span>
      <div class="cd-fixed-list">${fixed}</div>
    </div>`;
  const chipsEl=box.querySelector('.cd-chips');
  if(chipsEl){
    chipsEl.querySelectorAll('[data-cd]').forEach(el=>{
      const hit=list[+el.dataset.cd];if(!hit)return;
      el.onclick=()=>candidateApply(hit.text);
      el.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();candidateApply(hit.text)}};
    });
  }
  const hOn=document.getElementById('cdHistoryOn');
  if(hOn)hOn.onchange=()=>{S.candidateHistoryOn=!!hOn.checked;save();renderCandidateBox()};
  const add=document.getElementById('cdAddFixed');
  if(add)add.onclick=()=>{
    const v=window.prompt('输入一条常用短语（只有你自己能改）：','');
    if(v&&v.trim())candidateFixedAdd(v);
  };
  const close=document.getElementById('cdClose');
  if(close)close.onclick=()=>{S.candidateBoxOn=false;save();renderCandidateBox()};
  box.querySelectorAll('[data-fdel]').forEach(b=>b.onclick=e=>{e.stopPropagation();candidateFixedDel(+b.dataset.fdel)});
  box.querySelectorAll('[data-fedit]').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    const i=+b.dataset.fedit,cur=(S.fixedCandidates||[])[i],ct=(typeof cur==='string'?cur:(cur&&cur.text))||'';
    const v=window.prompt('改这条固定短语：',ct);
    if(v&&v.trim())candidateFixedEdit(i,v);
  });
}
// 关闭后由一个常驻的小入口重新打开（不抬高首屏步数：藏在输入区下方的小链接）。
function renderCandidateReopen(){
  const el=document.getElementById('candidateReopen');if(!el)return;
  el.classList.toggle('hidden',S.candidateBoxOn!==false);
}

// 启动：绘制候选区（本片段在 manifest 末位，DOM 与工具函数均已就位）
renderCandidateBox();
renderCandidateReopen();
