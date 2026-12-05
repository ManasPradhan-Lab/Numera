/* Numera: Receivables and collections */
(function(){
'use strict';
const N=window.Numera,NM=window.NM;if(!N||!NM)return;
const {esc,money,num,r2,dmy}=N;
const DEF={days:30,interest:18,upi:'',discPct:0,discDays:0,
 t1:'Dear {customer},\n\nThis is a friendly reminder that {amount} is due on your account with {company}.\n\n{list}\n\nPlease arrange the payment at your convenience. If already paid, kindly share the reference.\n\nThank you,\n{company}',
 t2:'Dear {customer},\n\nOur records show {amount} overdue for up to {days} days.\n\n{list}\n\nPlease clear the dues this week, or let us know a date we can expect the payment.\n\nRegards,\n{company}',
 t3:'Dear {customer},\n\nDespite earlier reminders, {amount} remains unpaid (oldest {days} days overdue).\n\n{list}\n\nPlease pay within 7 days. Further supplies will be on hold until the account is regularised, and interest may apply as per our terms.\n\n{company}'};
const set=()=>Object.assign({},DEF,N.get('ar_settings')||{});
const T=()=>N.today();
const custs=()=>N.list('party').filter(p=>p.type!=='supplier').sort((a,b)=>a.name.localeCompare(b.name));
const cdays=p=>num(p.creditDays)||num(set().days)||30;

/* bill-wise open items: explicit allocations first, then FIFO */
function openItems(pid){
 const p=N.get(pid);if(!p)return [];
 const due=cdays(p);
 const inv=N.list('sale').filter(d=>d.party===pid).sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(d=>({id:d.id,no:d.no,date:d.date,due:NM.addDays(d.date,due),total:num(d.total),paid:0}));
 if(num(p.ob)>0)inv.unshift({id:'ob',no:'Opening',date:'',due:'',total:num(p.ob),paid:0});
 let pool=num(p.ob)<0?-num(p.ob):0;
 N.list('receipt').filter(d=>d.party===pid).sort((a,b)=>(a.date||'').localeCompare(b.date||'')).forEach(rc=>{
  let left=num(rc.amount)+num(rc.ded);
  (rc.alloc||[]).forEach(a=>{const it=inv.find(x=>x.id===a.sale);if(it){const take=Math.min(num(a.amt),it.total-it.paid,left);it.paid+=take;left-=take}});
  pool+=left;
 });
 inv.forEach(it=>{const take=Math.min(pool,it.total-it.paid);if(take>0){it.paid+=take;pool-=take}});
 const t=T();
 return inv.map(it=>Object.assign(it,{open:r2(it.total-it.paid),late:it.due?Math.max(0,NM.days(it.due,t)):0,party:pid})).filter(it=>it.open>0.009);
}
function allOpen(){let a=[];custs().forEach(p=>a=a.concat(openItems(p.id)));return a}
function bucket(it){if(!it.due)return 4;if(it.late===0)return 0;if(it.late<=30)return 1;if(it.late<=60)return 2;if(it.late<=90)return 3;return 4}
const BK=['Not due','1-30 days','31-60 days','61-90 days','90+ days'];
const notes=pid=>N.list('ar_note').filter(n=>!pid||n.party===pid).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.updatedAt||'').localeCompare(a.updatedAt||''));
function fill(t,p,items){const s=set(),pr=N.profile();const amt=items.reduce((x,i)=>x+i.open,0);const days=Math.max(0,...items.map(i=>i.late));
 const list=items.map(i=>`- ${i.no}${i.date?' dated '+dmy(i.date):''}: ${money(i.open)}${i.late?' ('+i.late+' days overdue)':''}`).join('\n');
 let txt=t.replace(/\{customer\}/g,p.name).replace(/\{amount\}/g,money(amt)).replace(/\{company\}/g,pr.company||'').replace(/\{days\}/g,days).replace(/\{list\}/g,list);
 if(s.upi)txt+='\n\nPay by UPI: '+s.upi;return txt}
