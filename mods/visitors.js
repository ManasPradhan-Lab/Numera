/* Numera: visitors, front desk, appointments and gate kiosk */
(function(){
'use strict';
const N=window.Numera,NM=window.NM;if(!N||!NM)return;
const {esc,dmy}=N;
const T=()=>N.today();
const hhmm=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const mins=(a,b)=>{const [h1,m1]=a.split(':').map(Number),[h2,m2]=b.split(':').map(Number);return h2*60+m2-(h1*60+m1)};
const dur=m=>m<60?m+' min':Math.floor(m/60)+' h '+(m%60)+' min';
const vis=()=>N.list('visitor').sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.in||b.time||'').localeCompare(a.in||a.time||''));
const emps=()=>N.list('employee').filter(e=>e.active!==false).sort((a,b)=>a.name.localeCompare(b.name));
const hn=id=>{const e=N.get(id);return e?e.name:(id||'')};
const PURP=[['meeting','Meeting'],['delivery','Delivery'],['pickup','Pickup'],['interview','Interview'],['service','Service or repair'],['sales','Sales visit'],['other','Other']];
const pl=p=>(PURP.find(x=>x[0]===p)||['',p||''])[1];
const IDT=[['','None'],['aadhaar','Aadhaar'],['dl','Driving licence'],['pan','PAN'],['voter','Voter ID'],['company','Company ID']];
const OVER=180;
const TABS=[['vms','Front desk'],['vms-appt','Appointments'],['vms-log','Visitor register']];
const hostOpts=()=>emps().map(e=>[e.id,e.name+(e.dept?' · '+e.dept:'')]);
async function checkIn(v){const o=Object.assign({},v);delete o.id;o.status='in';o.in=hhmm();o.date=T();if(!o.no)o.no=N.nextNo('visitor','V-');await N.put('visitor',o,v.id);N.toast(v.name+' checked in')}
async function checkOut(v){const o=Object.assign({},v);delete o.id;o.status='out';o.out=hhmm();await N.put('visitor',o,v.id);N.toast(v.name+' checked out')}
async function badge(v){if(!window.jspdf){N.toast('PDF tool did not load');return}
 const {jsPDF}=window.jspdf;const d=new jsPDF({unit:'pt',format:[250,160]});const pr=N.profile();
 d.setFont('helvetica','bold');d.setFontSize(11);d.text(pr.company||'Numera',14,22);d.setFontSize(9);d.setFont('helvetica','normal');d.text('VISITOR PASS  '+(v.no||''),14,36);
 d.setFont('helvetica','bold');d.setFontSize(15);d.text(String(v.name||'').slice(0,26),14,64);d.setFont('helvetica','normal');d.setFontSize(9);
 d.text(['Meeting: '+hn(v.host),'Purpose: '+pl(v.purpose)+(v.persons>1?'  ·  '+v.persons+' persons':''),'Date '+dmy(v.date)+'  In '+(v.in||'')+(v.vehicle?'  ·  '+v.vehicle:''),'Please return this pass at the gate.'],14,84);
 await N.saveFile('Visitor pass '+(v.no||v.name)+'.pdf',d.output('arraybuffer'))}
const FF=()=>[['name','Visitor name','text',{req:1}],['phone','Mobile','tel'],['company','Company','text'],['host','Meeting','select',[['','Choose…']].concat(hostOpts())],['purpose','Purpose','select',PURP],['persons','Number of persons','number'],['vehicle','Vehicle no.','text'],['idType','ID shown','select',IDT],['idLast4','Last 4 digits of ID','text']];

