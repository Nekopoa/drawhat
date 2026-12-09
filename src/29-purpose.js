// ---------- v3.14 D 项：用途点选（标注，不是生成指令）----------
// 用途是用户点选的标注，存到卡上 c.purpose；编译/导出时按方言使用（Seedream 系才置前）。
// 硬线：用途不选就是"整项不存在"——不得给任何卡填默认用途；选了也不改写卡片正文的其他部分，只在出口注入一个用途前缀。

// 用途候选（种子示例，按界面用户语言；无"默认选中"项，不选就是不存在）
const PURPOSE_OPTIONS=['角色展示图','氛围图','场景概念图','头像特写','海报','封面图'];

// 读卡上用途：没有就是 ''（不存在），不回填默认。
function cardPurpose(c){return (c&&typeof c.purpose==='string'&&c.purpose.trim())?c.purpose.trim():''}

// 点选用途（用户操作路径）：把用途写到卡上；传空表示清除（回到"不存在"）。
// 这是唯一写入 c.purpose 的路径；不改 promptText/layers/machine 等正文任何部分。
function setCardPurpose(cardId,purpose){
  const c=P().cards.find(x=>x.id===cardId);if(!c)return false;
  const t=String(purpose||'').trim();
  if(t&&!PURPOSE_OPTIONS.includes(t))return false;
  if(t)c.purpose=t;else delete c.purpose;
  recordVersion&&recordVersion(c,'用途标注',t?('用途：'+t):'清除用途');
  save();
  if(typeof renderWorkbench==='function'&&ui.view==='wb')renderWorkbench();
  else if(typeof renderAll==='function')renderAll();
  toast(t?('已标注用途：'+t):'已清除用途标注');
  return true;
}

// 编译/导出时的用途前缀：只有"用户已选用途"且目标方言确有用途置前习惯（Seedream 系）才生成。
// 返回 {prefix, note}；prefix 拼到机器面最前，note 进编译说明。未选 → 返回空，机器面不出现用途表述。
function purposeCompile(c,card,d){
  const purpose=cardPurpose(c);
  if(!purpose||!card||!d)return {prefix:'',note:''};
  const seedream=/seedream|即梦|豆包/i.test(card.model)||/用途|重要信息靠前|主体.*前/.test(String(d.structure||''));
  if(!seedream)return {prefix:'',note:''}; // 其余方言不因用途改写正文
  const tr=d.langPref==='en';
  return {prefix:(tr?'Purpose: '+purpose+'；':'用途：'+purpose+'，'),note:'已按你选的用途把用途与主体前置'};
}

// 工作台概念区：用途点选条（一排候选，点选即标注；再点已选的=清除）。
function renderPurposeBar(card){
  const el=document.getElementById('wbPurposeBar');if(!el||!card)return;
  const cur=cardPurpose(card);
  el.innerHTML=`<span class="pb-label">这张图打算用在哪（可选）：</span>`
    +PURPOSE_OPTIONS.map(p=>`<button class="pb-chip ${cur===p?'on':''}" data-purpose="${esc(p)}" aria-pressed="${cur===p?'true':'false'}">${esc(p)}</button>`).join('')
    +(cur?`<button class="pb-clear" id="pbClear">清除</button>`:'')
    +`<span class="pb-hint">只作标注，按目标格式影响提示词开头；不选就不写，不改画面内容。</span>`;
  el.querySelectorAll('[data-purpose]').forEach(b=>b.onclick=()=>{
    const p=b.dataset.purpose;setCardPurpose(card.id,cur===p?'':p);
  });
  const cl=document.getElementById('pbClear');if(cl)cl.onclick=()=>setCardPurpose(card.id,'');
}
