// EP01 e-Payments (send NEFT/RTGS/IMPS payments to the bank as an upload file) and EPB1 Payment Batches (track them). ACC-21.
import { useState, useEffect } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TABS: Record<string, string> = { EP01: 'e-Payments', EPB1: 'Payment Batches' };
const ST: Record<string, [string, string]> = { draft: ['File not sent', 'warn'], sent: ['With the bank', 'info'], done: ['Finished', 'ok'], cancelled: ['Cancelled', ''],
  queued: ['In file', 'warn'], paid: ['Paid', 'ok'], failed: ['Failed', 'bad'] };
const download = (name: string, text: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

export function Epay({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'EP01';
  const { data: p, err, reload } = useLoad<any[]>(t === 'EP01' ? '/api/epay/pending' : null);
  const { data: bs, err: e2, reload: reB } = useLoad<any[]>(t === 'EPB1' ? '/api/epay/batches' : null);
  const [pick, setPick] = useState<Record<string, boolean>>({}); const [fmt, setFmt] = useState('csv');
  const [sel, setSel] = useState<string | null>(null); const [b, setB] = useState<any>(null);
  const [mark, setMark] = useState<any>(null); const [msg, setMsg] = useState('');
  const loadB = async (id: string) => { try { setB(await send('GET', `/api/epay/batches/${id}`)); } catch (e: any) { toast(e.message); } };
  useEffect(() => { if (sel) loadB(sel); else setB(null); }, [sel]);
  const chosen = (p ?? []).filter(x => pick[x.id]);
  const make = async () => {
    try { const r = await send('POST', '/api/epay/batches', { voucher_ids: chosen.map(x => x.id), format: fmt }); toast(`Batch ${r.number} made: download its file next`); setPick({}); reload(); go('EPB1'); setSel(r.id); }
    catch (e: any) { toast(e.message); }
  };
  const act = async (url: string, body: any = {}) => { try { await send('POST', url, body); if (sel) loadB(sel); reB(); } catch (e: any) { toast(e.message); } };
  const file = async () => { try { const f = await send('GET', `/api/epay/batches/${sel}/file`); download(f.name, f.text); } catch (e: any) { toast(e.message); } };
  const follow = async () => { try { const r = await send('POST', '/api/epay/follow', {}); toast(`From the bank statement: ${r.paid} paid, ${r.failed} returned`); if (sel) loadB(sel); reB(); } catch (e: any) { toast(e.message); } };
  const saveMark = async () => { setMsg(''); try { await send('POST', `/api/epay/items/${mark.id}/status`, mark); setMark(null); if (sel) loadB(sel); reB(); } catch (e: any) { setMsg(e.message); } };
  return <div>
    <div className="path">Banking › Bank › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'EP01' ? 'Payments entered by NEFT, RTGS or IMPS that the bank has not shown yet. Tick them to make a batch: the app checks each beneficiary\'s account and IFSC and the RTGS and IMPS limits, then writes the bulk-upload file for your net banking.'
      : 'Each batch from file to bank: download the file, upload it in net banking, mark it sent, then mark each payment paid (with the UTR) or returned. Import the bank statement and reconcile, then Follow Statement marks payments the bank has paid or returned.'}</p></div>
      <div className="tools rp-bar">{t === 'EP01' ? <><select className="in" value={fmt} onChange={e => setFmt(e.target.value)}><option value="csv">File: comma separated (.csv)</option><option value="pipe">File: pipe separated (.txt)</option></select>
        <button className="btn p" onClick={make} disabled={!chosen.length}>Make Batch ({chosen.length})</button></> : <button className="btn" onClick={follow}>Follow Statement</button>}</div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {(err || e2) && <div className="cd empty">{err || e2}</div>}

    {t === 'EP01' && p && <>
      <div className="rp-cards"><div className="cd"><span>Waiting to send</span><b>{p.length}</b></div><div className="cd"><span>Amount</span><b>₹{f2(p.reduce((a, x) => a + x.amount, 0))}</b></div>
        <div className="cd"><span>Need fixing</span><b>{p.filter(x => x.problems.length).length}</b></div><div className="cd"><span>Chosen</span><b>₹{f2(chosen.reduce((a, x) => a + x.amount, 0))}</b></div></div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th></th><th>Payment</th><th>Date</th><th>Party</th><th>Mode</th><th>Account</th><th>IFSC</th><th>From</th><th className="num">₹</th></tr></thead>
        <tbody>{p.length ? p.map(x => <tr key={x.id}><td><input type="checkbox" disabled={x.problems.length > 0} checked={!!pick[x.id]} onChange={e => setPick({ ...pick, [x.id]: e.target.checked })} /></td>
          <td><b>{x.number}</b>{x.problems.map((m: string) => <small key={m} className="neg">{m}</small>)}</td><td>{ddmmyyyy(x.date)}</td><td>{x.party ?? ''}</td><td>{x.mode.toUpperCase()}</td>
          <td>{x.acno ?? ''}</td><td>{x.ifsc ?? ''}</td><td>{x.bank}</td><td className="num">{f2(x.amount)}</td></tr>)
          : <tr><td colSpan={9} className="empty">Nothing waiting. Enter a payment voucher with mode NEFT, RTGS or IMPS and it appears here.</td></tr>}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('PV01')}>New Payment</button></div></div></>}

    {t === 'EPB1' && bs && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Batch</th><th>Date</th><th>Bank</th><th className="num">Payments</th><th className="num">₹</th><th>Status</th></tr></thead>
        <tbody>{bs.length ? bs.map(x => <tr key={x.id} className={'click' + (sel === x.id ? ' sel' : '')} onClick={() => setSel(x.id)}><td><b>{x.number}</b><small>{x.paid} paid{x.failed ? `, ${x.failed} failed` : ''}</small></td>
          <td>{ddmmyyyy(x.date)}</td><td>{x.bank}</td><td className="num">{x.items}</td><td className="num">{f2(x.total)}</td><td><span className={'pill ' + ST[x.status][1]}>{ST[x.status][0]}</span></td></tr>)
          : <tr><td colSpan={6} className="empty">No batches yet.</td></tr>}</tbody></table></div></div></div>
      {b && <div className="col view"><div className="cd"><h2 data-sn="1">{b.number} · {b.bank}<span className={'pill ' + ST[b.status][1]}>{ST[b.status][0]}</span></h2>
        <div className="tw"><table className="rp"><thead><tr><th>Payment</th><th>Beneficiary</th><th className="num">₹</th><th>Status</th><th></th></tr></thead>
          <tbody>{b.items.map((i: any) => <tr key={i.id}><td>{i.voucher}<small>{i.mode.toUpperCase()}</small></td><td>{i.beneficiary}<small>{i.acno} · {i.ifsc}</small></td><td className="num">{f2(i.amount)}</td>
            <td><span className={'pill ' + ST[i.status][1]}>{ST[i.status][0]}</span>{i.utr && <small>UTR {i.utr}</small>}{i.reason && <small>{i.reason}</small>}</td>
            <td className="row-act">{i.status === 'sent' && <><button className="btn t" onClick={() => { setMsg(''); setMark({ id: i.id, status: 'paid', utr: '', reason: '' }); }}>Paid</button><button className="btn t" onClick={() => { setMsg(''); setMark({ id: i.id, status: 'failed', utr: '', reason: '' }); }}>Failed</button></>}</td></tr>)}</tbody></table></div>
        {mark && <div className="fg"><label className="fld"><span>{mark.status === 'paid' ? 'UTR from the bank' : 'Reason the bank gave'}</span>
          <input className="in" value={mark.status === 'paid' ? mark.utr : mark.reason} onChange={e => setMark(mark.status === 'paid' ? { ...mark, utr: e.target.value } : { ...mark, reason: e.target.value })} /></label></div>}
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span>
          {mark ? <><button className="btn" onClick={() => setMark(null)}>Back</button><button className="btn p" onClick={saveMark}>Save</button></>
            : <>{b.status === 'draft' && <button className="btn" onClick={() => act(`/api/epay/batches/${b.id}/cancel`)}>Cancel Batch</button>}
              {b.status !== 'cancelled' && <button className="btn" onClick={file}>Download File</button>}
              {b.status === 'draft' && <button className="btn p" onClick={() => act(`/api/epay/batches/${b.id}/sent`)}>Mark Sent to Bank</button>}</>}</div></div></div>}
    </div>}
  </div>;
}