function desk(el){
 const t=T(),now=hhmm(),vs=vis().filter(v=>v.date===t);
 const inside=vs.filter(v=>v.status==='in'),exp=vs.filter(v=>v.status==='expected').sort((a,b)=>(a.time||'').localeCompare(b.time||''));
 const over=inside.filter(v=>v.in&&mins(v.in,now)>OVER);
 N.setTop('Front desk',`<a class="btn sm" href="#vms-kiosk">Open gate kiosk</a>`);
 const ci=[{h:'Pass',f:v=>esc(v.no||'')},{h:'Visitor',f:v=>`<b>${esc(v.name)}</b><div class="mute">${esc(v.company||'')} ${v.phone?'· '+esc(v.phone):''}</div>`},{h:'Meeting',f:v=>esc(hn(v.host))},{h:'Purpose',f:v=>esc(pl(v.purpose))},{h:'In',f:v=>esc(v.in||'')},{h:'Inside for',f:v=>{const m=v.in?mins(v.in,now):0;return m>OVER?NM.pill(dur(m),'r'):dur(m)}},{h:'',f:v=>`<button class="btn sm" data-out="${esc(v.id)}">Check out</button> <button class="btn s sm" data-badge="${esc(v.id)}">Pass</button>`}];
 el.innerHTML=NM.phase(2,'Front desk and gate kiosk')+NM.tabs('vms',TABS)+NM.kpis([['Inside now',inside.length,inside.reduce((s,v)=>s+(+v.persons||1),0)+' persons'],['Visitors today',vs.filter(v=>v.status!=='expected'&&v.status!=='cancelled').length,''],['Expected today',exp.length,''],['Staying long',over.length,over.length?'<span style="color:var(--bad)">more than 3 hours</span>':'none']])+
 NM.card('Inside the premises now',NM.table(ci,inside,{empty:'Nobody inside.'}),`<button class="btn s sm" id="walk">＋ Walk-in</button>`,1)+
 NM.card('Expected today',NM.table([{h:'Time',f:v=>esc(v.time||'')},{h:'Visitor',f:v=>`<b>${esc(v.name)}</b> <span class="mute">${esc(v.company||'')}</span>`},{h:'Meeting',f:v=>esc(hn(v.host))},{h:'Purpose',f:v=>esc(pl(v.purpose))},{h:'',f:v=>`<button class="btn sm" data-in="${esc(v.id)}">Check in</button>`}],exp,{empty:'No appointments today.'}),'',1)+
 NM.card('Checked out today',NM.table([{h:'Pass',f:v=>esc(v.no||'')},{h:'Visitor',f:v=>esc(v.name)},{h:'Meeting',f:v=>esc(hn(v.host))},{h:'In',f:v=>esc(v.in||'')},{h:'Out',f:v=>esc(v.out||'')},{h:'Stayed',f:v=>v.in&&v.out?dur(mins(v.in,v.out)):''}],vs.filter(v=>v.status==='out'),{empty:'None yet.'}),'',1);
 NM.on(el,'[data-out]',b=>checkOut(N.get(b.dataset.out)));NM.on(el,'[data-in]',b=>checkIn(N.get(b.dataset.in)));NM.on(el,'[data-badge]',b=>badge(N.get(b.dataset.badge)));
 document.querySelector('#walk').onclick=()=>NM.modalForm('Walk-in visitor',FF(),{purpose:'meeting',persons:1},async o=>{if(!o.host){N.toast('Choose whom they are meeting');return false}const id=await N.put('visitor',Object.assign(o,{no:N.nextNo('visitor','V-'),date:T(),in:hhmm(),status:'in'}));})
}