function remind(pid,level){const p=N.get(pid),items=openItems(pid);if(!items.length){N.toast('Nothing due from '+p.name);return}
 const s=set();const lv=level||(Math.max(...items.map(i=>i.late))>60?3:Math.max(...items.map(i=>i.late))>15?2:1);
 N.emailBox(['','Payment reminder','Overdue payment','Final reminder'][lv]+' from '+(N.profile().company||''),fill(s['t'+lv],p,items),p.email);
 N.put('ar_note',{party:pid,date:T(),type:'reminder',text:'Reminder level '+lv+' prepared',amount:items.reduce((x,i)=>x+i.open,0)});
}
async function statementPdf(pid,confirm){
 const p=N.get(pid),pr=N.profile();
 const rows=[];let bal=num(p.ob);rows.push(['','Opening balance','','','',N.r2(bal)]);
 const ev=N.list('sale').filter(d=>d.party===pid).map(d=>({date:d.date,t:'Invoice',no:d.no,dr:num(d.total),cr:0})).concat(N.list('receipt').filter(d=>d.party===pid).map(d=>({date:d.date,t:'Receipt'+(num(d.ded)?' + deduction':''),no:d.no,dr:0,cr:num(d.amount)+num(d.ded)}))).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
 ev.forEach(e=>{bal+=e.dr-e.cr;rows.push([dmy(e.date),e.t,e.no,e.dr?N.pdfMoney(e.dr):'',e.cr?N.pdfMoney(e.cr):'',N.pdfMoney(r2(bal))])});
 rows[0][5]=N.pdfMoney(rows[0][5]);
 if(!window.jspdf){N.toast('PDF tool did not load');return}
 const doc=N.pdfDoc(confirm?'BALANCE CONFIRMATION':'STATEMENT OF ACCOUNT',p.name+(p.gstin?'  ·  GSTIN '+p.gstin:'')+'  ·  as on '+dmy(T()));
 if(confirm){doc.setFontSize(9.5);doc.text(doc.splitTextToSize(`Dear ${p.name}, as per our books your account shows a balance of ${N.pdfMoney(N.partyBal(pid))} payable to ${pr.company||'us'} as on ${dmy(T())}. Please confirm the balance, or send us your statement if it differs, within 15 days. If we do not hear from you, the balance will be treated as confirmed.`,515),40,120)}
 doc.autoTable({startY:confirm?170:118,head:[['Date','Type','No.','Debit','Credit','Balance']],body:rows,styles:{fontSize:8.5},headStyles:{fillColor:document.body.classList.contains('ink')?[17,17,17]:[15,118,110]},columnStyles:{3:{halign:'right'},4:{halign:'right'},5:{halign:'right'}}});
 if(confirm){const y=doc.lastAutoTable.finalY+40;doc.setFontSize(9);doc.text('Confirmed / Differs (attach statement)',40,y);doc.text('Signature and seal: ______________________',40,y+30)}
 await N.saveFile((confirm?'Balance confirmation ':'Statement ')+p.name+'.pdf',doc.output('arraybuffer'));
 if(confirm)N.put('ar_note',{party:pid,date:T(),type:'confirmation',text:'Balance confirmation letter prepared for '+money(N.partyBal(pid))});
}

