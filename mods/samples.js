/* Numera: sample people, leads, visitors and vendor details for "Add sample data" */
(function(){
'use strict';
const N=window.Numera;if(!N)return;
window.NumeraSamples=window.NumeraSamples||[];
window.NumeraSamples.push(async function(){
 const T=N.today(),d=n=>{const x=new Date();x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
 const S={sample:true};
 const E=[['E001','Sample owner','Management','Director','owner',60000,24000,16000,false,false,true],['E002','Sample accountant','Accounts','Accountant','accountant',18000,7200,4800,true,false,true],['E003','Sample salesperson','Sales','Sales executive','sales',12000,4800,3200,true,true,true],['E004','Sample storekeeper','Stores','Store in-charge','store',10000,4000,2000,true,true,true],['E005','Sample guard','Security','Security guard','guard',8000,3200,1800,true,true,false]];
 const ids=[];
 for(const e of E){ids.push(await N.put('employee',Object.assign({code:e[0],name:e[1],dept:e[2],designation:e[3],role:e[4],salary:{basic:e[5],hra:e[6],special:e[7]},pf:e[8],esi:e[9],pt:e[10],doj:d(-400),active:true},S)))}
 /* this month's attendance up to yesterday */
 const m=T.slice(0,7),today=+T.slice(8,10);
 for(let k=0;k<ids.length;k++){const days={};for(let i=1;i<today;i++){const dt=new Date(m+'-'+String(i).padStart(2,'0'));if(dt.getDay()===0)continue;days[String(i).padStart(2,'0')]={st:(i+k)%11===0?'A':(i+k)%13===0?'HD':'P',in:'09:'+String(5+((i*7+k)%40)).padStart(2,'0'),out:'18:'+String((i*3+k)%50).padStart(2,'0'),src:'register'}}
  await N.put('attendance',Object.assign({emp:ids[k],month:m,days},S),'att_'+ids[k]+'_'+m)}
 await N.put('leave',Object.assign({emp:ids[2],type:'CL',from:d(3),to:d(4),days:2,reason:'Family function',status:'pending'},S));
 await N.put('claim',Object.assign({emp:ids[2],date:d(-2),cat:'Travel',amount:840,note:'Customer visits, local',status:'pending'},S));
 const L=[['Sample lead, new shop','New Shop Traders','new',85000,1,'website'],['Sample lead, builder','Sample Builders','contacted',240000,0,'referral'],['Sample lead, retailer','Sample Retail','quoted',120000,-1,'phone'],['Sample lead, won','Sample Mart','won',60000,0,'walkin']];
 for(const l of L)await N.put('lead',Object.assign({name:l[0],company:l[1],stage:l[2],value:l[3],next:d(l[4]),source:l[5],owner:ids[2],phone:'',log:[{at:new Date().toISOString(),note:'Sample lead'}]},l[2]==='won'?{wonAt:T}:{},S));
 const hh=h=>String(h).padStart(2,'0')+':'+'15';
 await N.put('visitor',Object.assign({no:'V-0001',name:'Sample courier',company:'Courier company',purpose:'delivery',host:ids[3],date:T,in:hh(9),out:hh(10),status:'out',persons:1},S));
 await N.put('visitor',Object.assign({no:'V-0002',name:'Sample sales rep',company:'Supplier company',purpose:'sales',host:ids[1],date:T,in:hh(11),status:'in',persons:2,vehicle:'MH12AB1234',idType:'dl',idLast4:'4321'},S));
 await N.put('visitor',Object.assign({no:'V-0003',name:'Sample candidate',purpose:'interview',host:ids[0],date:T,time:'16:00',status:'expected',persons:1,phone:'9800000001'},S));
 const sup=N.list('party').find(p=>p.type==='supplier'&&p.sample);
 if(sup)await N.put('vendor_kyc',Object.assign({party:sup.id,status:'kyc',msme:'micro',agreed45:true,category:'Raw material',docs:{gst:T,pan:T},rating:{quality:4,delivery:3,price:4,service:4},invitedAt:d(-30)},S),'vkyc_'+sup.id);
 const cus=N.list('party').find(p=>p.type!=='supplier'&&p.sample&&num(p.ob)>0);
 if(cus){await N.put('party',Object.assign({},cus,{creditLimit:50000,creditDays:30}),cus.id);await N.put('ar_note',Object.assign({party:cus.id,date:d(-1),type:'call',text:'Spoke to accounts, payment next week',ptpDate:d(5),ptpAmount:12000},S))}
 function num(v){const n=parseFloat(v);return isFinite(n)?n:0}
});
})();
