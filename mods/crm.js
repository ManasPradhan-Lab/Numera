/* Numera: lightweight CRM */
(function(){
'use strict';
const N=window.Numera,NM=window.NM;if(!N||!NM)return;
const {esc,money,num,dmy}=N;
const T=()=>N.today();
const STG=[['new','New'],['contacted','Contacted'],['quoted','Quoted'],['won','Won'],['lost','Lost']];
const stl=s=>(STG.find(x=>x[0]===s)||STG[0])[1];
const SRC=[['walkin','Walk-in'],['phone','Phone call'],['whatsapp','WhatsApp'],['website','Website'],['referral','Referral'],['indiamart','Marketplace'],['expo','Trade fair'],['other','Other']];
const leads=()=>N.list('lead').sort((a,b)=>(a.next||'9999').localeCompare(b.next||'9999'));
const emps=()=>N.list('employee').filter(e=>e.active!==false).sort((a,b)=>a.name.localeCompare(b.name));
const en=id=>{const e=N.get(id);return e?e.name:''};
const TABS=[['crm','Pipeline'],['crm-list','All leads'],['crm-today','Follow-ups']];
const FIELDS=()=>[['name','Contact name','text',{req:1}],['company','Company','text'],['phone','Phone','tel'],['email','Email','email'],['source','Source','select',SRC],['value','Expected value (₹)','number'],['stage','Stage','select',STG],['owner','Owner','select',[['','Unassigned']].concat(emps().map(e=>[e.id,e.name]))],['next','Next follow-up','date'],['need','What they need','textarea']];
function edit(id){const l=id?N.get(id):{stage:'new',source:'phone',next:NM.addDays(T(),1)};
 NM.modalForm(id?'Edit lead':'New lead',FIELDS(),l,async o=>{const body=Object.assign({},l,o);delete body.id;if(!id)body.log=[{at:new Date().toISOString(),note:'Lead created'}];const nid=await N.put('lead',body,id);if(!id)N.go('crm-l-'+nid)})}

function pipeline(el){
 const ls=leads(),t=T(),mk=t.slice(0,7);
 const open=ls.filter(l=>l.stage!=='won'&&l.stage!=='lost');
 const won=ls.filter(l=>l.stage==='won'),lost=ls.filter(l=>l.stage==='lost');
 const due=open.filter(l=>l.next&&l.next<=t);
 N.setTop('CRM',`<button class="btn sm" id="nl">＋ New lead</button>`);
 el.innerHTML=NM.tabs('crm',TABS)+NM.kpis([['Open leads',open.length,''],['Pipeline value',money(open.reduce((s,l)=>s+num(l.value),0)),''],['Won this month',money(won.filter(l=>(l.wonAt||'').slice(0,7)===mk).reduce((s,l)=>s+num(l.value),0)),''],['Win rate',won.length+lost.length?Math.round(won.length/(won.length+lost.length)*100)+'%':'-','of closed leads'],['Follow-ups due',due.length,due.length?'<a href="#crm-today">see list</a>':'']])+
 `<div style="display:grid;grid-template-columns:repeat(5,minmax(200px,1fr));gap:12px;overflow-x:auto;padding-bottom:6px">${STG.map(([s,l])=>{const c=ls.filter(x=>(x.stage||'new')===s);return `<div style="background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px;min-height:200px"><div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:8px">${l}<span class="mute">${c.length} · ${money(c.reduce((a,x)=>a+num(x.value),0)).replace('.00','')}</span></div>${c.map(x=>`<div class="cl" data-go="crm-l-${esc(x.id)}" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:8px;background:var(--bg);cursor:pointer"><b>${esc(x.name)}</b>${x.company?`<div class="mute">${esc(x.company)}</div>`:''}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px"><span>${num(x.value)?money(x.value).replace('.00',''):''}</span>${x.next&&s!=='won'&&s!=='lost'?`<span class="pill ${x.next<t?'r':x.next===t?'a':'g'}">${dmy(x.next).slice(0,5)}</span>`:''}</div>${s!=='won'&&s!=='lost'?`<div style="display:flex;gap:4px;margin-top:6px"><button class="btn s sm" data-mv="${esc(x.id)}:-1" aria-label="Move back">‹</button><button class="btn s sm" data-mv="${esc(x.id)}:1" aria-label="Move forward">›</button></div>`:''}</div>`).join('')||'<p class="mute">Empty</p>'}</div>`}).join('')}</div>`;
 document.querySelector('#nl').onclick=()=>edit();
 NM.on(el,'[data-mv]',b=>{const [id,d]=b.dataset.mv.split(':');const l=N.get(id);const i=Math.max(0,Math.min(3,STG.findIndex(x=>x[0]===l.stage)+ +d));move(l,STG[i][0])});
}
function move(l,s){const o=Object.assign({},l);delete o.id;o.stage=s;o.log=(l.log||[]).concat([{at:new Date().toISOString(),note:'Moved to '+stl(s)}]);if(s==='won')o.wonAt=T();return N.put('lead',o,l.id)}

function listV(el){
 const f=N.crm_f||'open',ls=leads().filter(l=>f==='all'||(f==='open'?l.stage!=='won'&&l.stage!=='lost':l.stage===f));
 const cols=[{h:'Name',f:l=>`<b>${esc(l.name)}</b><div class="mute">${esc(l.company||'')}</div>`,x:l=>l.name},{h:'Company',f:l=>esc(l.company||''),x:l=>l.company||''},{h:'Phone',f:l=>esc(l.phone||'')},{h:'Source',f:l=>esc((SRC.find(s=>s[0]===l.source)||['',''])[1])},{h:'Stage',f:l=>NM.pill(stl(l.stage),l.stage==='lost'?'r':l.stage==='won'?'':'g'),x:l=>stl(l.stage)},{h:'Owner',f:l=>esc(en(l.owner))},{h:'Next',f:l=>dmy(l.next)},{h:'Value',n:1,f:l=>money(l.value),x:l=>num(l.value)}];
 N.setTop('CRM',`<button class="btn sm" id="nl">＋ New lead</button>`);
 el.innerHTML=NM.tabs('crm-list',TABS)+`<div class="bar"><div class="chips">${[['open','Open'],['won','Won'],['lost','Lost'],['all','All']].map(([k,l])=>`<button class="chip ${f===k?'on':''}" data-f="${k}">${l}</button>`).join('')}</div><span class="sp"></span>${NM.exp('crm','Leads',cols.filter((c,i)=>i!==0||1),ls)}</div><div class="card" style="padding:0">${NM.table(cols.filter((_,i)=>i!==1),ls,{go:l=>'crm-l-'+l.id,empty:'No leads.'})}</div>`;
 document.querySelector('#nl').onclick=()=>edit();
 NM.on(el,'[data-f]',b=>{N.crm_f=b.dataset.f;listV(el)});
}

function today(el){
 const t=T(),ls=leads().filter(l=>l.stage!=='won'&&l.stage!=='lost'&&l.next&&l.next<=NM.addDays(t,2));
 const cols=[{h:'When',f:l=>l.next<t?NM.pill(dmy(l.next)+' missed','r'):l.next===t?NM.pill('Today','a'):dmy(l.next),x:l=>dmy(l.next)},{h:'Name',f:l=>`<b>${esc(l.name)}</b> <span class="mute">${esc(l.company||'')}</span>`,x:l=>l.name},{h:'Stage',f:l=>stl(l.stage)},{h:'Owner',f:l=>esc(en(l.owner))},{h:'',f:l=>`${l.phone?`<a class="btn s sm" href="tel:${esc(l.phone)}">Call</a> <a class="btn s sm" target="_blank" rel="noopener" href="https://wa.me/${esc(String(l.phone).replace(/\D/g,'').replace(/^(\d{10})$/,'91$1'))}">WhatsApp</a>`:''}`,x:()=>''}];
 N.setTop('Follow-ups');
 el.innerHTML=NM.tabs('crm-today',TABS)+NM.card('Due today, missed, or in the next two days',NM.table(cols,ls,{go:l=>'crm-l-'+l.id,empty:'No follow-ups due.'}),NM.exp('crm-t','Lead follow-ups',cols,ls),1);
}

function lead(el,id){
 const l=N.get(id);if(!l){el.innerHTML='<div class="empty">Lead not found.</div>';return}
 const pr=N.profile();
 N.setTop(l.name,`<button class="btn s sm" id="ed">Edit</button>`);
 el.innerHTML=`<div class="bar"><a class="btn s sm" href="#crm">← Pipeline</a><span class="sp"></span>${l.party?`<a class="btn sm" href="#sale/new">New invoice</a><a class="btn s sm" href="#party/${esc(l.party)}">Customer page</a>`:`<button class="btn sm" id="conv">Convert to customer</button>`}<button class="btn s sm" id="msg">Email or WhatsApp</button><button class="btn d sm" id="del">Delete</button></div>`+
 `<div class="chips" style="margin-bottom:14px">${STG.map(([s,lb])=>`<button class="chip ${l.stage===s?'on':''}" data-stg="${s}">${lb}</button>`).join('')}</div>`+
 NM.kpis([['Company',esc(l.company||'-'),''],['Expected value',money(l.value),''],['Next follow-up',l.next?dmy(l.next):'-',''],['Owner',esc(en(l.owner)||'Unassigned'),'']])+
 `<div class="grid two"><div class="card"><h2>Details</h2><table>${[['Phone',l.phone],['Email',l.email],['Source',(SRC.find(s=>s[0]===l.source)||['',''])[1]],['Need',l.need]].map(([a,b])=>`<tr><td class="mute">${a}</td><td>${esc(b||'-')}</td></tr>`).join('')}</table></div>
 <div class="card"><h2>Activity</h2><form id="lg" class="bar"><input class="i" name="note" placeholder="What happened? e.g. Sent price list" style="flex:1;min-width:180px"><input class="i" type="date" name="next" value="${esc(l.next||'')}" style="width:auto" title="Next follow-up"><button class="btn sm" type="submit">Add</button></form>${(l.log||[]).slice().reverse().map(x=>`<div style="border-bottom:1px solid var(--line);padding:6px 0"><span class="mute">${dmy((x.at||'').slice(0,10))} ${NM.hm(x.at)}</span> · ${esc(x.note)}</div>`).join('')}</div></div>`;
 document.querySelector('#ed').onclick=()=>edit(id);
 NM.on(el,'[data-stg]',b=>move(l,b.dataset.stg));
 document.querySelector('#lg').onsubmit=e=>{e.preventDefault();const f=e.target;const note=f.elements.note.value.trim();const o=Object.assign({},l);delete o.id;if(note)o.log=(l.log||[]).concat([{at:new Date().toISOString(),note}]);o.next=f.elements.next.value;if(l.stage==='new'&&note)o.stage='contacted';f.elements.note.blur();N.put('lead',o,id)};
 document.querySelector('#msg').onclick=()=>N.emailBox('Following up from '+(pr.company||''),`Dear ${l.name},\n\nThank you for your interest${l.need?' in '+l.need:''}. ${l.stage==='quoted'?'Following up on our quotation. Please let us know if you have any questions.':'We would be happy to share prices and details.'}\n\nRegards,\n${pr.company||''}${pr.phone?'\n'+pr.phone:''}`,l.email);
 document.querySelector('#del').onclick=()=>N.ask('Delete lead '+l.name+'?','Delete',async()=>{await N.del(id);N.go('crm')});
 const c=document.querySelector('#conv');if(c)c.onclick=async()=>{const pid=await N.put('party',{type:'customer',name:l.company||l.name,phone:l.phone||'',email:l.email||'',gstin:'',state:pr.state||'27',ob:0,contact:l.name});const o=Object.assign({},l);delete o.id;o.party=pid;o.stage='won';o.wonAt=T();o.log=(l.log||[]).concat([{at:new Date().toISOString(),note:'Converted to customer'}]);await N.put('lead',o,id);N.toast('Customer created. Add GSTIN and state on the customer page.')};
}

NM.mod({id:'crm',label:'CRM',prefix:'crm',menu:[{route:'crm',label:'Leads pipeline',badge:'P2'},{route:'crm-today',label:'Follow-ups',badge:'P2'}],title:()=>'CRM',
 draw(el,r){if(r==='crm')return pipeline(el);if(r==='crm-list')return listV(el);if(r==='crm-today')return today(el);if(r.startsWith('crm-l-'))return lead(el,r.slice(6));N.go('crm')}});
})();