/* ---------- screens ---------- */
function dash(el){
 const items=allOpen(),t=T(),mk=t.slice(0,7);
 const tot=items.reduce((s,i)=>s+i.open,0),over=items.filter(i=>i.late>0).reduce((s,i)=>s+i.open,0);
 const soon=items.filter(i=>i.due&&i.late===0&&NM.days(t,i.due)<=7).reduce((s,i)=>s+i.open,0);
 const coll=N.list('receipt').filter(d=>(d.date||'').slice(0,7)===mk).reduce((s,d)=>s+num(d.amount),0);
 const s90=N.list('sale').filter(d=>NM.days(d.date,t)<=90).reduce((s,d)=>s+num(d.total),0);
 const dso=s90?Math.round(tot/(s90/90)):0;
 const ptp=notes().filter(n=>n.ptpDate&&!n.ptpDone);
 const ptpDue=ptp.filter(n=>n.ptpDate<=t);
 const rows=custs().map(p=>{const it=openItems(p.id);const b=[0,0,0,0,0];it.forEach(i=>b[bucket(i)]+=i.open);return {p,b,tot:b.reduce((x,y)=>x+y,0)}}).filter(r=>r.tot>0).sort((a,b)=>b.tot-a.tot);
 const cols=[{h:'Customer',f:r=>`<b>${esc(r.p.name)}</b>${r.p.hold?' '+NM.pill('On hold','r'):''}`,x:r=>r.p.name}].concat(BK.map((l,i)=>({h:l,n:1,f:r=>r.b[i]?money(r.b[i]):'',x:r=>r2(r.b[i])})),[{h:'Total',n:1,f:r=>`<b>${money(r.tot)}</b>`,x:r=>r2(r.tot)}]);
 const sumB=[0,1,2,3,4].map(i=>rows.reduce((s,r)=>s+r.b[i],0));
 const W=600,bars=sumB.map((v,i)=>{const w=tot?v/tot*W:0;return {v,w,i}});let x=0;
 const colors=['#14B8A6','#FACC15','#F59E0B','#EA580C','#B91C1C'];
 const stack=`<svg viewBox="0 0 ${W} 28" width="100%" height="28" role="img" aria-label="Receivables by age">${bars.map(b=>{const r=`<rect x="${x}" y="0" width="${b.w}" height="28" fill="${colors[b.i]}"><title>${BK[b.i]}: ${money(b.v)}</title></rect>`;x+=b.w;return r}).join('')}</svg><div class="bar" style="margin-top:8px;gap:14px">${BK.map((l,i)=>`<span class="mute"><span style="color:${colors[i]}">■</span> ${l} ${money(sumB[i])}</span>`).join('')}</div>`;
 N.setTop('Receivables',`<a class="btn sm" href="#ar-collect">＋ Record collection</a>`);
 el.innerHTML=NM.tabs('ar',TABS)+NM.kpis([['Total to receive',money(tot),items.length+' open bills'],['Overdue',money(over),tot?Math.round(over/tot*100)+'% of dues':''],['Due in next 7 days',money(soon),''],['Collected this month',money(coll),''],['Days sales outstanding',dso+' days','based on last 90 days'],['Promises to pay',ptp.length,ptpDue.length?`<span style="color:var(--bad)">${ptpDue.length} due or missed</span>`:'none due']])+
 NM.card('Receivables by age',tot?stack:'<p class="mute">Nothing outstanding.</p>')+
 NM.card('Ageing by customer',NM.table(cols,rows,{go:r=>'ar-cust-'+r.p.id,empty:'No dues. Sales you make on credit show up here.',foot:rows.length?`<tr><td><b>Total</b></td>${sumB.map(v=>`<td class="n"><b>${money(v)}</b></td>`).join('')}<td class="n"><b>${money(tot)}</b></td></tr>`:''}),NM.exp('ar-age','Receivables ageing',cols,rows),1);
}
const TABS=[['ar','Overview'],['ar-open','Open bills'],['ar-follow','Follow-ups'],['ar-credit','Credit control'],['ar-collect','Record collection'],['ar-portal','Customer portal'],['ar-settings','Settings']];

function openList(el){
 const f=N.ar_f||'all',t=T();
 let items=allOpen();
 if(f==='over')items=items.filter(i=>i.late>0);if(f==='soon')items=items.filter(i=>i.due&&i.late===0&&NM.days(t,i.due)<=7);
 items.sort((a,b)=>b.late-a.late);
 const cols=[{h:'Customer',f:i=>esc(N.get(i.party).name),x:i=>N.get(i.party).name},{h:'Bill',f:i=>esc(i.no)},{h:'Date',f:i=>dmy(i.date)},{h:'Due',f:i=>dmy(i.due)},{h:'Status',f:i=>i.late?NM.pill(i.late+' days late',i.late>60?'r':'a'):NM.pill('Due in '+NM.days(t,i.due||t)+' days'),x:i=>i.late?i.late+' days late':'not due'},{h:'Bill amount',n:1,f:i=>money(i.total),x:i=>i.total},{h:'Open',n:1,f:i=>`<b>${money(i.open)}</b>`,x:i=>i.open},{h:'',f:i=>`<button class="btn s sm" data-rem="${esc(i.party)}">Remind</button>`,x:()=>''}];
 N.setTop('Open bills');
 el.innerHTML=NM.tabs('ar-open',TABS)+`<div class="bar"><div class="chips">${[['all','All'],['over','Overdue'],['soon','Due in 7 days']].map(([k,l])=>`<button class="chip ${f===k?'on':''}" data-f="${k}">${l}</button>`).join('')}</div><span class="sp"></span>${NM.exp('ar-open','Open bills',cols,items)}</div>`+
 `<div class="card" style="padding:0">${NM.table(cols,items,{go:i=>'ar-cust-'+i.party,empty:'No open bills.'})}</div>`;
 NM.on(el,'[data-f]',b=>{N.ar_f=b.dataset.f;openList(el)});
 NM.on(el,'[data-rem]',b=>remind(b.dataset.rem));
}

