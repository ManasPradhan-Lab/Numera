/* Numera keyboard layer: Tally/Medora-style shortcuts, Enter to move, Esc to go back */
(function(){
'use strict';
const N=window.Numera;if(!N)return;
const $=s=>document.querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const route=()=>(location.hash||'#'+(N.START||'home')).slice(1);
const go=r=>{location.hash='#'+r};
const typing=el=>el&&(el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const modRoute=r=>/^(acc-|rep-)/.test(r)||r==='m'||r.startsWith('m/');
const overlayOpen=()=>!!document.querySelector('.acc-modal,.acc-pal,#msh,.rp-modal')||($('#modal')&&$('#modal').style.display==='flex');

const ALT={KeyH:['home','Home'],KeyD:['dash','Owner dashboard'],KeyS:['sale/new','New sales invoice'],KeyP:['purchase/new','New purchase bill'],KeyR:['money','Receipts and payments'],KeyI:['items','Items and stock'],KeyC:['parties','Customers and suppliers'],KeyA:['acc-gateway','Accounts'],KeyT:['gst','GST summary'],KeyE:['rep-home','Reports'],KeyM:['m','Mobile app']};
const FK={F8:['sale/new','New sales invoice'],F9:['purchase/new','New purchase bill'],F6:['money','Receipt or payment']};

/* ---------- help overlay ---------- */
function help(){
 if($('#kbh')){closeHelp();return}
 const row=(k,t)=>`<tr><td>${k.split(' / ').map(x=>`<kbd>${x}</kbd>`).join(' or ')}</td><td>${t}</td></tr>`;
 const d=document.createElement('div');d.id='kbh';d.setAttribute('role','dialog');d.setAttribute('aria-label','Keyboard shortcuts');
 d.innerHTML=`<div class="kbbox" tabindex="-1"><div class="kbhd"><h3>Keyboard shortcuts</h3><button class="btn s sm" id="kbx" type="button">Close <kbd class="kb">Esc</kbd></button></div>
 <div class="kbcols"><div><h4>Go anywhere</h4><table>${row('Alt+H','Home (departments)')}${Object.entries(ALT).filter(([c])=>c!=='KeyH').map(([c,[r,t]])=>row('Alt+'+c.slice(3),t)).join('')}${row('/ / Ctrl+K','Search the menu')}</table></div>
 <div><h4>Create (like Tally)</h4><table>${Object.entries(FK).map(([k,[r,t]])=>row(k,t)).join('')}${row('N','New entry on a list screen')}</table>
 <h4>Forms</h4><table>${row('Enter','Next field')}${row('Shift+Enter','Previous field')}${row('Ctrl+S / Ctrl+Enter','Save')}${row('Alt+L','Add a line to an invoice or bill')}${row('Esc','Leave the field, then go back')}</table>
 <h4>Lists and Home</h4><table>${row('↑ / ↓','Move between rows')}${row('Enter','Open the row')}${row('F','Jump to the search box')}${row('Letter on a tile','Open that department')}${row('← → ↑ ↓','Move between tiles')}</table>
 <h4>Accounts screens</h4><p class="mute" style="margin:0">Voucher entry keeps its own Tally keys (F4 to F10 for voucher types, Alt+G or Ctrl+K to go to any screen).</p></div></div></div>`;
 document.body.appendChild(d);
 d.addEventListener('click',e=>{if(e.target===d||e.target.closest('#kbx'))closeHelp()});
 setTimeout(()=>{const b=$('#kbx');if(b)b.focus()},20);
}
function closeHelp(){const d=$('#kbh');if(d)d.remove()}

/* ---------- helpers ---------- */
function focusables(form){
 return $$('input,select,textarea,button[type=submit],button:not([type])',form).filter(el=>!el.disabled&&el.type!=='hidden'&&el.tabIndex!==-1&&el.offsetParent!==null&&!(el.tagName==='BUTTON'&&el.type!=='submit'));
}
function moveField(el,dir){
 const form=el.form||el.closest('form');if(!form)return false;
 let list=focusables(form);
 // a radio group counts as one stop
 list=list.filter(x=>!(x.type==='radio'&&x!==el&&!x.checked&&list.some(y=>y.type==='radio'&&y.name===x.name&&y.checked)));
 let i=list.indexOf(el);if(i<0)return false;
 let j=i+dir;
 while(list[j]&&el.type==='radio'&&list[j].type==='radio'&&list[j].name===el.name)j+=dir;
 let t=list[j];if(!t)return false;
 if(form.id==='df'&&el.tagName==='INPUT'){ // the bill form re-draws on change: keep the place
  const sel=t.dataset&&t.dataset.k?'[data-l="'+t.dataset.l+'"][data-k="'+t.dataset.k+'"]':(t.name?'[name="'+t.name+'"]':(t.id?'#'+t.id:null));
  if(sel){N.focusNext(sel);el.blur();const n=document.querySelector('#df '+sel);if(n)t=n}
 }
 t.focus();if(t.select&&t.tagName==='INPUT'&&/text|number|search|email|tel/.test(t.type))try{t.select()}catch(e){}
 return true;
}
function submitForm(){
 const a=document.activeElement;
 let f=a&&(a.form||a.closest&&a.closest('form'));
 if(!f&&$('#modal').style.display==='flex')f=$('#mbox form');
 if(!f){const fs=$$('#view form').filter(x=>!x.closest('[class*="acc-"],[class*="rp-"]'));if(fs.length===1)f=fs[0];else f=$('#df')||$('#mf')||fs[0]}
 if(!f)return false;
 if(f.requestSubmit)f.requestSubmit();else f.dispatchEvent(new Event('submit',{cancelable:true}));
 return true;
}
const ROWSEL='tr.cl,tr[data-go],tr[data-edit],tr[data-tile],.row[data-act]';
function rows(){return $$(ROWSEL,$('#view')).filter(r=>r.offsetParent!==null)}
function tileMove(t,key){
 const ts=$$('#view .tile');const i=ts.indexOf(t);if(i<0)return;
 const r=t.getBoundingClientRect();let best=null,bd=1e9;
 ts.forEach((x,j)=>{if(j===i)return;const q=x.getBoundingClientRect();const dx=q.left-r.left,dy=q.top-r.top;
  let ok=false,dist=0;
  if(key==='ArrowRight'){ok=(Math.abs(dy)<8&&dx>0)||(dy>8);dist=Math.abs(dy)<8?dx:1e5+dy*10+q.left}
  if(key==='ArrowLeft'){ok=(Math.abs(dy)<8&&dx<0)||(dy<-8);dist=Math.abs(dy)<8?-dx:1e5-dy*10-q.left}
  if(key==='ArrowDown'){ok=dy>8;dist=dy*10+Math.abs(dx)}
  if(key==='ArrowUp'){ok=dy<-8;dist=-dy*10+Math.abs(dx)}
  if(ok&&dist<bd){bd=dist;best=x}});
 if(best)best.focus();
}

/* ---------- main key handler (capture: runs before module handlers) ---------- */
window.addEventListener('keydown',e=>{
 const r=route(),a=document.activeElement,k=e.key,inMod=modRoute(r);
 // help overlay
 if($('#kbh')){if(k==='Escape'||k==='?'){e.preventDefault();e.stopPropagation();closeHelp()}return}
 // Esc
 if(k==='Escape'){
  if(inMod||document.querySelector('.acc-modal,.acc-pal,#msh,.rp-modal'))return; // accounts, reports and mobile handle their own Esc
  if($('#modal').style.display==='flex'){e.preventDefault();N.closeModal();return}
  if($('#sres')&&$('#sres').style.display==='block')return;
  if(typing(a)){a.blur();return}
  if(r==='home'||r==='m'||r.startsWith('m/'))return;
  e.preventDefault();
  const [p,b]=r.split('/');
  if(b){go(p==='sale'?'sales':p==='purchase'?'purchases':p==='party'?'parties':'home')}else go('home');
  return;
 }
 if(e.ctrlKey||e.metaKey){
  if((k==='s'||k==='S'||k==='Enter')&&!inMod&&!e.altKey){if(submitForm()){e.preventDefault();e.stopPropagation()}return}
  return;
 }
 // Alt shortcuts (use e.code so Mac Option works)
 if(e.altKey&&!e.shiftKey){
  if(e.code==='KeyH'){e.preventDefault();e.stopPropagation();go('home');return}
  if(inMod&&r!=='m')return; // accounts and reports keep their own Alt keys
  if(e.code==='KeyL'&&$('#addl')){e.preventDefault();$('#addl').click();return}
  const m=ALT[e.code];if(m){e.preventDefault();e.stopPropagation();go(m[0]);return}
  return;
 }
 // Tally-style F keys
 if(FK[k]&&!/^acc-/.test(r)&&!overlayOpen()){e.preventDefault();go(FK[k][0]);return}

 // Enter / Shift+Enter in forms: move between fields
 if(k==='Enter'&&a&&a.form&&!inMod&&/^(INPUT|SELECT)$/.test(a.tagName)&&!['submit','button','file'].includes(a.type)){
  const f=a.form;
  if(a.type==='radio'&&!e.shiftKey){e.preventDefault();submitForm();return}
  if(f.id==='df'&&!e.shiftKey&&a.dataset.k){
   const li=+a.dataset.l,n=$$('#df [data-k="item"]').length;
   if(a.dataset.k==='gst'&&li===n-1){const it=$(`#df [data-l="${li}"][data-k="item"]`);if(it&&it.value){e.preventDefault();$('#addl').click();return}}
   if(a.dataset.k==='item'&&!a.value&&li===n-1&&n>1){e.preventDefault();const nt=$('#df [name=notes]');if(nt)nt.focus();return}
  }
  e.preventDefault();
  if(!moveField(a,e.shiftKey?-1:1)&&!e.shiftKey)submitForm();
  return;
 }
 if(typing(a)||overlayOpen())return;
 if(inMod)return;

 if(k==='?'){e.preventDefault();help();return}
 // home tiles
 if(r==='home'){
  if(a&&a.classList&&a.classList.contains('tile')&&k.startsWith('Arrow')){e.preventDefault();tileMove(a,k);return}
  if(k.startsWith('Arrow')&&!(a&&a.classList&&a.classList.contains('tile'))){const t=$('#view .tile');if(t){e.preventDefault();t.focus()}return}
  if(/^[a-zA-Z]$/.test(k)&&!e.shiftKey){const t=$(`#view .tile[data-k="${k.toUpperCase()}"]`);if(t){e.preventDefault();go(t.dataset.tile)}return}
 }
 // list rows
 if(k==='ArrowDown'||k==='ArrowUp'){
  const rs=rows();if(!rs.length)return;
  const i=rs.indexOf(a);e.preventDefault();
  const t=i<0?rs[k==='ArrowDown'?0:rs.length-1]:rs[Math.max(0,Math.min(rs.length-1,i+(k==='ArrowDown'?1:-1)))];
  t.focus();t.scrollIntoView({block:'nearest'});return;
 }
 if(k==='Enter'&&a&&a.matches&&a.matches(ROWSEL)){e.preventDefault();a.click();return}
 if(k==='n'||k==='N'){const b=$('#topact [data-key=n]')||$('#topact a.btn,#topact button.btn:not(#kbhelp2)')||$('#view #newi,#view [data-new]');if(b){e.preventDefault();b.click();return}}
 if(k==='f'||k==='F'){const s=$('#view .bar input.i,#view input[type=search]');if(s){e.preventDefault();s.focus();s.select();return}}
},true);

/* ---------- decorate screens with focus targets and key hints ---------- */
function kb(t){const s=document.createElement('kbd');s.className='kb';s.textContent=t;return s}
function decorate(){
 const r=route();
 $$(ROWSEL,$('#view')).forEach(x=>{if(!x.hasAttribute('tabindex'))x.tabIndex=0});
 if(!modRoute(r)){
  const b=$('#topact [data-key=n]')||$('#topact a.btn,#topact button.btn:not(#kbhelp2)');
  if(b&&!b.querySelector('.kb'))b.appendChild(kb('N'));
  $$('#view button[type=submit],#mbox button[type=submit]').forEach(x=>{if(!x.querySelector('.kb')&&!x.closest('[class*="acc-"],[class*="rp-"]'))x.appendChild(kb('Ctrl+S'))});
 }
 // sidebar hints
 const map={};Object.entries(ALT).forEach(([c,[rt]])=>map[rt]='Alt+'+c.slice(3));
 $$('#navlist a[href]').forEach(a=>{const rt=a.getAttribute('href').slice(1);if(map[rt]&&!a.querySelector('.nk')){const s=document.createElement('span');s.className='nk';s.textContent=map[rt];a.appendChild(s)}});
 document.body.classList.toggle('kb-mob',r==='m'||r.startsWith('m/'));
}
let pend=false;
const mo=new MutationObserver(()=>{if(pend)return;pend=true;requestAnimationFrame(()=>{pend=false;mo.disconnect();try{decorate()}finally{observe()}})});
function observe(){['#view','#topact','#navlist','#mbox'].forEach(s=>{const el=$(s);if(el)mo.observe(el,{childList:true,subtree:true})})}
observe();decorate();

/* sidebar: arrows move between menu links */
document.addEventListener('keydown',e=>{const a=document.activeElement;if(!a||!a.closest||!a.closest('#navlist'))return;if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;const ls=$$('#navlist a[href]');const i=ls.indexOf(a);if(i<0)return;e.preventDefault();const t=ls[Math.max(0,Math.min(ls.length-1,i+(e.key==='ArrowDown'?1:-1)))];t.focus()});

/* top bar button and bottom key strip */
const top=$('.top');
if(top&&!$('#kbbtn')){const b=document.createElement('button');b.id='kbbtn';b.type='button';b.className='btn s sm hide-m';b.title='Keyboard shortcuts (?)';b.innerHTML='⌨ <span>Keys</span>';b.onclick=help;top.insertBefore(b,$('#topact'))}
const strip=document.createElement('div');strip.id='kbstrip';
strip.innerHTML=[['F8','Sale'],['F9','Purchase'],['F6','Receipt'],['Alt+H','Home'],['/','Search'],['N','New'],['Enter','Next field'],['Ctrl+S','Save'],['Esc','Back'],['?','All keys']].map(([k,t])=>`<span><kbd>${k}</kbd>${t}</span>`).join('');
strip.addEventListener('click',e=>{if(e.target.closest('span:last-child'))help()});
document.body.appendChild(strip);

window.NumeraKeys={help};
})();
