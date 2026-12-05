/* Numera: shared helpers for the operations modules (receivables, vendors, CRM, HR, visitors) */
(function(){
'use strict';
const N=window.Numera;if(!N)return;
const esc=N.esc,money=N.money,num=N.num;
const NM={
 tag:p=>p===2?'P2':p===3?'P3':'',
 kpis:items=>`<div class="grid k4">${items.map(([l,v,s])=>`<div class="kpi"><span>${esc(l)}</span><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`).join('')}</div><br>`,
 /* cols: [{h, f:(row)=>html, n:true(right), x:(row)=>export value}] */
 table(cols,rows,opt){opt=opt||{};
  if(!rows.length)return `<div class="empty">${opt.empty||'Nothing here yet.'}</div>`;
  return `<div class="tw"><table><tr>${cols.map(c=>`<th class="${c.n?'n':''}">${esc(c.h)}</th>`).join('')}</tr>${rows.map(r=>`<tr ${opt.go?`class="cl" data-go="${esc(opt.go(r))}"`:''} ${opt.attr?opt.attr(r):''}>${cols.map(c=>`<td class="${c.n?'n':''}">${c.f(r)}</td>`).join('')}</tr>`).join('')}${opt.foot||''}</table></div>`},
 exp(key,title,cols,rows,to){N.regExp(key,title,cols.map(c=>c.h),()=>rows.map(r=>cols.map(c=>c.x?c.x(r):String(c.f(r)).replace(/<[^>]+>/g,''))),to);return N.expBtns(key)},
 card(title,inner,right,pad0){return `<div class="card" ${pad0?'style="padding:0"':''}><h2 ${pad0?'style="padding:14px 16px 0"':''}>${title}${right?`<span class="r">${right}</span>`:''}</h2>${inner}</div>`},
 tabs(cur,list){return `<div class="chips" style="margin-bottom:14px">${list.map(([r,l])=>`<a class="chip ${cur===r?'on':''}" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit" href="#${r}">${esc(l)}</a>`).join('')}</div>`},
 phase(p,text){return `<div class="note ${p>1?'w':''}"><b>${p===3?'Phase 3':'Phase 2'}</b>${text?' · '+text:''}</div>`},
 /* fields: [name,label,type,opts] type: text|number|date|time|select|email|tel|textarea|check ; opts for select: [[v,l]] */
 form(id,fields,vals,submit,extra){vals=vals||{};
  return `<form id="${id}" autocomplete="off"><div class="fg">${fields.map(([k,l,t,o])=>{const v=vals[k]==null?'':vals[k];
   if(t==='select')return `<label class="f">${esc(l)}<select class="i" name="${k}">${o.map(([a,b])=>`<option value="${esc(a)}" ${String(v)===String(a)?'selected':''}>${esc(b)}</option>`).join('')}</select></label>`;
   if(t==='textarea')return `<label class="f" style="grid-column:1/-1">${esc(l)}<textarea class="i" name="${k}" rows="3">${esc(v)}</textarea></label>`;
   if(t==='check')return `<label class="f" style="flex-direction:row;align-items:center;gap:8px;font-weight:600"><input type="checkbox" name="${k}" ${v?'checked':''}> ${esc(l)}</label>`;
   return `<label class="f">${esc(l)}<input class="i" name="${k}" type="${t||'text'}" ${t==='number'?'step="any"':''} ${o&&o.req?'required':''} value="${esc(v)}" ${o&&o.ph?`placeholder="${esc(o.ph)}"`:''}></label>`}).join('')}</div>${extra||''}
   <div class="bar" style="margin-top:16px"><button class="btn" type="submit">${esc(submit||'Save')}</button><button class="btn s" type="button" data-close>Cancel</button></div></form>`},
 read(f,fields){const o={};fields.forEach(([k,,t])=>{const el=f.elements[k];if(!el)return;o[k]=t==='check'?el.checked:t==='number'?num(el.value):el.value.trim()});return o},
 /* open a modal form; onSave(obj) may return a promise */
 modalForm(title,fields,vals,onSave,submit,note){
  N.openModal(`<h3>${esc(title)}</h3>${note||''}`+NM.form('nmf',fields,vals,submit));
  const f=document.getElementById('nmf');
  f.onsubmit=async e=>{e.preventDefault();const o=NM.read(f,fields);try{const r=await onSave(o,f);if(r!==false){N.closeModal()}}catch(err){}};
  return f},
 /* don't redraw while the person is typing in a form inside el */
 busy(el){const a=document.activeElement;return !!(a&&el.contains(a)&&a.closest('form'))},
 bindGo(el){el.querySelectorAll('[data-go]').forEach(t=>t.onclick=e=>{if(e.target.closest('a,button,input,select'))return;N.go(t.dataset.go)})},
 on(el,sel,fn){el.querySelectorAll(sel).forEach(b=>b.onclick=e=>{e.preventDefault();fn(b,e)})},
 days(a,b){return Math.round((new Date(b)-new Date(a))/864e5)},
 addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)},
 now(){const d=new Date();return d.toISOString()},
 hm(iso){if(!iso)return '';const d=new Date(iso);return d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})},
 /* register a module whose routes all start with prefix+'-' */
 mod(def){
  const draw=(el,ctx)=>{const r=ctx.route;if(def.busyGuard!==false&&NM.busy(el)&&el.dataset.r===r)return;el.dataset.r=r;N.setTop(def.title(r),'');try{def.draw(el,r)}catch(e){console.error(e);el.innerHTML='<div class="card">Something went wrong on this screen: '+esc(e.message)+'</div>'}NM.bindGo(el)};
  N.register({id:def.id,label:def.label,menu:def.menu,owns:r=>r===def.prefix||r.startsWith(def.prefix+'-'),title:def.title,fullscreen:def.fullscreen,mount:draw,refresh:draw});
 },
 pill(t,c){return `<span class="pill ${c||''}">${esc(t)}</span>`}
};
window.NM=NM;
})();
window.NumeraSamples=window.NumeraSamples||[];