function cust(el,pid){
 const p=N.get(pid);if(!p){el.innerHTML='<div class="empty">Customer not found.</div>';return}
 const items=openItems(pid),s=set(),t=T();
 const bal=N.partyBal(pid),lim=num(p.creditLimit),over=items.filter(i=>i.late>0).reduce((x,i)=>x+i.open,0);
 const interest=items.reduce((x,i)=>x+i.open*num(s.interest)/100*i.late/365,0);
 const ns=notes(pid);
 N.setTop(p.name,`<a class="btn sm" href="#ar-collect-${esc(pid)}">＋ Record collection</a>`);
 const cols=[{h:'Bill',f:i=>i.id==='ob'?'Opening':`<a href="#sale/${esc(i.id)}">${esc(i.no)}</a>`,x:i=>i.no},{h:'Date',f:i=>dmy(i.date)},{h:'Due',f:i=>dmy(i.due)},{h:'Late',n:1,f:i=>i.late?i.late+' d':'',x:i=>i.late},{h:'Open',n:1,f:i=>money(i.open),x:i=>i.open}];
 el.innerHTML=`<div class="bar"><a class="btn s sm" href="#ar">← Receivables</a><span class="sp"></span><button class="btn s sm" data-lv="1">Gentle reminder</button><button class="btn s sm" data-lv="2">Firm reminder</button><button class="btn s sm" data-lv="3">Final notice</button><button class="btn s sm" id="stmt">Statement PDF</button><button class="btn s sm" id="conf">Balance confirmation</button></div>`+
 NM.kpis([['Balance',money(bal),''],['Overdue',money(over),items.filter(i=>i.late).length+' bills'],['Credit limit',lim?money(lim):'Not set',lim?Math.round(bal/lim*100)+'% used':''],['Credit days',cdays(p)+' days',p.hold?'<span style="color:var(--bad)">On credit hold</span>':'Active'],['Interest on overdue (info)',money(r2(interest)),num(s.interest)+'% a year, not billed']])+
 (lim?`<div class="card"><h2>Credit used</h2><div style="height:12px;border-radius:99px;background:var(--line);overflow:hidden"><i style="display:block;height:100%;width:${Math.min(100,bal/lim*100)}%;background:${bal>lim?'var(--bad)':bal>0.8*lim?'#F59E0B':'var(--p)'}"></i></div></div>`:'')+
 `<div class="grid two"><div class="card" style="padding:0"><h2 style="padding:14px 16px 0">Open bills<span class="r">${NM.exp('ar-c','Open bills of '+p.name,cols,items,p.email)}</span></h2>${NM.table(cols,items,{empty:'Nothing due.'})}</div>
 <div class="card"><h2>Follow-ups<span class="r"><button class="btn sm" id="addn">＋ Add note</button></span></h2>${ns.length?ns.slice(0,12).map(n=>`<div style="border-bottom:1px solid var(--line);padding:8px 0"><b>${dmy(n.date)}</b> · ${NM.pill(n.type||'note','g')} ${esc(n.text||'')}${n.ptpDate?`<div class="mute">Promised ${money(n.ptpAmount)} by ${dmy(n.ptpDate)} ${n.ptpDone?NM.pill('kept'):n.ptpDate<t?NM.pill('missed','r'):''} ${!n.ptpDone?`<button class="btn s sm" data-kept="${esc(n.id)}">Mark kept</button>`:''}</div>`:''}</div>`).join(''):'<p class="mute">No calls or notes yet.</p>'}</div></div>
 <div class="card"><h2>Credit terms</h2><div class="bar"><button class="btn s sm" id="terms">Change limit and days</button><button class="btn ${p.hold?'':'d'} sm" id="hold">${p.hold?'Release credit hold':'Put on credit hold'}</button><span class="mute">On hold, new sales invoices to this customer are blocked.</span></div></div>`;
 NM.on(el,'[data-lv]',b=>remind(pid,+b.dataset.lv));
 document.querySelector('#stmt').onclick=()=>statementPdf(pid);document.querySelector('#conf').onclick=()=>statementPdf(pid,true);
 document.querySelector('#addn').onclick=()=>NM.modalForm('Add follow-up',[['type','Type','select',[['call','Phone call'],['visit','Visit'],['whatsapp','WhatsApp'],['email','Email'],['note','Note']]],['date','Date','date'],['text','What was said','textarea'],['ptpDate','Promised to pay by (optional)','date'],['ptpAmount','Promised amount','number']],{date:t,type:'call'},o=>N.put('ar_note',Object.assign(o,{party:pid})));
 NM.on(el,'[data-kept]',b=>{const n=N.get(b.dataset.kept);N.put('ar_note',Object.assign({},n,{ptpDone:true}),n.id)});
 document.querySelector('#terms').onclick=()=>NM.modalForm('Credit terms for '+p.name,[['creditLimit','Credit limit (₹, 0 = no limit)','number'],['creditDays','Credit days','number']],{creditLimit:p.creditLimit||0,creditDays:cdays(p)},o=>N.put('party',Object.assign({},p,o),pid));
 document.querySelector('#hold').onclick=()=>N.put('party',Object.assign({},p,{hold:!p.hold}),pid).then(()=>N.toast(p.hold?'Hold released':'Put on hold'));
}