let K=null;
function kiosk(el){
 const pr=N.profile();
 if(!K)K={step:'form',v:{purpose:'meeting',persons:1}};
 const head=`<div style="text-align:center;padding:28px 0 10px">${N.logo(pr.logo||'cell',pr.theme==='ink',56)}<h1 style="font-size:28px;margin:10px 0 4px">Welcome to ${esc(pr.company||'our office')}</h1><p class="mute" style="font-size:16px;margin:0">Please fill in your details. Security will let your host know.</p></div>`;
 if(K.step==='done'){const v=N.get(K.id)||{};
  el.innerHTML=head+`<div class="card" style="text-align:center;padding:30px"><div style="font-size:15px" class="mute">Your visitor pass</div><div style="font-size:44px;font-weight:800;color:var(--p)">${esc(v.no||'')}</div><p style="font-size:18px"><b>${esc(v.name||'')}</b> to meet <b>${esc(hn(v.host))}</b></p><p class="mute">Checked in at ${esc(v.in||'')}. Please collect your pass from the security desk and wait at reception.</p><button class="btn" id="next" style="min-height:52px;font-size:17px;margin-top:10px">Done</button></div>`;
  document.querySelector('#next').onclick=()=>{K=null;kiosk(el)};
  clearTimeout(K.tm);K.tm=setTimeout(()=>{if(N.go&&location.hash==='#vms-kiosk'){K=null;kiosk(el)}},20000);return}
 const v=K.v;
 el.innerHTML=head+`<form class="card" id="kf" style="font-size:17px"><div class="fg" style="grid-template-columns:1fr">
 <label class="f" style="font-size:15px">Mobile number<input class="i" name="phone" type="tel" inputmode="numeric" maxlength="13" style="min-height:52px;font-size:19px" value="${esc(v.phone||'')}" placeholder="10-digit mobile"></label>
 ${K.found?`<div class="note">Welcome back${K.appt?'. We have your appointment':''}, ${esc(v.name)}.</div>`:''}
 <label class="f" style="font-size:15px">Your name<input class="i" name="name" required style="min-height:52px;font-size:19px" value="${esc(v.name||'')}"></label>
 <label class="f" style="font-size:15px">Company (optional)<input class="i" name="company" style="min-height:52px;font-size:19px" value="${esc(v.company||'')}"></label>
 <label class="f" style="font-size:15px">Whom are you meeting?<select class="i" name="host" required style="min-height:52px;font-size:19px"><option value="">Choose…</option>${hostOpts().map(([a,b])=>`<option value="${esc(a)}" ${v.host===a?'selected':''}>${esc(b)}</option>`).join('')}</select></label></div>
 <div class="f" style="font-size:15px;margin-top:12px">Purpose</div><div class="chips" style="margin-top:6px">${PURP.map(([k,l])=>`<button type="button" class="chip ${v.purpose===k?'on':''}" data-p="${k}" style="min-height:48px;font-size:16px">${l}</button>`).join('')}</div>
 <div class="fg" style="margin-top:12px"><label class="f" style="font-size:15px">Persons<input class="i" name="persons" type="number" min="1" max="50" style="min-height:52px;font-size:19px" value="${esc(v.persons||1)}"></label><label class="f" style="font-size:15px">Vehicle no. (optional)<input class="i" name="vehicle" style="min-height:52px;font-size:19px;text-transform:uppercase" value="${esc(v.vehicle||'')}"></label>
 <label class="f" style="font-size:15px">ID shown at gate<select class="i" name="idType" style="min-height:52px;font-size:19px">${IDT.map(([a,b])=>`<option value="${a}" ${v.idType===a?'selected':''}>${b}</option>`).join('')}</select></label><label class="f" style="font-size:15px">Last 4 digits of ID<input class="i" name="idLast4" maxlength="4" inputmode="numeric" style="min-height:52px;font-size:19px" value="${esc(v.idLast4||'')}"></label></div>
 <label style="display:flex;gap:10px;align-items:flex-start;margin-top:14px;font-size:15px"><input type="checkbox" name="agree" required style="width:22px;height:22px"> I will follow the safety rules, wear my pass and return it when I leave.</label>
 <button class="btn" type="submit" style="width:100%;min-height:56px;font-size:19px;margin-top:16px;justify-content:center">Check in</button></form>
 <p style="text-align:center"><a href="#vms" class="mute" style="font-size:12px">Staff: exit kiosk</a></p>`;
 const f=document.querySelector('#kf');
 const sync=()=>['phone','name','company','host','persons','vehicle','idType','idLast4'].forEach(k=>v[k]=f.elements[k].value);
 f.elements.phone.onchange=()=>{sync();const ph=v.phone.replace(/\D/g,'');if(ph.length<10)return;const t=T();
  const appt=vis().find(x=>x.status==='expected'&&x.date===t&&String(x.phone||'').replace(/\D/g,'').endsWith(ph.slice(-10)));
  const prev=appt||vis().find(x=>String(x.phone||'').replace(/\D/g,'').endsWith(ph.slice(-10)));
  if(prev){K.found=true;K.appt=appt?appt.id:null;['name','company','vehicle','idType','idLast4'].forEach(k=>{if(prev[k])v[k]=prev[k]});if(appt){v.host=appt.host;v.purpose=appt.purpose||v.purpose}}else{K.found=false;K.appt=null}kiosk(el)};
 NM.on(f,'[data-p]',b=>{sync();v.purpose=b.dataset.p;kiosk(el)});
 f.onsubmit=async e=>{e.preventDefault();sync();if(!v.host){N.toast('Please choose whom you are meeting');return}
  const body={name:v.name,phone:v.phone,company:v.company,host:v.host,purpose:v.purpose,persons:+v.persons||1,vehicle:(v.vehicle||'').toUpperCase(),idType:v.idType,idLast4:(v.idLast4||'').replace(/\D/g,'').slice(-4),date:T(),in:hhmm(),status:'in',src:'kiosk'};
  let id;if(K.appt){const a=N.get(K.appt);body.no=a.no||N.nextNo('visitor','V-');body.time=a.time;id=await N.put('visitor',body,K.appt)}else{body.no=N.nextNo('visitor','V-');id=await N.put('visitor',body)}
  K={step:'done',id};kiosk(el)};
}

