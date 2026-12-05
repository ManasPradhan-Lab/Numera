/* Numera: menu search that understands plain words (synonyms, Hinglish, typos) and finds records */
(function(){
'use strict';
const N=window.Numera;if(!N)return;
const esc=N.esc;
/* extra meaning for each route: what people might type */
const KW={
 'home':'dashboard home overview summary today business health kpi',
 'sales':'sales invoices bills sold sale register bikri becha revenue turnover',
 'sale/new':'new invoice create bill make invoice billing tax invoice sell bill banao naya bill gst invoice',
 'purchases':'purchases bought purchase register supplier bills kharid kharida expenses input',
 'purchase/new':'new purchase enter supplier bill record purchase kharid entry',
 'money':'receipts payments money received paid cash bank upi cheque jama bhugtan',
 'parties':'customers suppliers vendors parties debtors creditors grahak party ledger contacts',
 'items':'items stock inventory products goods godown maal stock summary closing stock reorder low stock hsn',
 'gst':'gst summary gstr1 gstr-1 gstr3b gstr-3b 3b returns output tax input tax itc hsn summary b2b b2c tax liability',
 'settings':'company settings profile gstin state theme logo setup look colour color font sample data clear',
 'm':'mobile app phone android iphone roles persona',
 'ar':'receivables collections who owes me dues outstanding overdue ageing aging debtors recovery udhaar baki vasooli dso pending payments from customers',
 'ar-open':'open bills unpaid invoices pending invoices outstanding bills due',
 'ar-follow':'follow up promise to pay ptp call list reminders collection calls',
 'ar-credit':'credit limit credit control credit days credit hold block customer',
 'ar-collect':'record collection receive payment against invoice allocation tds deduction customer payment',
 'ar-portal':'customer portal dealer portal self service statement balance confirmation upi pay link',
 'ar-settings':'reminder templates dunning interest overdue early payment discount upi id',
 'vm':'vendor management supplier management vendors overview msme 45 days 43b',
 'vm-list':'vendor onboarding kyc supplier registration documents pan bank details rating',
 'vm-po':'purchase order po order to supplier indent',
 'vm-pay':'payables to pay supplier dues msme payment due creditors ageing who do i owe',
 'vm-portal':'vendor portal supplier portal invoice submission acknowledge po',
 'crm':'crm leads enquiry enquiries pipeline prospects deals opportunities sales funnel',
 'crm-today':'follow ups leads to call today reminders prospects',
 'hr':'employees staff people team hr hrms workers karmachari',
 'hr-att':'attendance register present absent muster roll hajiri attendance sheet',
 'hr-leave':'leave holiday chutti leave request leave balance approve leave',
 'hr-claims':'expense claims reimbursement conveyance travel claim',
 'hr-pay':'payroll salary wages payslip salary slip tankhwah pf esi professional tax salary sheet bank transfer',
 'vms':'visitors front desk reception gate security who is inside guests',
 'vms-appt':'appointments meetings schedule visitor booking',
 'vms-kiosk':'gate kiosk visitor entry check in tablet self check-in',
 'acc-gateway':'accounting gateway tally accounts home',
 'acc-coa':'chart of accounts ledgers groups masters account heads',
 'acc-voucher':'voucher entry journal contra payment receipt credit note debit note entry jv',
 'acc-daybook':'day book daybook all entries rozmel',
 'acc-ledger':'ledger account statement khata ledger report',
 'acc-registers':'registers sales register purchase register journal register cash book bank book',
 'acc-outstanding':'outstanding bill wise receivables payables',
 'acc-tb':'trial balance tb',
 'acc-pl':'profit and loss p&l income statement profit loss munafa nuksan',
 'acc-bs':'balance sheet assets liabilities schedule iii',
 'acc-brs':'bank reconciliation brs bank statement match',
 'acc-close':'year end closing lock period carry forward',
 'acc-audit':'audit trail edit log changes who changed'
};
/* plain-language questions that point straight at a screen */
const ASK=[[/who.*(owe|pay) me|money (to )?(come|receive)|kis.*(dena|baki)|udhaar/,'ar'],[/(whom|who) (do )?i owe|i have to pay|dena hai/,'vm-pay'],[/salary|payslip|wage|tankhwah/,'hr-pay'],[/(profit|loss|munafa)/,'acc-pl'],[/gst.*(pay|due|liab)|tax.*pay/,'gst'],[/low stock|reorder|out of stock/,'items'],[/(new|make|create).*(invoice|bill)/,'sale/new'],[/visitor|gate|guest/,'vms'],[/absent|present|attendance/,'hr-att']];
const tok=s=>String(s||'').toLowerCase().replace(/[^a-z0-9&ऀ-ॿ ]+/g,' ').split(/\s+/).filter(Boolean);
function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;const d=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[b.length]}
function wordScore(q,w){if(w===q)return 3;if(w.startsWith(q))return 2;if(q.length>=4&&w.includes(q))return 1.5;if(q.length>=4&&lev(q,w)<=1)return 1.2;if(q.length>=6&&lev(q,w)<=2)return 0.8;return 0}
function pages(){
 const out=[];
 N.MODS.forEach(m=>(m.menu||[]).forEach(x=>out.push({r:x.route,l:x.label,g:m.label||m.id,b:x.badge})));
 N.NAV.forEach(([g,items])=>items.forEach(([r,l])=>out.push({r,l,g})));
 out.push({r:'sale/new',l:'New sales invoice',g:'Action'},{r:'purchase/new',l:'New purchase bill',g:'Action'},{r:'ar-collect',l:'Record a collection',g:'Action'},{r:'ar-settings',l:'Receivables settings',g:'Receivables'},{r:'vm-pay',l:'Payables and MSME dues',g:'Vendors'},{r:'crm-list',l:'All leads',g:'CRM'},{r:'vms-log',l:'Visitor register',g:'Front desk'});
 const seen={};return out.filter(p=>seen[p.r]?0:(seen[p.r]=1));
}
function search(q){
 const qs=tok(q);if(!qs.length)return [];
 const raw=q.toLowerCase();
 const res=pages().map(p=>{const words=tok(p.l+' '+p.g+' '+(KW[p.r]||''));let s=0,hit=0;
  qs.forEach(t=>{let best=0;words.forEach(w=>{best=Math.max(best,wordScore(t,w))});if(best)hit++;s+=best});
  if(tok(p.l).join(' ').includes(qs.join(' ')))s+=3;
  ASK.forEach(([re,r])=>{if(r===p.r&&re.test(raw))s+=6});
  return Object.assign({s:s*(hit/qs.length)},p)}).filter(p=>p.s>=(qs.length>1?1.5:1)).sort((a,b)=>b.s-a.s).slice(0,8);
 /* records */
 const rec=[];const ql=raw.trim();
 if(ql.length>=2){
  N.list('party').forEach(p=>{if((p.name||'').toLowerCase().includes(ql)||(p.gstin||'').toLowerCase().includes(ql))rec.push({r:(p.type==='supplier'?'party/':'ar-cust-')+p.id,l:p.name,g:p.type==='supplier'?'Supplier':'Customer'})});
  N.list('item').forEach(i=>{if((i.name||'').toLowerCase().includes(ql)||(i.hsn||'')===ql)rec.push({r:'items',l:i.name,g:'Item · stock '+N.qty(N.stockOf(i.id))})});
  N.list('sale').forEach(d=>{if((d.no||'').toLowerCase().includes(ql))rec.push({r:'sale/'+d.id,l:d.no+' · '+N.money(d.total),g:'Invoice'})});
  N.list('purchase').forEach(d=>{if((d.no||'').toLowerCase().includes(ql)||(d.billNo||'').toLowerCase().includes(ql))rec.push({r:'purchase/'+d.id,l:(d.billNo||d.no)+' · '+N.money(d.total),g:'Purchase'})});
  N.list('employee').forEach(e=>{if((e.name||'').toLowerCase().includes(ql))rec.push({r:'hr-e-'+e.id,l:e.name,g:'Employee'})});
  N.list('lead').forEach(e=>{if((e.name+' '+(e.company||'')).toLowerCase().includes(ql))rec.push({r:'crm-l-'+e.id,l:e.name,g:'Lead'})});
 }
 return {pages:res,rec:rec.slice(0,8)};
}
const inp=document.getElementById('msearch'),box=document.getElementById('sres');if(!inp||!box)return;
let sel=0,flat=[];
function draw(){const q=inp.value;if(!q.trim()){box.style.display='none';return}
 const {pages:ps,rec}=search(q);flat=ps.concat(rec);sel=Math.min(sel,Math.max(0,flat.length-1));
 const r=inp.getBoundingClientRect();box.style.top=(r.bottom+6)+'px';box.style.left=r.left+'px';
 let i=0;const item=p=>`<a href="#${esc(p.r)}" class="${i++===sel?'sel':''}" role="option">${esc(p.l)}${p.b?` <span class="pill a">${esc(p.b)}</span>`:''}<small>${esc(p.g)}</small></a>`;
 box.innerHTML=flat.length?(ps.length?'<div class="sg">Screens</div>'+ps.map(item).join(''):'')+(rec.length?'<div class="sg">Records</div>'+rec.map(item).join(''):''):'<div class="sg" style="padding:12px">No match. Try words like dues, salary, GST, stock.</div>';
 box.style.display='block'}
function close(){box.style.display='none';inp.value='';inp.blur();document.getElementById('side').classList.remove('open')}
inp.addEventListener('input',()=>{sel=0;draw()});
inp.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){sel=Math.min(flat.length-1,sel+1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter'){if(flat[sel]){N.go(flat[sel].r);close()}e.preventDefault()}else if(e.key==='Escape')close()});
box.addEventListener('click',e=>{if(e.target.closest('a'))setTimeout(close,0)});
inp.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==inp)box.style.display='none'},200));
document.addEventListener('keydown',e=>{const a=document.activeElement;if((e.key==='/'&&!(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)))||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();if(window.innerWidth<=820)document.getElementById('side').classList.add('open');inp.focus()}});
window.NumeraSearch={search};
})();
