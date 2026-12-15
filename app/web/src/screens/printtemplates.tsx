// PT01 Invoice Templates (SAL-11): design how invoices print and how their PDF looks: paper, colour, font, size, logo,
// signature picture, line under the name, footer, standard terms, signatory, and which parts show. One template is the
// default; others can be given to particular customers. The preview uses the latest sales invoice (or a sample).
import { useEffect, useMemo, useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { InvoiceSheet, type PrintTpl } from './invoice';
import { ACCENTS, SHOW, DOC_TERMS, DEFAULT_LAYOUT, normLayout, type Layout, type ShowKey, type DocTermKey } from '../../../shared/printlayout';
import type { Ctx } from '../shell/Shell';

const toB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = bad; r.readAsDataURL(f); });
const SAMPLE = {
  id: 'sample', kind: 'sales', number: 'SI/0001', date: new Date().toISOString().slice(0, 10), status: 'posted', ref_no: null, pos_name: 'Maharashtra',
  state_names: { party: 'Maharashtra', supplier: 'Maharashtra' }, party_contact: {}, custom: [], einvoice: null, bank: { name: 'Our Bank', acno: '000123456789', ifsc: 'BANK0001234' },
  lines: [{ line_no: 1, item: 'Sample item', description: 'Description of the item', hsn: '8471', qty: 2, uqc: 'NOS', rate: 5000, discount_pct: 0, taxable: 10000, gst_rate: 18, cgst: 900, sgst: 900, igst: 0, cess: 0 },
    { line_no: 2, item: 'Installation', hsn: '998713', qty: 1, uqc: 'OTH', rate: 1500, discount_pct: 0, taxable: 1500, gst_rate: 18, cgst: 135, sgst: 135, igst: 0, cess: 0 }],
  hsnSummary: [{ hsn: '8471', gst_rate: 18, taxable: 10000, cgst: 900, sgst: 900, igst: 0 }, { hsn: '998713', gst_rate: 18, taxable: 1500, cgst: 135, sgst: 135, igst: 0 }],
  doc: { kind: 'tax_invoice', intra: true, pos: '27', due_date: null, words: 'Rupees Thirteen Thousand Five Hundred Seventy Only',
    supplier: { name: 'Your Company', state: '27', gstin: '27AAAAA0000A1Z5', address: { line1: 'Shop 1, Main Road', city: 'Pune', pin: '411001' }, phone: '98xxxxxx00', email: 'accounts@example.com' },
    party: { name: 'Sample Customer', state: '27', gstin: '27BBBBB1111B1Z5', address: 'Market Yard', city: 'Pune' }, totals: { taxable: 11500, cgst: 1035, sgst: 1035, igst: 0, total: 13570 } },
};
const blank = () => ({ id: null as string | null, name: '', is_default: false, layout: DEFAULT_LAYOUT as Layout, parties: [] as { id: string; name: string }[], has_logo: false, has_signature: false });
const opts = (list: [string, string][]) => list.map(([k, n]) => <option key={k} value={k}>{n}</option>);