function follow(el){
 const t=T(),ns=notes().filter(n=>n.ptpDate&&!n.ptpDone).sort((a,b)=>a.ptpDate.localeCompare(b.ptpDate));
 const worklist=custs().map(p=>{const it=openItems(p.id);const over=it.filter(i=>i.late>0);const last=notes(p.id)[0];return {p,over:over.reduce((s,i)=>s+i.open,0),late:Math.max(0,...over.map(i=>i.late)),last}}).filter(r=>r.over>0).sort((a,b)=>b.late-a.late);
 N.setTop('Follow-ups');
 const c1=[{h:'Customer',f:n=>esc(N.get(n.party)?N.get(n.party).name:''),x:n=>N.get(n.party)?N.get(n.party).name:''},{h:'Promised by',f:n=>dmy(n.ptpDate)+(n.ptpDate<t?' '+NM.pill('missed','r'):n.ptpDate===t?' '+NM.pill('today','a'):'')},{h:'Amount',n:1,f:n=>money(n.ptpAmount),x:n=>num(n.ptpAmount)},{h:'Note',f:n=>esc(n.text||'')}];
 const c2=[{h:'Customer',f:r=>`<b>${esc(r.p.name)}</b>`,x:r=>r.p.name},{h:'Overdue',n:1,f:r=>money(r.over),x:r=>r.over},{h:'Oldest',n:1,f:r=>r.late+' days',x:r=>r.late},{h:'Last contact',f:r=>r.last?dmy(r.last.date)+' · '+esc(r.last.type):NM.pill('never','a'),x:r=>r.last?dmy(r.last.date):''},{h:'',f:r=>`<button class="btn s sm" data-rem="${esc(r.p.id)}">Remind</button> ${r.p.phone?`<a class="btn s sm" href="tel:${esc(r.p.phone)}">Call</a>`:''}`,x:()=>''}];
 el.innerHTML=NM.tabs('ar-follow',TABS)+NM.card('Promises to pay',NM.table(c1,ns,{go:n=>'ar-cust-'+n.party,empty:'No open promises. Add one from a customer page after a call.'}),NM.exp('ar-ptp','Promises to pay',c1,ns),1)+
 NM.card('Today\'s call list (overdue customers)',NM.table(c2,worklist,{go:r=>'ar-cust-'+r.p.id,empty:'No overdue customers.'}),NM.exp('ar-work','Collection call list',c2,worklist),1);
 NM.on(el,'[data-rem]',b=>remind(b.dataset.rem));
}

