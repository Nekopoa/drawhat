// ---------- v3.0 参考图锚点（风格锚 / 角色锚）----------
function anchorText(){return ui.anchorOn?(document.getElementById('anchorInput').value.trim()):''}
function anchorImgs(kind){return ensureAnchors(P())[kind]||[]}
// 压缩图片到 data URL（长边 ≤ 720，锚点图够用且省本地空间）
function compressAnchor(file,cb){
  const fr=new FileReader();
  fr.onload=()=>{const img=new Image();img.onload=()=>{
    const max=720,scale=Math.min(1,max/Math.max(img.width,img.height));
    const cv=document.createElement('canvas');cv.width=Math.round(img.width*scale);cv.height=Math.round(img.height*scale);
    cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);cb(cv.toDataURL('image/jpeg',0.82));
  };img.onerror=()=>cb(null);img.src=fr.result};
  fr.onerror=()=>cb(null);fr.readAsDataURL(file);
}
// v3.1：统一建图片记录——先写 IDB 拿稳定 id，src 只留内存供渲染
async function makeImgRecord(jpeg,extra){
  let id=uid();
  if(imgStoreReady){try{const r=await storeImage(jpeg);id=r.id||id}catch(e){throw e}}
  return {id,src:jpeg,createdAt:Date.now(),...extra};
}
async function addAnchorImg(kind,src,name){
  try{
    const rec=await makeImgRecord(src,{name:name||('参考图'+Date.now())});
    ensureAnchors(P())[kind].push(rec);
    save();renderAnchors();toast((kind==='style'?'风格锚':'角色锚')+'已添加 → 整批概念将绕它转');
  }catch(e){toast('参考图未保存：'+e.message)}
}
async function delAnchorImg(kind,id){const p=P();p.anchors[kind]=p.anchors[kind].filter(a=>a.id!==id);await idbDel(id);save();renderAnchors();toast('已移除这张参考图')}
function renderAnchors(){
  // tab 高亮
  document.querySelectorAll('.anchor-tabs button').forEach(b=>b.classList.toggle('active',b.dataset.akind===ui.anchorKind));
  const box=document.getElementById('anchorImgs');if(!box)return;
  const list=anchorImgs(ui.anchorKind);
  box.innerHTML=list.map(a=>`<div class="anchor-img ${ui.anchorKind==='style'?'style-anchor':'role-anchor'}">
      <img src="${a.src}" alt="${esc(a.name)}" title="${esc(a.name)}">
      <button class="aimg-x" data-aid="${a.id}" title="移除">×</button>
      <span class="aimg-tag">${ui.anchorKind==='style'?'风格':'角色'}</span>
    </div>`).join('')+`<button class="anchor-add" id="anchorAddInline">＋<br>添加</button>`;
  box.querySelectorAll('[data-aid]').forEach(b=>b.onclick=()=>delAnchorImg(ui.anchorKind,b.dataset.aid));
  document.getElementById('anchorAddInline').onclick=()=>document.getElementById('anchorFile').click();
}
document.querySelectorAll('.anchor-tabs button').forEach(b=>b.onclick=()=>{ui.anchorKind=b.dataset.akind;renderAnchors()});
document.getElementById('anchorUpload').onclick=()=>document.getElementById('anchorFile').click();
document.getElementById('anchorFile').onchange=e=>{
  const files=[...e.target.files];if(!files.length)return;
  let left=files.length;
  files.forEach(f=>compressAnchor(f,src=>{
    if(src)addAnchorImg(ui.anchorKind,src,f.name);
    if(--left===0)toast('参考图已添加到'+(ui.anchorKind==='style'?'风格锚':'角色锚'));
  }));
  e.target.value='';
};
// 从本卡已配的图挑选（v3.9：文件夹回流已移除）
document.getElementById('anchorPick').onclick=()=>{
  const imgs=P().images.filter(x=>x.src&&/^data:image\//.test(x.src));
  if(!imgs.length){toast('还没有已配到卡的图片，先出图或配一张');return}
  let m=document.getElementById('anchorPickModal');
  if(!m){m=document.createElement('div');m.className='modal-back';m.id='anchorPickModal';
    m.innerHTML=`<div class="modal"><h3>从已配图选参考图</h3><p class="mdsub">点一张加入${ui.anchorKind==='style'?'风格锚':'角色锚'} · 原图不动</p><div id="anchorPickGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:52vh;overflow:auto"></div><div class="modal-foot"><button class="mini" id="anchorPickClose">关闭</button></div></div>`;
    document.body.appendChild(m);
    document.getElementById('anchorPickClose').onclick=()=>m.classList.remove('open');
  }
  const grid=document.getElementById('anchorPickGrid');
  grid.innerHTML=imgs.map(im=>`<img class="anchor-thumb" src="${im.src}" data-iid="${im.id}" title="${esc(im.name||'图')}" style="width:100%;height:88px">`).join('');
  grid.querySelectorAll('[data-iid]').forEach(el=>el.onclick=()=>{
    const im=imgs.find(x=>x.id===el.dataset.iid);
    if(im){addAnchorImg(ui.anchorKind,im.src,im.name||'已配图');m.classList.remove('open')}
  });
  m.classList.add('open');
};
document.getElementById('genBtn').onclick=generate;
// ======== v3.10：输入建议框（纯本地即时层，零请求）============
function hideSuggest(){
  const bar=document.getElementById('suggestBar');if(bar){bar.classList.add('hidden');bar.innerHTML=''}
}
function showSuggest(){
  const bar=document.getElementById('suggestBar'),seed=document.getElementById('seed');
  if(!bar||!seed)return;
  if(S.suggestOn===false){hideSuggest();return}
  const q=seed.value.trim();
  if(!q){hideSuggest();return}
  const hits=suggestMatch(q);
  if(!hits.length){hideSuggest();return}
  bar.innerHTML=hits.map((x,i)=>`<span class="suggest-chip" data-i="${i}">${esc(x.text)} <b>· ${esc(x.src)}</b></span>`).join('');
  bar.classList.remove('hidden');
  bar.querySelectorAll('.suggest-chip').forEach(ch=>ch.onclick=()=>{
    const hit=hits[+ch.dataset.i];if(!hit)return;
    const cur=seed.value,pos=seed.selectionStart??cur.length,end=seed.selectionEnd??pos;
    // v3.13：替换正在输入的部分词（前缀关系），非前缀则在光标处插入。
    const r=applySuggestion(cur,pos,end,hit.text);
    seed.value=r.value;seed.focus();seed.setSelectionRange(r.pos,r.pos);
    showSuggest();
  });
}
// v3.13：点选候选时替换「正在输入的部分词」，而不是无条件在光标处插入（修「输入猫点猫娘得猫猫娘」）。
// 纯函数便于单测；suggestMatch 候选池与匹配逻辑不动。
const SUGGEST_SEP=/[\s,，。.!！?？、;；:：()（）\[\]【】{}"'“”‘’《》<>]/;
function applySuggestion(cur,pos,end,text){
  const s=String(cur||''),p=Math.max(0,Math.min(s.length,pos==null?s.length:pos)),e=Math.max(p,Math.min(s.length,end==null?p:end));
  // 光标前的部分词：从光标往前到最近分隔符/空白/标点
  let ws=p;while(ws>0&&!SUGGEST_SEP.test(s[ws-1]))ws--;
  const partial=s.slice(ws,p);
  // 仅当候选以该部分词开头（部分词是候选前缀）时替换；否则按现状插入。
  if(partial&&String(text).indexOf(partial)===0){
    // 光标后到下一个分隔符的一段；若其开头是候选补上 partial 后的尾巴，则跳过它，避免「猫娘好」→「猫娘娘好」
    let we=p;while(we<s.length&&!SUGGEST_SEP.test(s[we]))we++;
    const tail=String(text).slice(partial.length),after=s.slice(p,we);
    let ov=0;while(ov<tail.length&&ov<after.length&&tail[ov]===after[ov])ov++;
    return {value:s.slice(0,ws)+text+s.slice(p+ov),pos:ws+text.length};
  }
  return {value:s.slice(0,p)+text+s.slice(e),pos:p+text.length};
}
const seedEl=document.getElementById('seed');
if(seedEl)seedEl.addEventListener('input',showSuggest);
// v3.8：reviewBtn 已迁入工作台复盘区，动态生成时绑定（见 renderWorkbench）

// theme
function applyTheme(){
  const light=S.theme!=='dark';
  document.documentElement.setAttribute('data-theme',light?'light':'dark');
  document.getElementById('themeBtn').textContent=light?'☀ 亮色':'☾ 暗色';
}
document.getElementById('themeBtn').onclick=()=>{
  S.theme=S.theme==='dark'?'light':'dark';save();applyTheme();
  toast(S.theme==='light'?'已切到亮色主题':'已切到暗色主题');
};
