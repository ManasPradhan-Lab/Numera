// DS01 Digital Signature (SAL-14): keep the signing certificate, the register of signed PDFs, and check a PDF.
// PdfButtons: PDF and signed PDF of an invoice, used on the invoice screen.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const toB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = bad; r.readAsDataURL(f); });
const save = (name: string, b64: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'application/pdf' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

export function PdfButtons({ v, toast, template }: { v: any; toast: (m: string) => void; template?: string | null }) {
  const [ask, setAsk] = useState(false); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false);
  const get = async (sign: boolean) => {
    setBusy(true); try { const r = await send('POST', `/api/invoices/${v.id}/pdf`, sign ? { sign: true, password: pw, template } : { template }); save(r.name, r.pdf); if (sign) { toast(`Signed by ${r.signer}`); setAsk(false); setPw(''); } }
    catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return <>{ask ? <><input className="in" type="password" placeholder="Certificate password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && get(true)} autoFocus />
    <button className="btn p" disabled={busy || !pw} onClick={() => get(true)}>Sign</button><button className="btn" onClick={() => setAsk(false)}>Back</button></>
    : <><button className="btn" disabled={busy} onClick={() => get(false)}>PDF</button>{v.status === 'posted' && <button className="btn" onClick={() => setAsk(true)}>Signed PDF</button>}</>}</>;
}

export function DigitalSignature({ toast }: Ctx) {
  const { data: d, reload } = useLoad<any>('/api/dsc'); const { data: list, reload: reL } = useLoad<any[]>('/api/dsc/signed');
  const [file, setFile] = useState<File | null>(null); const [pw, setPw] = useState(''); const [msg, setMsg] = useState(''); const [chk, setChk] = useState<any>(null);
  const keep = async () => { setMsg(''); try { await send('POST', '/api/dsc', { file: await toB64(file!), password: pw }); setFile(null); setPw(''); reload(); toast('Certificate kept'); } catch (e: any) { setMsg(e.message); } };
  const remove = async () => { try { await send('DELETE', '/api/dsc'); reload(); } catch (e: any) { toast(e.message); } };
  const check = async (f: File | undefined) => { if (!f) return; try { setChk(await send('POST', '/api/dsc/verify', { file: await toB64(f), name: f.name })); reL(); } catch (e: any) { toast(e.message); } };
  return <div>
    <div className="path">Settings › Setup › <b>Digital Signature</b></div>
    <div className="ph"><div><h1>Digital Signature</h1><p>Sign invoice PDFs with the company's signing certificate (a .pfx or .p12 file with its key). The file is kept encrypted and its password is never kept: it is asked each time you sign. Certificates on a USB token cannot be copied out; those will sign through the Windows app.</p></div></div>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Certificate</h2>
      {d ? <dl className="kv"><dt>Signer</dt><dd><b>{d.subject}</b>{d.org ? ` (${d.org})` : ''}</dd><dt>Issued by</dt><dd>{d.issuer}{d.self_signed ? ' (self-signed: readers will show the signer as not verified)' : ''}</dd>
        <dt>Valid till</dt><dd>{ddmmyyyy(String(d.valid_to).slice(0, 10))} <span className={'pill ' + (d.expired ? 'bad' : d.days_left < 30 ? 'warn' : 'ok')}>{d.expired ? 'Expired' : `${d.days_left} days left`}</span></dd><dt>Serial</dt><dd>{d.serial}</dd></dl>
        : <p className="note cd-pad">No certificate kept yet.</p>}
      <div className="fg"><label className="fld"><span>{d ? 'Replace with' : 'Certificate file'} (.pfx / .p12)</span><input className="in" type="file" accept=".pfx,.p12" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
        <label className="fld"><span>Password</span><input className="in" type="password" value={pw} onChange={e => setPw(e.target.value)} /></label></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="r"></span>{d && <button className="btn" onClick={remove}>Remove</button>}<button className="btn p" disabled={!file} onClick={keep}>Keep Certificate</button></div></div>
      <div className="cd"><h2 data-sn="2">Check a PDF</h2><div className="fg one"><label className="fld"><span>A PDF someone sent back: is the signature intact, and did we sign it?</span><input className="in" type="file" accept=".pdf" onChange={e => check(e.target.files?.[0])} /></label></div>
        {chk && <dl className="kv"><dt>Signed</dt><dd>{chk.signed ? 'Yes' : 'No signature in this PDF'}</dd>{chk.signed && <><dt>Signature</dt><dd><span className={'pill ' + (chk.valid ? 'ok' : 'bad')}>{chk.valid ? 'Intact' : 'Changed after signing or not valid'}</span></dd><dt>Signer</dt><dd>{chk.signer}</dd></>}
          <dt>Ours</dt><dd>{chk.ours ? `Yes: ${chk.ours.number}, signed ${chk.ours.signed_at}` : 'Not in our register of signed PDFs'}</dd></dl>}</div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Signed PDFs</h2><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Signer</th><th>Signed</th><th>By</th></tr></thead>
        <tbody>{list?.length ? list.map(s => <tr key={s.id}><td><b>{s.number}</b><small>{s.sha256.slice(0, 16)}…</small></td><td>{s.signer}</td><td>{s.signed_at}</td><td>{s.signed_by ?? ''}</td></tr>) : <tr><td colSpan={4} className="empty">None signed yet. Open a posted invoice and choose Signed PDF.</td></tr>}</tbody></table></div></div></div></div>
  </div>;
}
