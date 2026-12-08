// ---------- Drawer / Modal wiring ----------
const drawer=document.getElementById('drawer');
document.getElementById('govBtn').onclick=()=>{renderGovernance();drawer.classList.add('open')};
document.getElementById('drawerClose').onclick=()=>drawer.classList.remove('open');
const DRAWER_TABS=['pref','mem','fav','insp','tired','log','prop','tag','search','role','bin','img','ctl'];
function switchDrawerTab(tab){
  document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));
  DRAWER_TABS.forEach(t=>{const el=document.getElementById('tab-'+t);if(el)el.classList.toggle('hidden',t!==tab)});
  if(tab==='fav')renderFavorites();
  if(tab==='insp')renderInspiration();
  if(tab==='tired')renderTired();
  if(tab==='log')renderInputLog();
  if(tab==='prop')renderProposals();
  if(tab==='tag')renderTagPool();
  if(tab==='search')renderSearch();
  if(tab==='role')renderPresets();
  if(tab==='bin')renderBin();
  if(tab==='img'){renderImages();renderClaimHint()}
}
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>switchDrawerTab(b.dataset.tab));