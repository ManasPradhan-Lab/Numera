// Sign-in screen. Same ink bar and white panel as the rest of Numera; slim controls.
import { useState } from 'react';
import { LOGO } from '../shell/Shell';

export function Login({ onDone }: { onDone: () => void }) {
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
  return <>
    <div className="top"><div className="brand">{LOGO}</div></div>
    <div className="login">
      <form className="cd" onSubmit={submit}>
        <h2>Sign in to Numera</h2>
        <div className="lf">
          <label>Email<input type="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn p" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="note">After 5 wrong passwords the user is locked and the owner must unlock it.</p>
        </div>
      </form>
    </div>
    <footer><span className="ok">Secure sign-in</span><span className="r">Numera</span></footer>
  </>;
}
