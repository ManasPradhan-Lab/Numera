// NC01 New Company (UX-19): add another company to this account (a CA keeping books for many clients, or a second business).
import { useState } from 'react';
import { useLoad, send, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const CONS: [string, string][] = [['proprietor', 'Proprietorship'], ['partnership', 'Partnership firm'], ['llp', 'LLP'], ['pvt_ltd', 'Private limited company'], ['public_ltd', 'Public limited company'],
  ['opc', 'One person company'], ['huf', 'HUF'], ['trust', 'Trust'], ['society', 'Society'], ['aop', 'AOP / BOI']];
const IND: [string, string][] = [['trade', 'Trading (buy and sell)'], ['mfg', 'Manufacturing'], ['svc', 'Services'], ['retail', 'Retail shop']];
const fyStart = () => { const d = new Date(); return `${d.getMonth() < 3 ? d.getFullYear() - 1 : d.getFullYear()}-04-01`; };

export function NewCompany({ toast }: Ctx) {
  const { data: ref } = useLoad<any>('/api/reference');
  const [f, setF] = useState({ name: '', constitution: 'pvt_ltd', state: '27', books_from: fyStart(), industry: 'trade' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const make = async () => {
    setErr(''); setBusy(true);
    try { const r = await send('POST', '/api/companies', f); setDone(r); toast(`${r.name} created`); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const open = () => send('POST', '/api/session/company', { company_id: done.company_id }).then(() => { location.hash = '#/home'; location.reload(); }).catch((e: any) => setErr(e.message));
  const states: any[] = ref?.states || [];
  return <div>
    <div className="path">Settings › Setup › <b>New Company</b></div>
    <div className="ph"><div><h1>New Company</h1><p>Start books for another business or client. It gets the standard chart of accounts, voucher types, number series and settings; you are its owner. Switch between companies from the company name at the top left.</p></div></div>
    {done ? <div className="cd"><h2 data-sn="1">{done.name} is ready</h2><p className="cd-pad">Next: add its GSTIN (GSTINs and Branches), opening balances (Ledgers) and items.</p>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={open}>Open {done.name}</button></div></div>
    : <div className="cd"><h2 data-sn="2">Company details</h2><div className="fg">
      <label className="fld"><span>Company name <i>*</i></span><input className="in" autoFocus maxLength={120} value={f.name} onChange={set('name')} /></label>
      <label className="fld"><span>Type of business <i>*</i></span><select className="in" value={f.constitution} onChange={set('constitution')}>{CONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>State <i>*</i></span><select className="in" value={f.state} onChange={set('state')}>{states.filter(s => !['96', '97', '99'].includes(s.code)).map(s => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></label>
      <label className="fld"><span>Books start from <i>*</i></span><DateInput className="in" value={f.books_from} onChange={set('books_from')} /></label>
      <label className="fld"><span>Industry</span><select className="in" value={f.industry} onChange={set('industry')}>{IND.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
      {err && <ul className="errs"><li>{err}</li></ul>}
      <div className="foot"><span className="r"></span><button className="btn p" disabled={busy || !f.name.trim()} onClick={make}>{busy ? 'Creating…' : 'Create Company'}</button></div></div>}
  </div>;
}