export function PrintTemplates({ toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/print-templates');
  const { data: invs } = useLoad<any[]>('/api/invoices?kind=sales');
  const latest = invs?.find(x => x.status === 'posted');
  const { data: real } = useLoad<any>(latest ? '/api/invoices/' + latest.id : null);
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const customers = useMemo(() => (ledgers || []).filter(l => l.group_code === 'sd' || l.party_type === 'customer'), [ledgers]);
  const [f, setF] = useState<ReturnType<typeof blank> | null>(null); const [msg, setMsg] = useState(''); const [ver, setVer] = useState(1); const [pick, setPick] = useState('');
  useEffect(() => { if (data && !f) setF(data.templates[0] ? { ...data.templates[0] } : null); }, [data]);
  const L = f?.layout || DEFAULT_LAYOUT;
  const set = (k: keyof Layout, v: any) => f && setF({ ...f, layout: normLayout({ ...L, [k]: v }) });
  const tog = (k: ShowKey) => f && setF({ ...f, layout: { ...L, show: { ...L.show, [k]: !L.show[k] } } });
  const save = async () => {
    if (!f) return; setMsg('');
    try {
      const body = { name: f.name, is_default: f.is_default, layout: f.layout, parties: f.parties.map(p => p.id) };
      const r = f.id ? await send('PUT', `/api/print-templates/${f.id}`, body) : await send('POST', '/api/print-templates', body);
      setF({ ...r }); reload(); toast(`Template ${r.name} saved`);
    } catch (e: any) { setMsg(e.message); }
  };
  const del = async () => { if (!f?.id) return setF(null); try { await send('DELETE', `/api/print-templates/${f.id}`); toast(`Template ${f.name} removed`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const upload = async (which: 'logo' | 'signature', file?: File) => {
    if (!f?.id || !file) return; setMsg('');
    try { await send('PUT', `/api/print-templates/${f.id}/${which}`, { file: await toB64(file) }); setF({ ...f, ['has_' + which]: true } as any); setVer(ver + 1); reload(); }
    catch (e: any) { setMsg(e.message); }
  };
  const drop = async (which: 'logo' | 'signature') => { if (!f?.id) return; try { await send('DELETE', `/api/print-templates/${f.id}/${which}`); setF({ ...f, ['has_' + which]: false } as any); reload(); } catch (e: any) { setMsg(e.message); } };
  const addParty = (name: string) => { const c = customers.find(x => x.name.toLowerCase() === name.trim().toLowerCase()); if (c && f && !f.parties.some(p => p.id === c.id)) setF({ ...f, parties: [...f.parties, { id: c.id, name: c.name }] }); setPick(''); };
  const tpl: PrintTpl = { id: f?.id || null, layout: L, has_logo: f?.has_logo, has_signature: f?.has_signature, v: ver };
  const v = real || SAMPLE;
  return <div>
    <div className="path">Sales › Setup › <b>Invoice Templates</b></div>
    <div className="ph"><div><h1>Invoice Templates</h1><p>How invoices, credit notes, debit notes, quotations, orders, delivery challans and vouchers print, and how their PDF looks (also the PDF sent by email). GSTIN, HSN, tax and the signatory always print, as the GST rules require.</p></div>
      <div className="tools"><button className="btn" onClick={() => { setF(blank()); setMsg(''); }}>New Template</button></div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Template</th><th>Paper</th><th>Colour</th><th>Customers</th><th>Changed</th></tr></thead><tbody>
      {data?.templates.map((t: any) => <tr key={t.id} className={'click' + (t.id === f?.id ? ' on' : '')} onClick={() => { setF({ ...t }); setMsg(''); }}>
        <td>{t.name}{t.is_default && <> <span className="pill info">Default</span></>}</td><td>{t.layout.paper.toUpperCase()}</td><td>{t.layout.accent}</td><td>{t.parties.length ? t.parties.map((p: any) => p.name).join(', ') : <span className="muted">—</span>}</td><td>{t.updated}</td></tr>)}
      {data && !data.templates.length && <tr><td colSpan={5} className="empty">No template yet: invoices print in the standard layout. Press New Template to design one.</td></tr>}</tbody></table></div></div>
    {f && <div className="pt-grid">
      <div className="cd"><h2 data-sn="1">{f.id ? f.name || 'Template' : 'New Template'}</h2>
        <div className="fg"><label className="fld"><span>Name *</span><input className="in" maxLength={60} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoFocus /></label>
          <label className="fld"><span>Paper</span><select className="in" value={L.paper} onChange={e => set('paper', e.target.value)}>{opts([['a4', 'A4'], ['a5', 'A5'], ['letter', 'Letter']])}</select></label>
          <label className="fld"><span>Font</span><select className="in" value={L.font} onChange={e => set('font', e.target.value)}>{opts([['sans', 'Plain (sans serif)'], ['serif', 'Classic (serif)']])}</select></label>
          <label className="fld"><span>Text size</span><select className="in" value={L.size} onChange={e => set('size', e.target.value)}>{opts([['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']])}</select></label>
          <label className="fld"><span>Logo position</span><select className="in" value={L.logo_pos} onChange={e => set('logo_pos', e.target.value)}>{opts([['left', 'Left, beside our name'], ['right', 'Right, above the title'], ['centre', 'Centre, at the top']])}</select></label>
          <label className="fld"><span>Copies when printing</span><select className="in" value={L.copies} onChange={e => set('copies', e.target.value)}>{opts([['one', 'Original only'], ['three', 'All three copies']])}</select></label></div>
        <div className="fg one"><div className="fld"><span>Colour</span><div className="pt-sw" role="radiogroup" aria-label="Colour">{ACCENTS.map(a => <button key={a} type="button" role="radio" aria-checked={L.accent === a} aria-label={a} title={a} className={`pt-${a}${L.accent === a ? ' on' : ''}`} onClick={() => set('accent', a)} />)}</div></div>
          <label className="fld"><span>Line under our name</span><input className="in" maxLength={120} value={L.tagline} onChange={e => set('tagline', e.target.value)} placeholder="Dealers in electrical goods since 1995" /></label>
          <label className="fld"><span>Standard terms (when the invoice has none)</span><textarea className="in" rows={3} maxLength={1000} value={L.terms} onChange={e => set('terms', e.target.value)} placeholder="Goods once sold will not be taken back. Subject to Pune jurisdiction." /></label>
          {(Object.keys(DOC_TERMS) as DocTermKey[]).map(k => <label key={k} className="fld"><span>Terms on a {DOC_TERMS[k].toLowerCase()} (when it has none)</span><textarea className="in" rows={2} maxLength={1000} value={L.doc_terms[k]} onChange={e => set('doc_terms', { ...L.doc_terms, [k]: e.target.value })} aria-label={`Terms on a ${DOC_TERMS[k].toLowerCase()}`} /></label>)}
          <label className="fld"><span>Footer</span><input className="in" maxLength={240} value={L.footer} onChange={e => set('footer', e.target.value)} placeholder="Thank you for your business" /></label></div>
        <div className="fg"><label className="fld"><span>Signatory name</span><input className="in" maxLength={80} value={L.signatory} onChange={e => set('signatory', e.target.value)} /></label>
          <label className="fld"><span>Designation</span><input className="in" maxLength={60} value={L.designation} onChange={e => set('designation', e.target.value)} placeholder="Partner" /></label></div>
        <h2 data-sn="2">Show on the Invoice</h2>
        <div className="pt-shows">{(Object.keys(SHOW) as ShowKey[]).map(k => <label key={k} className="chkl"><input type="checkbox" checked={L.show[k]} onChange={() => tog(k)} />{SHOW[k]}</label>)}</div>
        <h2 data-sn="3">Pictures</h2>
        {!f.id ? <p className="note cd-pad">Save the template first, then add the logo and the signature picture (PNG or JPEG, up to 300 KB).</p> : (['logo', 'signature'] as const).map(w =>
          <div key={w} className="pt-img">{(w === 'logo' ? f.has_logo : f.has_signature) ? <img src={`/api/print-templates/${f.id}/${w}?v=${ver}`} alt={w} /> : <span className="muted">No {w}</span>}
            <label className="fld"><span>{w === 'logo' ? 'Logo' : 'Signature picture'}</span><input className="in" type="file" accept="image/png,image/jpeg" onChange={e => upload(w, e.target.files?.[0])} /></label>
            {(w === 'logo' ? f.has_logo : f.has_signature) && <button className="btn" onClick={() => drop(w)}>Remove</button>}</div>)}
        <h2 data-sn="4">Customers Using This Template</h2>
        <div className="fg one"><label className="fld"><span>Add a customer (others get the default)</span><input className="in" list="pt-cust" value={pick} onChange={e => setPick(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addParty(pick); } }} onBlur={() => pick && addParty(pick)} placeholder="Type a customer name" /></label>
          <datalist id="pt-cust">{customers.map(c => <option key={c.id} value={c.name} />)}</datalist>
          {f.parties.length > 0 && <div className="rp-bar">{f.parties.map(p => <button key={p.id} className="btn" title="Remove" onClick={() => setF({ ...f, parties: f.parties.filter(x => x.id !== p.id) })}>{p.name} ×</button>)}</div>}
          <label className="chkl"><input type="checkbox" checked={f.is_default} onChange={e => setF({ ...f, is_default: e.target.checked })} />Default template for all other customers</label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>{f.id && <button className="btn" onClick={del}>Delete</button>}<button className="btn p" onClick={save}>Save Template</button></div></div>
      <div className="cd"><h2 data-sn="5">Preview{real ? ` · ${real.number}` : ' · sample invoice'}</h2><div className={`pt-prev pt-paper pt-p-${L.paper}`}><InvoiceSheet v={v} tpl={tpl} label={L.copies === 'three' ? 'Original for Recipient' : null} /></div></div>
    </div>}
  </div>;
}
