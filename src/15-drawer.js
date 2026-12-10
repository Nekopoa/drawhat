// ---------- v3.16 Drawer / Modal wiring：可搜索分组设置页 ----------
const drawer=document.getElementById('drawer');
// 页眉「我的偏好」直达设置页（治理内容不再挂在设置弹窗的按钮后面）
function openGovernance(){
  renderGovernance();
  // v3.16：初次打开默认呈现「偏好与记忆」整组（一组一屏），而非孤零零一个页签
  if(typeof switchDrawerGroup==='function')switchDrawerGroup('pref');
  drawer.classList.add('open');
}
if(document.getElementById('govBtn'))document.getElementById('govBtn').onclick=openGovernance;
document.getElementById('drawerClose').onclick=()=>drawer.classList.remove('open');
// 13 个页签归入 5 个任务分组；组间是页内切换，不叠加容器层
const DRAWER_TABS=['pref','mem','fav','insp','tired','log','prop','tag','search','role','bin','img','ctl'];
const DRAWER_GROUPS={pref:['pref','mem','tired','fav'],flow:['insp','log','prop','search'],card:['tag','bin','img'],role:['role'],switch:['ctl']};
function _renderDrawerTab(t){
  if(t==='fav')renderFavorites();
  if(t==='insp')renderInspiration();
  if(t==='tired')renderTired();
  if(t==='log')renderInputLog();
  if(t==='prop')renderProposals();
  if(t==='tag')renderTagPool();
  if(t==='search')renderSearch();
  if(t==='role')renderPresets();
  if(t==='bin')renderBin();
  if(t==='img'){renderImages();renderClaimHint()}
}
function switchDrawerTab(tab){
  const grp=Object.keys(DRAWER_GROUPS).find(g=>DRAWER_GROUPS[g].includes(tab));
  document.querySelectorAll('#setGroups button').forEach(x=>x.classList.toggle('active',x.dataset.group===grp));
  DRAWER_TABS.forEach(t=>{const el=document.getElementById('tab-'+t);if(el)el.classList.toggle('hidden',t!==tab)});
  _renderDrawerTab(tab);
}
// 分组切换：同组多个页签同屏（一组一屏，页内切换不加层）
function switchDrawerGroup(g){
  document.querySelectorAll('#setGroups button').forEach(x=>x.classList.toggle('active',x.dataset.group===g));
  const show=DRAWER_GROUPS[g]||[];
  DRAWER_TABS.forEach(t=>{const el=document.getElementById('tab-'+t);if(el)el.classList.toggle('hidden',!show.includes(t))});
  show.forEach(t=>_renderDrawerTab(t));
}
document.querySelectorAll('#setGroups button').forEach(b=>b.onclick=()=>switchDrawerGroup(b.dataset.group));
