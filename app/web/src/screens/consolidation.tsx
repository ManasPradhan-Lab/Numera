// CON1 Group Accounts (PLT-11): Balance Sheet and Profit & Loss of several companies combined, with dealings between them taken out.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { inr, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

/** UX-25: amounts taken out shown in brackets, as accounts are printed. */
const neg = (n: number) => !n ? '' : n > 0 ? `(${inr(n)})` : inr(-n);

export function Consolidation(_: Ctx) {
  const { data: cos } = useLoad<any[]>('/api/reports/consolidated/companies');
  const [pick, setPick] = useState<string[]>([]); const [to, setTo] = useState(new Date().toLocaleDateString('en-CA'));
  const [r, setR] = useState<any>(null); const [msg, setMsg] = useState(''); const [upr, setUpr] = useState('');
  useEffect(() => { if (cos && !pick.length) setPick(cos.filter(c => c.can).map(c => c.id)); }, [cos]);
  const run = async () => { setMsg(''); try { setR(await send('GET', `/api/reports/consolidated?companies=${pick.join(',')}&to=${to}${upr.trim() ? '&upr=' + encodeURIComponent(upr.trim()) : ''}`)); } catch (e: any) { setMsg(e.message); setR(null); } };
  const flip = (id: string) => setPick(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);
  const exp = () => r && csv('Group accounts ' + r.asOn, [['Head', ...r.companies.map((c: any) => c.name), 'Eliminated', 'Group'],
    ...r.heads.map((h: any) => [h.label, ...h.per, h.elim, h.total]), ...r.pl.heads.map((h: any) => [h.label, ...h.per, h.elim, h.total])]);
  const sec = (side: string) => { let last = ''; return r.heads.filter((h: any) => h.side === side && (h.total || h.per.some((x: number) => x) || h.elim)).flatMap((h: any) => {
    const rows = []; if (h.section !== last) { last = h.section; rows.push(<tr key={'s' + h.key} className="sec"><td colSpan={r.companies.length + 3}><b>{h.section}</b></td></tr>); }
    rows.push(<tr key={h.key}><td>{h.label}</td>{h.per.map((x: number, i: number) => <td key={i} className="num">{inr(x)}</td>)}<td className="num">{neg(h.elim)}</td><td className="num"><b>{inr(h.total)}</b></td></tr>); return rows; }); };
  const head = r && <thead><tr><th></th>{r.companies.map((c: any) => <th key={c.id} className="num">{c.name}</th>)}<th className="num">Eliminated</th><th className="num">Group</th></tr></thead>;
  return <div>
    <div className="path no-print">Reports › Financial › <b>Group Accounts</b></div>
    <div className="ph"><div><h1>Group Accounts</h1><p>One Balance Sheet and Profit and Loss for several companies you look after. Sales, purchases and balances between the companies are taken out, where both books agree on the amount; the rest is listed to reconcile. Nothing is posted in any company.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!r}>Export</button><button className="btn" onClick={() => window.print()} disabled={!r}>Print</button></div></div>
    <div className="cd no-print"><div className="fg con-form">
      <div className="fld"><span>Companies</span><div className="rb-cols con-cos">{cos?.map(c => <label key={c.id} className={'chip' + (pick.includes(c.id) ? ' on' : '')} title={c.can ? '' : 'Your role in this company cannot see its accounts'}>
        <input type="checkbox" checked={pick.includes(c.id)} disabled={!c.can} onChange={() => flip(c.id)} /> {c.name}</label>)}</div></div>
      <label className="fld"><span>As on</span><input className="in" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <label className="fld"><span>Unrealised Profit in Stock</span><input className="in num" inputMode="decimal" value={upr} onChange={e => setUpr(e.target.value)} placeholder={r ? 'Estimate ' + inr(r.unrealised.estimate) : 'Leave blank to estimate'} /></label></div>
      <div className="foot"><button className="btn p" onClick={run} disabled={pick.length < 2}>Combine</button>{pick.length < 2 && <span className="note">Pick at least two companies.</span>}{msg && <span className="msg bad">{msg}</span>}</div></div>
    {r && <>
      <div className="cd"><h2 data-sn="1">Balance Sheet as on {ddmmyyyy(r.asOn)}</h2><div className="tw"><table className="rp">{head}<tbody>
        <tr className="sec"><td colSpan={r.companies.length + 3}><b>Equity and liabilities</b></td></tr>{sec('L')}
        <tr className="tot"><td>Total</td>{r.companies.map((c: any) => <td key={c.id} className="num">{inr(c.liabilities)}</td>)}<td></td><td className="num"><b>{inr(r.liabilities)}</b></td></tr>
        <tr className="sec"><td colSpan={r.companies.length + 3}><b>Assets</b></td></tr>{sec('A')}
        <tr className="tot"><td>Total</td>{r.companies.map((c: any) => <td key={c.id} className="num">{inr(c.assets)}</td>)}<td></td><td className="num"><b>{inr(r.assets)}</b></td></tr>
      </tbody></table></div>{r.difference ? <p className="msg bad">The group total is out by {inr(r.difference)}: a company's own Balance Sheet does not tally.</p> : null}</div>
      <div className="cd"><h2 data-sn="2">Profit and Loss for each company's year to {ddmmyyyy(r.asOn)}</h2><div className="tw"><table className="rp">{head}<tbody>
        {r.pl.heads.map((h: any) => <tr key={h.key}><td>{h.label}</td>{h.per.map((x: number, i: number) => <td key={i} className="num">{inr(x)}</td>)}<td className="num">{neg(h.elim)}</td><td className="num"><b>{inr(h.total)}</b></td></tr>)}
        {r.pl.unrealised ? <tr><td>Unrealised profit in group stock</td>{r.companies.map((c: any) => <td key={c.id}></td>)}<td className="num">{neg(r.pl.unrealised)}</td><td className="num"><b>{neg(r.pl.unrealised)}</b></td></tr> : null}
        <tr className="tot"><td>Profit for the period</td>{r.companies.map((c: any) => <td key={c.id} className="num">{inr(c.profit)}</td>)}<td></td><td className="num"><b>{inr(r.pl.profit)}</b></td></tr>
      </tbody></table></div><p className="note">Taking out sales between group companies lowers revenue and purchases by the same amount, so they do not change the group profit. Profit a group company made on goods still in another's closing stock is taken out of inventories and reserves: {r.unrealised.lines.length ? r.unrealised.lines.map((u: any) => `${u.seller} to ${u.buyer}: ${inr(u.sold)} sold, ${u.heldPct}% still in stock, margin ${u.marginPct}%, ${inr(u.used)}`).join('; ') : 'no sales between the companies'}{r.unrealised.given ? ` (you gave ${inr(r.unrealised.used)}; the estimate was ${inr(r.unrealised.estimate)})` : ' (estimated; type your own figure above to replace it)'}.</p></div>
      <div className="cd"><h2 data-sn="3">Dealings Between Companies</h2><div className="tw"><table className="rp"><thead><tr><th>Between</th><th className="num">Balances taken out</th><th className="num">Sales taken out</th><th className="num">Balances not agreeing</th><th className="num">Sales not agreeing</th><th>Ledgers used</th></tr></thead><tbody>
        {r.eliminations.length ? r.eliminations.map((e: any, i: number) => <tr key={i}><td>{e.a} and {e.b}</td><td className="num">{inr(e.balances)}</td><td className="num">{inr(e.trading)}</td><td className={'num' + (e.balanceGap ? ' bad' : '')}>{inr(e.balanceGap)}</td><td className={'num' + (e.tradingGap ? ' bad' : '')}>{inr(e.tradingGap)}</td><td>{[...e.ledgersInA.map((x: string) => `${x} in ${e.a}`), ...e.ledgersInB.map((x: string) => `${x} in ${e.b}`)].join(', ')}</td></tr>)
          : <tr><td colSpan={6} className="empty">No ledger in one company names another company of the group (by GSTIN or name), so nothing was taken out.</td></tr>}
      </tbody></table></div>{r.unmatched.length > 0 && <p className="note">Only one side found: {r.unmatched.map((u: any) => `${u.party} in ${u.in}'s books (${inr(u.balance)})`).join('; ')}. Add a ledger for the other company with its GSTIN or exact name.</p>}</div>
    </>}
  </div>;
}
