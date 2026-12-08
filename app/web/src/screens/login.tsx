// Sign-in screen. Same ink bar and white panel as the rest of Numera; slim controls.
import { appFromPath } from '../../../shared/apps';
import { useEffect, useState } from 'react';
import { LOGO } from '../shell/Shell';

const desk = () => (window as any).numeraDesk as undefined | { useServer: (u: string) => Promise<{ ok: boolean; error?: string }>; useLocal: () => Promise<any> };
export const STATES: [string, string][] = [['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh']];

/** Desktop edition (EDN-03): the first start on a computer makes the owner's sign-in and the first company. */
function FirstRun({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState<any>({ name: '', email: '', password: '', company: '', state: '27', constitution: 'proprietor' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [srv, setSrv] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await fetch('/api/first-run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) });
      const j = await r.json().catch(() => ({})); if (!r.ok) { setErr(j.error || 'Could not set up'); return; }
      await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.email, password: f.password }) }); onDone();
    } catch { setErr('Numera on this computer is not answering'); } finally { setBusy(false); }
  };
  const useServer = async () => { const r = await desk()!.useServer(srv.trim()); if (!r.ok) setErr(r.error || 'Not a valid address'); };
  return <>
    <div className="top"><div className="brand">{LOGO}</div></div>
    <div className="login" style={{ '--sn': '"LGN1"' } as React.CSSProperties}>
      <form className="cd" onSubmit={submit}>
        <h2 data-sn="1">Set up Numera on this computer</h2>
        <div className="lf">
          <p className="note">Your books are kept on this computer. You will sign in with this email and password; keep the password safe, there is no reset by email on the desktop.</p>
          <label>Your name<input required autoFocus value={f.name} onChange={set('name')} /></label>
          <label>Email (your sign-in)<input type="email" required autoComplete="username" value={f.email} onChange={set('email')} /></label>
          <label>Password (10 or more characters)<input type="password" required autoComplete="new-password" value={f.password} onChange={set('password')} /></label>
          <label>Business name<input required value={f.company} onChange={set('company')} /></label>
          <label>State<select value={f.state} onChange={set('state')}>{STATES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Type of business<select value={f.constitution} onChange={set('constitution')}><option value="proprietor">Proprietorship</option><option value="partnership">Partnership firm</option><option value="llp">LLP</option><option value="pvt_ltd">Private limited company</option><option value="public_ltd">Public limited company</option><option value="opc">One person company</option><option value="huf">HUF</option><option value="trust">Trust</option><option value="society">Society</option><option value="aop">AOP / BOI</option></select></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn p" disabled={busy}>{busy ? 'Setting up…' : 'Start'}</button>
          {desk() && <><p className="note">Or use the books kept on the office server: give the address it shows (Settings, This Computer).</p>
            <label>Office server address<input value={srv} onChange={e => setSrv(e.target.value)} placeholder="http://192.168.1.10:4320" /></label>
            <button type="button" className="btn" disabled={!srv.trim()} onClick={useServer}>Use Office Server</button></>}
        </div>
      </form>
    </div>
    <footer><span className="ok">Data on this computer</span><span className="r">Numera</span></footer>
  </>;
}

export function Login({ onDone, expired }: { onDone: () => void; expired?: boolean }) {
  const [first, setFirst] = useState(false);
  useEffect(() => { fetch('/api/first-run').then(r => r.ok ? r.json() : null).then(j => setFirst(!!j?.needed)).catch(() => {}); }, []);
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || 'Could not sign in'); setPw(''); } else onDone();
    } catch { setErr('Server not reachable'); } finally { setBusy(false); }
  };
  if (first) return <FirstRun onDone={onDone} />;
  return <>
    <div className="top"><div className="brand">{LOGO}</div></div>
    <div className="login" style={{ '--sn': '"LGN1"' } as React.CSSProperties}>
      <form className="cd" onSubmit={submit}>
        <h2 data-sn="2">Sign in to {appFromPath(location.pathname)?.name || 'Numera'}</h2>
        <div className="lf">
          <label>Email<input type="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} /></label>
          {expired && !err && <p className="note" role="status">You were signed out (no activity for a while, or the server restarted). Sign in again to carry on where you were.</p>}
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn p" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="note">After 5 wrong passwords the user is locked and the owner must unlock it.</p>
          {desk() && location.hostname !== '127.0.0.1' && <button type="button" className="btn" onClick={() => desk()!.useLocal()}>Use the books on this computer</button>}
        </div>
      </form>
    </div>
    <footer><span className="ok">Secure sign-in</span><span className="r">Numera</span></footer>
  </>;
}
