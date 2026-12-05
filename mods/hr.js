/* Numera: HR, attendance register, leave, expense claims and payroll */
(function(){
'use strict';
const N=window.Numera,NM=window.NM;if(!N||!NM)return;
const {esc,money,num,r2,dmy}=N;
const T=()=>N.today();
const emps=all=>N.list('employee').filter(e=>all||e.active!==false).sort((a,b)=>String(a.code||'').localeCompare(String(b.code||''))||a.name.localeCompare(b.name));
const ROLES=[['employee','Employee'],['owner','Owner'],['accountant','Accountant'],['sales','Salesperson'],['store','Storekeeper'],['hr','HR'],['guard','Security guard']];
const ST=['P','A','HD','L','WO','H'];
const STL={P:'Present',A:'Absent',HD:'Half day',L:'Leave',WO:'Weekly off',H:'Holiday'};
const STC={P:'#DDF5F1',A:'#FDE2E2',HD:'#FEF3C7',L:'#E0E7FF',WO:'#EEF2F4',H:'#EEF2F4'};
const LT=[['CL','Casual'],['SL','Sick'],['EL','Earned'],['LOP','Unpaid (LOP)']];
const QUOTA={CL:12,SL:12,EL:15};
const ym=d=>(d||T()).slice(0,7);
const mdays=m=>new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();
const attId=(e,m)=>'att_'+e+'_'+m;
const att=(e,m)=>N.get(attId(e,m))||{emp:e,month:m,days:{}};
const gross=e=>{const s=e.salary||{};return num(s.basic)+num(s.hra)+num(s.special)};
const dd=n=>String(n).padStart(2,'0');
const isSun=(m,d)=>new Date(m+'-'+dd(d)).getDay()===0;
/* one write at a time per document */
const Q={};function queued(id,fn){Q[id]=(Q[id]||Promise.resolve()).then(fn).catch(()=>{});return Q[id]}
function setDay(e,m,d,st){const a=att(e,m);const days=Object.assign({},a.days||{});const k=dd(d);if(st)days[k]=Object.assign({},days[k]||{},{st,src:'register'});else delete days[k];return queued(attId(e,m),()=>N.put('attendance',{emp:e,month:m,days},attId(e,m)))}
function summary(e,m,upto){const a=att(e,m),n=upto||mdays(m);const c={P:0,A:0,HD:0,L:0,WO:0,H:0,blank:0};
 for(let d=1;d<=n;d++){const x=(a.days||{})[dd(d)];const s=x&&x.st;if(s)c[s]++;else if(isSun(m,d))c.WO++;else c.blank++}
 const lop=N.list('leave').filter(l=>l.emp===e&&l.status==='approved'&&l.type==='LOP'&&(l.from||'').slice(0,7)===m).reduce((s,l)=>s+num(l.days),0);
 c.lop=lop;c.paid=Math.max(0,mdays(m)-c.A-c.HD*0.5-lop);return c}
const leaves=()=>N.list('leave').sort((a,b)=>(b.from||'').localeCompare(a.from||''));
function balance(e){const y=T().slice(0,4);const used={CL:0,SL:0,EL:0};leaves().filter(l=>l.emp===e&&l.status==='approved'&&(l.from||'').slice(0,4)===y).forEach(l=>{if(used[l.type]!=null)used[l.type]+=num(l.days)});const o={};Object.keys(QUOTA).forEach(k=>o[k]=QUOTA[k]-used[k]);return o}
const TABS=[['hr','Employees'],['hr-att','Attendance register'],['hr-leave','Leave'],['hr-claims','Expense claims'],['hr-pay','Payroll']];
const PS=()=>Object.assign({pt:200,ptAbove:15000,pfCap:15000,esiCap:21000},N.get('hr_settings')||{});

const EF=()=>[['code','Employee code','text'],['name','Name','text',{req:1}],['phone','Phone','tel'],['email','Email','email'],['dept','Department','text'],['designation','Designation','text'],['role','Role in Numera','select',ROLES],['doj','Date of joining','date'],['basic','Basic (monthly ₹)','number'],['hra','HRA (monthly ₹)','number'],['special','Other allowances (monthly ₹)','number'],['pf','PF applies','check'],['esi','ESI applies','check'],['pt','Professional tax applies','check'],['pan','PAN','text'],['uan','UAN (PF)','text'],['bankName','Bank','text'],['ifsc','IFSC','text'],['acct','Account number','text'],['active','Active','check']];
function editEmp(id){const e=id?N.get(id):{active:true,pf:true,pt:true,role:'employee',doj:T(),code:'E'+String(emps(1).length+1).padStart(3,'0')};
 const v=Object.assign({},e,e.salary||{});
 NM.modalForm(id?'Edit employee':'Add employee',EF(),v,async o=>{const body=Object.assign({},e);delete body.id;['basic','hra','special'].forEach(k=>delete o[k]);
  const f=document.getElementById('nmf');body.salary={basic:num(f.elements.basic.value),hra:num(f.elements.hra.value),special:num(f.elements.special.value)};
  Object.assign(body,o);['basic','hra','special'].forEach(k=>delete body[k]);body.pan=(body.pan||'').toUpperCase();body.ifsc=(body.ifsc||'').toUpperCase();
  const nid=await N.put('employee',body,id);if(!id)N.go('hr-e-'+nid)});
}

function list(el){
 const es=emps(),t=T(),m=ym(t),d=+t.slice(8,10);
 const pres=es.filter(e=>{const x=(att(e.id,m).days||{})[dd(d)];return x&&(x.st==='P'||x.st==='HD')}).length;
 const onLeave=leaves().filter(l=>l.status==='approved'&&l.from<=t&&l.to>=t).length;
 const cost=es.reduce((s,e)=>s+gross(e),0);
 const cols=[{h:'Code',f:e=>esc(e.code||'')},{h:'Name',f:e=>`<b>${esc(e.name)}</b>`,x:e=>e.name},{h:'Department',f:e=>esc(e.dept||'')},{h:'Designation',f:e=>esc(e.designation||'')},{h:'Role',f:e=>esc((ROLES.find(r=>r[0]===e.role)||['',''])[1])},{h:'Phone',f:e=>esc(e.phone||'')},{h:'Today',f:e=>{const x=(att(e.id,m).days||{})[dd(d)];return x&&x.st?NM.pill(STL[x.st]+(x.in?' '+x.in:''),x.st==='A'?'r':x.st==='P'?'':'g'):'<span class="mute">not marked</span>'},x:e=>{const x=(att(e.id,m).days||{})[dd(d)];return x&&x.st?STL[x.st]:''}},{h:'Monthly gross',n:1,f:e=>money(gross(e)),x:e=>gross(e)}];
 N.setTop('People',`<button class="btn sm" id="ne">＋ Add employee</button>`);
 el.innerHTML=NM.tabs('hr',TABS)+NM.kpis([['Employees',es.length,''],['Present today',pres,es.length?Math.round(pres/es.length*100)+'%':''],['On leave today',onLeave,''],['Monthly salary cost',money(cost),'gross, before employer PF/ESI'],['Leave requests',leaves().filter(l=>l.status==='pending').length,'waiting'],['Expense claims',N.list('claim').filter(c=>c.status==='pending').length,'waiting']])+
 NM.card('Employees',NM.table(cols,es,{go:e=>'hr-e-'+e.id,empty:'No employees yet. Add your team to use attendance, leave and payroll.'}),NM.exp('hr-e','Employees',cols,es),1);
 document.querySelector('#ne').onclick=()=>editEmp();
}

function emp(el,id){
 const e=N.get(id);if(!e){el.innerHTML='<div class="empty">Employee not found.</div>';return}
 const m=ym(),s=summary(id,m,+T().slice(8,10)),b=balance(id),sal=e.salary||{},g=gross(e);
 const runs=N.list('payrun').filter(r=>r.status==='final'&&(r.lines||[]).some(l=>l.emp===id)).sort((a,b)=>b.month.localeCompare(a.month));
 N.setTop(e.name,`<button class="btn s sm" id="ed">Edit</button>`);
 el.innerHTML=`<div class="bar"><a class="btn s sm" href="#hr">← Employees</a></div>`+NM.kpis([['Code',esc(e.code||'-'),esc(e.designation||'')],['This month so far',s.P+' present',s.A+' absent · '+s.L+' leave · '+s.HD+' half days'],['Leave balance',`CL ${b.CL} · SL ${b.SL} · EL ${b.EL}`,'this calendar year'],['Monthly gross',money(g),e.active===false?'inactive':'active']])+
 `<div class="grid two"><div class="card"><h2>Details</h2><table>${[['Department',e.dept],['Role in Numera',(ROLES.find(r=>r[0]===e.role)||['',''])[1]],['Joined',dmy(e.doj)],['Phone',e.phone],['Email',e.email],['PAN',e.pan],['UAN',e.uan],['Bank',[e.bankName,e.ifsc,e.acct?'•••• '+String(e.acct).slice(-4):''].filter(Boolean).join(' · ')]].map(([a,v])=>`<tr><td class="mute">${a}</td><td>${esc(v||'-')}</td></tr>`).join('')}</table></div>
 <div class="card"><h2>Salary structure (monthly)</h2><table>${[['Basic',sal.basic],['HRA',sal.hra],['Other allowances',sal.special]].map(([a,v])=>`<tr><td>${a}</td><td class="n">${money(v)}</td></tr>`).join('')}<tr><td><b>Gross</b></td><td class="n"><b>${money(g)}</b></td></tr></table>
 <p class="mute">${e.pf?'PF':''} ${e.esi?'· ESI':''} ${e.pt?'· Professional tax':''}</p>${g&&num(sal.basic)<g*0.5?'<div class="note w">Basic is under 50% of gross. Under the new labour codes, allowances above 50% of pay are counted as wages for PF and gratuity. Check with your payroll adviser.</div>':''}</div></div>`+
 NM.card('Payslips',NM.table([{h:'Month',f:r=>esc(r.month)},{h:'Paid days',n:1,f:r=>r.lines.find(l=>l.emp===id).paidDays},{h:'Net pay',n:1,f:r=>money(r.lines.find(l=>l.emp===id).net)},{h:'',f:r=>`<button class="btn s sm" data-ps="${esc(r.id)}">Payslip PDF</button>`}],runs,{empty:'No finalised payroll yet.'}),'',1);
 document.querySelector('#ed').onclick=()=>editEmp(id);
 NM.on(el,'[data-ps]',b=>payslip(N.get(b.dataset.ps),id));
}

function register(el){
 const m=N.hr_m||ym(),n=mdays(m),es=emps(),t=T();
 const months=[];for(let i=-1;i<6;i++){const x=new Date();x.setDate(1);x.setMonth(x.getMonth()-i);months.push(x.toISOString().slice(0,7))}
 const head=Array.from({length:n},(_,i)=>i+1);
 N.setTop('Attendance register');
 const rows=es.map(e=>({e,a:att(e.id,m),s:summary(e.id,m)}));
 N.regExp('hr-att','Attendance '+m,['Code','Name'].concat(head.map(String),['Present','Absent','Half days','Leave','Paid days']),()=>rows.map(r=>[r.e.code||'',r.e.name].concat(head.map(d=>{const x=(r.a.days||{})[dd(d)];return x&&x.st?x.st:(isSun(m,d)?'WO':'')}),[r.s.P,r.s.A,r.s.HD,r.s.L,r.s.paid])));
 el.innerHTML=NM.tabs('hr-att',TABS)+`<div class="bar"><select class="i" id="mm" style="width:auto">${months.map(x=>`<option value="${x}" ${x===m?'selected':''}>${new Date(x+'-01').toLocaleString('en-IN',{month:'long',year:'numeric'})}</option>`).join('')}</select>${m===ym(t)?'<button class="btn sm" id="allp">Mark everyone present today</button>':''}<span class="sp"></span>${N.expBtns('hr-att')}</div>
 <p class="mute">Tap a box to change it: ${ST.map(s=>`<span style="background:${STC[s]};padding:1px 6px;border-radius:4px">${s}</span> ${STL[s]}`).join(' · ')}. Sundays show as weekly off unless marked.</p>
 <div class="card" style="padding:0">${es.length?`<div class="tw"><table style="font-size:12px"><tr><th style="position:sticky;left:0;background:var(--bg);z-index:1">Employee</th>${head.map(d=>`<th style="text-align:center;padding:6px 2px;${isSun(m,d)?'color:var(--bad)':''}">${d}</th>`).join('')}<th class="n">P</th><th class="n">A</th><th class="n">Paid days</th></tr>
 ${rows.map(r=>`<tr><td style="position:sticky;left:0;background:var(--card);white-space:nowrap"><a href="#hr-e-${esc(r.e.id)}">${esc(r.e.name)}</a></td>${head.map(d=>{const x=(r.a.days||{})[dd(d)];const s=x&&x.st;const future=m+'-'+dd(d)>t;return `<td style="padding:2px"><button data-c="${esc(r.e.id)}:${d}" ${future?'disabled':''} title="${x&&x.in?'In '+esc(x.in)+(x.out?' · out '+esc(x.out):''):''}" style="width:28px;height:28px;border:1px solid var(--line);border-radius:5px;font-size:10px;font-weight:700;cursor:${future?'default':'pointer'};background:${s?STC[s]:isSun(m,d)?'#F4F6F7':'#fff'};color:${s?'var(--ink)':'#9AA8B4'}">${s||(isSun(m,d)?'wo':'')}</button></td>`}).join('')}<td class="n">${r.s.P}</td><td class="n">${r.s.A}</td><td class="n"><b>${r.s.paid}</b></td></tr>`).join('')}</table></div>`:'<div class="empty">Add employees first.</div>'}</div>`;
 document.querySelector('#mm').onchange=x=>{N.hr_m=x.target.value;register(el)};
 NM.on(el,'[data-c]',b=>{const [e,d]=b.dataset.c.split(':');const x=(att(e,m).days||{})[dd(+d)];const cur=x&&x.st;const nx=cur?ST[(ST.indexOf(cur)+1)%(ST.length+1)]||'':'P';setDay(e,m,+d,nx)});
 const ap=document.querySelector('#allp');if(ap)ap.onclick=async()=>{const d=+t.slice(8,10);for(const e of es){const x=(att(e.id,m).days||{})[dd(d)];if(!x||!x.st)await setDay(e.id,m,d,'P')}N.toast('Marked present')};
}

function leaveV(el){
 const ls=leaves(),es=emps();
 const cols=[{h:'Employee',f:l=>esc((N.get(l.emp)||{}).name||''),x:l=>(N.get(l.emp)||{}).name||''},{h:'Type',f:l=>esc((LT.find(x=>x[0]===l.type)||['',l.type])[1])},{h:'From',f:l=>dmy(l.from)},{h:'To',f:l=>dmy(l.to)},{h:'Days',n:1,f:l=>num(l.days),x:l=>num(l.days)},{h:'Reason',f:l=>esc(l.reason||'')},{h:'Status',f:l=>l.status==='pending'?`<button class="btn sm" data-ap="${esc(l.id)}:approved">Approve</button> <button class="btn s sm" data-ap="${esc(l.id)}:rejected">Reject</button>`:NM.pill(l.status,l.status==='rejected'?'r':''),x:l=>l.status}];
 N.setTop('Leave',`<button class="btn sm" id="nlv">＋ Leave request</button>`);
 el.innerHTML=NM.tabs('hr-leave',TABS)+NM.card('Requests',NM.table(cols,ls,{empty:'No leave requests.'}),NM.exp('hr-l','Leave register',cols,ls),1)+
 NM.card('Balances this year',NM.table([{h:'Employee',f:e=>esc(e.name)},{h:'Casual',n:1,f:e=>balance(e.id).CL+' / '+QUOTA.CL},{h:'Sick',n:1,f:e=>balance(e.id).SL+' / '+QUOTA.SL},{h:'Earned',n:1,f:e=>balance(e.id).EL+' / '+QUOTA.EL}],es,{empty:'No employees.'}),'',1);
 document.querySelector('#nlv').onclick=()=>{if(!es.length){N.toast('Add employees first');return}NM.modalForm('Leave request',[['emp','Employee','select',es.map(e=>[e.id,e.name])],['type','Type','select',LT],['from','From','date'],['to','To','date'],['half','Half day','check'],['reason','Reason','textarea']],{from:T(),to:T(),type:'CL'},async o=>{if(o.to<o.from){N.toast('"To" is before "From"');return false}o.days=o.half?0.5:NM.days(o.from,o.to)+1;o.status='pending';delete o.half;return N.put('leave',o)})};
 NM.on(el,'[data-ap]',async b=>{const [id,s]=b.dataset.ap.split(':');const l=N.get(id);const o=Object.assign({},l);delete o.id;o.status=s;o.decidedAt=new Date().toISOString();await N.put('leave',o,id);
  if(s==='approved'){let d=new Date(l.from);const end=new Date(l.to);while(d<=end){const iso=d.toISOString().slice(0,10);await setDay(l.emp,iso.slice(0,7),+iso.slice(8,10),num(l.days)===0.5?'HD':'L');d.setDate(d.getDate()+1)}}
  N.toast('Leave '+s)});
}

function claims(el){
 const cs=N.list('claim').sort((a,b)=>(b.date||'').localeCompare(a.date||'')),es=emps();
 const cols=[{h:'Date',f:c=>dmy(c.date)},{h:'Employee',f:c=>esc((N.get(c.emp)||{}).name||''),x:c=>(N.get(c.emp)||{}).name||''},{h:'Category',f:c=>esc(c.cat||'')},{h:'Note',f:c=>esc(c.note||'')},{h:'Amount',n:1,f:c=>money(c.amount),x:c=>num(c.amount)},{h:'Status',f:c=>c.status==='pending'?`<button class="btn sm" data-cs="${esc(c.id)}:approved">Approve</button> <button class="btn s sm" data-cs="${esc(c.id)}:rejected">Reject</button>`:c.status==='approved'?`${NM.pill('approved')} <button class="btn s sm" data-cs="${esc(c.id)}:paid">Mark paid</button>`:NM.pill(c.status,c.status==='rejected'?'r':'g'),x:c=>c.status}];
 N.setTop('Expense claims',`<button class="btn sm" id="nc">＋ New claim</button>`);
 el.innerHTML=NM.tabs('hr-claims',TABS)+NM.kpis([['Waiting',money(cs.filter(c=>c.status==='pending').reduce((s,c)=>s+num(c.amount),0)),''],['Approved, to pay',money(cs.filter(c=>c.status==='approved').reduce((s,c)=>s+num(c.amount),0)),'']])+NM.card('Claims',NM.table(cols,cs,{empty:'No claims.'}),NM.exp('hr-c','Expense claims',cols,cs),1);
 document.querySelector('#nc').onclick=()=>{if(!es.length){N.toast('Add employees first');return}NM.modalForm('Expense claim',[['emp','Employee','select',es.map(e=>[e.id,e.name])],['date','Date','date'],['cat','Category','select',[['Travel','Travel'],['Fuel','Fuel'],['Food','Food'],['Courier','Courier'],['Stationery','Stationery'],['Other','Other']]],['amount','Amount','number'],['note','Note','textarea']],{date:T(),cat:'Travel'},o=>{if(!(o.amount>0)){N.toast('Enter an amount');return false}o.status='pending';return N.put('claim',o)})};
 NM.on(el,'[data-cs]',b=>{const [id,s]=b.dataset.cs.split(':');const c=N.get(id);const o=Object.assign({},c);delete o.id;o.status=s;if(s==='paid')o.paidAt=T();N.put('claim',o,id)});
}

function calcLine(e,m,prev){const s=summary(e.id,m),ps=PS(),md=mdays(m),f=s.paid/md,sal=e.salary||{};
 const earn={basic:r2(num(sal.basic)*f),hra:r2(num(sal.hra)*f),special:r2(num(sal.special)*f)};
 const g=r2(earn.basic+earn.hra+earn.special);
 const pfBase=Math.min(earn.basic,num(ps.pfCap)*f);
 const ded={pf:e.pf?Math.round(pfBase*0.12):0,esi:e.esi&&gross(e)<=num(ps.esiCap)?Math.ceil(g*0.0075):0,pt:e.pt&&g>num(ps.ptAbove)?(m.slice(5)==='02'&&num(ps.pt)===200?300:num(ps.pt)):0,tds:prev?num(prev.ded.tds):0,adv:prev?num(prev.ded.adv):0};
 const er={pf:e.pf?Math.round(pfBase*0.12):0,esi:ded.esi?Math.ceil(g*0.0325):0};
 const net=r2(g-ded.pf-ded.esi-ded.pt-ded.tds-ded.adv);
 return {emp:e.id,name:e.name,paidDays:s.paid,monthDays:md,blank:s.blank,earn,gross:g,ded,er,net}}
function payroll(el){
 const m=N.hr_pm||(()=>{const x=new Date();x.setDate(1);x.setMonth(x.getMonth()-(+T().slice(8,10)<25?1:0));return x.toISOString().slice(0,7)})();
 const id='payrun_'+m,run=N.get(id),final=run&&run.status==='final';
 const es=emps();
 const lines=final?run.lines:es.map(e=>calcLine(e,m,run&&(run.lines||[]).find(l=>l.emp===e.id)));
 const tot=k=>r2(lines.reduce((s,l)=>s+(typeof k==='function'?k(l):num(l[k])),0));
 const months=[];for(let i=0;i<12;i++){const x=new Date();x.setDate(1);x.setMonth(x.getMonth()-i);months.push(x.toISOString().slice(0,7))}
 const cols=[{h:'Employee',f:l=>`<b>${esc(l.name)}</b>${l.blank&&!final?`<div class="mute">${l.blank} days not marked, counted as paid</div>`:''}`,x:l=>l.name},{h:'Paid days',n:1,f:l=>l.paidDays+' / '+l.monthDays,x:l=>l.paidDays},{h:'Gross',n:1,f:l=>money(l.gross),x:l=>l.gross},{h:'PF',n:1,f:l=>money(l.ded.pf),x:l=>l.ded.pf},{h:'ESI',n:1,f:l=>money(l.ded.esi),x:l=>l.ded.esi},{h:'PT',n:1,f:l=>money(l.ded.pt),x:l=>l.ded.pt},
  {h:'TDS',n:1,f:l=>final?money(l.ded.tds):`<input class="i" style="width:90px;text-align:right" type="number" min="0" data-ed="${esc(l.emp)}:tds" value="${num(l.ded.tds)||''}">`,x:l=>l.ded.tds},{h:'Advance',n:1,f:l=>final?money(l.ded.adv):`<input class="i" style="width:90px;text-align:right" type="number" min="0" data-ed="${esc(l.emp)}:adv" value="${num(l.ded.adv)||''}">`,x:l=>l.ded.adv},{h:'Net pay',n:1,f:l=>`<b>${money(l.net)}</b>`,x:l=>l.net},{h:'',f:l=>final?`<button class="btn s sm" data-ps="${esc(l.emp)}">Payslip</button>`:'',x:()=>''}];
 N.setTop('Payroll');
 el.innerHTML=NM.tabs('hr-pay',TABS)+NM.phase(3,'Payroll was planned for Phase 3. This simple version works now; statutory filings (PF ECR, ESI, Form 16) come later.')+
 `<div class="bar"><select class="i" id="pm" style="width:auto">${months.map(x=>`<option value="${x}" ${x===m?'selected':''}>${new Date(x+'-01').toLocaleString('en-IN',{month:'long',year:'numeric'})}</option>`).join('')}</select>${final?NM.pill('Final, locked'):`${NM.pill(run?'Draft saved':'Not run','a')}<button class="btn s sm" id="sv">Save draft</button><button class="btn sm" id="fin">Finalise</button>`}<span class="sp"></span>${NM.exp('hr-pr','Payroll register '+m,cols,lines)}${final?(()=>{const paid=N.list('salarypay').filter(x=>x.month===m);return paid.length?NM.pill('Paid '+money(paid.reduce((a,x)=>a+num(x.amount),0))+' on '+dmy(paid[0].date)):'<button class="btn sm" id="spay">Record salary paid</button>'})():''}${final?'<button class="btn s sm" id="bank">Bank transfer sheet</button><button class="btn d sm" id="reopen">Reopen</button>':''}</div>`+
 NM.kpis([['Gross pay',money(tot('gross')),lines.length+' employees'],['Employee deductions',money(tot(l=>l.ded.pf+l.ded.esi+l.ded.pt+l.ded.tds+l.ded.adv)),''],['Net pay',money(tot('net')),''],['Employer PF + ESI',money(tot(l=>num((l.er||{}).pf)+num((l.er||{}).esi))),'on top of gross']])+
 `<div class="card" style="padding:0">${NM.table(cols,lines,{empty:'Add employees first.',foot:lines.length?`<tr><td><b>Total</b></td><td></td><td class="n"><b>${money(tot('gross'))}</b></td><td class="n">${money(tot(l=>l.ded.pf))}</td><td class="n">${money(tot(l=>l.ded.esi))}</td><td class="n">${money(tot(l=>l.ded.pt))}</td><td class="n">${money(tot(l=>l.ded.tds))}</td><td class="n">${money(tot(l=>l.ded.adv))}</td><td class="n"><b>${money(tot('net'))}</b></td><td></td></tr>`:''})}</div>
 <p class="mute">Prototype rules: pay is prorated on paid days (absent and unpaid leave are deducted, half days count half). PF 12% of basic up to ₹${num(PS().pfCap).toLocaleString('en-IN')}; ESI 0.75% (employer 3.25%) when gross is up to ₹${num(PS().esiCap).toLocaleString('en-IN')}; professional tax ₹${PS().pt} a month above ₹${num(PS().ptAbove).toLocaleString('en-IN')} (Maharashtra-style; varies by state). <a href="#" id="hrs">Change these</a></p>`;
 document.querySelector('#pm').onchange=x=>{N.hr_pm=x.target.value;payroll(el)};
 const collect=()=>lines.map(l=>{const o=JSON.parse(JSON.stringify(l));['tds','adv'].forEach(k=>{const i=el.querySelector(`[data-ed="${l.emp}:${k}"]`);if(i)o.ded[k]=num(i.value)});o.net=r2(o.gross-o.ded.pf-o.ded.esi-o.ded.pt-o.ded.tds-o.ded.adv);return o});
 const sv=document.querySelector('#sv');if(sv)sv.onclick=()=>N.put('payrun',{month:m,status:'draft',lines:collect()},id).then(()=>N.toast('Draft saved'));
 el.querySelectorAll('[data-ed]').forEach(i=>i.onchange=()=>N.put('payrun',{month:m,status:'draft',lines:collect()},id));
 const fin=document.querySelector('#fin');if(fin)fin.onclick=()=>N.ask('Finalise payroll for '+m+'? Payslips are created and the run is locked.','Finalise',()=>N.put('payrun',{month:m,status:'final',lines:collect(),finalAt:new Date().toISOString()},id).then(()=>N.toast('Payroll finalised')));
 const ro=document.querySelector('#reopen');if(ro)ro.onclick=()=>N.ask('Reopen this payroll as a draft?','Reopen',()=>N.put('payrun',Object.assign({},run,{status:'draft'}),id));
 NM.on(el,'[data-ps]',b=>payslip(run,b.dataset.ps));
 const sp=document.querySelector('#spay');if(sp)sp.onclick=()=>NM.modalForm('Record salary paid for '+m,[['date','Paid on','date'],['amount','Amount (₹)','number'],['mode','From','select',[['bank','Bank'],['cash','Cash']]],['ref','Reference','text']],{date:T(),amount:tot('net'),mode:'bank'},o=>{if(!(o.amount>0)){N.toast('Enter the amount');return false}return N.put('salarypay',Object.assign(o,{month:m}))});
 const bk=document.querySelector('#bank');if(bk)bk.onclick=()=>N.exportXlsx('Salary transfer '+m,['Employee','Bank','IFSC','Account no.','Net pay'],run.lines.map(l=>{const e=N.get(l.emp)||{};return [l.name,e.bankName||'',e.ifsc||'',e.acct||'',l.net]}));
 document.querySelector('#hrs').onclick=e=>{e.preventDefault();const fields=[['pfCap','PF wage ceiling (₹)','number'],['esiCap','ESI gross ceiling (₹)','number'],['pt','Professional tax per month (₹)','number'],['ptAbove','PT applies above gross (₹)','number']];NM.modalForm('Payroll rules',fields,PS(),o=>N.put('hr_settings',o,'hr_settings'))};
}
async function payslip(run,empId){
 const l=run.lines.find(x=>x.emp===empId),e=N.get(empId)||{};if(!l)return;
 if(!window.jspdf){N.toast('PDF tool did not load');return}
 const mon=new Date(run.month+'-01').toLocaleString('en-IN',{month:'long',year:'numeric'});
 const doc=N.pdfDoc('PAYSLIP · '+mon.toUpperCase(),l.name+(e.code?'  ·  '+e.code:'')+(e.designation?'  ·  '+e.designation:'')+'  ·  Paid days '+l.paidDays+' of '+l.monthDays);
 const pm=N.pdfMoney;
 doc.autoTable({startY:118,head:[['Earnings','Amount','Deductions','Amount']],body:[['Basic',pm(l.earn.basic),'Provident fund',pm(l.ded.pf)],['HRA',pm(l.earn.hra),'ESI',pm(l.ded.esi)],['Other allowances',pm(l.earn.special),'Professional tax',pm(l.ded.pt)],['','','Income tax (TDS)',pm(l.ded.tds)],['','','Advance recovery',pm(l.ded.adv)],['Gross',pm(l.gross),'Total deductions',pm(r2(l.gross-l.net))]],styles:{fontSize:9},headStyles:{fillColor:document.body.classList.contains('ink')?[17,17,17]:[15,118,110]},columnStyles:{1:{halign:'right'},3:{halign:'right'}}});
 const y=doc.lastAutoTable.finalY+22;doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text('Net pay: '+pm(l.net),40,y);
 doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(110);doc.text([e.pan?'PAN '+e.pan:'',e.uan?'UAN '+e.uan:'',e.acct?'Paid to account ending '+String(e.acct).slice(-4):''].filter(Boolean).join('   '),40,y+18);
 doc.text('Computer generated payslip. Prepared in Numera (prototype).',40,800);
 await N.saveFile('Payslip '+l.name+' '+run.month+'.pdf',doc.output('arraybuffer'));
}

NM.mod({id:'hr',label:'People',prefix:'hr',menu:[{route:'hr',label:'Employees',badge:'P3'},{route:'hr-att',label:'Attendance register',badge:'P3'},{route:'hr-leave',label:'Leave',badge:'P3'},{route:'hr-claims',label:'Expense claims',badge:'P3'},{route:'hr-pay',label:'Payroll',badge:'P3'}],title:()=>'People',
 draw(el,r){if(r==='hr')return list(el);if(r==='hr-att')return register(el);if(r==='hr-leave')return leaveV(el);if(r==='hr-claims')return claims(el);if(r==='hr-pay')return payroll(el);if(r.startsWith('hr-e-'))return emp(el,r.slice(5));N.go('hr')}});
})();