function credit(el){
 const rows=custs().map(p=>{const bal=N.partyBal(p.id),lim=num(p.creditLimit);return {p,bal,lim,use:lim?bal/lim:0,over:openItems(p.id).filter(i=>i.late).reduce((s,i)=>s+i.open,0)}}).sort((a,b)=>b.use-a.use||b.bal-a.bal);
 const cols=[{h:'Customer',f:r=>`<b>${esc(r.p.name)}</b>`,x:r=>r.p.name},{h:'Credit days',n:1,f:r=>cdays(r.p),x:r=>cdays(r.p)},{h:'Limit',n:1,f:r=>r.lim?money(r.lim):'-',x:r=>r.lim},{h:'Balance',n:1,f:r=>money(r.bal),x:r=>r.bal},{h:'Used',n:1,f:r=>r.lim?NM.pill(Math.round(r.use*100)+'%',r.use>1?'r':r.use>0.8?'a':''):'-',x:r=>r.lim?Math.round(r.use*100)+'%':''},{h:'Overdue',n:1,f:r=>r.over?money(r.over):'',x:r=>r.over},{h:'Status',f:r=>r.p.hold?NM.pill('On hold','r'):NM.pill('Active'),x:r=>r.p.hold?'On hold':'Active'},{h:'',f:r=>`<button class="btn s sm" data-ed="${esc(r.p.id)}">Edit</button>`,x:()=>''}];
 N.setTop('Credit control');
 el.innerHTML=NM.tabs('ar-credit',TABS)+`<div class="note">Set a limit and credit days per customer. A sales invoice that crosses the limit shows a warning, and customers on hold can't be billed until released.</div>`+NM.card('Customers',NM.table(cols,rows,{go:r=>'ar-cust-'+r.p.id}),NM.exp('ar-cr','Credit control',cols,rows),1);
 NM.on(el,'[data-ed]',b=>{const p=N.get(b.dataset.ed);NM.modalForm('Credit terms for '+p.name,[['creditLimit','Credit limit (₹, 0 = no limit)','number'],['creditDays','Credit days','number'],['hold','On credit hold','check']],{creditLimit:p.creditLimit||0,creditDays:cdays(p),hold:p.hold},o=>N.put('party',Object.assign({},p,o),p.id))});
}

