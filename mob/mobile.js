/* Numera mobile: one app for every role, from security gate to owner.
   Lives inside the Numera web app (same saved data). Routes: #m and #m-<screen>.
   Data shapes: /mnt/project-files/numera/app/MODULES-people.md */
(function(){
'use strict';
const Nm=window.Numera;
if(!Nm)return;
const {esc,money,num,r2,dmy,toast}=Nm;
const L=k=>Nm.list(k), G=id=>Nm.get(id);
const pad=n=>String(n).padStart(2,'0');
const ld=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const tdy=()=>ld(new Date());
const nowT=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ld(d)};
const diffD=(a,b)=>Math.round((pd(a)-pd(b))/864e5);
const mdays=ym=>{const [y,m]=ym.split('-').map(Number);return new Date(y,m,0).getDate()};
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const mlab=ym=>MON[+ym.slice(5,7)-1]+' '+ym.slice(0,4);
const dlab=s=>s?(+s.slice(8,10))+' '+MON[+s.slice(5,7)-1]:'';
const short=n=>{n=num(n);const a=Math.abs(n);return (n<0?'-':'')+'₹'+(a>=1e7?r2(a/1e7)+' Cr':a>=1e5?r2(a/1e5)+' L':a>=1e3?r2(a/1e3)+' K':Math.round(a))};
const ini=n=>String(n||'?').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const minsOf=t=>{if(!t)return 0;const [h,m]=t.split(':').map(Number);return h*60+m};
const dur=m=>m<60?m+' min':Math.floor(m/60)+'h '+pad(m%60)+'m';
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- icons ---------- */
const P={home:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',dues:'M6 4h12M6 9h12M6 4c7 0 8 10 0 10l8 7',ok:'M20 6L9 17l-5-5',team:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',more:'M4 6h16M4 12h16M4 18h16',plus:'M12 5v14M5 12h14',clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',cal:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',wallet:'M3 7h18v13H3zM3 7l3-4h12l3 4M16 14h2',user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',box:'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',truck:'M1 5h14v11H1zM15 9h4l4 4v3h-8M5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',alert:'M12 3l10 18H2zM12 10v5M12 18h.01',target:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8',cart:'M3 3h2l3 12h11l2-8H6M9 20h.01M18 20h.01',pct:'M19 5L5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',gate:'M4 21V4h11v17M15 7h5v14M2 21h20M12 13h.01',badge:'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 16c1-2 5-2 6 0M14 9h4M14 13h4',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',grid:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',rcpt:'M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2zM9 7h6M9 11h6M9 15h4',x:'M18 6L6 18M6 6l12 12',phone:'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',chat:'M21 12a8 8 0 0 1-11.8 7L3 21l2-6A8 8 0 1 1 21 12z',chev:'M9 6l6 6-6 6',swap:'M7 16V4M3 8l4-4 4 4M17 8v12M21 16l-4 4-4-4'};
const ic=(k,cls)=>`<svg class="ico ${cls||''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]||''}"/></svg>`;
function logo(ink,size){size=size||32;const on=[[1,0,0,1],[1,2,0,1],[1,0,2,1],[1,0,0,1]];let s='';on.forEach((row,y)=>row.forEach((v,x)=>{s+=`<rect x="${20+x*21}" y="${20+y*21}" width="17" height="17" rx="4" fill="${v===2?'#FACC15':'#FFFFFF'}" opacity="${v===0?0.2:1}"/>`}));return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" rx="26" fill="${ink?'#2A2A2A':'#0F766E'}"/>${s}</svg>`}

/* ---------- roles ---------- */
const ROLES={
 owner:{l:'Owner',d:'Business at a glance, dues, approvals',tabs:[['today','Today','home'],['dues','Dues','dues'],['approve','Approvals','ok'],['team','Team','team'],['more','More','more']]},
 accountant:{l:'Accountant',d:'Receipts, payments, GST, claims',tabs:[['acct','Home','home'],['entry','Entry','plus'],['dues','Dues','dues'],['gst','GST','pct'],['me','Me','user']]},
 sales:{l:'Sales',d:'Leads, customers, orders, collections',tabs:[['leads','Leads','target'],['custs','Customers','team'],['order','Order','cart'],['collect','Collect','wallet'],['me','Me','user']]},
 store:{l:'Store',d:'Stock, goods received, reorder',tabs:[['stock','Stock','box'],['grn','Receive','truck'],['low','Reorder','alert'],['me','Me','user']]},
 hr:{l:'HR',d:'Attendance register, leave, payroll',tabs:[['hrhome','Today','home'],['register','Register','grid'],['approve','Leaves','ok'],['payroll','Payroll','wallet'],['people','People','team']]},
 employee:{l:'Employee',d:'Punch in, leave, payslips, claims',tabs:[['punch','Attendance','clock'],['leave','Leave','cal'],['pay','Payslips','wallet'],['claims','Claims','rcpt'],['me','Me','user']]},
 guard:{l:'Front desk',d:'Gate check-in, visitors, appointments',tabs:[['gate','Check-in','gate'],['inside','Inside','badge'],['appts','Expected','cal'],['log','Log','list'],['me','Me','user']]}
};
const TITLES={today:'Today',dues:'Dues',approve:'Approvals',team:'Team today',more:'More',acct:'Accounts',entry:'Quick entry',gst:'GST this month',me:'Me',leads:'Leads',custs:'Customers',order:'New order',collect:'Collect payment',stock:'Stock',grn:'Goods received',low:'Reorder list',hrhome:'Attendance today',register:'Attendance register',payroll:'Payroll',people:'People',punch:'My attendance',leave:'My leave',pay:'My payslips',claims:'My expense claims',gate:'Visitor check-in',inside:'Inside now',appts:'Expected visitors',log:'Visitor log',invite:'Invite a visitor'};
const PKEY='numera-mob-persona';
let ME=(()=>{try{return JSON.parse(localStorage.getItem(PKEY))||null}catch(e){return null}})()||{role:'owner',emp:''};
function saveMe(){try{localStorage.setItem(PKEY,JSON.stringify(ME))}catch(e){}}
const myEmp=()=>ME.emp?G(ME.emp):null;

/* ---------- state ---------- */
const M={root:null,screen:'',sheet:null,dirty:false,seg:{},q:'',date:'',month:'',lines:null,pass:null};
const emps=()=>L('employee').filter(e=>e.active!==false).sort((a,b)=>String(a.code||'').localeCompare(String(b.code||''))||String(a.name).localeCompare(String(b.name)));
const ename=id=>{const e=G(id);return e?e.name:'Someone'};

/* ---------- attendance ---------- */
const attId=(emp,ym)=>'att_'+emp+'_'+ym;
function att(emp,date){const d=G(attId(emp,date.slice(0,7)));return d&&d.days?d.days[date.slice(8,10)]||null:null}
async function setAtt(emp,date,patch){
 const ym=date.slice(0,7),id=attId(emp,ym),cur=G(id)||{emp,month:ym,days:{}};
 const days=Object.assign({},cur.days||{});const dd=date.slice(8,10);
 if(patch===null)delete days[dd];else days[dd]=Object.assign({},days[dd]||{},patch);
 await Nm.put('attendance',{emp,month:ym,days,sample:cur.sample||undefined},id);
}
const isSun=s=>pd(s).getDay()===0;
function onLeave(emp,date){return L('leave').find(l=>l.emp===emp&&l.status==='approved'&&l.from<=date&&l.to>=date)}
function dayStatus(emp,date){const a=att(emp,date);if(a&&a.st)return a.st;if(a&&a.in)return 'P';if(onLeave(emp,date))return 'L';if(isSun(date))return 'WO';return ''}
const ST={P:['Present',''],A:['Absent','r'],HD:['Half day','a'],L:['On leave','b'],WO:['Week off','g'],H:['Holiday','g'],'':['Not marked','g']};
function leaveDays(from,to){let n=0,d=from;while(d<=to){if(!isSun(d))n++;d=addD(d,1)}return n}
const nwd=()=>{let d=addD(tdy(),1);while(isSun(d))d=addD(d,1);return d};
const QUOTA={CL:12,SL:7,EL:15};
function leaveBal(emp){const y=fyStart();const used={CL:0,SL:0,EL:0,LOP:0};L('leave').forEach(l=>{if(l.emp===emp&&l.status==='approved'&&l.from>=y)used[l.type]=(used[l.type]||0)+num(l.days)});return used}
function fyStart(){const t=tdy();const y=+t.slice(0,4),m=+t.slice(5,7);return (m>=4?y:y-1)+'-04-01'}

/* ---------- payroll ---------- */
function slipFor(emp,ym){
 const e=G(emp);if(!e)return null;const md=mdays(ym);let abs=0;
 for(let i=1;i<=md;i++){const d=ym+'-'+pad(i);if(d>tdy())break;const s=dayStatus(emp,d);if(s==='A')abs+=1;else if(s==='HD')abs+=.5}
 L('leave').forEach(l=>{if(l.emp===emp&&l.status==='approved'&&l.type==='LOP'){let d=l.from;while(d<=l.to){if(d.slice(0,7)===ym&&!isSun(d))abs+=1;d=addD(d,1)}}});
 const paid=Math.max(0,md-abs),f=paid/md,s=e.salary||{};
 const earn={basic:r2(num(s.basic)*f),hra:r2(num(s.hra)*f),special:r2(num(s.special)*f)};
 const gross=r2(earn.basic+earn.hra+earn.special);
 const hs=G('hr_settings')||{},pfCap=num(hs.pfCap)||15000,esiCap=num(hs.esiCap)||21000,ptAmt=hs.pt!=null?num(hs.pt):200,ptAbove=hs.ptAbove!=null?num(hs.ptAbove):15000;
 const ded={pf:e.pf?Math.round(Math.min(earn.basic,pfCap)*.12):0,esi:e.esi&&gross<=esiCap?Math.ceil(gross*.0075):0,pt:e.pt&&gross>ptAbove?ptAmt:0,tds:0,adv:0};
 const td=ded.pf+ded.esi+ded.pt;
 return {emp,paidDays:paid,monthDays:md,earn,gross,ded,net:r2(gross-td)};
}

/* ---------- receivables (bill-wise, oldest first) ---------- */
function billsOut(pid){
 const p=G(pid);if(!p)return [];const sup=p.type==='supplier';
 const docs=L(sup?'purchase':'sale').filter(d=>d.party===pid).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
 const bills=[];if(num(p.ob)>0)bills.push({no:'Opening',date:fyStart(),total:num(p.ob)});
 docs.forEach(d=>bills.push({no:d.no,date:d.date,total:num(d.total),id:d.id}));
 let cr=L(sup?'payment':'receipt').filter(d=>d.party===pid).reduce((a,d)=>a+num(d.amount)+num(d.ded),0)+(num(p.ob)<0?-num(p.ob):0);
 const out=[];bills.forEach(b=>{const use=Math.min(cr,b.total);cr-=use;const left=r2(b.total-use);if(left>0.5){const due=addD(b.date,num(p.creditDays)||0);out.push(Object.assign({},b,{left,due,over:diffD(tdy(),due)}))}});
 return out;
}
const BK=[['Not due',x=>x<=0,'var(--p2)'],['1-30',x=>x>0&&x<=30,'#F59E0B'],['31-60',x=>x>30&&x<=60,'#EA580C'],['61-90',x=>x>60&&x<=90,'#DC2626'],['90+',x=>x>90,'#7F1D1D']];
function ageing(type){
 const rows=[];const tot=[0,0,0,0,0];
 L('party').filter(p=>p.type===type).forEach(p=>{const b=billsOut(p.id);if(!b.length)return;const bk=[0,0,0,0,0];b.forEach(x=>{const i=BK.findIndex(k=>k[1](x.over));bk[i]+=x.left;tot[i]+=x.left});const sum=bk.reduce((a,c)=>a+c,0);rows.push({p,bk,sum,over:sum-bk[0],maxOver:Math.max(0,...b.map(x=>x.over))})});
 rows.sort((a,b)=>b.over-a.over||b.sum-a.sum);return {rows,tot};
}
const ageBar=bk=>{const s=bk.reduce((a,c)=>a+c,0)||1;return `<div class="age">${bk.map((v,i)=>v?`<i style="width:${v/s*100}%;background:${BK[i][2]}"></i>`:'').join('')}</div>`};

/* ---------- money docs ---------- */
function nextNo(kind,prefix){let mx=0;L(kind).forEach(d=>{const m=String(d.no||'').match(/(\d+)$/);if(m)mx=Math.max(mx,+m[1])});return prefix+String(mx+1).padStart(4,'0')}
function calcDoc(lines,inter){let taxable=0,tax=0;const byRate={};lines.forEach(l=>{const t=r2(num(l.qty)*num(l.rate)*(1-num(l.disc)/100));const g=r2(t*num(l.gst)/100);taxable+=t;tax+=g;const k=num(l.gst);byRate[k]=byRate[k]||{taxable:0,tax:0};byRate[k].taxable=r2(byRate[k].taxable+t);byRate[k].tax=r2(byRate[k].tax+g)});taxable=r2(taxable);tax=r2(tax);const igst=inter?tax:0,cgst=inter?0:r2(tax/2),sgst=inter?0:r2(tax-r2(tax/2));const raw=taxable+tax,total=Math.round(raw);return {taxable,cgst,sgst,igst,tax,round:r2(total-raw),total,byRate}}
const inter=pid=>{const p=G(pid),my=Nm.profile().state;return !!(p&&p.state&&my&&p.state!==my)};
const sumOf=(kind,f)=>L(kind).filter(f).reduce((a,d)=>a+num(d.total!=null&&kind!=='receipt'&&kind!=='payment'?d.total:d.amount),0);

/* ---------- shell plumbing ---------- */
function cur(){const r=(location.hash||'').slice(1);return r==='m'?'':r.replace(/^m-/,'')}
function tabsFor(){return ROLES[ME.role]||ROLES.owner}
function screen(){const s=cur();return s&&TITLES[s]?s:tabsFor().tabs[0][0]}
function busy(){const a=document.activeElement;return (M.root&&a&&M.root.contains(a)&&a.matches('input,textarea,select'))||(M.sheet&&M.sheet.form)}
function mount(el){try{const s=JSON.parse(localStorage.getItem(PKEY));if(s&&ROLES[s.role])ME=s}catch(e){}closeSheet(true);M.sheet=null;M.root=el;document.body.classList.add('mobmode');draw()}
function refresh(){if(busy()){M.dirty=true;return}draw()}
window.addEventListener('hashchange',()=>{if(!/^#m(-|$)/.test(location.hash))document.body.classList.remove('mobmode')});

function draw(){
 const el=M.root;if(!el||!el.isConnected)return;
 M.dirty=false;const p=Nm.profile()||{},role=tabsFor(),scr=screen(),e=myEmp();
 document.body.classList.toggle('ink',p.theme==='ink');
 const badges={approve:L('leave').filter(l=>l.status==='pending').length+(ME.role==='owner'?L('claim').filter(c=>c.status==='pending').length:0),inside:L('visitor').filter(v=>v.status==='in').length,appts:L('visitor').filter(v=>v.status==='expected'&&v.date===tdy()).length,low:L('item').filter(i=>!i.svc&&num(i.reorder)>0&&Nm.stockOf(i.id)<=num(i.reorder)).length};
 let body='';try{body=(V[scr]||V.today)()}catch(err){console.error(err);body=`<div class="mc">This screen hit an error: ${esc(err.message)}</div>`}
 const who=e?e.name:ROLES[ME.role].l;
 el.innerHTML=`<div id="mob">
 <header class="mh">${logo(p.theme==='ink',30)}<div class="co"><b>Numera</b><small>${esc(p.company||'')}</small></div>
 <button class="who" data-act="persona" aria-label="Switch role"><span class="av">${esc(ini(who))}</span>${esc(ROLES[ME.role].l)} ${ic('swap')}</button></header>
 <div class="mbody">${body}</div>
 <nav class="mtabs">${role.tabs.map(([k,l,i])=>`<a href="#m-${k}" class="${k===scr?'on':''}">${ic(i)}${esc(l)}${badges[k]?`<span class="bd">${badges[k]}</span>`:''}</a>`).join('')}</nav>
 </div>`;
 bind(el,scr);
 if(M.sheet)openSheet(M.sheet.html,M.sheet.form,M.sheet.after,true);
}

/* ---------- sheets ---------- */
function openSheet(html,form,after,keep){
 closeSheet(true);M.sheet={html,form,after};
 const d=document.createElement('div');d.className='sh';d.id='msh';
 d.innerHTML=`<div class="sb" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
 d.addEventListener('click',ev=>{if(ev.target===d||ev.target.closest('[data-close]'))closeSheet()});
 document.body.appendChild(d);if(after)after(d);
 const f=d.querySelector('input:not([type=hidden]),select,textarea');if(f&&!keep&&form&&matchMedia('(min-width:700px)').matches)f.focus();
}
function closeSheet(silent){const d=document.getElementById('msh');if(d)d.remove();if(!silent){M.sheet=null;if(M.dirty)draw()}}
const sht=t=>`<div class="sht"><b>${esc(t)}</b><button class="mb s sm" data-close aria-label="Close">${ic('x')}</button></div>`;

/* ---------- small builders ---------- */
const kp=(l,v,s,hl,act)=>`<${act?'button':'div'} class="kp ${hl?'hl':''}" ${act?`data-act="${act}"`:''}><span>${esc(l)}</span><b>${v}</b>${s?`<small>${s}</small>`:''}</${act?'button':'div'}>`;
const row=(t,s,v,vs,act,av)=>`<div class="row" ${act?`data-act="${act}" role="button" tabindex="0"`:''}>${av?`<span class="av">${esc(ini(av))}</span>`:''}<div class="t"><b>${esc(t)}</b>${s?`<small>${s}</small>`:''}</div>${v!=null?`<div class="v">${v}${vs?`<small>${vs}</small>`:''}</div>`:''}</div>`;
const tg=(t,c)=>`<span class="tg ${c||''}">${esc(t)}</span>`;
const head=(t,s)=>`<div class="mt">${esc(t)}</div><p class="ms">${s||''}</p>`;
const seg=(key,opts,def)=>{const v=M.seg[key]||def||opts[0][0];return `<div class="seg">${opts.map(([k,l])=>`<button data-seg="${key}:${k}" class="${v===k?'on':''}">${esc(l)}</button>`).join('')}</div>`};
const segv=(key,def)=>M.seg[key]||def;
const opt=(arr,sel)=>arr.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(sel)?'selected':''}>${esc(l)}</option>`).join('');
const empOpts=sel=>opt([['','Choose a person']].concat(emps().map(e=>[e.id,e.name+(e.dept?' · '+e.dept:'')])),sel);
const needTeam=()=>`<div class="mc emp">No team members yet.<br><br><button class="mb" data-act="sample">Add a sample team</button><br><br><span class="mute">or add people under HR, People.</span></div>`;
const needMe=()=>`<div class="mc emp">Choose who you are to see your own attendance, leave and payslips.<br><br><button class="mb" data-act="persona">Choose me</button></div>`;
const telBox=ph=>ph?`<a class="mb s sm" href="tel:${esc(String(ph).replace(/[^\d+]/g,''))}">${ic('phone')} ${esc(ph)}</a>`:'';

/* ---------- screens ---------- */
const V={};
V.today=()=>{
 const t=tdy(),ym=t.slice(0,7),cb=Nm.cashBank(),ar=ageing('customer'),od=ar.tot.slice(1).reduce((a,c)=>a+c,0),arT=ar.tot.reduce((a,c)=>a+c,0);
 const sT=sumOf('sale',d=>d.date===t),sM=sumOf('sale',d=>(d.date||'').startsWith(ym)),rT=L('receipt').filter(d=>d.date===t).reduce((a,d)=>a+num(d.amount),0);
 const E=emps(),pres=E.filter(e=>['P','HD'].includes(dayStatus(e.id,t))).length,lv=E.filter(e=>dayStatus(e.id,t)==='L').length;
 const days=[];for(let i=6;i>=0;i--){const d=addD(t,-i);days.push([d,sumOf('sale',x=>x.date===d)])}const mx=Math.max(1,...days.map(x=>x[1]));
 const pl=L('leave').filter(l=>l.status==='pending').length,pc=L('claim').filter(c=>c.status==='pending').length,ins=L('visitor').filter(v=>v.status==='in').length,lf=L('lead').filter(l=>!['won','lost'].includes(l.stage)&&l.next&&l.next<=t).length,low=L('item').filter(i=>!i.svc&&num(i.reorder)>0&&Nm.stockOf(i.id)<=num(i.reorder)).length;
 const need=[[pl,'leave request','leave requests','to decide','approve'],[pc,'expense claim','expense claims','to approve','approve'],[ar.rows.filter(r=>r.over>0).length,'customer','customers','overdue','dues'],[lf,'lead follow-up','lead follow-ups','due','leads'],[low,'item','items','at reorder level','low'],[ins,'visitor','visitors','inside now','team'],[L('vbill').filter(v=>v.status==='submitted').length,'vendor bill','vendor bills','to check','more'],[L('ar_note').filter(n=>n.ptpDate&&!n.ptpDone&&n.ptpDate<=t).length,'payment promise','payment promises','due','dues']].filter(x=>x[0]);
 const hr=new Date().getHours();
 return head((hr<12?'Good morning':hr<17?'Good afternoon':'Good evening'),pd(t).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'}))+
 `<div class="k2">${kp('Sales today',short(sT),'Month '+short(sM),true)}${kp('Collected today',short(rT),'')}${kp('Cash and bank',short(cb.cash+cb.bank),'Cash '+short(cb.cash))}${kp('Overdue from customers',short(od),'of '+short(arT)+' due','', 'go:dues')}</div>
 <div class="mc"><h3>Needs you</h3>${need.length?need.map(([n,a,b,c,g])=>row(n+' '+(n===1?a:b)+' '+c,'',ic('chev'),'',`go:${g}`)).join(''):'<div class="mute">Nothing waiting. All clear.</div>'}</div>
 <div class="mc"><h3>Sales, last 7 days<span class="r mute">${short(days.reduce((a,c)=>a+c[1],0))}</span></h3><div class="bars">${days.map(([d,v])=>`<div class="${d===t?'td':''}"><i style="height:${Math.max(2,v/mx*64)}px"></i>${'SMTWTFS'[pd(d).getDay()]}</div>`).join('')}</div></div>
 <div class="mc"><h3>Team today<a class="r lk" href="#m-team">See all</a></h3>${E.length?`<div class="k2" style="margin:0">${kp('Present',pres+' of '+E.length,'')}${kp('On leave',lv,'')}</div>`:`<div class="mute" style="margin-bottom:10px">No team added yet.</div><button class="mb s sm" data-act="sample">Add a sample team</button>`}</div>
 <div class="mc"><h3>Latest bills</h3>${(()=>{const s=L('sale').sort((a,b)=>(b.date||'').localeCompare(a.date||'')||String(b.no).localeCompare(String(a.no))).slice(0,5);return s.length?s.map(d=>row((G(d.party)||{}).name||'Customer',esc(d.no)+' · '+dlab(d.date),money(d.total))).join(''):'<div class="mute">No sales yet.</div>'})()}</div>`;
};
V.dues=()=>{
 const type=segv('dues','customer'),a=ageing(type),tot=a.tot.reduce((x,c)=>x+c,0);
 return head('Dues',type==='customer'?'Who owes you, oldest first':'What you owe suppliers')+seg('dues',[['customer','Receivables'],['supplier','Payables']],'customer')+
 `<div class="mc"><h3>${type==='customer'?'Total receivable':'Total payable'}<span class="r"><b>${money(tot)}</b></span></h3>${ageBar(a.tot)}<div class="legend">${BK.map((b,i)=>`<span><i style="display:inline-block;width:9px;height:9px;border-radius:3px;background:${b[2]}"></i> ${b[0]} ${short(a.tot[i])}</span>`).join('')}</div></div>
 <div class="mc">${a.rows.length?a.rows.map(r=>`<div class="row" data-act="party:${esc(r.p.id)}" role="button" tabindex="0"><div class="t"><b>${esc(r.p.name)}</b><small>${r.over>0?`<span style="color:var(--bad)">${short(r.over)} overdue, up to ${r.maxOver} days</span>`:'Not yet due'}</small>${ageBar(r.bk)}</div><div class="v">${money(r.sum)}</div></div>`).join(''):'<div class="emp">Nothing outstanding.</div>'}</div>`;
};
function partySheet(pid){
 const p=G(pid);if(!p)return;const sup=p.type==='supplier',b=billsOut(pid),fu=L('ar_note').filter(f=>f.party===pid).sort((x,y)=>(y.date||'').localeCompare(x.date||''));
 const tot=b.reduce((a,x)=>a+x.left,0),od=b.filter(x=>x.over>0).reduce((a,x)=>a+x.left,0);
 const msg=`Dear ${p.name},\n\nThis is a gentle reminder that ${money(od||tot)} is ${od?'overdue':'due'} against these bills:\n${b.map(x=>`${x.no} dated ${dmy(x.date)}: ${money(x.left)}`).join('\n')}\n\nPlease arrange payment at the earliest.\n\nRegards,\n${(Nm.profile()||{}).company||''}`;
 openSheet(sht(p.name)+`<div class="k2">${kp(sup?'You owe':'They owe',money(tot),'',true)}${kp('Overdue',money(od),p.creditDays?p.creditDays+' days credit':'No credit days set')}</div>
 <div class="btns" style="margin-bottom:12px">${telBox(p.phone)}${sup?'':`<button class="mb s sm" data-act="remind">${ic('chat')} Reminder</button><button class="mb sm" data-act="rcv">Record payment</button>`}</div>
 <div class="mc"><h3>Open bills</h3>${b.length?b.map(x=>row(x.no,dmy(x.date)+' · due '+dmy(x.due),money(x.left),x.over>0?`<span style="color:var(--bad)">${x.over} days late</span>`:'not due')).join(''):'<div class="mute">All settled.</div>'}</div>
 ${sup?'':`<div class="mc"><h3>Follow-ups</h3><form id="fu"><div class="chs">${['call','whatsapp','email','visit'].map((c,i)=>`<button type="button" class="ch ${i===0?'on':''}" data-ch="${c}">${c[0].toUpperCase()+c.slice(1)}</button>`).join('')}</div>
 <label class="fl">What happened<input name="note" required placeholder="Spoke to accounts, payment next week"></label>
 <div class="f2"><label class="fl">Promised on<input type="date" name="promiseDate"></label><label class="fl">Amount<input name="promiseAmt" inputmode="decimal"></label></div>
 <button class="mb w">Save follow-up</button></form>
 ${fu.slice(0,8).map(f=>row(f.text||'',dmy(f.date)+' · '+esc(f.type||''),f.ptpDate?(f.ptpDone?'Paid':'Promised'):'',f.ptpDate?dmy(f.ptpDate)+(f.ptpAmount?' · '+money(f.ptpAmount):''):'')).join('')}</div>`}`,true,d=>{
  let ch='call';d.querySelectorAll('[data-ch]').forEach(b=>b.onclick=()=>{ch=b.dataset.ch;d.querySelectorAll('[data-ch]').forEach(x=>x.classList.toggle('on',x===b))});
  const f=d.querySelector('#fu');if(f)f.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(f));await Nm.put('ar_note',{party:pid,date:tdy(),type:ch,text:o.note,ptpDate:o.promiseDate||'',ptpAmount:num(o.promiseAmt)||0,ptpDone:false});toast('Follow-up saved');partySheet(pid)};
  const r=d.querySelector('[data-act=remind]');if(r)r.onclick=()=>{closeSheet();Nm.emailBox('Payment reminder from '+((Nm.profile()||{}).company||''),msg,p.email||p.phone||'')};
  const c=d.querySelector('[data-act=rcv]');if(c)c.onclick=()=>moneySheet('receipt',pid,od||tot);
 });
}
function moneySheet(kind,pid,amt){
 const rc=kind==='receipt',parties=L('party').filter(p=>p.type===(rc?'customer':'supplier')).sort((a,b)=>a.name.localeCompare(b.name));
 openSheet(sht(rc?'Payment received':'Payment made')+`<form id="mf"><label class="fl">${rc?'From customer':'To supplier'}<select name="party" required>${opt([['','Choose']].concat(parties.map(p=>[p.id,p.name])),pid||'')}</select></label>
 <label class="fl">Amount (₹)<input name="amount" inputmode="decimal" required value="${amt?r2(amt):''}"></label>
 <div class="chs">${[['upi','UPI'],['bank','Bank'],['cash','Cash'],['cheque','Cheque']].map(([k,l],i)=>`<button type="button" class="ch ${i===0?'on':''}" data-md="${k}">${l}</button>`).join('')}</div>
 <div class="f2"><label class="fl">Date<input type="date" name="date" value="${tdy()}"></label><label class="fl">Reference<input name="ref" placeholder="UTR / cheque no."></label></div>
 <button class="mb w">Save ${rc?'receipt':'payment'}</button></form>`,true,d=>{
  let md='upi';d.querySelectorAll('[data-md]').forEach(b=>b.onclick=()=>{md=b.dataset.md;d.querySelectorAll('[data-md]').forEach(x=>x.classList.toggle('on',x===b))});
  const f=d.querySelector('#mf');f.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(f));if(!(num(o.amount)>0)){toast('Enter an amount');return}
   const no=nextNo(kind,rc?'RC-':'PY-');await Nm.put(kind,{no,date:o.date||tdy(),party:o.party,amount:r2(num(o.amount)),mode:md,ref:o.ref||''});closeSheet();toast(no+' saved: '+money(o.amount))};
 });
}
V.approve=()=>{
 const owner=ME.role!=='hr',lv=L('leave').sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||'')),cl=L('claim').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 const pl=lv.filter(l=>l.status==='pending'),pc=cl.filter(c=>c.status==='pending');
 const lr=l=>`<div class="row"><span class="av">${esc(ini(ename(l.emp)))}</span><div class="t"><b>${esc(ename(l.emp))}</b><small>${esc(l.type)} · ${dlab(l.from)}${l.to!==l.from?' to '+dlab(l.to):''} · ${num(l.days)} day${num(l.days)===1?'':'s'}${l.reason?'<br>'+esc(l.reason):''}</small></div>${l.status==='pending'?`<div class="btns" style="flex-direction:column"><button class="mb sm" data-act="lv:${esc(l.id)}:approved">Approve</button><button class="mb d sm" data-act="lv:${esc(l.id)}:rejected">Reject</button></div>`:tg(l.status,l.status==='approved'?'':'r')}</div>`;
 const cr=c=>`<div class="row"><span class="av">${esc(ini(ename(c.emp)))}</span><div class="t"><b>${esc(ename(c.emp))} · ${money(c.amount)}</b><small>${esc(c.cat)} · ${dlab(c.date)}${c.note?' · '+esc(c.note):''}</small></div>${c.status==='pending'?`<div class="btns" style="flex-direction:column"><button class="mb sm" data-act="cl:${esc(c.id)}:approved">Approve</button><button class="mb d sm" data-act="cl:${esc(c.id)}:rejected">Reject</button></div>`:tg(c.status,c.status==='rejected'?'r':c.status==='paid'?'g':'')}</div>`;
 return head(owner?'Approvals':'Leave requests',pl.length+pc.length?'Waiting for your decision':'Nothing waiting')+
 `<div class="mc"><h3>Leave<span class="r mute">${pl.length} pending</span></h3>${pl.length?pl.map(lr).join(''):'<div class="mute">No pending leave.</div>'}</div>
 ${owner?`<div class="mc"><h3>Expense claims<span class="r mute">${pc.length} pending</span></h3>${pc.length?pc.map(cr).join(''):'<div class="mute">No pending claims.</div>'}</div>`:''}
 <div class="mc"><h3>Recently decided</h3>${lv.filter(l=>l.status!=='pending').slice(0,6).map(lr).join('')||'<div class="mute">None yet.</div>'}${owner?cl.filter(c=>c.status!=='pending').slice(0,4).map(cr).join(''):''}</div>`;
};
function teamList(date,mark){
 const E=emps();if(!E.length)return needTeam();
 return `<div class="mc">${E.map(e=>{const a=att(e.id,date)||{},s=dayStatus(e.id,date),late=a.in&&minsOf(a.in)>minsOf('09:30');
  return `<div class="row"><span class="av">${esc(ini(e.name))}</span><div class="t"><b>${esc(e.name)}</b><small>${esc(e.designation||e.dept||'')}${a.in?' · in '+esc(a.in):''}${a.out?' · out '+esc(a.out):''}</small></div><div class="v">${late?tg('Late','a')+' ':''}${tg(ST[s][0],ST[s][1])}</div></div>${mark?`<div class="chs" style="margin:-4px 0 8px 42px">${['P','A','HD','L','WO'].map(k=>`<button class="ch ${s===k?'on':''}" data-act="mk:${esc(e.id)}:${k}" style="min-height:34px">${k}</button>`).join('')}</div>`:''}`}).join('')}</div>`;
}
V.team=()=>{const t=tdy(),vis=L('visitor').filter(v=>v.status==='in');return head('Team today',pd(t).toLocaleDateString('en-IN',{day:'numeric',month:'long'}))+teamList(t)+`<div class="mc"><h3>Visitors inside<span class="r mute">${vis.length}</span></h3>${vis.map(v=>row(v.name,'Meeting '+esc(ename(v.host))+' · in '+esc(v.in),'','',null,v.name)).join('')||'<div class="mute">No visitors inside.</div>'}</div>`};
V.hrhome=()=>{const t=tdy(),E=emps(),c={P:0,A:0,L:0,'':0};E.forEach(e=>{const s=dayStatus(e.id,t);if(s==='HD'||s==='P')c.P++;else if(s in c)c[s]++});
 return head('Attendance today',pd(t).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'}))+(E.length?`<div class="k2">${kp('Present',c.P,'of '+E.length,true)}${kp('Not marked',c[''],'')}${kp('On leave',c.L,'')}${kp('Absent',c.A,'')}</div>`:'')+teamList(t)};
V.register=()=>{const d=M.date||tdy();return head('Attendance register','Tap a status to mark. P present, A absent, HD half day, L leave, WO week off.')+`<label class="fl">Date<input type="date" id="rdate" value="${esc(d)}" max="${tdy()}"></label>`+teamList(d,true)};
V.more=()=>{
 const t=tdy(),low=L('item').filter(i=>!i.svc&&num(i.reorder)>0&&Nm.stockOf(i.id)<=num(i.reorder)),leads=L('lead').filter(l=>!['won','lost'].includes(l.stage)),pv=leads.reduce((a,l)=>a+num(l.value),0);
 return head('More','')+`<div class="mc"><h3>Sales pipeline<a class="r lk" href="#m-leads">Open</a></h3>${row(leads.length+' open leads',leads.filter(l=>l.next&&l.next<=t).length+' follow-ups due',short(pv),'pipeline value')}</div>
 <div class="mc"><h3>GST<a class="r lk" href="#m-gst">Open</a></h3>${(()=>{const g=gstOf(t.slice(0,7));return row('Net GST this month','Output '+short(g.out.tax)+' · input '+short(g.inp.tax),money(Math.max(0,g.out.tax-g.inp.tax)),'')})()}</div>
 <div class="mc"><h3>Low stock<a class="r lk" href="#m-low">Open</a></h3>${low.slice(0,4).map(i=>row(i.name,'Reorder at '+num(i.reorder)+' '+esc(i.unit||''),String(Nm.stockOf(i.id)),esc(i.unit||''))).join('')||'<div class="mute">All items above reorder level.</div>'}</div>
 <div class="mc"><h3>Suppliers</h3>${row('Purchase orders open',L('po').filter(o=>o.status!=='closed').length+' orders','','')}${row('Vendor bills to check',L('vbill').filter(v=>v.status==='submitted').length+' submitted','','')}</div>
 <div class="mc"><h3>Payroll and people</h3>${row('Payroll','Monthly salary run and payslips','','', 'go:payroll')}${row('People','Team members and roles','','','go:people')}${row('Visitor log','Who came in and when','','','go:log')}</div>
 <a class="mb s w" href="#home">Open the full web app</a>`;
};
V.acct=()=>{const t=tdy(),cb=Nm.cashBank(),ap=ageing('supplier'),apt=ap.tot.reduce((a,c)=>a+c,0),cl=L('claim').filter(c=>c.status==='approved');
 const todays=L('receipt').filter(d=>d.date===t).map(d=>[d,'in']).concat(L('payment').filter(d=>d.date===t).map(d=>[d,'out']));
 return head('Accounts',pd(t).toLocaleDateString('en-IN',{day:'numeric',month:'long'}))+`<div class="k2">${kp('Cash',money(cb.cash),'',true)}${kp('Bank',money(cb.bank),'')}${kp('To collect',short(ageing('customer').tot.reduce((a,c)=>a+c,0)),'','', 'go:dues')}${kp('To pay suppliers',short(apt),'')}</div>
 <div class="btns" style="margin-bottom:12px"><button class="mb" data-act="money:receipt">Money in</button><button class="mb s" data-act="money:payment">Money out</button></div>
 <div class="mc"><h3>Today's entries</h3>${todays.map(([d,k])=>row((G(d.party)||{}).name||'',esc(d.no)+' · '+esc(d.mode),(k==='in'?'+':'-')+money(d.amount),'')).join('')||'<div class="mute">No receipts or payments today.</div>'}</div>
 <div class="mc"><h3>Approved claims to pay<span class="r mute">${money(cl.reduce((a,c)=>a+num(c.amount),0))}</span></h3>${cl.map(c=>`<div class="row"><div class="t"><b>${esc(ename(c.emp))} · ${money(c.amount)}</b><small>${esc(c.cat)} · ${dlab(c.date)}</small></div><button class="mb sm" data-act="cl:${esc(c.id)}:paid">Mark paid</button></div>`).join('')||'<div class="mute">None.</div>'}</div>`};
V.entry=()=>{const k=segv('entry','receipt');const recent=L(k).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||String(b.no).localeCompare(String(a.no))).slice(0,8);
 return head('Quick entry','Receipts from customers and payments to suppliers')+seg('entry',[['receipt','Money in'],['payment','Money out']],'receipt')+`<button class="mb w" data-act="money:${k}" style="margin-bottom:12px">${ic('plus')} New ${k==='receipt'?'receipt':'payment'}</button><div class="mc"><h3>Recent</h3>${recent.map(d=>row((G(d.party)||{}).name||'',esc(d.no)+' · '+dlab(d.date)+' · '+esc(d.mode),money(d.amount),esc(d.ref||''))).join('')||'<div class="mute">None yet.</div>'}</div>`};
function gstOf(ym){const o={out:{taxable:0,tax:0,cgst:0,sgst:0,igst:0},inp:{taxable:0,tax:0,cgst:0,sgst:0,igst:0},rates:{}};
 [['sale','out'],['purchase','inp']].forEach(([k,s])=>L(k).filter(d=>(d.date||'').startsWith(ym)).forEach(d=>{['taxable','tax','cgst','sgst','igst'].forEach(f=>o[s][f]=r2(o[s][f]+num(d[f])));if(s==='out')Object.entries(d.byRate||{}).forEach(([r,v])=>{o.rates[r]=o.rates[r]||{taxable:0,tax:0};o.rates[r].taxable+=num(v.taxable);o.rates[r].tax+=num(v.tax)})}));return o}
V.gst=()=>{const ym=M.month||tdy().slice(0,7),g=gstOf(ym),net=r2(g.out.tax-g.inp.tax),[y,m]=ym.split('-').map(Number),nx=m===12?(y+1)+'-01':y+'-'+pad(m+1);
 return head('GST, '+mlab(ym),'From your sales and purchase bills. File on the GST portal; Numera prepares the figures.')+`<label class="fl">Month<input type="month" id="gm" value="${esc(ym)}"></label>
 <div class="k2">${kp(net>=0?'Net GST payable':'Carry forward credit',money(Math.abs(net)),'GSTR-3B due 20 '+MON[+nx.slice(5)-1],true)}${kp('Output tax',money(g.out.tax),'GSTR-1 due 11 '+MON[+nx.slice(5)-1])}</div>
 <div class="mc"><h3>Output (sales)</h3><table class="slip"><tr><td>Taxable value</td><td>${money(g.out.taxable)}</td></tr><tr><td>CGST</td><td>${money(g.out.cgst)}</td></tr><tr><td>SGST</td><td>${money(g.out.sgst)}</td></tr><tr><td>IGST</td><td>${money(g.out.igst)}</td></tr></table></div>
 <div class="mc"><h3>Input credit (purchases)</h3><table class="slip"><tr><td>Taxable value</td><td>${money(g.inp.taxable)}</td></tr><tr><td>CGST</td><td>${money(g.inp.cgst)}</td></tr><tr><td>SGST</td><td>${money(g.inp.sgst)}</td></tr><tr><td>IGST</td><td>${money(g.inp.igst)}</td></tr></table></div>
 <div class="mc"><h3>Sales by rate</h3>${Object.keys(g.rates).length?`<table class="slip">${Object.entries(g.rates).sort((a,b)=>a[0]-b[0]).map(([r,v])=>`<tr><td>${esc(r)}%: ${money(v.taxable)}</td><td>${money(v.tax)}</td></tr>`).join('')}</table>`:'<div class="mute">No sales this month.</div>'}</div>`};
/* sales */
const SRC=[['walkin','Walk-in'],['phone','Phone call'],['whatsapp','WhatsApp'],['website','Website'],['referral','Referral'],['indiamart','Marketplace'],['expo','Trade fair'],['other','Other']];
const slab=v=>(SRC.find(x=>x[0]===v)||['',v||''])[1];
const STAGES=[['new','New'],['contacted','Contacted'],['quoted','Quoted'],['won','Won'],['lost','Lost']];
V.leads=()=>{const st=segv('lead','open'),t=tdy(),mine=ME.role==='sales'&&ME.emp;let ls=L('lead');if(mine&&segv('leadwho','mine')==='mine')ls=ls.filter(l=>l.owner===ME.emp);
 const cnt=k=>ls.filter(l=>k==='open'?!['won','lost'].includes(l.stage):l.stage===k);const show=cnt(st).sort((a,b)=>(a.next||'9').localeCompare(b.next||'9'));
 return head('Leads',ls.filter(l=>!['won','lost'].includes(l.stage)&&l.next&&l.next<=t).length+' follow-ups due today')+(mine?seg('leadwho',[['mine','My leads'],['all','All leads']],'mine'):'')+
 `<div class="pipe">${[['open','Open']].concat(STAGES).map(([k,l])=>`<button data-seg="lead:${k}" class="${st===k?'on':''}"><b>${cnt(k).length}</b><span>${l} · ${short(cnt(k).reduce((a,x)=>a+num(x.value),0))}</span></button>`).join('')}</div>
 <button class="mb w" data-act="lead:new" style="margin-bottom:12px">${ic('plus')} New lead</button>
 <div class="mc">${show.map(l=>row(l.name+(l.company?' · '+l.company:''),esc(STAGES.find(s=>s[0]===l.stage)?.[1]||l.stage)+(l.next?' · next '+(l.next<t?'<span style="color:var(--bad)">'+dlab(l.next)+'</span>':dlab(l.next)):'')+(l.owner?' · '+esc(ename(l.owner)):''),short(l.value),esc(slab(l.source)),'lead:'+l.id)).join('')||'<div class="emp">No leads here.</div>'}</div>`};
function leadSheet(id){
 const l=id==='new'?{stage:'new',owner:ME.emp||'',next:addD(tdy(),1),log:[]}:G(id);if(!l)return;
 openSheet(sht(id==='new'?'New lead':l.name)+(id!=='new'?`<div class="btns" style="margin-bottom:12px">${telBox(l.phone)}<button class="mb s sm" data-act="lwa">${ic('chat')} Message</button>${l.party?`<span class="tg">Customer</span>`:`<button class="mb sm" data-act="conv">Make customer</button>`}</div><div class="chs">${STAGES.map(([k,lb])=>`<button class="ch ${l.stage===k?'on':''}" data-stage="${k}">${lb}</button>`).join('')}</div>`:'')+
 `<form id="lf"><label class="fl">Contact name<input name="name" required value="${esc(l.name||'')}"></label><label class="fl">Company<input name="company" value="${esc(l.company||'')}"></label>
 <div class="f2"><label class="fl">Phone<input name="phone" inputmode="tel" value="${esc(l.phone||'')}"></label><label class="fl">Deal value (₹)<input name="value" inputmode="decimal" value="${esc(l.value||'')}"></label></div>
 <div class="f2"><label class="fl">Source<select name="source">${opt(SRC,l.source||'referral')}</select></label><label class="fl">Next follow-up<input type="date" name="next" value="${esc(l.next||'')}"></label></div>
 <label class="fl">Owner<select name="owner">${empOpts(l.owner||'')}</select></label>
 <label class="fl">${id==='new'?'Notes':'Add a note'}<input name="note" placeholder="${id==='new'?'Needs 200 bags by month end':'Called, sending quote tomorrow'}"></label>
 <button class="mb w">Save lead</button></form>${(l.log||[]).length?`<div class="mc" style="margin-top:12px"><h3>History</h3>${l.log.slice().reverse().map(x=>row(x.note,dmy(String(x.at).slice(0,10)))).join('')}</div>`:''}`,true,d=>{
  const f=d.querySelector('#lf');f.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(f));const log=(l.log||[]).slice();if(o.note)log.push({at:new Date().toISOString(),note:o.note});
   const doc={name:o.name,company:o.company,phone:o.phone,email:l.email||'',source:o.source,stage:l.stage||'new',value:num(o.value),owner:o.owner,next:o.next,log,party:l.party||''};if(l.sample)doc.sample=true;
   await Nm.put('lead',doc,id==='new'?undefined:id);closeSheet();toast('Lead saved')};
  d.querySelectorAll('[data-stage]').forEach(b=>b.onclick=async()=>{const c=G(id);await Nm.put('lead',Object.assign({},c,{stage:b.dataset.stage,log:(c.log||[]).concat([{at:new Date().toISOString(),note:'Moved to '+b.textContent}])}),id);leadSheet(id)});
  const w=d.querySelector('[data-act=lwa]');if(w)w.onclick=()=>{closeSheet();Nm.emailBox('Following up from '+((Nm.profile()||{}).company||''),`Hello ${l.name},\n\nThank you for your interest. Following up on our conversation${l.company?' about '+l.company+"'s requirement":''}. Please let me know a good time to talk.\n\nRegards,\n${myEmp()?myEmp().name:''}\n${(Nm.profile()||{}).company||''}`,l.phone||'')};
  const cv=d.querySelector('[data-act=conv]');if(cv)cv.onclick=async()=>{const c=G(id);const pid=await Nm.put('party',{type:'customer',name:c.company||c.name,gstin:'',state:(Nm.profile()||{}).state||'',phone:c.phone||'',email:c.email||'',ob:0,creditDays:30});await Nm.put('lead',Object.assign({},c,{party:pid,stage:'won',log:(c.log||[]).concat([{at:new Date().toISOString(),note:'Converted to customer'}])}),id);toast('Added to customers');leadSheet(id)};
 });
}
V.custs=()=>{const q=(M.q||'').toLowerCase();const cs=L('party').filter(p=>p.type==='customer'&&(!q||p.name.toLowerCase().includes(q))).map(p=>[p,Nm.partyBal(p.id)]).sort((a,b)=>b[1]-a[1]);
 return head('Customers',cs.length+' customers')+`<input class="srch" id="mq" placeholder="Search customers" value="${esc(M.q||'')}" type="search"><div class="mc">${cs.map(([p,b])=>row(p.name,esc(p.phone||'')+(p.creditDays?' · '+p.creditDays+' days credit':''),money(b),b>0?'due':'','party:'+p.id,p.name)).join('')||'<div class="emp">No customers yet.</div>'}</div>`};