function appts(el){
 const t=T(),up=vis().filter(v=>v.status==='expected'&&v.date>=t).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 const cols=[{h:'Date',f:v=>dmy(v.date)},{h:'Time',f:v=>esc(v.time||'')},{h:'Visitor',f:v=>`<b>${esc(v.name)}</b> <span class="mute">${esc(v.company||'')}</span>`,x:v=>v.name},{h:'Phone',f:v=>esc(v.phone||'')},{h:'Meeting',f:v=>esc(hn(v.host)),x:v=>hn(v.host)},{h:'Purpose',f:v=>esc(pl(v.purpose))},{h:'',f:v=>`${v.date===t?`<button class="btn sm" data-in="${esc(v.id)}">Check in</button> `:''}<button class="btn s sm" data-inv="${esc(v.id)}">Invite text</button> <button class="btn s sm" data-cx="${esc(v.id)}">Cancel</button>`,x:()=>''}];
 N.setTop('Appointments',`<button class="btn sm" id="na">＋ New appointment</button>`);
 el.innerHTML=NM.phase(2)+NM.tabs('vms-appt',TABS)+NM.card('Upcoming',NM.table(cols,up,{empty:'No appointments booked.'}),NM.exp('vms-a','Appointments',cols,up),1);
 document.querySelector('#na').onclick=()=>NM.modalForm('New appointment',[['name','Visitor name','text',{req:1}],['phone','Mobile','tel'],['email','Email','email'],['company','Company','text'],['host','Meeting','select',[['','Choose…']].concat(hostOpts())],['purpose','Purpose','select',PURP],['date','Date','date'],['time','Time','time'],['persons','Persons','number']],{date:NM.addDays(t,1),time:'11:00',purpose:'meeting',persons:1},o=>{if(!o.host){N.toast('Choose the host');return false}return N.put('visitor',Object.assign(o,{status:'expected',no:N.nextNo('visitor','V-')}))});
 NM.on(el,'[data-in]',b=>checkIn(N.get(b.dataset.in)));
 NM.on(el,'[data-cx]',b=>{const v=N.get(b.dataset.cx);N.ask('Cancel the appointment with '+v.name+'?','Cancel appointment',()=>N.put('visitor',Object.assign({},v,{status:'cancelled'}),v.id))});
 NM.on(el,'[data-inv]',b=>{const v=N.get(b.dataset.inv),pr=N.profile();N.emailBox('Your visit to '+(pr.company||''),`Dear ${v.name},\n\nYour visit to ${pr.company||'our office'} is confirmed for ${dmy(v.date)} at ${v.time||''} to meet ${hn(v.host)}.${pr.addr?'\n\nAddress: '+pr.addr:''}\n\nAt the gate, enter your mobile number on the visitor screen and your details will fill in. Please carry a photo ID.\n\nRegards,\n${pr.company||''}`,v.email)});
}

function logV(el){
 const from=N.vl_f||NM.addDays(T(),-30),to=N.vl_t||T();
 const vs=vis().filter(v=>v.status!=='expected'&&v.date>=from&&v.date<=to);
 const cols=[{h:'Pass',f:v=>esc(v.no||'')},{h:'Date',f:v=>dmy(v.date)},{h:'Visitor',f:v=>`<b>${esc(v.name)}</b>`,x:v=>v.name},{h:'Company',f:v=>esc(v.company||'')},{h:'Phone',f:v=>esc(v.phone||'')},{h:'Meeting',f:v=>esc(hn(v.host)),x:v=>hn(v.host)},{h:'Purpose',f:v=>esc(pl(v.purpose))},{h:'Persons',n:1,f:v=>esc(v.persons||1)},{h:'Vehicle',f:v=>esc(v.vehicle||'')},{h:'ID',f:v=>v.idType?esc((IDT.find(x=>x[0]===v.idType)||['',''])[1]+' ••'+(v.idLast4||'')):''},{h:'In',f:v=>esc(v.in||'')},{h:'Out',f:v=>esc(v.out||'')},{h:'Status',f:v=>NM.pill(v.status,v.status==='in'?'a':v.status==='cancelled'?'r':'g'),x:v=>v.status}];
 N.setTop('Visitor register');
 el.innerHTML=NM.phase(2)+NM.tabs('vms-log',TABS)+`<div class="bar"><label class="f" style="flex-direction:row;align-items:center;gap:6px">From<input class="i" type="date" id="vf" value="${from}" style="width:auto"></label><label class="f" style="flex-direction:row;align-items:center;gap:6px">To<input class="i" type="date" id="vt" value="${to}" style="width:auto"></label><span class="sp"></span>${NM.exp('vms-l','Visitor register',cols,vs)}</div><div class="card" style="padding:0">${NM.table(cols,vs,{empty:'No visitors in this period.'})}</div><p class="mute">Only the last 4 digits of an ID are kept.</p>`;
 document.querySelector('#vf').onchange=e=>{N.vl_f=e.target.value;logV(el)};document.querySelector('#vt').onchange=e=>{N.vl_t=e.target.value;logV(el)};
}

NM.mod({id:'vms',label:'Front desk',prefix:'vms',menu:[{route:'vms',label:'Visitors and front desk',badge:'P2'},{route:'vms-appt',label:'Appointments',badge:'P2'},{route:'vms-kiosk',label:'Gate kiosk',badge:'P2'}],
 title:r=>r==='vms-kiosk'?'Gate kiosk':'Front desk',fullscreen:r=>r==='vms-kiosk',
 draw(el,r){if(r==='vms')return desk(el);if(r==='vms-kiosk')return kiosk(el);if(r==='vms-appt')return appts(el);if(r==='vms-log')return logV(el);N.go('vms')}});
})();