let CF=null;
function collect(el,pid){
 const t=T();
 if(!CF||CF.key!==(pid||'')){CF={key:pid||'',party:pid||'',amount:'',ded:'',dedReason:'tds',mode:'bank',ref:'',date:t,alloc:{}}}
 const items=CF.party?openItems(CF.party):[];
 const auto=()=>{let left=num(CF.amount)+num(CF.ded);CF.alloc={};items.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')).forEach(i=>{const take=Math.min(left,i.open);if(take>0&&i.id!=='ob'){CF.alloc[i.id]=r2(take);left-=take}})};
 if(CF.party&&!CF.touched)auto();
 const allocSum=Object.values(CF.alloc).reduce((s,v)=>s+num(v),0);
 const s=set();
 N.setTop('Record collection');
 el.innerHTML=NM.tabs('ar-collect',TABS)+`<form class="card" id="cf"><h2>Money received</h2><div class="fg">
 <label class="f">Customer<select class="i" name="party" required><option value="">Choose…</option>${custs().map(p=>`<option value="${esc(p.id)}" ${CF.party===p.id?'selected':''}>${esc(p.name)} (${money(N.partyBal(p.id))})</option>`).join('')}</select></label>
 <label class="f">Amount received<input class="i" name="amount" type="number" step="0.01" min="0" value="${esc(CF.amount)}"></label>
 <label class="f">Mode<select class="i" name="mode">${[['bank','Bank transfer'],['upi','UPI'],['cash','Cash'],['cheque','Cheque']].map(([k,l])=>`<option value="${k}" ${CF.mode===k?'selected':''}>${l}</option>`).join('')}</select></label>
 <label class="f">Reference (UTR, cheque no.)<input class="i" name="ref" value="${esc(CF.ref)}"></label>
 <label class="f">Date<input class="i" name="date" type="date" value="${esc(CF.date)}"></label>
 <label class="f">Deduction by customer<input class="i" name="ded" type="number" step="0.01" min="0" value="${esc(CF.ded)}" placeholder="TDS, discount, claim"></label>
 <label class="f">Deduction reason<select class="i" name="dedReason">${[['tds','TDS deducted'],['disc','Cash or early-payment discount'],['claim','Damage or shortage claim'],['rate','Rate difference'],['other','Other']].map(([k,l])=>`<option value="${k}" ${CF.dedReason===k?'selected':''}>${l}</option>`).join('')}</select></label></div>
 ${CF.party?`<h2 style="margin-top:18px">Apply against bills<span class="r"><button type="button" class="btn s sm" id="fifo">Oldest first</button></span></h2>${items.length?`<div class="tw"><table><tr><th>Bill</th><th>Date</th><th class="n">Late</th><th class="n">Open</th><th class="n">Apply</th></tr>${items.filter(i=>i.id!=='ob').map(i=>{const disc=num(s.discPct)&&i.date&&NM.days(i.date,CF.date)<=num(s.discDays)?r2(i.open*num(s.discPct)/100):0;return `<tr><td>${esc(i.no)}</td><td>${dmy(i.date)}</td><td class="n">${i.late?i.late+' d':''}</td><td class="n">${money(i.open)}${disc?`<div class="mute">early-pay discount ${money(disc)}</div>`:''}</td><td class="n"><input class="i" style="width:130px;text-align:right" type="number" step="0.01" min="0" data-al="${esc(i.id)}" value="${esc(CF.alloc[i.id]||'')}"></td></tr>`}).join('')}</table></div><p class="mute">Applied ${money(allocSum)} of ${money(num(CF.amount)+num(CF.ded))}. Anything not applied stays on account and is used against the oldest bills.</p>`:'<p class="mute">No open bills; this will be kept as an advance.</p>'}`:''}
 <div class="bar" style="margin-top:14px"><button class="btn" type="submit">Save collection</button></div></form>`;
 const f=document.querySelector('#cf');
 const sync=()=>['party','amount','mode','ref','date','ded','dedReason'].forEach(k=>CF[k]=f.elements[k].value);
 f.elements.party.onchange=()=>{sync();CF.touched=false;CF.alloc={};collect(el,CF.key)};
 ['amount','ded'].forEach(k=>f.elements[k].onchange=()=>{sync();if(!CF.touched)auto();collect(el,CF.key)});
 f.querySelectorAll('[data-al]').forEach(i=>i.onchange=()=>{CF.touched=true;CF.alloc[i.dataset.al]=num(i.value)});
 const fb=document.querySelector('#fifo');if(fb)fb.onclick=()=>{sync();CF.touched=false;auto();collect(el,CF.key)};
 f.onsubmit=async e=>{e.preventDefault();sync();
  if(!CF.party||!(num(CF.amount)>0||num(CF.ded)>0)){N.toast('Choose a customer and an amount');return}
  const alloc=Object.keys(CF.alloc).filter(k=>num(CF.alloc[k])>0).map(k=>({sale:k,amt:r2(num(CF.alloc[k]))}));
  if(alloc.reduce((s,a)=>s+a.amt,0)>num(CF.amount)+num(CF.ded)+0.01){N.toast('Applied amount is more than received');return}
  try{await N.put('receipt',{no:N.nextNo('receipt','RC-'),date:CF.date,party:CF.party,amount:r2(num(CF.amount)),mode:CF.mode,ref:CF.ref,ded:r2(num(CF.ded)),dedReason:num(CF.ded)?CF.dedReason:'',alloc});
   const pid=CF.party;CF=null;N.toast('Collection saved');N.go('ar-cust-'+pid)}catch(e){}};
}

function portal(el){
 const cs=custs();const pid=N.ar_pp||(cs[0]&&cs[0].id);const p=pid&&N.get(pid);const s=set(),pr=N.profile();
 N.setTop('Customer portal');
 if(!p){el.innerHTML=NM.tabs('ar-portal',TABS)+'<div class="empty">Add a customer first.</div>';return}
 const items=openItems(pid),bal=N.partyBal(pid),conf=N.list('ar_confirm').filter(c=>c.party===pid).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
 const upi=s.upi?`upi://pay?pa=${encodeURIComponent(s.upi)}&pn=${encodeURIComponent(pr.company||'')}&am=${Math.max(0,bal).toFixed(2)}&cu=INR`:'';
 el.innerHTML=NM.tabs('ar-portal',TABS)+NM.phase(2,'Preview of the self-service page your customers and dealers would open from a link. In this prototype you can see it as them, but it is not shared with anyone.')+
 `<div class="bar"><label class="f" style="flex-direction:row;align-items:center;gap:8px">View as<select class="i" id="pp" style="width:auto">${cs.map(c=>`<option value="${esc(c.id)}" ${c.id===pid?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label></div>
 <div class="card" style="max-width:720px;border:2px solid var(--p)"><div style="display:flex;gap:10px;align-items:center">${N.logo(pr.logo||'cell',pr.theme==='ink',36)}<div><b>${esc(pr.company||'')}</b><div class="mute">Account of ${esc(p.name)}</div></div></div><br>
 ${NM.kpis([['Your balance',money(bal),''],['Overdue',money(items.filter(i=>i.late).reduce((x,i)=>x+i.open,0)),''],['Credit available',num(p.creditLimit)?money(Math.max(0,num(p.creditLimit)-bal)):'-','']])}
 ${NM.table([{h:'Bill',f:i=>esc(i.no)},{h:'Date',f:i=>dmy(i.date)},{h:'Due',f:i=>dmy(i.due)},{h:'Amount due',n:1,f:i=>money(i.open)}],items,{empty:'No bills due. Thank you!'})}
 <div class="bar" style="margin-top:14px">${upi?`<a class="btn" href="${esc(upi)}">Pay ${money(Math.max(0,bal))} by UPI</a><span class="mute">UPI ID ${esc(s.upi)}</span>`:'<span class="mute">Add your UPI ID in Receivables settings to show a pay button.</span>'}</div>
 <div class="bar"><button class="btn s" id="okb">I confirm this balance</button><button class="btn s" id="nob">My balance is different</button><button class="btn s" id="st">Download statement</button></div>
 ${conf?`<p class="mute">Last response: ${conf.ok?'confirmed':'disputed'} ${money(conf.balance)} on ${dmy(conf.date)}${conf.note?' · '+esc(conf.note):''}</p>`:''}</div>`;
 document.querySelector('#pp').onchange=e=>{N.ar_pp=e.target.value;portal(el)};
 document.querySelector('#okb').onclick=()=>N.put('ar_confirm',{party:pid,date:T(),ok:true,balance:bal}).then(()=>N.toast('Balance confirmation recorded'));
 document.querySelector('#nob').onclick=()=>NM.modalForm('Tell us what differs',[['note','Your balance and reason','textarea']],{},o=>N.put('ar_confirm',{party:pid,date:T(),ok:false,balance:bal,note:o.note}));
 document.querySelector('#st').onclick=()=>statementPdf(pid);
}

function settings(el){
 const s=set();
 N.setTop('Receivables settings');
 const fields=[['days','Default credit days','number'],['interest','Interest on overdue, % a year (shown, not billed)','number'],['upi','Your UPI ID for pay links','text',{ph:'business@bank'}],['discPct','Early-payment discount %','number'],['discDays','…if paid within days','number'],['t1','Gentle reminder text','textarea'],['t2','Firm reminder text','textarea'],['t3','Final notice text','textarea']];
 el.innerHTML=NM.tabs('ar-settings',TABS)+`<div class="card">${NM.form('ars',fields,s,'Save settings')}<p class="mute">In the texts you can use {customer}, {amount}, {list}, {days} and {company}.</p></div>`;
 const f=document.querySelector('#ars');f.querySelector('[data-close]').remove();
 f.onsubmit=async e=>{e.preventDefault();await N.put('ar_settings',NM.read(f,fields),'ar_settings');N.toast('Saved')};
}

NM.mod({id:'ar',label:'Receivables',prefix:'ar',
 menu:[{route:'ar',label:'Collections overview'},{route:'ar-open',label:'Open bills'},{route:'ar-follow',label:'Follow-ups'},{route:'ar-credit',label:'Credit control'},{route:'ar-portal',label:'Customer portal',badge:'P2'}],
 title:r=>'Receivables',
 draw(el,r){
  if(r==='ar')return dash(el);if(r==='ar-open')return openList(el);if(r==='ar-follow')return follow(el);if(r==='ar-credit')return credit(el);
  if(r==='ar-portal')return portal(el);if(r==='ar-settings')return settings(el);
  if(r.startsWith('ar-collect'))return collect(el,r.slice(11));
  if(r.startsWith('ar-cust-'))return cust(el,r.slice(8));
  N.go('ar');
 }});
window.NumeraAR={openItems,allOpen};
})();
