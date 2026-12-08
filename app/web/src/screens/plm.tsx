// PLM-01..08 Product lifecycle management: PLD1 dashboard, PLP1 parts and products, PLB1 BOM revisions, PLW1 where used,
// PLF1 drawings and documents, PLR1 change requests, PLE1 change orders, PLI1 change impact, PLS1 stages and approvers.
// One screen key 'plm'; each menu code is a tab. Rows open with Enter as well as a click (keyboard-first).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, [string, string]> = {
  PLD1: ['Product Lifecycle', 'PLM Dashboard'], PLP1: ['Product Lifecycle', 'Parts and Products'], PLB1: ['Product Lifecycle', 'BOM Revisions'], PLW1: ['Product Lifecycle', 'Where Used'], PLF1: ['Product Lifecycle', 'Drawings and Documents'],
  PLR1: ['Engineering Changes', 'Change Requests'], PLE1: ['Engineering Changes', 'Change Orders'], PLI1: ['Engineering Changes', 'Change Impact'], PLS1: ['Engineering Changes', 'Change Stages and Approvers'] };
const LIFE: Record<string, string> = { concept: 'Concept', design: 'Design', prototype: 'Prototype', released: 'Released', obsolete: 'Obsolete' };
const EKIND: Record<string, string> = { bom: 'BOM Change (New Revision)', document: 'Document Revision', lifecycle: 'Lifecycle Change', obsolete: 'Make Obsolete' };
const DKIND: Record<string, string> = { drawing: 'Drawing', spec: 'Specification', cad: 'CAD Model', datasheet: 'Datasheet', test_report: 'Test Report', work_instruction: 'Work Instruction', other: 'Other' };
const RKIND: Record<string, string> = { defect: 'Defect / Field Failure', cost: 'Cost Reduction', improvement: 'Improvement', customer: 'Customer Request', supplier: 'Supplier Change', compliance: 'Compliance / Regulation' };
const PRIO: Record<string, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' };
const DISP: Record<string, string> = { use_up: 'Use up old stock first', scrap: 'Scrap old stock', rework: 'Rework old stock', return: 'Return to supplier' };
const RULE: Record<string, string> = { none: 'No approval (whoever edits moves it on)', any: 'Any one approver', all: 'Every approver' };
const STATE: Record<string, [string, string]> = { concept: ['Concept', 'mute'], design: ['Design', 'mute'], prototype: ['Prototype', 'warn'], released: ['Released', 'ok'], obsolete: ['Obsolete', 'bad'],
  draft: ['Draft', 'mute'], review: ['In Review', 'warn'], superseded: ['Superseded', 'mute'], in_review: ['In Review', 'warn'], approved: ['Approved', 'ok'], applied: ['Applied', 'ok'], cancelled: ['Cancelled', 'mute'],
  new: ['New', 'warn'], accepted: ['Accepted', 'ok'], rejected: ['Rejected', 'bad'], converted: ['Change Order', 'ok'], added: ['Added', 'ok'], removed: ['Removed', 'bad'], qty: ['Changed', 'warn'], same: ['Same', 'mute'],
  done: ['Done', 'ok'], now: ['Now', 'warn'], todo: ['To Come', 'mute'], urgent: ['Urgent', 'bad'], high: ['High', 'warn'], normal: ['Normal', 'mute'], low: ['Low', 'mute'] };
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const qn = (n: number | null | undefined) => n == null ? '' : n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
const today = () => new Date().toLocaleDateString('en-CA');
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
/** A clickable row that also opens with Enter. */
const row = (fn: () => void) => ({ className: 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const useLists = () => useLoad<any>('/api/plm/lists').data;
const PartOpt = ({ list, none, skip }: { list?: any[]; none?: string; skip?: string[] }) => <>{none != null && <option value="">{none}</option>}{(list ?? []).filter(p => !skip?.includes(p.lifecycle)).map(p => <option key={p.id} value={p.id}>{p.number} · {p.name}</option>)}</>;
const pick = (k: string) => { try { return sessionStorage.getItem('plm.' + k) || ''; } catch { return ''; } };
const keep = (k: string, v: string) => { try { sessionStorage.setItem('plm.' + k, v); } catch { /* private mode */ } };

export function PlmScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'PLD1';
  return <div><div className="path">Production › {TITLES[t][0]} › <b>{TITLES[t][1]}</b></div>
    {t === 'PLD1' && <PlmDashboard {...c} />}{t === 'PLP1' && <PlmParts {...c} />}{t === 'PLB1' && <PlmBoms {...c} />}{t === 'PLW1' && <PlmWhereUsed {...c} />}{t === 'PLF1' && <PlmDocs {...c} />}
    {t === 'PLR1' && <PlmRequests {...c} />}{t === 'PLE1' && <PlmOrders {...c} />}{t === 'PLI1' && <PlmImpact {...c} />}{t === 'PLS1' && <PlmStages {...c} />}</div>;
}

// ---------- PLD1 ----------
function PlmDashboard({ go }: Ctx) {
  const { data: d } = useLoad<any>('/api/plm/dashboard');
  if (!d) return <p className="empty">Loading…</p>;
  const open = (code: string, k?: string, v?: string) => { if (k) keep(k, v ?? ''); go(code); };
  const tiles: [string, any, string, string?][] = [['Parts and Products', d.parts, 'PLP1'], ['Released', d.lifecycle.released ?? 0, 'PLP1'], ['In Design or Prototype', (d.lifecycle.concept ?? 0) + (d.lifecycle.design ?? 0) + (d.lifecycle.prototype ?? 0), 'PLP1'],
    ['Open Change Orders', d.open, 'PLE1'], ['Waiting for My Approval', d.waiting_me, 'PLE1', d.waiting_me ? 'neg-t' : ''], ['Change Orders Past Due', d.overdue, 'PLE1', d.overdue ? 'neg-t' : ''],
    ['Approved, to Apply', d.to_apply, 'PLE1'], ['New Change Requests', d.ecr_new, 'PLR1'], ['Average Days to Apply (90 Days)', d.cycle_days ?? '—', 'PLE1'], ['Documents Checked Out', d.checked_out.length, 'PLF1']];
  return <>
    <Head title="PLM Dashboard" text="Engineering at a glance: parts by lifecycle, change orders by stage, what waits for you, and what was released this month." />
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...row(() => open(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Open Change Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Title</th><th>Kind</th><th>Stage</th><th>Due</th></tr></thead>
      <tbody>{d.open_list.length ? d.open_list.map((e: any) => <tr key={e.id} {...row(() => open('PLE1', 'eco', e.id))}><td className="mono">{e.number}</td><td>{e.title}<small>{e.part_number ?? e.doc_number ?? ''}</small></td><td>{EKIND[e.kind]}</td>
        <td>{e.status === 'approved' ? <Pill s="approved" /> : e.stage}{e.waiting_me ? <span className="pill warn">You</span> : null}</td><td className={e.overdue ? 'neg-t' : ''}>{ddmmyyyy(e.due_on)}</td></tr>)
        : <tr><td colSpan={5} className="empty">No open change orders.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">By Stage</h2><div className="tw"><table className="rp"><tbody>{Object.entries(d.by_stage).map(([k, n]) => <tr key={k}><td>{k}</td><td className="num">{n as number}</td></tr>)}
        {!Object.keys(d.by_stage).length && <tr><td className="empty">Nothing in work.</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Released This Month</h2><div className="tw"><table className="rp"><thead><tr><th>Part</th><th>Rev</th><th>State</th><th>Date</th><th>By</th></tr></thead>
        <tbody>{d.releases.length ? d.releases.map((r: any, i: number) => <tr key={i}><td className="mono">{r.number}<small>{r.name}</small></td><td>{r.rev}</td><td><Pill s={r.lifecycle} /></td><td>{ddmmyyyy(r.on_date)}</td><td className="mono">{r.eco ?? 'Direct'}</td></tr>)
          : <tr><td colSpan={5} className="empty">No releases this month yet.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="4">Documents Checked Out</h2><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>By</th><th>Since</th></tr></thead>
          <tbody>{d.checked_out.length ? d.checked_out.map((x: any) => <tr key={x.number}><td className="mono">{x.number}<small>{x.title}</small></td><td>{x.by_user}</td><td>{ddmmyyyy(x.since)}</td></tr>)
            : <tr><td colSpan={3} className="empty">None checked out.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- PLP1 ----------
const blankPart = () => ({ number: '', name: '', description: '', category: '', uom: 'NOS', make_buy: 'make', lifecycle: 'design', revision: 'A', item_id: '', owner_id: '', lead_days: '', unit_cost: '', tags: [] as string[], note: '', makers: [] as any[] });
function PlmParts({ toast, go }: Ctx) {
  const [q, setQ] = useState(''); const [life, setLife] = useState('');
  const { data: ps, reload } = useLoad<any[]>(`/api/plm/parts?q=${encodeURIComponent(q)}&lifecycle=${life}`); const L = useLists();
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(pick('part') || null); const [msg, setMsg] = useState('');
  const { data: one, reload: r1 } = useLoad<any>(sel ? '/api/plm/parts/' + sel : null);
  useEffect(() => { keep('part', ''); }, []);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string), close = true) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); if (close) setF(null); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } };
  const exp = () => ps && csv('Parts', [['Part No.', 'Name', 'Category', 'Make/Buy', 'Lifecycle', 'Revision', 'BOM Rev', 'Stock Item', 'Cost', 'Used In', 'Documents', 'Open Changes', 'Tags'],
    ...ps.map(p => [p.number, p.name, p.category ?? '', p.make_buy, LIFE[p.lifecycle], p.revision, p.bom_rev ?? '', p.item ?? '', p.cost ?? '', p.used_in, p.docs, p.open_ecos, (p.tags || []).join(' ')])]);
  const edit = (p: any) => { setMsg(''); setSel(null); setF({ ...blankPart(), ...Object.fromEntries(Object.entries(p).map(([k, y]) => [k, y ?? ''])), makers: p.makers ?? [], tags: p.tags ?? [] }); };
  const toggleTag = (t: string) => setF({ ...f, tags: f.tags.includes(t) ? f.tags.filter((x: string) => x !== t) : [...f.tags, t] });
  return <>
    <Head title="Parts and Products" text="Every part with its number, lifecycle state, revision, make or buy, approved makers, compliance tags and link to the stock item. Click a part for its full history.">
      <button className="btn" onClick={exp} disabled={!ps}>Export</button>
      <button className="btn" onClick={() => run(() => send('POST', '/api/plm/parts/from-boms'), (r: any) => `${r.parts} parts and ${r.boms} BOMs taken from manufacturing`, false)}>Take from Manufacturing BOMs</button>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF(blankPart()); }}>New Part</button></Head>
    <div className="fg"><label className="fld"><span>Search</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Number, name, category" /></label>
      <label className="fld"><span>Lifecycle</span><select className="in" value={life} onChange={e => setLife(e.target.value)}><option value="">All</option>{Object.entries(LIFE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
    <div className={'ent' + (f || (sel && one) ? ' plm' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Parts</h2><div className="tw"><table className="rp"><thead><tr><th>Part</th><th>Lifecycle</th><th>Rev</th><th>BOM</th><th className="num">Cost</th><th className="num">Used In</th><th>Attention</th></tr></thead>
      <tbody>{ps?.length ? ps.map(p => <tr key={p.id} {...row(() => { setF(null); setMsg(''); setSel(p.id); })}>
        <td className="mono">{p.number}<small>{p.name}{p.item && p.item !== p.name ? ` · stock item ${p.item}` : ''}</small></td><td><Pill s={p.lifecycle} /><small>{p.make_buy === 'buy' ? 'Bought out' : 'Made'}</small></td><td>{p.revision}</td>
        <td>{p.bom_rev ? `Rev ${p.bom_rev}` : ''}{p.bom_drafts ? <small>{p.bom_drafts} in work</small> : null}</td><td className="num">{rs(p.cost)}{p.cost_missing ? <small>{p.cost_missing} without cost</small> : null}</td><td className="num">{p.used_in || ''}</td>
        <td>{p.open_ecos ? <span className="pill warn">{p.open_ecos} change{p.open_ecos > 1 ? 's' : ''}</span> : null}{(p.tags || []).map((t: string) => <span key={t} className="pill mute">{t}</span>)}</td></tr>)
        : <tr><td colSpan={7} className="empty">{ps ? 'No parts yet. Add one, or take them from your manufacturing BOMs.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? `${f.number} · ${f.name}` : 'New Part'}</h2><div className="fg">
        <label className="fld"><span>Part No. (blank = next PRT number)</span><input className="in mono" autoFocus value={f.number} disabled={f.lifecycle === 'released'} onChange={e => setF({ ...f, number: e.target.value })} /></label>
        <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Category</span><input className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })} /></label>
        <label className="fld"><span>Unit</span><input className="in" value={f.uom} onChange={e => setF({ ...f, uom: e.target.value })} /></label>
        <label className="fld"><span>Make or Buy</span><select className="in" value={f.make_buy} onChange={e => setF({ ...f, make_buy: e.target.value })}><option value="make">Made by us (has a BOM)</option><option value="buy">Bought out</option></select></label>
        {!f.id && <label className="fld"><span>Lifecycle</span><select className="in" value={f.lifecycle} onChange={e => setF({ ...f, lifecycle: e.target.value })}>{['concept', 'design', 'prototype'].map(k => <option key={k} value={k}>{LIFE[k]}</option>)}</select></label>}
        {!f.id && <label className="fld"><span>Starting Revision</span><input className="in mono" value={f.revision} onChange={e => setF({ ...f, revision: e.target.value })} /></label>}
        <label className="fld"><span>Stock Item</span><select className="in" value={f.item_id} onChange={e => setF({ ...f, item_id: e.target.value })}><option value="">— Not in stock —</option>{(L?.items ?? []).filter((i: any) => !i.linked || i.id === f.item_id).map((i: any) => <option key={i.id} value={i.id}>{i.code ? `${i.code} ` : ''}{i.name}</option>)}</select></label>
        <label className="fld"><span>Owner</span><select className="in" value={f.owner_id} onChange={e => setF({ ...f, owner_id: e.target.value })}><option value="">Me</option>{(L?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label className="fld"><span>Lead Time (Days)</span><input className="in" value={f.lead_days} onChange={e => setF({ ...f, lead_days: e.target.value })} /></label>
        <label className="fld"><span>Unit Cost (if not in stock)</span><input className="in" value={f.unit_cost} onChange={e => setF({ ...f, unit_cost: e.target.value })} /></label>
        <label className="fld wide"><span>Description</span><input className="in" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
        <div className="fld wide"><span>Compliance Tags</span><div>{(L?.tags ?? []).map((t: string) => <label key={t} className="chkl"><input type="checkbox" checked={f.tags.includes(t)} onChange={() => toggleTag(t)} /><span>{t}</span></label>)}</div></div></div>
        <div className="tw"><table className="rp"><thead><tr><th>Maker</th><th>Maker Part No.</th><th>Supplier</th><th>Status</th><th>Preferred</th><th></th></tr></thead><tbody>
          {f.makers.map((m: any, i: number) => { const set = (k: string, v: any) => setF({ ...f, makers: f.makers.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) }); return <tr key={i}>
            <td><input className="in" value={m.maker ?? ''} onChange={e => set('maker', e.target.value)} /></td><td><input className="in mono" value={m.maker_part ?? ''} onChange={e => set('maker_part', e.target.value)} /></td>
            <td><select className="in" value={m.supplier_id ?? ''} onChange={e => set('supplier_id', e.target.value)}><option value="">—</option>{(L?.suppliers ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></td>
            <td><select className="in" value={m.status ?? 'approved'} onChange={e => set('status', e.target.value)}><option value="approved">Approved</option><option value="trial">On Trial</option><option value="blocked">Blocked</option></select></td>
            <td><input type="checkbox" checked={!!m.preferred} onChange={e => set('preferred', e.target.checked)} /></td><td><button className="btn" onClick={() => setF({ ...f, makers: f.makers.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>; })}
          <tr><td colSpan={6}><button className="btn" onClick={() => setF({ ...f, makers: [...f.makers, { maker: '', status: 'approved' }] })}>Add Maker</button></td></tr></tbody></table></div>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/plm/parts/' + f.id, f) : send('POST', '/api/plm/parts', f), 'Part saved')}>Save</button></div></div></div>}
      {sel && one && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{one.number} · {one.name}</h2>
        <p className="note"><Pill s={one.lifecycle} /> Rev {one.revision} · {one.make_buy === 'buy' ? 'bought out' : 'made by us'}{one.item ? ` · stock item ${one.item}` : ''}{one.owner ? ` · owner ${one.owner}` : ''}{one.cost != null ? ` · cost ${rs(one.cost)}` : ''}{one.lead_days != null ? ` · lead ${one.lead_days} days` : ''}{(one.tags || []).length ? ` · ${one.tags.join(', ')}` : ''}</p>
        {one.description && <p className="note">{one.description}</p>}
        {one.makers.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Maker</th><th>Part No.</th><th>Supplier</th><th>Status</th></tr></thead><tbody>{one.makers.map((m: any) => <tr key={m.line_no}><td>{m.maker}{m.preferred ? <span className="pill ok">Preferred</span> : null}</td><td className="mono">{m.maker_part ?? ''}</td><td>{m.supplier ?? ''}</td><td>{m.status}</td></tr>)}</tbody></table></div>}
        <h3 className="sub">Revisions and Lifecycle</h3><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Rev</th><th>State</th><th>What</th><th>By</th></tr></thead><tbody>{one.revisions.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.on_date)}</td><td>{r.rev}</td><td><Pill s={r.lifecycle} /></td><td>{r.note}{r.eco ? <small>{r.eco}</small> : null}</td><td>{r.by_user ?? ''}</td></tr>)}</tbody></table></div>
        <h3 className="sub">BOM Revisions</h3><div className="tw"><table className="rp"><thead><tr><th>Rev</th><th>Status</th><th className="num">Lines</th><th>Released</th><th>Manufacturing BOM</th></tr></thead><tbody>{one.boms.length ? one.boms.map((b: any) => <tr key={b.id} {...row(() => { keep('bom', b.id); go('PLB1'); })}><td>{b.rev}</td><td><Pill s={b.status} />{b.eco ? <small>{b.eco}</small> : null}</td><td className="num">{b.lines}</td><td>{ddmmyyyy(b.released_on)}</td><td>{b.mfg_bom ?? ''}</td></tr>) : <tr><td colSpan={5} className="empty">No BOM yet.</td></tr>}</tbody></table></div>
        <h3 className="sub">Drawings and Documents</h3><div className="tw"><table className="rp"><tbody>{one.docs.length ? one.docs.map((d: any) => <tr key={d.id} {...row(() => { keep('doc', d.id); go('PLF1'); })}><td className="mono">{d.number}</td><td>{d.title}<small>{DKIND[d.kind]}</small></td><td>Rev {d.rev}</td><td><Pill s={d.status === 'draft' ? 'draft' : d.status} />{d.checked_out_by ? <small>Out with {d.checked_out_by}</small> : null}</td></tr>) : <tr><td className="empty">No documents.</td></tr>}</tbody></table></div>
        <h3 className="sub">Changes</h3><div className="tw"><table className="rp"><tbody>{[...one.ecos.map((e: any) => ({ ...e, code: 'PLE1', k: 'eco' })), ...one.ecrs.map((e: any) => ({ ...e, code: 'PLR1', k: 'ecr' }))].map((e: any) => <tr key={e.id} {...row(() => { keep(e.k, e.id); go(e.code); })}><td className="mono">{e.number}</td><td>{e.title}<small>{EKIND[e.kind] ?? RKIND[e.kind]}</small></td><td><Pill s={e.status} /></td><td>{ddmmyyyy(e.applied_on ?? e.created_on)}</td></tr>)}
          {!one.ecos.length && !one.ecrs.length && <tr><td className="empty">No change requests or orders.</td></tr>}</tbody></table></div>
        <h3 className="sub">Where Used</h3><div className="tw"><table className="rp"><tbody>{one.where_used.length ? one.where_used.map((w: any, i: number) => <tr key={i}><td>{'› '.repeat(w.lvl)}<span className="mono">{w.number}</span> {w.name}</td><td>Rev {w.rev}</td><td><Pill s={w.status} /></td><td className="num">{qn(w.qty)}</td></tr>) : <tr><td className="empty">Not used in any BOM.</td></tr>}</tbody></table></div>
        <Err msg={msg} />
        <div className="foot">{one.lifecycle !== 'released' && one.lifecycle !== 'obsolete' && ['concept', 'design', 'prototype'].filter(s => s !== one.lifecycle).map(s => <button key={s} className="btn" onClick={() => run(() => send('POST', `/api/plm/parts/${one.id}/lifecycle`, { to: s }), `Moved to ${LIFE[s]}`, false)}>To {LIFE[s]}</button>)}
          <button className="btn" onClick={() => { keep('new_eco_part', one.id); go('PLE1'); }}>Start Change Order</button><button className="btn" onClick={() => { keep('new_ecr_part', one.id); go('PLR1'); }}>Raise Change Request</button>
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => edit(one)} disabled={one.lifecycle === 'obsolete'}>Edit</button></div></div></div>}</div>
  </>;
}

// ---------- BOM line editor (PLB1 and the change order redline) ----------
function PlmLines({ lines, setLines, parts, parent, readOnly }: { lines: any[]; setLines: (l: any[]) => void; parts?: any[]; parent: string; readOnly?: boolean }) {
  const set = (i: number, k: string, v: any) => setLines(lines.map((x, j) => j === i ? { ...x, [k]: v } : x));
  return <div className="tw"><table className="rp"><thead><tr><th>#</th><th>Part</th><th className="num">Qty</th><th className="num">Wastage %</th><th>Position / Ref.</th>{!readOnly && <th></th>}</tr></thead><tbody>
    {lines.map((l, i) => <tr key={i}><td>{i + 1}</td>
      <td>{readOnly ? <><span className="mono">{l.number}</span> {l.name}{l.lifecycle && l.lifecycle !== 'released' ? <Pill s={l.lifecycle} /> : null}</> : <select className="in" value={l.part_id} onChange={e => set(i, 'part_id', e.target.value)}><PartOpt list={(parts ?? []).filter(p => p.id !== parent)} none="Choose part" skip={['obsolete']} /></select>}</td>
      <td className="num">{readOnly ? qn(l.qty) : <input className="in num" value={l.qty} onChange={e => set(i, 'qty', e.target.value)} />}</td>
      <td className="num">{readOnly ? (l.wastage_pct || '') : <input className="in num" value={l.wastage_pct ?? ''} onChange={e => set(i, 'wastage_pct', e.target.value)} />}</td>
      <td>{readOnly ? (l.ref_des ?? '') : <input className="in" value={l.ref_des ?? ''} onChange={e => set(i, 'ref_des', e.target.value)} />}</td>
      {!readOnly && <td><button className="btn" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</button></td>}</tr>)}
    {!readOnly && <tr><td colSpan={6}><button className="btn" onClick={() => setLines([...lines, { part_id: '', qty: 1, wastage_pct: '' }])}>Add Line</button></td></tr>}</tbody></table></div>;
}

// ---------- PLB1 ----------
function PlmBoms({ toast, go }: Ctx) {
  const L = useLists(); const [part, setPart] = useState(''); const { data: bs, reload } = useLoad<any[]>('/api/plm/boms' + (part ? '?part_id=' + part : ''));
  const [sel, setSel] = useState<string | null>(pick('bom') || null); const { data: b, reload: r1 } = useLoad<any>(sel ? '/api/plm/boms/' + sel : null);
  const [lines, setLines] = useState<any[]>([]); const [outQty, setOut] = useState<any>(1); const [msg, setMsg] = useState(''); const [nw, setNw] = useState<any>(null); const [cmp, setCmp] = useState(''); const [tree, setTree] = useState(false);
  const { data: cd } = useLoad<any>(sel && cmp ? `/api/plm/boms/compare?a=${cmp}&b=${sel}` : null); const { data: td } = useLoad<any>(sel && tree ? `/api/plm/boms/${sel}/tree` : null);
  useEffect(() => { keep('bom', ''); }, []);
  useEffect(() => { if (b) { setLines(b.lines.map((l: any) => ({ ...l }))); setOut(b.output_qty); setCmp(''); setTree(false); } }, [b]);
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { const r = await fn(); toast(m); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } };
  const can = b && (b.status === 'draft' || b.status === 'review');
  return <>
    <Head title="BOM Revisions" text="Engineering BOMs kept as revisions. A draft is edited freely; a part's first BOM is released here, later revisions through a change order. Released revisions go to manufacturing when the part has a stock item.">
      <button className="btn" onClick={() => b && csv(`BOM ${b.part_number} rev ${b.rev}`, [['Line', 'Part No.', 'Name', 'Qty', 'Wastage %', 'Position', 'Unit Cost', 'Cost'], ...b.lines.map((l: any) => [l.line_no, l.number, l.name, l.qty, l.wastage_pct, l.ref_des ?? '', l.unit_cost ?? '', l.cost ?? ''])])} disabled={!b}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setNw({ part_id: part, copy_from: '' }); }}>New BOM</button></Head>
    <div className="fg"><label className="fld"><span>Part</span><select className="in" value={part} onChange={e => setPart(e.target.value)}><PartOpt list={L?.parts} none="All parts" /></select></label></div>
    <div className={'ent' + (nw || (sel && b) ? ' plm' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Revisions</h2><div className="tw"><table className="rp"><thead><tr><th>Part</th><th>Rev</th><th>Status</th><th className="num">Lines</th><th>Released</th></tr></thead>
      <tbody>{bs?.length ? bs.map(x => <tr key={x.id} {...row(() => { setNw(null); setMsg(''); setSel(x.id); })}><td className="mono">{x.part_number}<small>{x.part_name}</small></td><td>{x.rev}</td><td><Pill s={x.status} />{x.eco ? <small>{x.eco}</small> : null}</td><td className="num">{x.lines}</td><td>{ddmmyyyy(x.released_on)}<small>{x.mfg_bom ?? ''}</small></td></tr>)
        : <tr><td colSpan={5} className="empty">{bs ? 'No BOMs yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {nw && <div className="col view"><div className="cd"><h2 data-sn="2">New BOM Revision</h2><div className="fg">
        <label className="fld"><span>Part This Makes</span><select className="in" autoFocus value={nw.part_id} onChange={e => setNw({ ...nw, part_id: e.target.value })}><PartOpt list={L?.parts} none="Choose" skip={['obsolete']} /></select></label>
        <label className="fld"><span>Copy From</span><select className="in" value={nw.copy_from} onChange={e => setNw({ ...nw, copy_from: e.target.value })}><option value="">Start empty</option>{(bs ?? []).map(x => <option key={x.id} value={x.id}>{x.part_number} rev {x.rev}</option>)}</select></label></div>
        <p className="note">A released part gets new revisions through a change order (Changes › Change Orders).</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setNw(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/plm/boms', { ...nw, lines: [] }), 'Draft made').then((r: any) => { if (r) { setNw(null); setSel(r.id); } })}>Make Draft</button></div></div></div>}
      {sel && b && !nw && <div className="col view"><div className="cd"><h2 data-sn="3">{b.part_number} · Rev {b.rev}</h2>
        <p className="note"><Pill s={b.status} /> {b.part_name}{b.eco_number ? ` · ${b.eco_number}` : ''}{b.released_on ? ` · released ${ddmmyyyy(b.released_on)}` : ''}{b.mfg_bom ? ` · manufacturing BOM ${b.mfg_bom}` : ''} · cost per unit {rs(b.cost)}{b.cost_missing ? ` (${b.cost_missing} part${b.cost_missing > 1 ? 's' : ''} without cost)` : ''}</p>
        {can && <div className="fg"><label className="fld"><span>Makes (Quantity)</span><input className="in" value={outQty} onChange={e => setOut(e.target.value)} /></label></div>}
        <PlmLines lines={lines} setLines={setLines} parts={L?.parts} parent={b.part_id} readOnly={!can} />
        {!can && <div className="tw"><table className="rp"><thead><tr><th>Part</th><th className="num">Unit Cost</th><th className="num">Cost per Unit Made</th></tr></thead><tbody>{b.lines.map((l: any) => <tr key={l.line_no}><td className="mono">{l.number}</td><td className="num">{rs(l.unit_cost)}</td><td className="num">{rs(l.cost)}</td></tr>)}</tbody></table></div>}
        <div className="fg"><label className="fld"><span>Compare With</span><select className="in" value={cmp} onChange={e => setCmp(e.target.value)}><option value="">—</option>{b.others.map((o: any) => <option key={o.id} value={o.id}>Rev {o.rev} ({STATE[o.status]?.[0]})</option>)}</select></label>
          <label className="chkl"><input type="checkbox" checked={tree} onChange={e => setTree(e.target.checked)} /><span>Show every level</span></label></div>
        {cd && <div className="tw"><table className="rp"><thead><tr><th>Part</th><th>Change</th><th className="num">Rev {cd.a.rev}</th><th className="num">Rev {cd.b.rev}</th></tr></thead><tbody>{cd.lines.map((l: any) => <tr key={l.part_id}><td className="mono">{l.number}<small>{l.name}</small></td><td><Pill s={l.change} /></td><td className="num">{qn(l.old_qty)}</td><td className="num">{qn(l.new_qty)}</td></tr>)}
          <tr className="tot"><td>Cost per unit</td><td></td><td className="num">{rs(cd.a.cost)}</td><td className="num">{rs(cd.b.cost)}<small>{cd.cost_change >= 0 ? '+' : ''}{rs(cd.cost_change)}</small></td></tr></tbody></table></div>}
        {td && <div className="tw"><table className="rp"><thead><tr><th>Level</th><th>Part</th><th className="num">Qty per Unit</th></tr></thead><tbody>{td.rows.map((r: any, i: number) => <tr key={i}><td>{r.level}</td><td>{'· '.repeat(r.level - 1)}<span className="mono">{r.number}</span> {r.name}</td><td className="num">{qn(r.qty)} {r.uom}</td></tr>)}</tbody></table></div>}
        <Err msg={msg} />
        <div className="foot">{can && !b.eco_id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/plm/boms/' + b.id), 'Draft deleted').then(() => setSel(null))}>Delete Draft</button>}
          {can && !b.eco_id && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/boms/${b.id}/release`, {}), `Rev ${b.rev} released`).then((r: any) => r?.notes?.length && setMsg(r.notes.join('. ')))}>Release</button>}
          {b.eco_id && <button className="btn" onClick={() => { keep('eco', b.eco_id); go('PLE1'); }}>Open {b.eco_number}</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>{can && <button className="btn p" onClick={() => run(() => send('PUT', '/api/plm/boms/' + b.id, { output_qty: outQty, lines, note: b.note }), 'BOM saved')}>Save</button>}</div></div></div>}</div>
  </>;
}

// ---------- PLW1 ----------
function PlmWhereUsed(_: Ctx) {
  const L = useLists(); const [p, setP] = useState(''); const { data } = useLoad<any>(p ? '/api/plm/where-used/' + p : null);
  return <>
    <Head title="Where Used" text="Every assembly a part goes into, level by level up to the finished products. Use it before changing or dropping a part." />
    <div className="fg"><label className="fld"><span>Part</span><select className="in" autoFocus value={p} onChange={e => setP(e.target.value)}><PartOpt list={L?.parts} none="Choose a part" /></select></label></div>
    <div className="cd"><h2 data-sn="1">{data ? `${data.part.number} · ${data.part.name}` : 'Used In'}</h2><div className="tw"><table className="rp"><thead><tr><th>Level</th><th>Assembly</th><th>Rev</th><th>Status</th><th>Lifecycle</th><th className="num">Qty</th><th>Of</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((r: any, i: number) => <tr key={i}><td>{r.lvl}</td><td>{'› '.repeat(r.lvl - 1)}<span className="mono">{r.number}</span> {r.name}</td><td>{r.rev}</td><td><Pill s={r.status} /></td><td><Pill s={r.lifecycle} /></td><td className="num">{qn(r.qty)}</td><td className="mono">{r.child_number}</td></tr>)
        : <tr><td colSpan={7} className="empty">{p ? (data ? 'Not used in any BOM.' : 'Loading…') : 'Choose a part.'}</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- PLF1 ----------
function PlmDocs({ toast }: Ctx) {
  const L = useLists(); const [q, setQ] = useState(''); const { data: ds, reload } = useLoad<any[]>('/api/plm/docs?q=' + encodeURIComponent(q));
  const [sel, setSel] = useState<string | null>(pick('doc') || null); const { data: d, reload: r1 } = useLoad<any>(sel ? '/api/plm/docs/' + sel : null);
  const [f, setF] = useState<any>(null); const [up, setUp] = useState<any>({ file: null, note: '', keep: false }); const [msg, setMsg] = useState('');
  useEffect(() => { keep('doc', ''); }, []);
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { const r = await fn(); toast(m); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } };
  const withFile = async (file: File | null) => file ? { file: await b64(file), file_name: file.name } : {};
  return <>
    <Head title="Drawings and Documents" text="Drawings, specifications, CAD files, datasheets and test reports on each part, with a revision letter and every uploaded file kept. Check a document out before working on it; release freezes it.">
      <button className="btn" onClick={() => ds && csv('PLM documents', [['Number', 'Title', 'Kind', 'Rev', 'Status', 'Part', 'Versions', 'Checked Out By'], ...ds.map(x => [x.number, x.title, DKIND[x.kind], x.rev, x.status, x.part_number ?? '', x.versions, x.checked_out_by ?? ''])])} disabled={!ds}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ title: '', kind: 'drawing', part_id: '', number: '', note: '', file: null }); }}>New Document</button></Head>
    <div className="fg"><label className="fld"><span>Search</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Number, title or part" /></label></div>
    <div className={'ent' + (f || (sel && d) ? ' plm' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Documents</h2><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Kind</th><th>Rev</th><th>Status</th><th>Part</th><th>Last File</th></tr></thead>
      <tbody>{ds?.length ? ds.map(x => <tr key={x.id} {...row(() => { setF(null); setMsg(''); setSel(x.id); })}><td className="mono">{x.number}<small>{x.title}</small></td><td>{DKIND[x.kind]}</td><td>{x.rev}</td>
        <td><Pill s={x.status} />{x.checked_out_by ? <small>Out with {x.mine ? 'you' : x.checked_out_by}</small> : null}{x.eco ? <small>{x.eco}</small> : null}</td><td className="mono">{x.part_number ?? ''}</td><td>{ddmmyyyy(x.last_on)}<small>{x.versions} version{x.versions === 1 ? '' : 's'}</small></td></tr>)
        : <tr><td colSpan={6} className="empty">{ds ? 'No documents yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Document</h2><div className="fg">
        <label className="fld"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(DKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Part</span><select className="in" value={f.part_id} onChange={e => setF({ ...f, part_id: e.target.value })}><PartOpt list={L?.parts} none="—" /></select></label>
        <label className="fld"><span>Number (blank = next in series)</span><input className="in mono" value={f.number} onChange={e => setF({ ...f, number: e.target.value })} /></label>
        <label className="fld wide"><span>File (up to 10 MB)</span><input className="in" type="file" onChange={e => setF({ ...f, file: e.target.files?.[0] ?? null })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={async () => { const x = await run(async () => send('POST', '/api/plm/docs', { ...f, file: undefined, ...(await withFile(f.file)) }), 'Document saved'); if (x) { setF(null); setSel(x.id); } }}>Save</button></div></div></div>}
      {sel && d && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{d.number} · Rev {d.rev}</h2>
        <p className="note"><Pill s={d.status} /> {d.title} · {DKIND[d.kind]}{d.part_number ? ` · part ${d.part_number}` : ''}{d.checked_out_name ? ` · checked out by ${d.checked_out_name}` : ''}{d.eco_number ? ` · in ${d.eco_number}` : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Version</th><th>Rev</th><th>File</th><th>Note</th><th>By</th><th>When</th></tr></thead><tbody>{d.files.length ? d.files.map((x: any) => <tr key={x.version}><td>{x.version}</td><td>{x.rev}</td><td><a href={`/api/plm/docs/${d.id}/files/${x.version}`}>{x.file_name}</a><small>{Math.ceil(x.size / 1024)} KB</small></td><td>{x.note ?? ''}</td><td>{x.by_user ?? ''}</td><td>{x.at}</td></tr>)
          : <tr><td colSpan={6} className="empty">No file yet.</td></tr>}</tbody></table></div>
        {d.status === 'draft' && <div className="fg"><label className="fld wide"><span>Check In a New File</span><input className="in" type="file" onChange={e => setUp({ ...up, file: e.target.files?.[0] ?? null })} /></label>
          <label className="fld"><span>What Changed</span><input className="in" value={up.note} onChange={e => setUp({ ...up, note: e.target.value })} /></label>
          <label className="chkl"><input type="checkbox" checked={up.keep} onChange={e => setUp({ ...up, keep: e.target.checked })} /><span>Keep checked out</span></label></div>}
        <Err msg={msg} />
        <div className="foot">{d.status === 'draft' && !d.checked_out_by && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/docs/${d.id}/checkout`), 'Checked out to you')}>Check Out</button>}
          {d.checked_out_by && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/docs/${d.id}/undo-checkout`), 'Check-out undone')}>Undo Check-out</button>}
          {d.status === 'draft' && !d.eco_id && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/docs/${d.id}/release`), `Rev ${d.rev} released`)}>Release</button>}
          {d.status === 'released' && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/docs/${d.id}/revise`), 'New revision started')}>Revise</button>}
          {d.status !== 'obsolete' && !d.eco_id && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/docs/${d.id}/obsolete`), 'Made obsolete')}>Make Obsolete</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {d.status === 'draft' && <button className="btn p" disabled={!up.file} onClick={async () => { const r = await run(async () => send('POST', `/api/plm/docs/${d.id}/files`, { note: up.note, keep: up.keep, ...(await withFile(up.file)) }), 'File checked in'); if (r) setUp({ file: null, note: '', keep: false }); }}>Check In</button>}</div></div></div>}</div>
  </>;
}

// ---------- PLR1 ----------
function PlmRequests({ toast, go }: Ctx) {
  const L = useLists(); const [st, setSt] = useState('new'); const { data: rs0, reload } = useLoad<any[]>('/api/plm/ecrs' + (st ? '?status=' + st : ''));
  const [f, setF] = useState<any>(() => { const p = pick('new_ecr_part'); return p ? { title: '', problem: '', kind: 'improvement', priority: 'normal', part_id: p, source_ref: '' } : null; });
  const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({ note: '', kind: 'bom' }); const [msg, setMsg] = useState('');
  useEffect(() => { keep('new_ecr_part', ''); const k = pick('ecr'); if (k) { setSt(''); keep('ecr', ''); setSel({ id: k }); } }, []);
  useEffect(() => { if (sel && rs0) { const r = rs0.find(y => y.id === sel.id); if (r && r !== sel) setSel(r); } }, [rs0]);
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { const r = await fn(); toast(m); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Change Requests" text="Anyone can raise a problem or an idea on a part: a field failure, a cheaper material, a customer or supplier change. Engineering accepts or rejects it, or turns it into a change order.">
      <button className="btn" onClick={() => rs0 && csv('Change requests', [['Number', 'Title', 'Kind', 'Priority', 'Part', 'Status', 'Raised By', 'Date', 'Change Order'], ...rs0.map(r => [r.number, r.title, RKIND[r.kind], r.priority, r.part_number ?? '', r.status, r.raised_by ?? '', r.created_on, r.eco ?? ''])])} disabled={!rs0}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ title: '', problem: '', kind: 'improvement', priority: 'normal', part_id: '', source_ref: '' }); }}>Raise Request</button></Head>
    <div className="cd"><div className="tabs">{[['new', 'New'], ['accepted', 'Accepted'], ['converted', 'Change Orders'], ['rejected', 'Rejected'], ['', 'All']].map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={k === st ? 'on' : ''} onClick={() => setSt(k)}>{n}</button>)}</div></div>
    <div className={'ent' + (f || sel?.number ? ' plm' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Requests</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>What</th><th>Part</th><th>Priority</th><th>Status</th><th>Raised</th></tr></thead>
      <tbody>{rs0?.length ? rs0.map(r => <tr key={r.id} {...row(() => { setF(null); setMsg(''); setSel(r); setX({ note: '', kind: 'bom' }); })}><td className="mono">{r.number}</td><td>{r.title}<small>{RKIND[r.kind]}{r.source_ref ? ` · ${r.source_ref}` : ''}</small></td><td className="mono">{r.part_number ?? ''}</td>
        <td><Pill s={r.priority} /></td><td><Pill s={r.status} />{r.eco ? <small>{r.eco}</small> : null}</td><td>{ddmmyyyy(r.created_on)}<small>{r.raised_by ?? ''}</small></td></tr>)
        : <tr><td colSpan={6} className="empty">{rs0 ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Raise a Change Request</h2><div className="fg">
        <label className="fld wide"><span>What Should Change</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Part</span><select className="in" value={f.part_id} onChange={e => setF({ ...f, part_id: e.target.value })}><PartOpt list={L?.parts} none="—" /></select></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(RKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Priority</span><select className="in" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}>{Object.entries(PRIO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From (Complaint, CAPA, Customer Ref.)</span><input className="in" value={f.source_ref} onChange={e => setF({ ...f, source_ref: e.target.value })} /></label>
        <label className="fld wide"><span>Problem or Idea in Detail</span><textarea className="in" rows={4} value={f.problem} onChange={e => setF({ ...f, problem: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={async () => { if (await run(() => send('POST', '/api/plm/ecrs', f), 'Change request raised')) setF(null); }}>Save</button></div></div></div>}
      {sel?.number && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{sel.number} · {sel.title}</h2>
        <p className="note"><Pill s={sel.status} /> {RKIND[sel.kind]} · {PRIO[sel.priority]} priority{sel.part_number ? ` · part ${sel.part_number}` : ''} · raised by {sel.raised_by ?? '—'} on {ddmmyyyy(sel.created_on)}</p>
        {sel.problem && <p className="note">{sel.problem}</p>}{sel.decision && <p className="note">Decision: {sel.decision}</p>}
        {sel.status !== 'converted' && sel.status !== 'rejected' && <div className="fg"><label className="fld wide"><span>Note (needed to reject)</span><input className="in" value={x.note} onChange={e => setX({ ...x, note: e.target.value })} /></label>
          <label className="fld"><span>Change Order Kind</span><select className="in" value={x.kind} onChange={e => setX({ ...x, kind: e.target.value })}>{['bom', 'lifecycle', 'obsolete'].map(k => <option key={k} value={k}>{EKIND[k]}</option>)}</select></label>
          {x.kind === 'lifecycle' && <label className="fld"><span>Move To</span><select className="in" value={x.to_state ?? ''} onChange={e => setX({ ...x, to_state: e.target.value })}><option value="">Choose</option>{Object.entries(LIFE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}</div>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'new' && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/ecrs/${sel.id}/decide`, { decision: 'accept', note: x.note }), 'Accepted')}>Accept</button>}
          {['new', 'accepted'].includes(sel.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/ecrs/${sel.id}/decide`, { decision: 'reject', note: x.note }), 'Rejected')}>Reject</button>}
          {sel.status === 'rejected' && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/ecrs/${sel.id}/decide`, { decision: 'reopen' }), 'Reopened')}>Reopen</button>}
          {sel.eco_id && <button className="btn" onClick={() => { keep('eco', sel.eco_id); go('PLE1'); }}>Open {sel.eco}</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {['new', 'accepted'].includes(sel.status) && <button className="btn p" onClick={async () => { const r = await run(() => send('POST', `/api/plm/ecrs/${sel.id}/convert`, { kind: x.kind, to_state: x.to_state }), 'Change order made'); if (r) { keep('eco', r.id); go('PLE1'); } }}>Make Change Order</button>}</div></div></div>}</div>
  </>;
}

// ---------- PLE1 ----------
const blankEco = (part = '') => ({ kind: 'bom', part_id: part, doc_id: '', to_state: '', retire: false, title: '', reason: '', priority: 'normal', due_on: '', effective_on: '', disposition: 'use_up', move_orders: true, update_cost: true, annual_qty: '', owner_id: '' });
function PlmOrders({ toast, go }: Ctx) {
  const L = useLists(); const [flt, setFlt] = useState('open'); const { data: es, reload } = useLoad<any[]>('/api/plm/ecos' + (flt === 'mine' ? '?mine=1' : ['applied', 'cancelled'].includes(flt) ? '?status=' + flt : ''));
  const { data: docs } = useLoad<any[]>('/api/plm/docs');
  const [f, setF] = useState<any>(() => { const p = pick('new_eco_part'); return p ? blankEco(p) : null; });
  const [sel, setSel] = useState<string | null>(pick('eco') || null); const { data: e, reload: r1 } = useLoad<any>(sel ? '/api/plm/ecos/' + sel : null);
  const [lines, setLines] = useState<any[]>([]); const [ed, setEd] = useState<any>(null); const [note, setNote] = useState(''); const [msg, setMsg] = useState('');
  useEffect(() => { keep('new_eco_part', ''); keep('eco', ''); }, []);
  useEffect(() => { if (e) { setLines((e.new_bom?.lines ?? []).map((l: any) => ({ ...l }))); setEd({ ...blankEco(), ...Object.fromEntries(Object.entries(e).filter(([k]) => k in blankEco()).map(([k, v]) => [k, v ?? ''])) }); setNote(''); } }, [e]);
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { const r = await fn(); toast(m); reload(); r1(); return r; } catch (x: any) { setMsg(x.message); } };
  const shown = (es ?? []).filter(x => flt === 'open' ? !['applied', 'cancelled'].includes(x.status) : true);
  const saveAll = async () => { if (e.kind === 'bom' && e.new_bom && e.can.edit) await send('PUT', '/api/plm/boms/' + e.new_bom_id, { output_qty: e.new_bom.output_qty, lines, note: e.new_bom.note }); return send('PUT', '/api/plm/ecos/' + e.id, ed); };
  return <>
    <Head title="Change Orders" text="Engineering change orders: a new BOM revision edited inside the order, a document revision, a lifecycle move or making a part obsolete. Each goes through its stages and approvers, then is applied from its effective date.">
      <button className="btn" onClick={() => es && csv('Change orders', [['Number', 'Title', 'Kind', 'Part', 'Status', 'Stage', 'Due', 'Effective', 'Applied', 'Owner'], ...es.map(x => [x.number, x.title, EKIND[x.kind], x.part_number ?? x.doc_number ?? '', x.status, x.stage ?? '', x.due_on ?? '', x.effective_on ?? '', x.applied_on ?? '', x.owner ?? ''])])} disabled={!es}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF(blankEco()); }}>New Change Order</button></Head>
    <div className="cd"><div className="tabs">{[['open', 'Open'], ['mine', 'Waiting for Me'], ['applied', 'Applied'], ['cancelled', 'Cancelled'], ['all', 'All']].map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={k === flt ? 'on' : ''} onClick={() => setFlt(k)}>{n}</button>)}</div></div>
    <div className={'ent' + (f || (sel && e) ? ' plm' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Change Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Title</th><th>Kind</th><th>Stage</th><th>Due</th></tr></thead>
      <tbody>{shown.length ? shown.map(x => <tr key={x.id} {...row(() => { setF(null); setMsg(''); setSel(x.id); })}><td className="mono">{x.number}<small>{x.part_number ?? x.doc_number ?? ''}{x.new_rev && x.kind !== 'lifecycle' && x.kind !== 'obsolete' ? ` ${x.old_rev ?? '—'} → ${x.new_rev}` : ''}</small></td>
        <td>{x.title}{x.ecr ? <small>From {x.ecr}</small> : null}</td><td>{EKIND[x.kind]}<small><Pill s={x.priority} /></small></td><td>{['in_review', 'draft'].includes(x.status) ? x.stage : <Pill s={x.status} />}{x.waiting_me ? <span className="pill warn">You</span> : null}</td>
        <td className={x.overdue ? 'neg-t' : ''}>{ddmmyyyy(x.due_on)}{x.effective_on ? <small>From {ddmmyyyy(x.effective_on)}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{es ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Change Order</h2><div className="fg">
        <label className="fld"><span>Kind of Change</span><select className="in" autoFocus value={f.kind} onChange={ev => setF({ ...f, kind: ev.target.value })}>{Object.entries(EKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {f.kind !== 'document' && <label className="fld"><span>Part</span><select className="in" value={f.part_id} onChange={ev => setF({ ...f, part_id: ev.target.value })}><PartOpt list={L?.parts} none="Choose" skip={f.kind === 'lifecycle' ? [] : ['obsolete']} /></select></label>}
        {f.kind === 'document' && <label className="fld"><span>Document</span><select className="in" value={f.doc_id} onChange={ev => setF({ ...f, doc_id: ev.target.value })}><option value="">Choose</option>{(docs ?? []).filter(d => d.status !== 'obsolete' && !d.eco).map(d => <option key={d.id} value={d.id}>{d.number} rev {d.rev} · {d.title}</option>)}</select></label>}
        {f.kind === 'document' && <label className="chkl"><input type="checkbox" checked={f.retire} onChange={ev => setF({ ...f, retire: ev.target.checked })} /><span>Retire the document (no new revision)</span></label>}
        {f.kind === 'lifecycle' && <label className="fld"><span>Move To</span><select className="in" value={f.to_state} onChange={ev => setF({ ...f, to_state: ev.target.value })}><option value="">Choose</option>{Object.entries(LIFE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
        <label className="fld wide"><span>Title</span><input className="in" value={f.title} onChange={ev => setF({ ...f, title: ev.target.value })} /></label>
        <label className="fld"><span>Priority</span><select className="in" value={f.priority} onChange={ev => setF({ ...f, priority: ev.target.value })}>{Object.entries(PRIO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Due By</span><DateInput className="in" value={f.due_on} onChange={ev => setF({ ...f, due_on: ev.target.value })} /></label>
        <label className="fld wide"><span>Reason</span><textarea className="in" rows={3} value={f.reason} onChange={ev => setF({ ...f, reason: ev.target.value })} /></label></div>
        <p className="note">{f.kind === 'bom' ? 'A new BOM revision is copied from the released one; edit it inside the change order.' : f.kind === 'document' ? 'The document gets the next revision letter as a draft: upload the new file, then send the order for review.' : 'The part changes state when the order is applied.'}</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={async () => { const r = await run(() => send('POST', '/api/plm/ecos', f), 'Change order made'); if (r) { setF(null); setSel(r.id); } }}>Make Change Order</button></div></div></div>}
      {sel && e && ed && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{e.number} · {e.title}</h2>
        <p className="note"><Pill s={e.status} /> {EKIND[e.kind]}{e.part ? ` · ${e.part.number} ${e.part.name}` : ''}{e.doc ? ` · ${e.doc.number}` : ''}{e.old_rev || e.new_rev ? ` · rev ${e.old_rev ?? '—'} → ${e.new_rev}` : ''}{e.to_state ? ` · to ${LIFE[e.to_state]}` : ''}{e.ecr ? ` · from ${e.ecr.number}` : ''} · made by {e.created_by_name ?? '—'}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Stage</th><th>Approval</th><th>Approvers</th><th></th></tr></thead><tbody>{e.stages.map((s: any) => <tr key={s.id}><td>{s.seq}. {s.name}</td><td>{RULE[s.rule].split(' (')[0]}</td><td>{s.approver_names.join(', ') || (s.rule === 'none' ? '' : 'Anyone who may edit')}</td><td><Pill s={s.state} /></td></tr>)}</tbody></table></div>
        {e.stage && e.status === 'in_review' && e.stage.waiting.length > 0 && <p className="note">Waiting for: {e.stage.waiting.join(', ')}</p>}
        {e.result && <p className="note">Applied {ddmmyyyy(e.applied_on)} by {e.applied_by_name}{e.result.mfg_bom ? ` · manufacturing BOM ${e.result.mfg_bom}` : ''}{e.result.moved_orders?.length ? ` · orders moved: ${e.result.moved_orders.join(', ')}` : ''}{e.result.std_cost != null ? ` · standard cost ${rs(e.result.std_cost)}` : ''}{e.result.notes?.length ? ` · ${e.result.notes.join('. ')}` : ''}</p>}
        <div className="fg">
          <label className="fld wide"><span>Title</span><input className="in" disabled={!e.can.edit} value={ed.title} onChange={ev => setEd({ ...ed, title: ev.target.value })} /></label>
          <label className="fld"><span>Priority</span><select className="in" disabled={!e.can.edit} value={ed.priority} onChange={ev => setEd({ ...ed, priority: ev.target.value })}>{Object.entries(PRIO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Owner</span><select className="in" disabled={!e.can.edit} value={ed.owner_id} onChange={ev => setEd({ ...ed, owner_id: ev.target.value })}>{(L?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="fld"><span>Due By</span><DateInput className="in" disabled={!e.can.edit} value={ed.due_on} onChange={ev => setEd({ ...ed, due_on: ev.target.value })} /></label>
          <label className="fld"><span>Effective From (blank = on approval)</span><DateInput className="in" disabled={!e.can.edit} value={ed.effective_on} onChange={ev => setEd({ ...ed, effective_on: ev.target.value })} /></label>
          {e.kind !== 'document' && e.kind !== 'lifecycle' && <label className="fld"><span>Old Stock</span><select className="in" disabled={!e.can.edit} value={ed.disposition} onChange={ev => setEd({ ...ed, disposition: ev.target.value })}>{Object.entries(DISP).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
          {e.kind === 'bom' && <><label className="fld"><span>Yearly Quantity (blank = last 12 months' orders)</span><input className="in" disabled={!e.can.edit} value={ed.annual_qty} onChange={ev => setEd({ ...ed, annual_qty: ev.target.value })} /></label>
            <label className="chkl"><input type="checkbox" disabled={!e.can.edit} checked={!!ed.move_orders} onChange={ev => setEd({ ...ed, move_orders: ev.target.checked })} /><span>Move open production orders not yet started</span></label>
            <label className="chkl"><input type="checkbox" disabled={!e.can.edit} checked={!!ed.update_cost} onChange={ev => setEd({ ...ed, update_cost: ev.target.checked })} /><span>Update standard cost</span></label></>}
          <label className="fld wide"><span>Reason</span><textarea className="in" rows={2} disabled={!e.can.edit} value={ed.reason} onChange={ev => setEd({ ...ed, reason: ev.target.value })} /></label></div>
        {e.kind === 'bom' && e.new_bom && <><h3 className="sub">Rev {e.new_bom.rev} (Proposed)</h3><PlmLines lines={lines} setLines={setLines} parts={L?.parts} parent={e.part_id} readOnly={!e.can.edit} />
          <h3 className="sub">Changes from Rev {e.old_rev ?? '—'}</h3><div className="tw"><table className="rp"><thead><tr><th>Part</th><th>Change</th><th className="num">Was</th><th className="num">Now</th></tr></thead><tbody>{e.diff.filter((l: any) => l.change !== 'same').map((l: any) => <tr key={l.part_id}><td className="mono">{l.number}<small>{l.name}</small></td><td><Pill s={l.change} /></td><td className="num">{qn(l.old_qty)}</td><td className="num">{qn(l.new_qty)}</td></tr>)}
            {!e.diff.some((l: any) => l.change !== 'same') && <tr><td colSpan={4} className="empty">No change yet: edit the lines above and save.</td></tr>}</tbody></table></div></>}
        {e.doc && <p className="note">{e.doc.number} rev {e.doc.rev} ({e.doc.status}) · {e.doc.files} file{e.doc.files === 1 ? '' : 's'} of this revision. <a href="#/plm/PLF1" onClick={() => keep('doc', e.doc.id)}>Open the document</a> to check in the new file.</p>}
        <h3 className="sub">History</h3><div className="tw"><table className="rp"><tbody>{e.events.map((v: any, i: number) => <tr key={i}><td>{v.at}</td><td>{v.by_user ?? ''}</td><td>{v.action}{v.stage ? <small>{v.stage}</small> : null}</td><td>{v.comment ?? ''}</td></tr>)}</tbody></table></div>
        {['draft', 'in_review', 'approved'].includes(e.status) && <div className="fg"><label className="fld wide"><span>Comment (needed to reject)</span><input className="in" value={note} onChange={ev => setNote(ev.target.value)} /></label></div>}
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => { keep('impact', e.id); go('PLI1'); }}>Impact</button>
          {e.can.approve && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/ecos/${e.id}/reject`, { comment: note }), 'Sent back to draft')}>Reject</button>}
          {note && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/ecos/${e.id}/comment`, { comment: note }), 'Comment added').then(() => setNote(''))}>Comment</button>}
          {['draft', 'in_review', 'approved'].includes(e.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/plm/ecos/${e.id}/cancel`, { reason: note }), 'Cancelled')}>Cancel Order</button>}
          {e.can.edit && <button className="btn" onClick={() => run(saveAll, 'Saved')}>Save</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {e.can.approve && <button className="btn p" onClick={() => run(() => send('POST', `/api/plm/ecos/${e.id}/approve`, { comment: note }), 'Approved')}>Approve</button>}
          {!e.can.approve && e.can.move && <button className="btn p" onClick={() => run(async () => { await saveAll(); return send('POST', `/api/plm/ecos/${e.id}/move`); }, e.status === 'draft' ? 'Sent for review' : 'Moved on')}>{e.status === 'draft' ? 'Send for Review' : 'Move On'}</button>}
          {e.can.apply && <button className="btn p" onClick={() => run(() => send('POST', `/api/plm/ecos/${e.id}/apply`), 'Applied').then((r: any) => r?.notes?.length && setMsg(r.notes.join('. ')))}>Apply</button>}</div></div></div>}</div>
  </>;
}

// ---------- PLI1 ----------
function PlmImpact({ go }: Ctx) {
  const { data: es } = useLoad<any[]>('/api/plm/ecos'); const [sel, setSel] = useState(pick('impact'));
  useEffect(() => { keep('impact', ''); }, []);
  const { data: im } = useLoad<any>(sel ? `/api/plm/ecos/${sel}/impact` : null);
  const open = (es ?? []).filter(e => !['cancelled'].includes(e.status));
  return <>
    <Head title="Change Impact" text="What a change order touches before it is applied: cost per unit and per year, parts added and removed, stock and purchase orders of removed parts, open production orders, assemblies above it and its drawings.">
      <button className="btn" onClick={() => { keep('eco', sel); go('PLE1'); }} disabled={!sel}>Open Change Order</button></Head>
    <div className="fg"><label className="fld wide"><span>Change Order</span><select className="in" autoFocus value={sel} onChange={e => setSel(e.target.value)}><option value="">Choose</option>{open.map(e => <option key={e.id} value={e.id}>{e.number} · {e.title} ({STATE[e.status]?.[0]})</option>)}</select></label></div>
    {!sel ? <p className="empty">Choose a change order.</p> : !im ? <p className="empty">Loading…</p> : <>
      {im.warnings.length > 0 && <ul className="errs">{im.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul>}
      {im.cost && <section className="kp"><div><small>Cost per Unit Now</small><b>{im.cost.old != null ? rs(im.cost.old) : '—'}</b></div><div><small>Cost per Unit After</small><b>{rs(im.cost.new)}</b></div>
        <div><small>Change per Unit</small><b className={im.cost.per_unit > 0 ? 'neg-t' : ''}>{im.cost.per_unit != null ? `${im.cost.per_unit > 0 ? '+' : ''}${rs(im.cost.per_unit)}${im.cost.pct != null ? ` (${im.cost.pct}%)` : ''}` : '—'}</b></div>
        <div><small>Change per Year{im.cost.yearly_qty != null ? ` (${qn(im.cost.yearly_qty)} units)` : ''}</small><b className={im.cost.yearly > 0 ? 'neg-t' : ''}>{im.cost.yearly != null ? rs(im.cost.yearly) : '—'}</b></div>
        {im.stock_at_risk != null && <div><small>Stock of Removed Parts</small><b>{rs(im.stock_at_risk)}</b></div>}</section>}
      <div className="ent"><div className="col view">
        {im.diff.length > 0 && <div className="cd"><h2 data-sn="1">Parts Changed</h2><div className="tw"><table className="rp"><thead><tr><th>Part</th><th>Change</th><th className="num">Was</th><th className="num">Now</th></tr></thead>
          <tbody>{im.diff.filter((d: any) => d.change !== 'same').map((d: any) => <tr key={d.part_id}><td className="mono">{d.number}<small>{d.name}</small></td><td><Pill s={d.change} /></td><td className="num">{qn(d.old_qty)}</td><td className="num">{qn(d.new_qty)}</td></tr>)}</tbody></table></div></div>}
        <div className="cd"><h2 data-sn="2">Removed or Reduced Parts</h2><div className="tw"><table className="rp"><thead><tr><th>Part</th><th className="num">In Stock</th><th className="num">Value</th><th>On Order</th><th>Also Used In</th></tr></thead>
          <tbody>{im.removed.length ? im.removed.map((r: any) => <tr key={r.part_id}><td className="mono">{r.number}<small>{r.name}</small></td><td className="num">{qn(r.stock_qty)}</td><td className="num">{rs(r.stock_value)}</td>
            <td>{r.purchase_orders.map((p: any) => `${p.number} (${qn(p.qty)}, ${p.party})`).join('; ')}</td><td className="mono">{r.used_elsewhere.join(', ')}</td></tr>) : <tr><td colSpan={5} className="empty">No part removed.</td></tr>}</tbody></table></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="3">Open Production Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Date</th><th className="num">Qty</th><th>BOM</th><th>Started</th></tr></thead>
          <tbody>{im.orders.length ? im.orders.map((o: any) => <tr key={o.number}><td className="mono">{o.number}</td><td>{ddmmyyyy(o.date)}</td><td className="num">{qn(o.qty)}</td><td>{o.bom}</td><td>{o.started ? 'Yes' : 'No'}</td></tr>)
            : <tr><td colSpan={5} className="empty">{im.modules.manufacturing ? 'None open.' : 'Manufacturing is not switched on.'}</td></tr>}</tbody></table></div></div>
          <div className="cd"><h2 data-sn="4">Assemblies Above</h2><div className="tw"><table className="rp"><tbody>{im.parents.length ? im.parents.map((p: any, i: number) => <tr key={i}><td>{'› '.repeat(p.lvl)}<span className="mono">{p.number}</span> {p.name}</td><td>Rev {p.rev}</td><td><Pill s={p.status} /></td></tr>) : <tr><td className="empty">Not used in other assemblies.</td></tr>}</tbody></table></div></div>
          <div className="cd"><h2 data-sn="5">Drawings and Documents of the Part</h2><div className="tw"><table className="rp"><tbody>{im.docs.length ? im.docs.map((d: any) => <tr key={d.id}><td className="mono">{d.number}</td><td>{d.title}</td><td>Rev {d.rev}</td><td><Pill s={d.status} /></td></tr>) : <tr><td className="empty">No documents.</td></tr>}</tbody></table></div></div></div></div></>}
  </>;
}

// ---------- PLS1 ----------
function PlmStages({ toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/plm/stages'); const [kind, setKind] = useState('bom'); const [list, setList] = useState<any[]>([]); const [msg, setMsg] = useState('');
  useEffect(() => { if (data) setList(data.stages.filter((s: any) => s.eco_kind === kind).map((s: any) => ({ ...s }))); }, [data, kind]);
  const set = (i: number, k: string, v: any) => setList(list.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const save = async () => { setMsg(''); try { await send('PUT', '/api/plm/stages/' + kind, { stages: list }); toast('Stages saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Change Stages and Approvers" text="The stages each kind of change order goes through and who approves at each. The first stage is the draft. With no approver named, anyone who may edit can approve." />
    <div className="cd"><div className="tabs">{Object.entries(EKIND).map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}>{n}</button>)}</div></div>
    <div className="cd"><h2 data-sn="1">Stages · {EKIND[kind]}</h2><div className="tw"><table className="rp"><thead><tr><th>#</th><th>Stage</th><th>Approval</th><th>Approvers</th><th></th></tr></thead><tbody>
      {list.map((s, i) => <tr key={i}><td>{i + 1}</td><td><input className="in" value={s.name} onChange={e => set(i, 'name', e.target.value)} /></td>
        <td>{i === 0 ? 'Draft: no approval' : <select className="in" value={s.rule} onChange={e => set(i, 'rule', e.target.value)}>{Object.entries(RULE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</td>
        <td>{i > 0 && s.rule !== 'none' && (data?.users ?? []).map((u: any) => <label key={u.id} className="chkl"><input type="checkbox" checked={(s.approvers || []).includes(u.id)} onChange={e => set(i, 'approvers', e.target.checked ? [...(s.approvers || []), u.id] : (s.approvers || []).filter((a: string) => a !== u.id))} /><span>{u.name}</span></label>)}</td>
        <td>{i > 0 && <button className="btn" onClick={() => setList(list.filter((_, j) => j !== i))}>Remove</button>}</td></tr>)}
      <tr><td colSpan={5}><button className="btn" onClick={() => setList([...list, { name: '', rule: 'any', approvers: [] }])} disabled={list.length >= 8}>Add Stage</button></td></tr></tbody></table></div>
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div></div>
  </>;
}
