// NTA1 Notice Assistant (AI-20): read a copy of a GST notice into NT01, see the figures from the books for its period,
// and draft a reply for the CA, who edits it, marks it checked and records it filed with the acknowledgement number.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const toB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => bad(new Error('The file could not be read')); r.readAsDataURL(f); });
const POS: Record<string, [string, string]> = { explain: ['Explain', 'ok'], accept_and_pay: ['Accept and pay', 'bad'], partly: ['Partly accept', 'warn'], need_info: ['Need facts', 'info'] };
const DST: Record<string, [string, string]> = { draft: ['Draft', 'warn'], checked: ['Checked', 'ok'], filed: ['Filed', 'info'] };
const mon = (m: string) => { const [y, mm] = m.split('-'); return new Date(Date.UTC(+y, +mm - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const money = (n: any) => n == null ? '—' : plain(n) || '0.00';

export function NoticeAssistant({ toast }: Ctx) {
  const { data: list, reload: reList } = useLoad<any>('/api/gst/notices');
  const [selId, setSelId] = useState<string | null>(null);
  const { data: a, err, reload } = useLoad<any>(selId ? `/api/gst/notice-ai/${selId}` : null);
  const [paper, setPaper] = useState<any>(null); const [f, setF] = useState<any>({}); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  const [notes, setNotes] = useState(''); const [text, setText] = useState(''); const [arn, setArn] = useState(''); const [on, setOn] = useState(today());
  const d = a?.drafts?.[0] || null;
  useEffect(() => { setText(d?.reply || ''); setArn(''); }, [d?.id, d?.status]);
  const live = (list?.notices || []).filter((n: any) => n.status !== 'closed');

  const read = async (file: File | undefined) => {
    if (!file) return; setMsg(''); setBusy('read');
    try { const r = await send('POST', '/api/gst/notice-ai/read', { file: await toB64(file), mime: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : ''), name: file.name });
      if (r.notice_id) { toast('This copy is already logged'); setSelId(r.notice_id); setPaper(null); }
      else { setPaper(r); setF({ ...r.fields, owner_name: '' }); setSelId(null); }
    } catch (e: any) { setMsg(e.message); } finally { setBusy(''); }
  };
  const log = async () => { setMsg(''); try { const n = await send('POST', `/api/gst/notice-ai/papers/${paper.id}/log`, f); toast(`${n.form} ${n.ref_no} logged · ${n.state}`); setPaper(null); reList(); setSelId(n.id); } catch (e: any) { setMsg(e.message); } };
  const draft = async () => { setMsg(''); setBusy('draft'); try { await send('POST', `/api/gst/notice-ai/${selId}/draft`, { notes }); toast('Reply drafted: check every point before it goes'); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const put = async (body: any, done: string) => { setMsg(''); try { await send('PUT', `/api/gst/notice-ai/drafts/${d.id}`, body); toast(done); reload(); } catch (e: any) { setMsg(e.message); } };
  const filed = async () => { setMsg(''); try { await send('POST', `/api/gst/notice-ai/drafts/${d.id}/filed`, { ref_no: arn, on_date: on }); toast('Reply recorded on the notice'); reload(); reList(); } catch (e: any) { setMsg(e.message); } };
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('Reply copied'); } catch { toast('Copy did not work: select the text and copy it'); } };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const ev = a?.evidence;

  return <div>
    <div className="path">GST › Compliance › <b>Notice Assistant</b></div>
    <div className="ph"><div><h1>Notice Assistant</h1><p>Read a copy of a GST notice, see what your books and returns show for its period, and get a reply drafted for your CA to check. Nothing is filed from here.</p></div>
      <div className="tools"><label className="btn">{busy === 'read' ? 'Reading…' : 'Read a Notice Copy'}<input type="file" hidden accept="image/*,application/pdf" disabled={!!busy} onChange={e => { read(e.target.files?.[0]); e.target.value = ''; }} /></label></div></div>
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    <div className="cd-stack"><div className="split nt-split na-split">
      <div className="cd"><h2 data-sn="1">Open Notices</h2>
        {live.length ? <div className="tw"><table className="rp"><thead><tr><th>Notice</th><th>About</th><th>Where It Stands</th></tr></thead>
          <tbody>{live.map((n: any) => <tr key={n.id} className={'click' + (n.id === selId ? ' on' : '')} onClick={() => { setSelId(n.id); setPaper(null); setNotes(''); }}>
            <td className="code">{n.form}<small>{n.ref_no}</small></td><td className="wr">{n.subject}</td><td><span className={'pill ' + (n.overdue ? 'bad' : n.urgent ? 'warn' : 'ok')}>{n.state}</span></td></tr>)}</tbody></table></div>
          : <p className="note cd-pad">No open notices. Read a copy of a new one, or log it on GST Notices (NT01).</p>}
      </div>

      {paper ? <div className="cd"><h2 data-sn="2">Read From the Notice <span className={'pill ' + (paper.read.legible === 'clear' ? 'ok' : 'warn')}>{paper.read.legible === 'clear' ? 'Clear copy' : 'Check the figures'}</span></h2>
        <div className="fg">
          <label className="fld"><span>Form</span><input className="in code" value={f.form} onChange={set('form')} /></label>
          <label className="fld"><span>Reference No.</span><input className="in code" value={f.ref_no} onChange={set('ref_no')} /></label>
          <label className="fld"><span>Notice Date</span><input className="in" type="date" value={f.issued_on || ''} onChange={set('issued_on')} /></label>
          <label className="fld"><span>Reply Due</span><input className="in" type="date" value={f.due_on || ''} onChange={set('due_on')} /></label>
          <label className="fld"><span>Period From</span><input className="in" type="date" value={f.period_from || ''} onChange={set('period_from')} /></label>
          <label className="fld"><span>Period To</span><input className="in" type="date" value={f.period_to || ''} onChange={set('period_to')} /></label>
          <label className="fld fl w"><span>What It Is About</span><input className="in" value={f.subject} onChange={set('subject')} /></label>
          <label className="fld"><span>Tax ₹</span><input className="in num" value={f.tax} onChange={set('tax')} /></label>
          <label className="fld"><span>Interest ₹</span><input className="in num" value={f.interest} onChange={set('interest')} /></label>
          <label className="fld"><span>Penalty ₹</span><input className="in num" value={f.penalty} onChange={set('penalty')} /></label>
          <label className="fld"><span>Handled By</span><input className="in" placeholder="Staff or CA" value={f.owner_name} onChange={set('owner_name')} /></label>
        </div>
        {paper.read.points?.length > 0 && <><h3 className="cd-pad">Points Raised</h3><ol className="na-points">{paper.read.points.map((p: any, i: number) => <li key={i}>{p.issue}{p.period ? ` · ${p.period}` : ''}{p.amount ? ` · ₹${plain(p.amount)}` : ''}</li>)}</ol></>}
        <div className="foot"><a className="btn" href={`/api/gst/notice-ai/papers/${paper.id}/file`} target="_blank" rel="noreferrer">View Copy</a><span className="r"></span><button className="btn" onClick={() => setPaper(null)}>Close</button><button className="btn p" onClick={log}>Log Notice</button></div>
      </div>

      : !selId ? <div className="cd"><h2 data-sn="3">How It Works</h2><ol className="na-points">
          <li>Read a copy (photo or PDF) of the notice: the form, reference, dates, amounts and each point are filled in for you to check and log.</li>
          <li>Pick the notice: the figures from your books and returns for its period are laid out month by month, with the bills that do not match GSTR-2B.</li>
          <li>Draft the reply. Your CA edits it, marks it checked, files it on the portal and records the acknowledgement number here.</li></ol></div>

      : err ? <div className="cd empty">{err}</div> : !a ? <div className="cd empty">Loading…</div>
      : <div className="cd"><h2 data-sn="4">{a.notice.form} {a.notice.ref_no} <span className={'pill ' + (a.notice.overdue ? 'bad' : a.notice.urgent ? 'warn' : 'ok')}>{a.notice.state}</span></h2>
        <p className="cd-pad"><b>{a.notice.subject}</b></p>
        <p className="note cd-pad">{a.notice.form_name} · reply with {a.notice.reply_form} by {ddmmyyyy(a.notice.due_on)}{a.notice.demand ? ` · demand ₹${plain(a.notice.demand)}` : ''}
          {a.paper && <> · <a href={`/api/gst/notice-ai/papers/${a.paper.id}/file`} target="_blank" rel="noreferrer">view copy</a></>}</p>
        {d ? <>
          <h3 className="cd-pad">Draft Reply <span className={'pill ' + DST[d.status][1]}>{DST[d.status][0]}</span></h3>
          <p className="cd-pad">{d.draft.summary}</p>
          <div className="tw"><table className="rp"><thead><tr><th>Point</th><th>Books Show</th><th>Position</th></tr></thead>
            <tbody>{(d.draft.points || []).map((p: any, i: number) => <tr key={i}><td className="wr">{p.issue}<small>{p.department_says}</small></td><td className="wr">{p.books_show}{p.documents?.length ? <small>Attach: {p.documents.join('; ')}</small> : null}</td>
              <td><span className={'pill ' + (POS[p.position]?.[1] || 'info')}>{POS[p.position]?.[0] || p.position}</span>{p.amount_accepted ? <small>₹{plain(p.amount_accepted)}</small> : null}</td></tr>)}</tbody></table></div>
          {d.draft.to_pay?.tax > 0 && <p className="cd-pad"><b>To pay through DRC-03: ₹{plain(d.draft.to_pay.tax)}</b> plus interest. {d.draft.to_pay.note}</p>}
          {d.draft.questions_for_ca?.length > 0 && <><h3 className="cd-pad">For the CA to Settle</h3><ul className="na-points">{d.draft.questions_for_ca.map((q: string, i: number) => <li key={i}>{q}</li>)}</ul></>}
          <label className="fld fl w cd-pad"><span>Reply Letter</span><textarea className="in na-letter" value={text} readOnly={d.status !== 'draft'} onChange={e => setText(e.target.value)} /></label>
          <p className="note cd-pad">Drafted {d.created_at}{d.by ? ` by ${d.by}` : ''} from the figures below.{d.checked_by ? ` Checked by ${d.checked_by} on ${d.checked_at}.` : ''} AI can be wrong: check every figure and citation.</p>
          {d.status === 'checked' && <div className="fg"><label className="fld"><span>Acknowledgement (ARN)</span><input className="in code" value={arn} onChange={e => setArn(e.target.value)} /></label>
            <label className="fld"><span>Filed On</span><input className="in" type="date" value={on} onChange={e => setOn(e.target.value)} /></label></div>}
          <div className="foot"><button className="btn" onClick={copy}>Copy</button><span className="r"></span>
            {d.status === 'draft' && <><button className="btn" disabled={text === d.reply} onClick={() => put({ reply: text }, 'Reply saved')}>Save</button>
              <button className="btn" disabled={!!busy || !a.ai.ready} onClick={draft}>{busy === 'draft' ? 'Drafting…' : 'Draft Again'}</button>
              <button className="btn p" onClick={() => put({ reply: text, status: 'checked' }, 'Marked checked')}>Mark Checked</button></>}
            {d.status === 'checked' && <><button className="btn" onClick={() => put({ status: 'draft' }, 'Reopened for changes')}>Reopen</button><button className="btn p" disabled={!arn.trim()} onClick={filed}>Record Filed</button></>}
          </div></>
          : <>{a.ai.ready ? <>
              <label className="fld fl w cd-pad"><span>Facts for the Draft</span><textarea className="in" placeholder="Anything the books do not show: supplier has since filed, goods returned, payment made by DRC-03…" value={notes} onChange={e => setNotes(e.target.value)} /></label>
              <div className="foot"><span className="r"></span><button className="btn p" disabled={!!busy || a.notice.status === 'closed'} onClick={draft}>{busy === 'draft' ? 'Drafting…' : 'Draft Reply'}</button></div></>
            : <p className="note cd-pad">{a.ai.reason} The figures below can still be used for the reply.</p>}</>}

        <h3 className="cd-pad">Figures From the Books</h3>
        {ev.notes.map((n: string, i: number) => <p key={i} className="note cd-pad">{n}</p>)}
        {ev.months.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">GSTR-1 Tax</th><th className="num">3B Tax</th><th className="num">ITC Claimed</th><th className="num">ITC in 2B</th><th className="num">Paid in Cash</th></tr></thead>
          <tbody>{ev.months.map((m: any) => m.error ? <tr key={m.month}><td>{mon(m.month)}</td><td colSpan={5} className="wr note">{m.error}</td></tr>
            : <tr key={m.month}><td>{mon(m.month)}</td><td className="num">{money(m.gstr1_tax)}</td><td className="num">{money(m.gstr3b_liability)}</td><td className="num">{money(m.itc_claimed)}</td><td className="num">{money(m.itc_2b)}</td><td className="num">{money(m.paid_cash)}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td className="num">{money(ev.totals.gstr1_tax)}</td><td className="num">{money(ev.totals.gstr3b_liability)}</td><td className="num">{money(ev.totals.itc_claimed)}</td><td className="num">{money(ev.totals.itc_2b)}</td><td className="num">{money(ev.totals.paid_cash)}</td></tr></tfoot></table></div>}
        {ev.months.length > 0 && <p className="cd-pad">{ev.gaps.gstr1_over_3b > 0 ? <span className="pill bad">GSTR-1 tax more than 3B by ₹{plain(ev.gaps.gstr1_over_3b)}</span> : <span className="pill ok">GSTR-1 tax within 3B</span>}{' '}
          {ev.gaps.itc_over_2b == null ? <span className="pill mute">No 2B to compare</span> : ev.gaps.itc_over_2b > 0 ? <span className="pill bad">ITC more than 2B by ₹{plain(ev.gaps.itc_over_2b)}</span> : <span className="pill ok">ITC within 2B</span>}</p>}
        {ev.mismatches.length > 0 && <><h3 className="cd-pad">Bills Not Matching GSTR-2B</h3><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Bill</th><th>Status</th><th className="num">Tax ₹</th></tr></thead>
          <tbody>{ev.mismatches.map((x: any, i: number) => <tr key={i}><td className="wr">{x.party}<small className="code">{x.gstin}</small></td><td className="code">{x.bill_no}<small>{ddmmyyyy(x.date)}</small></td><td className="wr">{x.status}<small>{x.why}</small></td><td className="num">{plain(x.tax)}</td></tr>)}</tbody></table></div></>}
        {ev.named.length > 0 && <><h3 className="cd-pad">Invoices the Notice Names</h3><ul className="na-points">{ev.named.map((x: any, i: number) => <li key={i}><span className="code">{x.asked.number || x.asked.gstin}</span>: {x.found.length
          ? x.found.map((v: any) => `${v.number}${v.ref_no ? ` (${v.ref_no})` : ''} ${ddmmyyyy(v.date)} ${v.party || ''} ₹${plain(v.total)}`).join('; ') : 'not found in the books'}</li>)}</ul></>}
      </div>}
    </div></div>
  </div>;
}
