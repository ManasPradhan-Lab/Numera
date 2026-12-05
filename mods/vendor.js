/* Numera: Vendor management and vendor portal (Phase 3) */
(function(){
'use strict';
const N=window.Numera,NM=window.NM;if(!N||!NM)return;
const {esc,money,num,r2,dmy}=N;
const T=()=>N.today();
const sups=()=>N.list('party').filter(p=>p.type==='supplier').sort((a,b)=>a.name.localeCompare(b.name));
const kyc=pid=>N.get('vkyc_'+pid)||{party:pid,status:'invited',docs:{},rating:{}};
const saveK=(pid,o)=>N.put('vendor_kyc',Object.assign({},kyc(pid),o,{party:pid}),'vkyc_'+pid);
const DOCS=[['gst','GST certificate'],['pan','PAN card'],['cheque','Cancelled cheque'],['msme','Udyam (MSME) certificate'],['agreement','Supply agreement']];
const ST={invited:['Invited','g'],kyc:['KYC pending','a'],approved:['Approved',''],blocked:['Blocked','r']};
const RT=[['quality','Quality'],['delivery','On-time delivery'],['price','Price'],['service','Service']];
const score=k=>{const v=RT.map(([x])=>num((k.rating||{})[x])).filter(Boolean);return v.length?r2(v.reduce((a,b)=>a+b,0)/v.length):0};
const stars=n=>n?'★'.repeat(Math.round(n))+'☆'.repeat(5-Math.round(n)):'Not rated';
const msmeDays=k=>(k.msme==='micro'||k.msme==='small')?(k.agreed45?45:15):0;
/* supplier open bills, FIFO */
function payItems(pid){
 const p=N.get(pid),k=kyc(pid);if(!p)return [];
 const bills=N.list('purchase').filter(d=>d.party===pid).sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(d=>({id:d.id,no:d.billNo||d.no,date:d.date,total:num(d.total),paid:0}));
 let pool=N.list('payment').filter(d=>d.party===pid).reduce((s,d)=>s+num(d.amount),0)+(num(p.ob)<0?-num(p.ob):0);
 if(num(p.ob)>0)bills.unshift({id:'ob',no:'Opening',date:'',total:num(p.ob),paid:0});
 bills.forEach(b=>{const t=Math.min(pool,b.total);b.paid=t;pool-=t});
 const md=msmeDays(k),cd=num(p.creditDays)||30,t=T();
 return bills.map(b=>{const lim=md?Math.min(md,cd):cd;const due=b.date?NM.addDays(b.date,lim):'';return Object.assign(b,{open:r2(b.total-b.paid),due,left:due?NM.days(t,due):0,msme:!!md,party:pid})}).filter(b=>b.open>0.009);
}
const TABS=[['vm','Overview'],['vm-list','Vendors'],['vm-po','Purchase orders'],['vm-pay','Payables and MSME'],['vm-portal','Vendor portal']];
const pos=()=>N.list('po').sort((a,b)=>(b.date||'').localeCompare(a.date||'')||String(b.no).localeCompare(String(a.no)));
const vbills=()=>N.list('vbill').sort((a,b)=>(b.date||'').localeCompare(a.date||''));

function overview(el){
 const ss=sups(),ks=ss.map(s=>kyc(s.id));
 const all=[];ss.forEach(s=>payItems(s.id).forEach(b=>all.push(b)));
 const risk=all.filter(b=>b.msme&&b.left<=7);
 const openPo=pos().filter(p=>p.status!=='closed'&&p.status!=='cancelled');
 const sub=vbills().filter(b=>b.status==='submitted');
 N.setTop('Vendors',`<a class="btn sm" href="#vm-list">＋ Onboard vendor</a>`);
 el.innerHTML=NM.phase(3,'Vendor management and the vendor self-service portal are planned for Phase 3. Everything here works on your saved data.')+NM.tabs('vm',TABS)+
 NM.kpis([['Vendors',ss.length,ks.filter(k=>k.status==='approved').length+' approved'],['KYC pending',ks.filter(k=>k.status==='kyc'||k.status==='invited').length,''],['To pay',money(all.reduce((s,b)=>s+b.open,0)),all.length+' bills'],['MSME dues at risk',money(risk.reduce((s,b)=>s+b.open,0)),risk.length?`<span style="color:var(--bad)">${risk.length} bills due within 7 days or late</span>`:'none'],['Open purchase orders',openPo.length,''],['Bills sent by vendors',sub.length,'waiting for you']])+
 NM.card('MSME payments due (45-day rule)',NM.table([{h:'Vendor',f:b=>esc(N.get(b.party).name)},{h:'Bill',f:b=>esc(b.no)},{h:'Bill date',f:b=>dmy(b.date)},{h:'Pay by',f:b=>dmy(b.due)},{h:'Status',f:b=>b.left<0?NM.pill(-b.left+' days late','r'):NM.pill(b.left+' days left','a')},{h:'Open',n:1,f:b=>money(b.open)}],risk.sort((a,b)=>a.left-b.left),{go:b=>'vm-v-'+b.party,empty:'No MSME bills due in the next 7 days.'})+'<p class="mute" style="padding:0 16px 12px">Payments to micro and small suppliers beyond 45 days (15 without a written agreement) are not allowed as an expense until paid, under section 43B(h), and attract interest under the MSMED Act.</p>','',1);
}

function vlist(el){
 const ss=sups();
 const cols=[{h:'Vendor',f:s=>`<b>${esc(s.name)}</b><div class="mute">${esc(kyc(s.id).category||'')}</div>`,x:s=>s.name},{h:'Status',f:s=>{const k=ST[kyc(s.id).status]||ST.invited;return NM.pill(k[0],k[1])},x:s=>(ST[kyc(s.id).status]||ST.invited)[0]},{h:'GSTIN',f:s=>esc(s.gstin||'')},{h:'MSME',f:s=>esc(kyc(s.id).msme||'-')},{h:'Documents',f:s=>{const d=kyc(s.id).docs||{};const n=DOCS.filter(([k])=>d[k]).length;return NM.pill(n+'/'+DOCS.length,n===DOCS.length?'':'a')},x:s=>DOCS.filter(([k])=>(kyc(s.id).docs||{})[k]).length+'/'+DOCS.length},{h:'Rating',f:s=>`<span title="${score(kyc(s.id))}">${stars(score(kyc(s.id)))}</span>`,x:s=>score(kyc(s.id))},{h:'Balance',n:1,f:s=>money(N.partyBal(s.id)),x:s=>N.partyBal(s.id)}];
 N.setTop('Vendors',`<button class="btn sm" id="newv">＋ Onboard vendor</button>`);
 el.innerHTML=NM.phase(3)+NM.tabs('vm-list',TABS)+NM.card('All vendors',NM.table(cols,ss,{go:s=>'vm-v-'+s.id,empty:'No suppliers yet.'}),NM.exp('vm-l','Vendor list',cols,ss),1);
 document.getElementById('newv').onclick=()=>NM.modalForm('Onboard a vendor',[['name','Vendor name','text',{req:1}],['gstin','GSTIN','text'],['state','State code (2 digits)','text'],['phone','Phone','tel'],['email','Email','email'],['category','What they supply','text'],['creditDays','Credit days','number']],{state:N.profile().state||'27',creditDays:30},async o=>{
  const g=(o.gstin||'').toUpperCase();if(g&&!/^\d{2}[A-Z0-9]{13}$/.test(g)){N.toast('GSTIN should be 15 characters');return false}
  const id=await N.put('party',{type:'supplier',name:o.name,gstin:g,state:g?g.slice(0,2):o.state,phone:o.phone,email:o.email,ob:0,creditDays:o.creditDays});
  await saveK(id,{status:'invited',category:o.category,invitedAt:T()});N.go('vm-v-'+id)});
}

function vendor(el,pid){
 const p=N.get(pid);if(!p){el.innerHTML='<div class="empty">Vendor not found.</div>';return}
 const k=kyc(pid),items=payItems(pid),st=ST[k.status]||ST.invited;
 N.setTop(p.name,'');
 const vp=pos().filter(x=>x.party===pid),vb=vbills().filter(x=>x.party===pid);
 el.innerHTML=NM.phase(3)+`<div class="bar"><a class="btn s sm" href="#vm-list">← Vendors</a><span class="sp"></span>${['kyc','approved','blocked'].filter(s=>s!==k.status).map(s=>`<button class="btn ${s==='blocked'?'d':'s'} sm" data-st="${s}">${s==='kyc'?'Ask for KYC':s==='approved'?'Approve vendor':'Block vendor'}</button>`).join('')}</div>`+
 NM.kpis([['Status',NM.pill(st[0],st[1]),k.approvedAt?'approved '+dmy(k.approvedAt):''],['Rating',score(k)||'-',stars(score(k))],['MSME',esc(k.msme||'Not MSME'),msmeDays(k)?'pay within '+msmeDays(k)+' days':''],['You owe',money(N.partyBal(pid)),items.length+' open bills']])+
 `<div class="grid two"><div class="card"><h2>KYC and bank details<span class="r"><button class="btn s sm" id="ek">Edit</button></span></h2>
 <table>${[['GSTIN',p.gstin],['PAN',k.pan],['MSME category',k.msme],['Udyam no.',k.udyam],['45-day written agreement',k.agreed45?'Yes':'No'],['Bank',k.bankName],['IFSC',k.ifsc],['Account no.',k.acct?'•••• '+String(k.acct).slice(-4):''],['Contact person',k.contact],['Supplies',k.category]].map(([a,b])=>`<tr><td class="mute">${a}</td><td>${esc(b||'-')}</td></tr>`).join('')}</table></div>
 <div class="card"><h2>Documents</h2>${DOCS.map(([d,l])=>`<label style="display:flex;gap:10px;align-items:center;min-height:38px"><input type="checkbox" data-doc="${d}" ${(k.docs||{})[d]?'checked':''}> ${l} ${(k.docs||{})[d]?`<span class="mute">received ${dmy((k.docs||{})[d])}</span>`:''}</label>`).join('')}
 <h2 style="margin-top:16px">Rate this vendor</h2>${RT.map(([r,l])=>`<div style="display:flex;align-items:center;gap:8px;min-height:36px"><span style="width:140px" class="mute">${l}</span>${[1,2,3,4,5].map(n=>`<button class="btn s sm" style="min-width:34px;padding:0;${num((k.rating||{})[r])>=n?'background:var(--pl);border-color:var(--p)':''}" data-rt="${r}:${n}" aria-label="${l} ${n}">${n}</button>`).join('')}</div>`).join('')}</div></div>`+
 NM.card('Open bills',NM.table([{h:'Bill',f:b=>esc(b.no)},{h:'Date',f:b=>dmy(b.date)},{h:'Pay by',f:b=>dmy(b.due)+(b.msme?' '+NM.pill('MSME','a'):'')},{h:'',f:b=>b.left<0?NM.pill(-b.left+' days late','r'):b.left+' days left'},{h:'Open',n:1,f:b=>money(b.open)}],items,{empty:'Nothing to pay.'}),'',1)+
 NM.card('Purchase orders',NM.table([{h:'PO',f:x=>esc(x.no)},{h:'Date',f:x=>dmy(x.date)},{h:'Deliver by',f:x=>dmy(x.deliveryDate)},{h:'Status',f:x=>NM.pill(x.status,'g')},{h:'Value',n:1,f:x=>money(x.total)}],vp,{empty:'No purchase orders.'}),'',1)+
 NM.card('Bills submitted on the portal',NM.table([{h:'Bill no.',f:x=>esc(x.billNo)},{h:'Date',f:x=>dmy(x.date)},{h:'Status',f:x=>NM.pill(x.status,x.status==='rejected'?'r':x.status==='submitted'?'a':'')},{h:'Amount',n:1,f:x=>money(x.amount)},{h:'',f:x=>x.status==='submitted'?`<button class="btn s sm" data-vb="${esc(x.id)}:accepted">Accept</button> <button class="btn s sm" data-vb="${esc(x.id)}:rejected">Reject</button>`:''}],vb,{empty:'None.'}),'',1);
 NM.on(el,'[data-st]',b=>saveK(pid,Object.assign({status:b.dataset.st},b.dataset.st==='approved'?{approvedAt:T()}:{})));
 el.querySelectorAll('[data-doc]').forEach(c=>c.onchange=()=>{const d=Object.assign({},k.docs||{});if(c.checked)d[c.dataset.doc]=T();else delete d[c.dataset.doc];saveK(pid,{docs:d})});
 NM.on(el,'[data-rt]',b=>{const [r,n]=b.dataset.rt.split(':');saveK(pid,{rating:Object.assign({},k.rating||{},{[r]:+n})})});
 NM.on(el,'[data-vb]',b=>{const [id,s]=b.dataset.vb.split(':');const x=N.get(id);N.put('vbill',Object.assign({},x,{status:s}),id)});
 document.querySelector('#ek').onclick=()=>NM.modalForm('KYC and bank details',[['pan','PAN','text'],['msme','MSME category','select',[['','Not MSME'],['micro','Micro'],['small','Small'],['medium','Medium']]],['udyam','Udyam registration no.','text'],['agreed45','Written agreement allows up to 45 days','check'],['bankName','Bank name','text'],['ifsc','IFSC','text'],['acct','Account number','text'],['contact','Contact person','text'],['category','What they supply','text']],k,o=>{o.pan=o.pan.toUpperCase();o.ifsc=o.ifsc.toUpperCase();if(o.pan&&!/^[A-Z]{5}\d{4}[A-Z]$/.test(o.pan)){N.toast('PAN should look like ABCDE1234F');return false}if(o.ifsc&&!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(o.ifsc)){N.toast('IFSC should be 11 characters');return false}return saveK(pid,o)});
}

function poList(el){
 const ps=pos();
 const cols=[{h:'PO',f:x=>`<b>${esc(x.no)}</b>`,x:x=>x.no},{h:'Date',f:x=>dmy(x.date)},{h:'Vendor',f:x=>esc((N.get(x.party)||{}).name||''),x:x=>(N.get(x.party)||{}).name||''},{h:'Deliver by',f:x=>dmy(x.deliveryDate)},{h:'Status',f:x=>NM.pill(x.status,x.status==='sent'?'a':x.status==='closed'?'g':''),x:x=>x.status},{h:'Value',n:1,f:x=>money(x.total),x:x=>x.total},{h:'',f:x=>x.status!=='closed'?`<button class="btn s sm" data-recv="${esc(x.id)}">Make bill</button> <button class="btn s sm" data-close-po="${esc(x.id)}">Close</button>`:'',x:()=>''}];
 N.setTop('Purchase orders',`<button class="btn sm" id="newpo">＋ New PO</button>`);
 el.innerHTML=NM.phase(3)+NM.tabs('vm-po',TABS)+NM.card('Purchase orders',NM.table(cols,ps,{empty:'No purchase orders yet.'}),NM.exp('vm-po','Purchase orders',cols,ps),1);
 document.getElementById('newpo').onclick=()=>newPo();
 NM.on(el,'[data-close-po]',b=>{const x=N.get(b.dataset.closePo);N.put('po',Object.assign({},x,{status:'closed'}),x.id)});
 NM.on(el,'[data-recv]',async b=>{const x=N.get(b.dataset.recv);const inter=(N.get(x.party)||{}).state!==N.profile().state;
  const lines=x.lines.map(l=>Object.assign({disc:0},l));let tx=0,tv=0;lines.forEach(l=>{const t=r2(l.qty*l.rate);tv+=t;tx+=r2(t*l.gst/100)});tv=r2(tv);tx=r2(tx);
  const total=Math.round(tv+tx);
  const id=await N.put('purchase',{party:x.party,date:T(),no:N.nextNo('purchase','PB-'),billNo:'',lines,inter,taxable:tv,tax:tx,igst:inter?tx:0,cgst:inter?0:r2(tx/2),sgst:inter?0:r2(tx-r2(tx/2)),round:r2(total-tv-tx),total,po:x.no,notes:'From '+x.no});
  await N.put('po',Object.assign({},x,{status:'closed'}),x.id);N.toast('Purchase bill made from '+x.no);N.go('purchase/'+id+'/edit')});
}
function newPo(){
 const ss=sups(),its=N.list('item').filter(i=>!i.svc).sort((a,b)=>a.name.localeCompare(b.name));
 if(!ss.length||!its.length){N.toast('Add a supplier and an item first');return}
 N.openModal(`<h3>New purchase order</h3><form id="pof"><div class="fg"><label class="f">Vendor<select class="i" name="party">${ss.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label><label class="f">Deliver by<input class="i" type="date" name="dd" value="${NM.addDays(T(),7)}"></label></div>
 <table class="lines" style="margin-top:10px"><tr><th>Item</th><th>Qty</th><th>Rate</th></tr>${[0,1,2].map(i=>`<tr><td><select class="i" name="it${i}"><option value="">${i?'(optional)':'Choose…'}</option>${its.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></td><td><input class="i" style="width:80px" type="number" step="any" name="q${i}"></td><td><input class="i" style="width:100px" type="number" step="0.01" name="r${i}" placeholder="cost"></td></tr>`).join('')}</table>
 <div class="bar" style="margin-top:14px"><button class="btn" type="submit">Save and mark as sent</button><button class="btn s" type="button" data-close>Cancel</button></div></form>`);
 const f=document.getElementById('pof');
 [0,1,2].forEach(i=>f.elements['it'+i].onchange=()=>{const x=N.get(f.elements['it'+i].value);if(x){f.elements['r'+i].value=num(x.cost||x.rate);if(!f.elements['q'+i].value)f.elements['q'+i].value=1}});
 f.onsubmit=async e=>{e.preventDefault();const lines=[0,1,2].map(i=>{const x=N.get(f.elements['it'+i].value);return x&&num(f.elements['q'+i].value)>0?{item:x.id,name:x.name,hsn:x.hsn,unit:x.unit,qty:num(f.elements['q'+i].value),rate:num(f.elements['r'+i].value),gst:num(x.gst)}:null}).filter(Boolean);
  if(!lines.length){N.toast('Add at least one item');return}
  const total=r2(lines.reduce((s,l)=>s+l.qty*l.rate*(1+l.gst/100),0));
  N.closeModal();await N.put('po',{no:N.nextNo('po','PO-'),date:T(),party:f.elements.party.value,deliveryDate:f.elements.dd.value,lines,total,status:'sent'});N.toast('Purchase order saved')};
}

function payables(el){
 const all=[];sups().forEach(s=>payItems(s.id).forEach(b=>all.push(b)));all.sort((a,b)=>a.left-b.left);
 const cols=[{h:'Vendor',f:b=>esc(N.get(b.party).name),x:b=>N.get(b.party).name},{h:'Bill',f:b=>esc(b.no)},{h:'Bill date',f:b=>dmy(b.date)},{h:'Pay by',f:b=>dmy(b.due)},{h:'MSME',f:b=>b.msme?NM.pill('MSME','a'):'',x:b=>b.msme?'yes':''},{h:'Status',f:b=>b.left<0?NM.pill(-b.left+' days late','r'):b.left+' days left',x:b=>b.left},{h:'Open',n:1,f:b=>money(b.open),x:b=>b.open}];
 N.setTop('Payables');
 el.innerHTML=NM.phase(3)+NM.tabs('vm-pay',TABS)+NM.kpis([['Total to pay',money(all.reduce((s,b)=>s+b.open,0)),''],['Late',money(all.filter(b=>b.left<0).reduce((s,b)=>s+b.open,0)),''],['Due in 7 days',money(all.filter(b=>b.left>=0&&b.left<=7).reduce((s,b)=>s+b.open,0)),''],['MSME late',money(all.filter(b=>b.msme&&b.left<0).reduce((s,b)=>s+b.open,0)),'not deductible until paid']])+
 NM.card('Bills to pay, most urgent first',NM.table(cols,all,{go:b=>'vm-v-'+b.party,empty:'Nothing to pay.'}),NM.exp('vm-pay','Payables',cols,all),1)+`<p class="mute">Record payments under Receipts and payments.</p>`;
}

function portal(el){
 const ss=sups();const pid=N.vm_pp||(ss[0]&&ss[0].id);const p=pid&&N.get(pid);
 N.setTop('Vendor portal');
 if(!p){el.innerHTML=NM.phase(3)+NM.tabs('vm-portal',TABS)+'<div class="empty">Add a supplier first.</div>';return}
 const k=kyc(pid),pr=N.profile(),vp=pos().filter(x=>x.party===pid),items=payItems(pid),vb=vbills().filter(x=>x.party===pid);
 const pays=N.list('payment').filter(x=>x.party===pid).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 el.innerHTML=NM.phase(3,'Preview of the portal your vendors would sign in to. Here you act as the vendor; it is not shared with anyone.')+NM.tabs('vm-portal',TABS)+
 `<div class="bar"><label class="f" style="flex-direction:row;align-items:center;gap:8px">View as<select class="i" id="vp" style="width:auto">${ss.map(c=>`<option value="${esc(c.id)}" ${c.id===pid?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label></div>
 <div class="card" style="border:2px solid var(--p)"><div style="display:flex;gap:10px;align-items:center">${N.logo(pr.logo||'cell',pr.theme==='ink',36)}<div><b>${esc(pr.company||'')} · Supplier portal</b><div class="mute">Signed in as ${esc(p.name)} · ${NM.pill((ST[k.status]||ST.invited)[0],(ST[k.status]||ST.invited)[1])}</div></div></div><br>
 ${k.status!=='approved'?`<div class="note w">Complete your KYC: ${DOCS.filter(([d])=>!(k.docs||{})[d]).map(([,l])=>l).join(', ')||'waiting for approval'}. <button class="btn s sm" id="upk">Update details</button></div>`:''}
 ${NM.kpis([['Open orders',vp.filter(x=>x.status==='sent'||x.status==='acknowledged').length,''],['Amount due to you',money(items.reduce((s,b)=>s+b.open,0)),''],['Last payment',pays[0]?money(pays[0].amount):'-',pays[0]?dmy(pays[0].date):'']])}
 <h2>Purchase orders</h2>${NM.table([{h:'PO',f:x=>esc(x.no)},{h:'Date',f:x=>dmy(x.date)},{h:'Deliver by',f:x=>dmy(x.deliveryDate)},{h:'Value',n:1,f:x=>money(x.total)},{h:'',f:x=>x.status==='sent'?`<button class="btn sm" data-ack="${esc(x.id)}">Acknowledge</button>`:NM.pill(x.status,'g')}],vp,{empty:'No orders.'})}
 <h2 style="margin-top:16px">Your invoices<span class="r" style="margin-left:auto"><button class="btn s sm" id="sub">＋ Submit invoice</button></span></h2>${NM.table([{h:'Invoice',f:x=>esc(x.billNo)},{h:'Date',f:x=>dmy(x.date)},{h:'Against PO',f:x=>esc(x.po||'')},{h:'Status',f:x=>NM.pill(x.status,x.status==='rejected'?'r':x.status==='submitted'?'a':'')},{h:'Amount',n:1,f:x=>money(x.amount)}],vb,{empty:'None submitted.'})}
 <h2 style="margin-top:16px">Payments received</h2>${NM.table([{h:'Date',f:x=>dmy(x.date)},{h:'Ref',f:x=>esc(x.ref||x.no)},{h:'Mode',f:x=>esc(x.mode)},{h:'Amount',n:1,f:x=>money(x.amount)}],pays,{empty:'No payments yet.'})}</div>`;
 document.querySelector('#vp').onchange=e=>{N.vm_pp=e.target.value;portal(el)};
 NM.on(el,'[data-ack]',b=>{const x=N.get(b.dataset.ack);N.put('po',Object.assign({},x,{status:'acknowledged',ackAt:T()}),x.id).then(()=>N.toast('Order acknowledged'))});
 document.querySelector('#sub').onclick=()=>NM.modalForm('Submit an invoice',[['billNo','Invoice no.','text',{req:1}],['date','Invoice date','date'],['po','Against PO','select',[['','None']].concat(vp.map(x=>[x.no,x.no]))],['amount','Invoice total','number'],['note','Note','textarea']],{date:T()},o=>{if(!(o.amount>0)){N.toast('Enter the amount');return false}return N.put('vbill',Object.assign(o,{party:pid,status:'submitted'}))});
 const u=document.querySelector('#upk');if(u)u.onclick=()=>NM.modalForm('Update your details',[['pan','PAN','text'],['msme','MSME category','select',[['','Not MSME'],['micro','Micro'],['small','Small'],['medium','Medium']]],['udyam','Udyam no.','text'],['bankName','Bank','text'],['ifsc','IFSC','text'],['acct','Account number','text']],k,o=>saveK(pid,Object.assign(o,{status:k.status==='invited'?'kyc':k.status})));
}

NM.mod({id:'vm',label:'Vendors',prefix:'vm',
 menu:[{route:'vm',label:'Vendor overview',badge:'P3'},{route:'vm-list',label:'Vendor onboarding',badge:'P3'},{route:'vm-po',label:'Purchase orders',badge:'P3'},{route:'vm-pay',label:'Payables and MSME',badge:'P3'},{route:'vm-portal',label:'Vendor portal',badge:'P3'}],
 title:()=>'Vendors',
 draw(el,r){if(r==='vm')return overview(el);if(r==='vm-list')return vlist(el);if(r==='vm-po')return poList(el);if(r==='vm-pay')return payables(el);if(r==='vm-portal')return portal(el);if(r.startsWith('vm-v-'))return vendor(el,r.slice(5));N.go('vm')}});
})();
