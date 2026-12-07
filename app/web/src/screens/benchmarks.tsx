// BM01 Peer Benchmarks (AI-23): your margins and days against similar businesses, from an anonymous pool joined by consent.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const fmt = (v: any, unit: string) => v == null ? '—' : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: unit === 'days' ? 0 : 2 })}${unit === '%' ? '%' : unit === '×' ? '×' : ' days'}`;

export function Benchmarks({ toast }: Ctx) {
  const [to, setTo] = useState(today());
  const { data: r, err, reload } = useLoad<any>(`/api/benchmarks?to=${to}`);
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [ex, setEx] = useState<any>(null);
  const consent = async (give: boolean) => { setMsg(''); setBusy('c'); try { await send('POST', '/api/benchmarks/consent', { give }); toast(give ? 'Your figures are shared anonymously' : 'Your figures are removed from the pool'); setEx(null); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const explain = async () => { setMsg(''); setBusy('x'); try { setEx((await send('POST', `/api/benchmarks/explain?to=${to}`)).explain); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const anyPeers = r?.rows.some((x: any) => x.n > 0);

  return <div>
    <div className="path">Reports › Financial › <b>Peer Benchmarks</b></div>
    <div className="ph"><div><h1>Peer Benchmarks</h1><p>How your margins, collection and stock days compare with similar businesses. Figures are shared only with the owner’s consent, without names or amounts.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Year To</span><input className="in" type="date" value={to} onChange={e => { setTo(e.target.value); setEx(null); }} /></label></div></div>
    {err && <div className="cd empty">{err}</div>}
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Your Group</span><b>{r.industry}</b></div><div className="cd"><span>Turnover Band</span><b>{r.band}</b></div>
        <div className="cd"><span>Year</span><b>{r.fy}</b></div><div className="cd"><span>Similar Businesses</span><b>{r.consent ? r.peers : '—'}</b></div></div>
      <div className="split nt-split">
        <div className="cd"><h2 data-sn="1">Your Figures and Peers</h2>
          <div className="tw"><table className="rp"><thead><tr><th>Figure</th><th className="num">You</th><th className="num">Middle Half of Peers</th><th className="num">Median</th><th>Where You Stand</th></tr></thead>
            <tbody>{r.rows.map((x: any) => <tr key={x.key}><td className="wr">{x.name}<small>{x.note}</small></td><td className="num">{fmt(x.you, x.unit)}</td>
              <td className="num">{x.n ? `${fmt(x.p25, x.unit)} to ${fmt(x.p75, x.unit)}` : '—'}{x.n ? <small>{x.scope} · {x.n} businesses</small> : null}</td><td className="num">{x.n ? fmt(x.median, x.unit) : '—'}</td>
              <td>{x.standing ? <span className={'pill ' + x.standing.tone}>{x.standing.word}</span> : <span className="pill mute">{r.consent ? `Fewer than ${r.min_peers} peers` : 'Not shared'}</span>}</td></tr>)}</tbody></table></div>
          {!r.usable && <p className="note cd-pad">This year has no sales yet or under 28 days: your figures are not added to the pool until it does.</p>}
          {r.days < 180 && <p className="note cd-pad">Only {r.days} days into the year: days figures settle as the year goes on.</p>}
        </div>
        <div className="cd"><h2 data-sn="2">Sharing</h2>
          {r.consent ? <p className="cd-pad">Shared since {r.consent.given_on.split('-').reverse().join('-')}{r.consent.given_by ? ` (${r.consent.given_by})` : ''}. What goes into the pool: industry, turnover band, year and the eight figures on the left, under a key that cannot be traced back to you. No names, GSTIN or amounts. A figure is shown only when at least {r.min_peers} other businesses have it.</p>
            : <p className="cd-pad">To compare, the owner agrees to add this company’s figures to the anonymous pool: industry, turnover band, year and the eight figures on the left. No names, GSTIN or amounts are shared, and they can be removed at any time.</p>}
          <div className="foot"><span className="r"></span>{r.consent ? <button className="btn" disabled={!!busy} onClick={() => consent(false)}>Stop Sharing</button> : <button className="btn p" disabled={!!busy} onClick={() => consent(true)}>Share and Compare</button>}</div>
          {r.consent && <><h3 className="cd-pad">What It Means</h3>
            {ex ? <div className="cd-pad"><p><b>{ex.headline}</b></p><ul className="na-points">{ex.reading.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
              {ex.try.length > 0 && <><h3>Things to Try</h3><ol className="na-points">{ex.try.map((t: any, i: number) => <li key={i}><b>{t.figure}:</b> {t.action}</li>)}</ol></>}</div>
              : <p className="note cd-pad">{r.ai.ready ? (anyPeers ? 'A plain reading of the comparison and a few things to try.' : 'Explanations come once there are enough similar businesses.') : r.ai.reason}</p>}
            <div className="foot"><span className="r"></span><button className="btn" disabled={!!busy || !r.ai.ready || !anyPeers} onClick={explain}>{busy === 'x' ? 'Reading…' : 'Explain'}</button></div></>}
        </div>
      </div></div>}
  </div>;
}