V.collect=()=>{const mine=L('receipt').filter(d=>d.date===tdy());return head('Collect payment','Record money you collected. It goes straight to the books.')+`<button class="mb w" data-act="money:receipt" style="margin-bottom:12px">${ic('plus')} Record a payment</button><div class="mc"><h3>Collected today<span class="r"><b>${money(mine.reduce((a,d)=>a+num(d.amount),0))}</b></span></h3>${mine.map(d=>row((G(d.party)||{}).name||'',esc(d.no)+' · '+esc(d.mode),money(d.amount))).join('')||'<div class="mute">Nothing yet today.</div>'}</div>`+V.dues().replace(/<div class="mt">.*?<\/p>/,'').replace(/<div class="seg">.*?<\/div>/,'')};
/* order / goods received share one form */
function billForm(kind){
 const sale=kind==='sale',parties=L('party').filter(p=>p.type===(sale?'customer':'supplier')).sort((a,b)=>a.name.localeCompare(b.name)),items=L('item').sort((a,b)=>a.name.localeCompare(b.name));
 if(!M.lines||M.lines.kind!==kind)M.lines={kind,party:'',bill:'',rows:[{item:'',qty:1,rate:''}]};const B=M.lines;
 if(!items.length)return `<div class="mc emp">Add items in the full web app first.</div>`;
 const lines=B.rows.filter(r=>r.item).map(r=>{const it=G(r.item)||{};return {item:r.item,name:it.name,hsn:it.hsn||'',unit:it.unit||'',qty:num(r.qty),rate:num(r.rate),disc:0,gst:num(it.gst)}});const c=calcDoc(lines,inter(B.party));
 return `<form id="bf"><label class="fl">${sale?'Customer':'Supplier'}<select name="party" required>${opt([['','Choose']].concat(parties.map(p=>[p.id,p.name])),B.party)}</select></label>
 ${sale?'':`<label class="fl">Supplier's bill no.<input name="bill" value="${esc(B.bill)}"></label>`}
 ${B.rows.map((r,i)=>{const it=G(r.item);return `<div class="ln"><label class="fl">${i?'':'Item'}<select data-ln="${i}:item">${opt([['','Item']].concat(items.map(x=>[x.id,x.name+(x.svc?'':' ('+Nm.stockOf(x.id)+')')])),r.item)}</select></label><label class="fl">${i?'':'Qty'}<input data-ln="${i}:qty" inputmode="decimal" value="${esc(r.qty)}"></label><label class="fl">${i?'':'Rate'}<input data-ln="${i}:rate" inputmode="decimal" value="${esc(r.rate)}"></label><button type="button" class="mb s sm" data-act="rmln:${i}" aria-label="Remove line" style="min-height:46px">${ic('x')}</button></div>${it?`<div class="mute" style="font-size:12px;margin:-4px 0 8px">${esc(it.unit||'')} · GST ${num(it.gst)}% · ${money(num(r.qty)*num(r.rate))}</div>`:''}`}).join('')}
 <button type="button" class="mb s sm" data-act="addln" style="margin-bottom:10px">${ic('plus')} Add item</button>
 <div class="tot"><span>Taxable</span><b>${money(c.taxable)}</b><span>${inter(B.party)?'IGST':'CGST + SGST'}</span><b>${money(c.tax)}</b><span>Round off</span><b>${money(c.round)}</b><span style="font-size:17px">Total</span><b style="font-size:17px">${money(c.total)}</b></div>
 <button class="mb w">Save ${sale?'invoice':'purchase bill'}</button></form>`;
}
function bindBill(el,kind){
 const f=el.querySelector('#bf');if(!f)return;const B=M.lines;
 f.querySelector('[name=party]').onchange=e=>{B.party=e.target.value;draw()};
 const bl=f.querySelector('[name=bill]');if(bl)bl.oninput=e=>B.bill=e.target.value;
 f.querySelectorAll('[data-ln]').forEach(x=>{x.onchange=()=>{const [i,k]=x.dataset.ln.split(':');B.rows[i][k]=x.value;if(k==='item'){const it=G(x.value);if(it)B.rows[i].rate=kind==='sale'?(it.rate||''):(it.cost||it.rate||'')}draw()}});
 f.onsubmit=async ev=>{ev.preventDefault();const rows=B.rows.filter(r=>r.item&&num(r.qty)>0);if(!B.party||!rows.length){toast('Choose a party and at least one item');return}
  if(kind==='sale'&&(G(B.party)||{}).hold){toast('This customer is on hold. Ask accounts to release it.');return}
  const lines=rows.map(r=>{const it=G(r.item)||{};return {item:r.item,name:it.name,hsn:it.hsn||'',unit:it.unit||'',qty:num(r.qty),rate:num(r.rate),disc:0,gst:num(it.gst)}});const iv=inter(B.party),c=calcDoc(lines,iv);
  const no=nextNo(kind,kind==='sale'?'INV-':'PB-');const doc=Object.assign({no,date:tdy(),party:B.party,inter:iv,lines,notes:kind==='sale'?'From mobile'+(myEmp()?' by '+myEmp().name:''):''},c);if(kind!=='sale')doc.billNo=B.bill||'';
  await Nm.put(kind,doc);M.lines=null;toast(no+' saved: '+money(c.total));draw()};
}
V.order=()=>head('New order','Creates a GST invoice in the books')+billForm('sale');
V.grn=()=>head('Goods received','Enter the supplier bill. Stock goes up as soon as you save.')+billForm('purchase');
V.stock=()=>{const q=(M.q||'').toLowerCase(),its=L('item').filter(i=>!i.svc&&(!q||i.name.toLowerCase().includes(q)||String(i.hsn||'').includes(q))).sort((a,b)=>a.name.localeCompare(b.name));const val=its.reduce((a,i)=>a+Nm.stockOf(i.id)*num(i.cost),0);
 return head('Stock',its.length+' items · value '+short(val)+' at cost')+`<input class="srch" id="mq" type="search" placeholder="Search item or HSN" value="${esc(M.q||'')}"><div class="mc">${its.map(i=>{const s=Nm.stockOf(i.id),lw=num(i.reorder)>0&&s<=num(i.reorder);return row(i.name,'HSN '+esc(i.hsn||'-')+' · '+money(i.rate)+' / '+esc(i.unit||'unit'),`<span style="color:${s<=0?'var(--bad)':lw?'var(--warn)':'inherit'}">${s}</span>`,esc(i.unit||'')+(lw?' · low':''))}).join('')||'<div class="emp">No stock items.</div>'}</div>`};
V.low=()=>{const its=L('item').filter(i=>!i.svc&&num(i.reorder)>0&&Nm.stockOf(i.id)<=num(i.reorder)).map(i=>[i,Nm.stockOf(i.id)]);
 return head('Reorder list','Items at or below their reorder level')+(its.length?`<button class="mb s w" data-act="sharelow" style="margin-bottom:12px">${ic('chat')} Share list with purchase</button>`:'')+`<div class="mc">${its.map(([i,s])=>row(i.name,'Reorder at '+num(i.reorder)+' · suggest '+Math.max(0,num(i.reorder)*2-s)+' '+esc(i.unit||''),String(s),'in stock')).join('')||'<div class="emp">Nothing to reorder.</div>'}</div>`};
/* hr */
V.people=()=>{const E=emps();return head('People',E.length+' active')+`<button class="mb w" data-act="emp:new" style="margin-bottom:12px">${ic('plus')} Add person</button>`+(E.length?`${E.some(e=>e.sample)?`<button class="mb d sm" data-act="clrsample" style="margin-bottom:12px">Clear sample team</button>`:''}<div class="mc">${E.map(e=>row(e.name,esc(e.designation||'')+' · '+esc((ROLES[e.role]||{}).l||'')+(e.phone?' · '+esc(e.phone):''),money(num((e.salary||{}).basic)+num((e.salary||{}).hra)+num((e.salary||{}).special)),'per month','emp:'+e.id,e.name)).join('')}</div>`:needTeam())};
function empSheet(id){const e=id==='new'?{role:'employee',pf:true,pt:true,active:true,doj:tdy(),salary:{}}:G(id);if(!e)return;const s=e.salary||{};
 openSheet(sht(id==='new'?'Add person':e.name)+`<form id="ef"><div class="f2"><label class="fl">Name<input name="name" required value="${esc(e.name||'')}"></label><label class="fl">Code<input name="code" value="${esc(e.code||nextNo('employee','E').replace(/^E0+/,'E'))}"></label></div>
 <div class="f2"><label class="fl">Phone<input name="phone" inputmode="tel" value="${esc(e.phone||'')}"></label><label class="fl">Joined<input type="date" name="doj" value="${esc(e.doj||'')}"></label></div>
 <div class="f2"><label class="fl">Department<input name="dept" value="${esc(e.dept||'')}"></label><label class="fl">Designation<input name="designation" value="${esc(e.designation||'')}"></label></div>
 <label class="fl">Role in the app<select name="role">${opt(Object.entries(ROLES).map(([k,r])=>[k,r.l]),e.role)}</select></label>
 <div class="f2"><label class="fl">Basic / month<input name="basic" inputmode="decimal" value="${esc(s.basic||'')}"></label><label class="fl">HRA<input name="hra" inputmode="decimal" value="${esc(s.hra||'')}"></label></div>
 <label class="fl">Special allowance<input name="special" inputmode="decimal" value="${esc(s.special||'')}"></label>
 <div class="chs">${[['pf','PF'],['esi','ESI'],['pt','Professional tax']].map(([k,l])=>`<label class="ch ${e[k]?'on':''}" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" name="${k}" ${e[k]?'checked':''} style="accent-color:var(--p)">${l}</label>`).join('')}</div>
 <button class="mb w">Save</button>${id!=='new'?`<button type="button" class="mb d w" data-act="empoff" style="margin-top:8px">Mark as left</button>`:''}</form>`,true,d=>{
  const f=d.querySelector('#ef');f.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(f));const doc={code:o.code,name:o.name,phone:o.phone,email:e.email||'',dept:o.dept,designation:o.designation,role:o.role,doj:o.doj,salary:{basic:num(o.basic),hra:num(o.hra),special:num(o.special)},pf:!!o.pf,esi:!!o.esi,pt:!!o.pt,active:true};if(e.sample)doc.sample=true;await Nm.put('employee',doc,id==='new'?undefined:id);closeSheet();toast('Saved')};
  const off=d.querySelector('[data-act=empoff]');if(off)off.onclick=()=>{closeSheet();Nm.ask('Mark '+e.name+' as left? Their history stays.','Mark as left',async()=>{await Nm.put('employee',Object.assign({},G(id),{active:false}),id)})};
 });
}
V.payroll=()=>{const ym=M.month||addD(tdy().slice(0,7)+'-01',-1).slice(0,7),run=L('payrun').find(r=>r.month===ym),E=emps();
 const lines=run&&run.status==='final'?run.lines:E.map(e=>slipFor(e.id,ym)).filter(l=>l&&l.gross>0);const tot=k=>lines.reduce((a,l)=>a+num(typeof k==='function'?k(l):l[k]),0);
 return head('Payroll, '+mlab(ym),run&&run.status==='final'?'Finalised. Payslips are visible to each person.':'Draft from the attendance register and approved leave.')+`<label class="fl">Month<input type="month" id="gm" value="${esc(ym)}"></label>`+(E.length?`<div class="k2">${kp('Net pay',money(tot('net')),lines.length+' people',true)}${kp('Gross',money(tot('gross')),'PF '+short(tot(l=>l.ded.pf))+' · ESI '+short(tot(l=>l.ded.esi)))}</div>
 <div class="mc">${lines.map(l=>row(ename(l.emp),l.paidDays+' of '+l.monthDays+' days paid · gross '+money(l.gross),money(l.net),'net','slip:'+ym+':'+l.emp)).join('')}</div>
 ${run&&run.status==='final'?`<div class="btns"><button class="mb s" data-act="payxl:${ym}">Excel</button><button class="mb s" data-act="reopen:${ym}">Reopen</button></div>`:`<button class="mb w" data-act="final:${ym}">Finalise and publish payslips</button><p class="ms" style="margin-top:8px">PF 12% of basic (capped at ₹15,000), ESI 0.75% up to ₹21,000 gross, professional tax ₹200 above ₹15,000. Check your state's rules.</p>`}`:needTeam())};
function slipSheet(ym,emp){const run=L('payrun').find(r=>r.month===ym&&r.status==='final');const l=run?run.lines.find(x=>x.emp===emp):slipFor(emp,ym);const e=G(emp)||{};if(!l)return;const p=Nm.profile()||{};
 const rows=[['Basic',l.earn.basic],['HRA',l.earn.hra],['Special allowance',l.earn.special]],dd=[['Provident fund',l.ded.pf],['ESI',l.ded.esi],['Professional tax',l.ded.pt],['TDS',l.ded.tds]].filter(x=>x[1]);
 openSheet(sht('Payslip, '+mlab(ym))+`<div class="mc"><b>${esc(p.company||'')}</b><div class="mute" style="font-size:13px">${esc(e.name||'')} · ${esc(e.code||'')} · ${esc(e.designation||'')}</div><div class="mute" style="font-size:13px">Paid days ${l.paidDays} of ${l.monthDays}</div></div>
 <div class="mc"><h3>Earnings</h3><table class="slip">${rows.map(([a,b])=>`<tr><td>${a}</td><td>${money(b)}</td></tr>`).join('')}<tr><td><b>Gross</b></td><td><b>${money(l.gross)}</b></td></tr></table></div>
 <div class="mc"><h3>Deductions</h3><table class="slip">${dd.map(([a,b])=>`<tr><td>${a}</td><td>${money(b)}</td></tr>`).join('')||'<tr><td>None</td><td></td></tr>'}</table></div>
 <div class="kp hl" style="margin-bottom:12px"><span>Net pay</span><b>${money(l.net)}</b></div>${run?`<button class="mb s w" data-act="slippdf">Download PDF</button>`:'<p class="ms">Draft. The final payslip appears once HR finalises payroll.</p>'}`,false,d=>{
  const b=d.querySelector('[data-act=slippdf]');if(b)b.onclick=()=>Nm.exportPdf('Payslip '+mlab(ym)+' - '+(e.name||''),['Component','Amount'],rows.map(([a,v])=>[a,money(v)]).concat([['Gross',money(l.gross)]],dd.map(([a,v])=>['Less: '+a,money(v)]),[['Net pay',money(l.net)]]),(e.code||'')+' · paid days '+l.paidDays+'/'+l.monthDays);
 });
}
/* employee self-service */
V.punch=()=>{const e=myEmp();if(!e)return head('My attendance','')+needMe();const t=tdy(),a=att(e.id,t)||{},ym=M.month||t.slice(0,7),md=mdays(ym),first=pd(ym+'-01').getDay();
 const cnt={P:0,A:0,HD:0,L:0};let cells='';for(let i=0;i<first;i++)cells+='<span></span>';for(let i=1;i<=md;i++){const d=ym+'-'+pad(i),s=d<=t?dayStatus(e.id,d):(isSun(d)?'WO':'');if(s in cnt)cnt[s]++;cells+=`<span class="d ${s} ${d===t?'td':''}">${i}</span>`}
 const mv=L('visitor').filter(v=>v.host===e.id&&(v.status==='in'||(v.status==='expected'&&v.date===t)));
 const hrs=a.in&&a.out?dur(minsOf(a.out)-minsOf(a.in)):'';
 return `<div class="mc punch"><div class="mute">${pd(t).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</div><div class="big" id="clk">${nowT()}</div>
 <button class="pbtn ${a.in&&!a.out?'out':''}" data-act="punch" ${a.out||onLeave(e.id,t)?'disabled':''}>${a.out?'Day done':onLeave(e.id,t)?'On leave':a.in?'Punch out':'Punch in'}</button>
 <div class="mute">${a.in?'In '+esc(a.in)+(minsOf(a.in)>minsOf('09:30')?' (late)':''):'Shift 09:30 to 18:30'}${a.out?' · out '+esc(a.out)+' · '+hrs:''}</div></div>
 ${mv.length?`<div class="mc"><h3>Your visitors</h3>${mv.map(v=>row(v.name+(v.company?' · '+v.company:''),v.status==='in'?'<b style="color:var(--ok)">At reception since '+esc(v.in)+'</b>':'Expected at '+esc(v.time||''),'','',null,v.name)).join('')}</div>`:''}
 <div class="mc"><h3>${mlab(ym)}<span class="r"><input type="month" id="gm" value="${esc(ym)}" style="border:1px solid var(--line);border-radius:8px;padding:4px 6px;background:var(--card);color:var(--ink)"></span></h3><div class="calg">${'SMTWTFS'.split('').map(x=>`<span class="h">${x}</span>`).join('')}${cells}</div>
 <div class="legend"><span>Present ${cnt.P}</span><span>Half day ${cnt.HD}</span><span>Leave ${cnt.L}</span><span>Absent ${cnt.A}</span></div></div>`};
V.leave=()=>{const e=myEmp();if(!e)return head('My leave','')+needMe();const u=leaveBal(e.id),mine=L('leave').filter(l=>l.emp===e.id).sort((a,b)=>(b.from||'').localeCompare(a.from||''));
 return head('My leave','This year from '+dlab(fyStart()))+`<div class="k2" style="grid-template-columns:repeat(3,1fr)">${['CL','SL','EL'].map(k=>kp({CL:'Casual',SL:'Sick',EL:'Earned'}[k],QUOTA[k]-u[k],'of '+QUOTA[k]+' left')).join('')}</div>
 <div class="mc"><h3>Apply for leave</h3><form id="lvf"><div class="chs">${[['CL','Casual'],['SL','Sick'],['EL','Earned'],['LOP','Unpaid']].map(([k,l],i)=>`<button type="button" class="ch ${i===0?'on':''}" data-lt="${k}">${l}</button>`).join('')}</div>
 <div class="f2"><label class="fl">From<input type="date" name="from" required value="${nwd()}"></label><label class="fl">To<input type="date" name="to" required value="${nwd()}"></label></div>
 <label class="fl">Reason<input name="reason" placeholder="Family function"></label><button class="mb w">Send request</button></form></div>
 <div class="mc"><h3>My requests</h3>${mine.map(l=>row(({CL:'Casual',SL:'Sick',EL:'Earned',LOP:'Unpaid'}[l.type]||l.type)+' · '+num(l.days)+' day'+(num(l.days)===1?'':'s'),dlab(l.from)+(l.to!==l.from?' to '+dlab(l.to):'')+(l.reason?' · '+esc(l.reason):''),tg(l.status,l.status==='approved'?'':l.status==='pending'?'a':'r'))).join('')||'<div class="mute">No requests yet.</div>'}</div>`};
V.pay=()=>{const e=myEmp();if(!e)return head('My payslips','')+needMe();const runs=L('payrun').filter(r=>r.status==='final'&&r.lines.some(l=>l.emp===e.id)).sort((a,b)=>b.month.localeCompare(a.month));
 return head('My payslips',runs.length?'Tap a month to see the full slip':'Payslips appear after HR finalises payroll')+`<div class="mc">${runs.map(r=>{const l=r.lines.find(x=>x.emp===e.id);return row(mlab(r.month),l.paidDays+' of '+l.monthDays+' days paid',money(l.net),'net','slip:'+r.month+':'+e.id)}).join('')||`<div class="emp">No payslips yet.</div>`}</div>`};
V.claims=()=>{const e=myEmp();if(!e)return head('My expense claims','')+needMe();const mine=L('claim').filter(c=>c.emp===e.id).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 return head('My expense claims','Travel, food, fuel and other spends for work')+`<div class="mc"><h3>New claim</h3><form id="clf"><div class="chs">${['Travel','Fuel','Food','Phone','Stationery','Other'].map((c,i)=>`<button type="button" class="ch ${i===0?'on':''}" data-cc="${c}">${c}</button>`).join('')}</div>
 <div class="f2"><label class="fl">Amount (₹)<input name="amount" inputmode="decimal" required></label><label class="fl">Date<input type="date" name="date" value="${tdy()}"></label></div><label class="fl">Details<input name="note" placeholder="Auto to customer site, Andheri"></label><button class="mb w">Submit claim</button></form></div>
 <div class="mc"><h3>My claims</h3>${mine.map(c=>row(c.cat+' · '+money(c.amount),dlab(c.date)+(c.note?' · '+esc(c.note):''),tg(c.status,c.status==='rejected'?'r':c.status==='pending'?'a':c.status==='paid'?'g':''))).join('')||'<div class="mute">No claims yet.</div>'}</div>`};
V.me=()=>{const e=myEmp(),r=ROLES[ME.role];return `<div class="mc" style="display:flex;gap:12px;align-items:center"><span class="av lg">${esc(ini(e?e.name:r.l))}</span><div style="flex:1"><b style="font-size:17px">${esc(e?e.name:'Not chosen')}</b><div class="mute" style="font-size:13px">${esc(e?(e.designation||'')+' · '+(e.code||''):'Choose who you are')}</div><div style="margin-top:4px">${tg(r.l)}</div></div><button class="mb s sm" data-act="persona">Switch</button></div>
 ${e?`<div class="mc">${row('Attendance','Punch in and out, this month','','','go:punch')}${row('Leave','Balance and requests','','','go:leave')}${row('Payslips','Monthly salary slips','','','go:pay')}${row('Expense claims','Submit and track','','','go:claims')}${row('Invite a visitor','Let the front desk know who is coming','','','go:invite')}</div>`:needMe()}
 <a class="mb s w" href="#home">Open the full web app</a>`};
/* front desk */
const PURP=[['meeting','Meeting'],['delivery','Delivery'],['pickup','Pickup'],['interview','Interview'],['service','Service or repair'],['sales','Sales visit'],['other','Other']];
const IDT=[['','None'],['aadhaar','Aadhaar'],['dl','Driving licence'],['pan','PAN'],['voter','Voter ID'],['company','Company ID']];
const plab=v=>(PURP.find(x=>x[0]===v)||['',v||''])[1];
function visitorForm(v,id){v=v||{};return `<form id="vf"><div class="f2"><label class="fl">Visitor name<input name="name" required value="${esc(v.name||'')}" autocomplete="off"></label><label class="fl">Mobile<input name="phone" inputmode="tel" required value="${esc(v.phone||'')}"></label></div>
 <label class="fl">Company / from<input name="company" value="${esc(v.company||'')}"></label>
 <div class="chs">${PURP.map(([k,l])=>`<button type="button" class="ch ${(v.purpose||'meeting')===k?'on':''}" data-pp="${k}">${esc(l)}</button>`).join('')}</div>
 <label class="fl">Whom to meet<select name="host" required>${empOpts(v.host||'')}</select></label>
 <div class="f2"><label class="fl">People<input name="persons" inputmode="numeric" value="${esc(v.persons||1)}"></label><label class="fl">Vehicle no.<input name="vehicle" value="${esc(v.vehicle||'')}" placeholder="MH 02 AB 1234"></label></div>
 <div class="f2"><label class="fl">ID shown<select name="idType">${opt(IDT,v.idType||'aadhaar')}</select></label><label class="fl">ID last 4 digits<input name="idLast4" inputmode="numeric" maxlength="4" value="${esc(v.idLast4||'')}"></label></div>
 <button class="mb w">${ic('ok')} Check in now</button></form>`}
function bindVisitor(root,id){const f=root.querySelector('#vf');if(!f)return;let pp=(id&&G(id)||{}).purpose||'meeting';
 root.querySelectorAll('[data-pp]').forEach(b=>b.onclick=()=>{pp=b.dataset.pp;root.querySelectorAll('[data-pp]').forEach(x=>x.classList.toggle('on',x===b))});
 f.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(f));const old=id?G(id):null;const no=old&&old.no?old.no:nextNo('visitor','V-');
  const doc=Object.assign({},old||{},{no,name:o.name,phone:o.phone,company:o.company,purpose:pp,host:o.host,persons:num(o.persons)||1,vehicle:o.vehicle,idType:o.idType,idLast4:String(o.idLast4||'').replace(/\D/g,'').slice(-4),date:tdy(),in:nowT(),out:'',status:'in'});delete doc.id;delete doc.kind;
  await Nm.put('visitor',doc,id||undefined);closeSheet();M.pass=no;toast(o.name+' checked in, pass '+no);if(screen()!=='gate')Nm.go('m-gate');else draw()}}
V.gate=()=>{const t=tdy(),todays=L('visitor').filter(v=>v.date===t),pass=M.pass&&L('visitor').find(v=>v.no===M.pass);
 return (pass?`<div class="pass" style="margin-bottom:12px"><div class="mute">Visitor pass</div><div class="big">${esc(pass.no)}</div><b style="font-size:17px">${esc(pass.name)}</b><div class="mute">To meet ${esc(ename(pass.host))} · in ${esc(pass.in)} · ${num(pass.persons)} ${num(pass.persons)===1?'person':'people'}</div><div class="btns" style="margin-top:12px"><button class="mb s sm" data-act="passdone">New visitor</button></div></div>`:'')+
 head('Visitor check-in',todays.filter(v=>v.status==='in').length+' inside · '+todays.filter(v=>v.status==='out').length+' left today')+(emps().length?`<div class="mc">${visitorForm()}</div>`:needTeam())};
V.inside=()=>{const ins=L('visitor').filter(v=>v.status==='in').sort((a,b)=>(a.in||'').localeCompare(b.in||'')),n=minsOf(nowT());
 return head('Inside now',ins.length+' visitor'+(ins.length===1?'':'s')+' on premises')+`<div class="mc">${ins.map(v=>{const m=v.date===tdy()?n-minsOf(v.in):999;return `<div class="row"><span class="av">${esc(ini(v.name))}</span><div class="t"><b>${esc(v.name)}${num(v.persons)>1?' +'+(num(v.persons)-1):''}</b><small>${esc(v.no)} · ${esc(plab(v.purpose))} · meeting ${esc(ename(v.host))}<br>In ${esc(v.in)}${v.date!==tdy()?' on '+dlab(v.date):''} · ${m>=240?`<span style="color:var(--bad);font-weight:600">${v.date===tdy()?dur(m):'since '+dlab(v.date)}</span>`:dur(Math.max(0,m))}${v.vehicle?' · '+esc(v.vehicle):''}</small></div><button class="mb sm" data-act="vout:${esc(v.id)}">Check out</button></div>`}).join('')||'<div class="emp">No one inside.</div>'}</div>`};
V.appts=()=>{const t=tdy(),ex=L('visitor').filter(v=>v.status==='expected'&&v.date>=t).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
 return head('Expected visitors','Appointments booked by the team')+`<button class="mb w" data-act="appt:new" style="margin-bottom:12px">${ic('plus')} Book an appointment</button><div class="mc">${ex.map(v=>`<div class="row"><span class="av">${esc(ini(v.name))}</span><div class="t"><b>${esc(v.name)}${v.company?' · '+esc(v.company):''}</b><small>${v.date===t?'Today':dlab(v.date)} ${esc(v.time||'')} · meeting ${esc(ename(v.host))} · ${esc(plab(v.purpose))}</small></div><div class="btns" style="flex-direction:column">${v.date===t?`<button class="mb sm" data-act="vin:${esc(v.id)}">Check in</button>`:''}<button class="mb s sm" data-act="vcan:${esc(v.id)}">Cancel</button></div></div>`).join('')||'<div class="emp">No appointments coming up.</div>'}</div>`};
V.invite=()=>head('Invite a visitor','The front desk will see them under Expected')+apptForm(ME.emp);
function apptForm(host){return `<div class="mc"><form id="af"><div class="f2"><label class="fl">Visitor name<input name="name" required></label><label class="fl">Mobile<input name="phone" inputmode="tel"></label></div><label class="fl">Company / from<input name="company"></label>
 <div class="f2"><label class="fl">Date<input type="date" name="date" required value="${tdy()}"></label><label class="fl">Time<input type="time" name="time" required value="11:00"></label></div>
 <label class="fl">Purpose<select name="purpose">${opt(PURP,'meeting')}</select></label><label class="fl">Whom to meet<select name="host" required>${empOpts(host||'')}</select></label><button class="mb w">Book appointment</button></form></div>`}
function bindAppt(root){const f=root.querySelector('#af');if(!f)return;f.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(f));await Nm.put('visitor',{no:'',name:o.name,phone:o.phone,company:o.company,purpose:o.purpose,host:o.host,date:o.date,time:o.time,in:'',out:'',status:'expected',persons:1});closeSheet();toast('Appointment booked for '+dlab(o.date)+' '+o.time);f.reset&&f.reset()}}
V.log=()=>{const d=M.date||tdy(),vs=L('visitor').filter(v=>v.date===d&&v.status!=='cancelled').sort((a,b)=>(a.in||a.time||'').localeCompare(b.in||b.time||''));
 return head('Visitor log',vs.length+' entries')+`<label class="fl">Date<input type="date" id="rdate" value="${esc(d)}"></label>${vs.length?`<button class="mb s w" data-act="logxl" style="margin-bottom:12px">Excel</button>`:''}<div class="mc">${vs.map(v=>row(v.name+(v.company?' · '+v.company:''),esc(v.no||'Appointment')+' · '+esc(plab(v.purpose))+' · '+esc(ename(v.host))+(v.vehicle?' · '+esc(v.vehicle):''),esc(v.in||v.time||''),v.out?'out '+esc(v.out):v.status==='in'?'inside':v.status)).join('')||'<div class="emp">No visitors on this day.</div>'}</div>`};

/* ---------- events ---------- */
function bind(el,scr){
 el.querySelectorAll('[data-seg]').forEach(b=>b.onclick=()=>{const [k,v]=b.dataset.seg.split(':');M.seg[k]=v;draw()});
 const q=el.querySelector('#mq');if(q)q.oninput=()=>{M.q=q.value;const pos=q.selectionStart;draw();const n=M.root.querySelector('#mq');if(n){n.focus();n.setSelectionRange(pos,pos)}};
 const rd=el.querySelector('#rdate');if(rd)rd.onchange=()=>{M.date=rd.value;draw()};
 const gm=el.querySelector('#gm');if(gm)gm.onchange=()=>{M.month=gm.value;draw()};
 bindBill(el,scr==='grn'?'purchase':'sale');bindVisitor(el);bindAppt(el);
 const lv=el.querySelector('#lvf');if(lv){let lt='CL';lv.querySelectorAll('[data-lt]').forEach(b=>b.onclick=()=>{lt=b.dataset.lt;lv.querySelectorAll('[data-lt]').forEach(x=>x.classList.toggle('on',x===b))});
  lv.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(lv));if(o.to<o.from){toast('End date is before start date');return}const n=leaveDays(o.from,o.to);if(!n){toast('Those dates are all week offs');return}
   if(lt!=='LOP'&&QUOTA[lt]-leaveBal(ME.emp)[lt]<n){toast('Not enough '+lt+' balance. Choose Unpaid.');return}
   await Nm.put('leave',{emp:ME.emp,from:o.from,to:o.to,type:lt,days:n,reason:o.reason,status:'pending'});toast('Leave request sent')}}
 const cf=el.querySelector('#clf');if(cf){let cc='Travel';cf.querySelectorAll('[data-cc]').forEach(b=>b.onclick=()=>{cc=b.dataset.cc;cf.querySelectorAll('[data-cc]').forEach(x=>x.classList.toggle('on',x===b))});
  cf.onsubmit=async ev=>{ev.preventDefault();const o=Object.fromEntries(new FormData(cf));if(!(num(o.amount)>0)){toast('Enter an amount');return}await Nm.put('claim',{emp:ME.emp,date:o.date||tdy(),cat:cc,amount:r2(num(o.amount)),note:o.note,status:'pending'});toast('Claim submitted')}}
 if(scr==='punch'){clearInterval(M.clk);M.clk=setInterval(()=>{const c=document.getElementById('clk');if(c)c.textContent=nowT();else clearInterval(M.clk)},15000)}
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-act]');if(!b||!document.getElementById('mob')||!(b.closest('#mob')||b.closest('#msh')))return;
 const [a,x,y]=b.dataset.act.split(':');
 if(a==='go'){Nm.go('m-'+x);return}
 if(a==='persona')return personaSheet();
 if(a==='sample')return addSample();
 if(a==='party')return partySheet(x);
 if(a==='money')return moneySheet(x);
 if(a==='lead')return leadSheet(x);
 if(a==='emp')return empSheet(x);
 if(a==='slip')return slipSheet(x,y);
 if(a==='appt')return openSheet(sht('Book an appointment')+apptForm(''),true,d=>bindAppt(d));
 if(a==='lv'||a==='cl'){const d=G(x);if(d){await Nm.put(a==='lv'?'leave':'claim',Object.assign({},d,{status:y,decidedAt:new Date().toISOString()}),x);toast(y==='approved'?'Approved':y==='paid'?'Marked paid':'Rejected')}return}
 if(a==='mk'){await setAtt(x,M.date||tdy(),{st:y,src:'register'});return}
 if(a==='punch'){const e=myEmp();if(!e)return;const t=tdy(),cur=att(e.id,t)||{};if(!cur.in){await setAtt(e.id,t,{in:nowT(),st:'P',src:'app'});toast('Punched in at '+nowT())}else if(!cur.out){await setAtt(e.id,t,{out:nowT()});toast('Punched out at '+nowT())}return}
 if(a==='addln'){M.lines.rows.push({item:'',qty:1,rate:''});draw();return}
 if(a==='rmln'){M.lines.rows.splice(+x,1);if(!M.lines.rows.length)M.lines.rows.push({item:'',qty:1,rate:''});draw();return}
 if(a==='final'){const lines=emps().map(e=>slipFor(e.id,x)).filter(l=>l&&l.gross>0);const run=L('payrun').find(r=>r.month===x);Nm.ask('Finalise payroll for '+mlab(x)+'? Net pay '+money(lines.reduce((s,l)=>s+l.net,0))+'.','Finalise',async()=>{await Nm.put('payrun',Object.assign({},run||{},{month:x,status:'final',lines:lines.map(l=>Object.assign({name:(G(l.emp)||{}).name||''},l))}),run?run.id:'payrun_'+x);toast('Payslips published')});return}
 if(a==='reopen'){const run=L('payrun').find(r=>r.month===x);if(run)await Nm.put('payrun',Object.assign({},run,{status:'draft'}),run.id);return}
 if(a==='payxl'){const run=L('payrun').find(r=>r.month===x);if(run)Nm.exportXlsx('Payroll '+mlab(x),['Code','Name','Paid days','Basic','HRA','Special','Gross','PF','ESI','PT','Net'],run.lines.map(l=>{const e=G(l.emp)||{};return [e.code||'',e.name||'',l.paidDays,l.earn.basic,l.earn.hra,l.earn.special,l.gross,l.ded.pf,l.ded.esi,l.ded.pt,l.net]}));return}
 if(a==='vout'){const v=G(x);if(v){await Nm.put('visitor',Object.assign({},v,{status:'out',out:nowT()}),x);toast(v.name+' checked out')}return}
 if(a==='vcan'){const v=G(x);if(v)await Nm.put('visitor',Object.assign({},v,{status:'cancelled'}),x);return}
 if(a==='vin'){const v=G(x);if(v)openSheet(sht('Check in '+v.name)+visitorForm(v,x),true,d=>bindVisitor(d,x));return}
 if(a==='clrsample'){Nm.ask('Remove the sample team and their attendance, leave, claims, leads and visitors?','Remove',async()=>{for(const k of ['employee','attendance','leave','claim','lead','visitor','payrun'])for(const d of L(k))if(d.sample||(k==='payrun'))if(k!=='payrun'||d.lines.every(l=>(G(l.emp)||{}).sample))await Nm.del(d.id);toast('Sample team removed')});return}
 if(a==='passdone'){M.pass=null;draw();return}
 if(a==='logxl'){const d=M.date||tdy();Nm.exportXlsx('Visitor log '+dmy(d),['Pass','Name','Mobile','Company','Purpose','Meeting','People','Vehicle','ID','In','Out'],L('visitor').filter(v=>v.date===d&&v.status!=='cancelled').map(v=>[v.no,v.name,v.phone,v.company,plab(v.purpose),ename(v.host),v.persons,v.vehicle,((IDT.find(x=>x[0]===v.idType)||['',v.idType||''])[1])+' '+(v.idLast4?'xx'+v.idLast4:''),v.in,v.out]));return}
 if(a==='sharelow'){const its=L('item').filter(i=>!i.svc&&num(i.reorder)>0&&Nm.stockOf(i.id)<=num(i.reorder));Nm.emailBox('Reorder list '+dmy(tdy()),'Items to reorder:\n'+its.map(i=>`- ${i.name}: ${Nm.stockOf(i.id)} ${i.unit||''} left, order ${Math.max(0,num(i.reorder)*2-Nm.stockOf(i.id))}`).join('\n'),'');return}
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&document.getElementById('msh'))closeSheet();if(ev.key==='Enter'&&ev.target.matches&&ev.target.matches('#mob .row[data-act]'))ev.target.click()});

/* ---------- persona ---------- */
function personaSheet(){
 let role=ME.role;const E=emps();
 const body=()=>sht('Who is using the app?')+`<div class="note2">Each person sees their own screens. Switching here previews any role; separate logins for each person come with the full release.</div>
 <div class="roles">${Object.entries(ROLES).map(([k,r])=>`<button data-role="${k}" class="${role===k?'on':''}"><b>${r.l}</b><span>${r.d}</span></button>`).join('')}</div>
 ${E.length?`<label class="fl">I am<select id="pe">${opt([['','Not one of the team']].concat(E.filter(e=>e.role===role).concat(E.filter(e=>e.role!==role)).map(e=>[e.id,e.name+' · '+((ROLES[e.role]||{}).l||'')])),(G(ME.emp)||{}).role===role||role==='employee'?ME.emp:(E.find(e=>e.role===role)||{}).id||'')}</select></label>`:`<div class="mc emp">No team yet. <button class="mb sm" data-act="sample">Add a sample team</button></div>`}
 <button class="mb w" id="pgo">Open as ${ROLES[role].l}</button>`;
 openSheet(body(),false,function aft(d){
  d.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{role=b.dataset.role;d.querySelector('.sb').innerHTML='<div class="grab"></div>'+body();aft(d)});
  d.querySelector('#pgo').onclick=()=>{const pe=d.querySelector('#pe');ME={role,emp:pe?pe.value:''};saveMe();closeSheet();M.lines=null;M.pass=null;M.month='';M.date='';const first=ROLES[role].tabs[0][0];if(screen()===first)draw();else Nm.go('m-'+first)};
 });
}

/* ---------- sample team ---------- */
async function addSample(){
 if(emps().length){toast('You already have a team');return}
 closeSheet();toast('Adding a sample team…');
 const T=[['E1','Rohit Mehta','owner','Management','Director',[0,0,0],0],['E2','Priya Nair','accountant','Accounts','Accounts executive',[18000,7200,6800],1],['E3','Arjun Singh','sales','Sales','Sales executive',[15000,6000,5000],1],['E4','Kavita Rao','sales','Sales','Area sales manager',[24000,9600,8400],1],['E5','Suresh Yadav','store','Warehouse','Store keeper',[12000,4800,3200],1],['E6','Neha Kulkarni','hr','HR','HR and admin',[20000,8000,6000],1],['E7','Imran Shaikh','employee','Operations','Delivery executive',[10500,4200,1300],1],['E8','Ramesh Pawar','guard','Admin','Security guard',[9500,3800,700],1]];
 const ids={},t=tdy(),ym=t.slice(0,7);
 for(const [code,name,role,dept,des,s,stat] of T){ids[code]=await Nm.put('employee',{code,name,phone:'98'+String(20000000+code.charCodeAt(1)*7919).slice(0,8),email:'',dept,designation:des,role,doj:'2024-04-01',salary:{basic:s[0],hra:s[1],special:s[2]},pf:!!stat,esi:s[0]+s[1]+s[2]<=21000&&!!stat,pt:!!stat,active:true,sample:true})}
 let seed=7;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
 const prev=addD(ym+'-01',-1).slice(0,7);
 for(const code of Object.keys(ids)){for(const mon of [prev,ym]){const days={};const md=mdays(mon);for(let i=1;i<=md;i++){const d=mon+'-'+pad(i);if(d>=t)break;if(isSun(d)){days[pad(i)]={st:'WO',src:'register'};continue}const r=rnd();if(r<.04)days[pad(i)]={st:'A',src:'register'};else if(r<.07)days[pad(i)]={st:'HD',in:'09:2'+Math.floor(rnd()*9),out:'14:0'+Math.floor(rnd()*9),src:'app'};else{const im=9*60+5+Math.floor(rnd()*40),om=18*60+20+Math.floor(rnd()*50);days[pad(i)]={st:'P',in:pad(Math.floor(im/60))+':'+pad(im%60),out:pad(Math.floor(om/60))+':'+pad(om%60),src:'app'}}}
  await Nm.put('attendance',{emp:ids[code],month:mon,days,sample:true},attId(ids[code],mon))}}
 for(const code of ['E2','E3','E5','E6','E8']){const im=9*60+2+Math.floor(rnd()*38);if(!isSun(t))await setAtt(ids[code],t,{st:'P',in:pad(Math.floor(im/60))+':'+pad(im%60),src:'app'})}
 const lv=[['E7','SL',addD(t,-3),addD(t,-2),'Fever','approved'],['E3','CL',addD(t,4),addD(t,5),'Sister\'s wedding','pending'],['E5','EL',addD(t,10),addD(t,14),'Going to native place','pending']];
 for(const [c,ty,f,to,why,st] of lv)await Nm.put('leave',{emp:ids[c],from:f,to,type:ty,days:leaveDays(f,to),reason:why,status:st,sample:true});
 for(const [c,cat,amt,note,st] of [['E3','Travel',640,'Auto and metro to Bhiwandi customers','pending'],['E4','Food',1250,'Lunch with dealer, Pune','pending'],['E7','Fuel',900,'Bike fuel for deliveries','approved']])await Nm.put('claim',{emp:ids[c],date:addD(t,-2),cat,amount:amt,note,status:st,sample:true});
 for(const [n,co,src,st,val,own,nx] of [['Sanjay Gupta','Gupta Hardware','indiamart','new',85000,'E3',0],['Meera Iyer','Iyer Constructions','referral','contacted',240000,'E4',0],['Vikram Joshi','Joshi Paints Depot','walkin','quoted',120000,'E3',1],['Farah Khan','Khan Builders','website','contacted',60000,'E3',-1],['Deepak Patil','Patil Traders','expo','won',150000,'E4',null],['Anil Verma','Verma Interiors','phone','lost',45000,'E3',null]])await Nm.put('lead',{name:n,company:co,phone:'',email:'',source:src,stage:st,value:val,owner:ids[own],next:nx==null?'':addD(t,nx),log:[{at:new Date().toISOString(),note:'Lead added'}],party:'',sample:true});
 for(const [n,co,pp,h,st,tin,ph] of [['Rahul Desai','Desai Logistics','delivery','E5','in','10:15','9820011122'],['Pooja Shah','Shah & Co. CA','meeting','E2','in',null,'9819033344'],['Kiran Bhatt','Bhatt Engineering','sales','E4','expected','15:30','9867055566']]){const tm=tin||(()=>{const m=Math.max(0,minsOf(nowT())-35);return pad(Math.floor(m/60))+':'+pad(m%60)})();await Nm.put('visitor',{no:st==='in'?nextNo('visitor','V-'):'',name:n,phone:ph,company:co,purpose:pp,host:ids[h],date:t,time:st==='expected'?tm:'',in:st==='in'?tm:'',out:'',status:st,persons:1,vehicle:pp==='delivery'?'MH 04 KL 2231':'',idType:'aadhaar',idLast4:ph.slice(-4),sample:true})}
 const y1=addD(t,-1);await Nm.put('visitor',{no:nextNo('visitor','V-'),name:'Sunil Kadam',phone:'9930077788',company:'Kadam Electricals',purpose:'service',host:ids.E6,date:y1,time:'',in:'11:05',out:'12:40',status:'out',persons:2,vehicle:'',idType:'dl',idLast4:'7788',sample:true});
 if(!ME.emp){ME.emp=ids.E1;saveMe()}
 toast('Sample team added. Clear it any time from People.');draw();
}

Nm.register({id:'mob',label:'Mobile',menu:[],owns:r=>r==='m'||r.startsWith('m-'),title:()=>'Numera mobile',mount,refresh});
})();
