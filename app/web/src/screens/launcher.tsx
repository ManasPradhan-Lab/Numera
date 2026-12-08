// APP1 Launch pad (LNC-01, wireframe option A): the home page after sign-in. One tile per app the user has (module
// switched on for the company AND the user's permission profile allows a screen in it), in section panels; empty
// sections are hidden. Alerts as chips, favourites (keys 1 to 9) and recent screens on top.
// Opening a tile shows that app with only its own menu (Shell). Keys: arrows move, Enter opens (Shift+Enter: new tab),
// F pins or unpins, 1 to 9 open a favourite, typing jumps into search.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SECTIONS, pinned, setPinned, recentScreens, tileOfCode, type TileState } from '../lib/launcher';
import { CODES } from '../lib/menu';
import { tr } from '../lib/uilang';
import type { Company } from '../shell/Shell';

type Alert = { code: string; go: string; level: string; title: string; count?: number; snoozed_until?: string | null };
type Props = { tiles: TileState[]; email: string; name?: string; who?: string; company?: Company; alerts: Alert[];
  open: (t: TileState, newTab?: boolean) => void; go: (code: string) => void; search: (first: string) => void; switchCompany: (e: React.MouseEvent) => void };
type Fav = { id: string; n: string; run: (newTab?: boolean) => void };

const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export function Launcher({ tiles, email, name, who, company, alerts, open, go, search, switchCompany }: Props) {
  const [pins, setPins] = useState(() => pinned(email));
  const has = (c: string) => !!CODES[c] && tiles.some(t => t.codes.includes(c));
  const recent = useMemo(() => recentScreens(email).filter(has).slice(0, 5), [email, tiles]);
  const box = useRef<HTMLDivElement>(null);
  const live = alerts.filter(a => !a.snoozed_until && a.level !== 'info');
  // work waiting per app, from the alerts (each alert names the screen it opens)
  const badge = useMemo(() => { const b: Record<string, { n: number; bad: boolean }> = {};
    for (const a of live) { const t = tileOfCode(a.go); if (!t) continue; const x = b[t.key] ||= { n: 0, bad: false }; x.n += a.count || 1; x.bad ||= a.level === 'error'; }
    return b; }, [alerts]);
  const byKey = useMemo(() => Object.fromEntries(tiles.map(t => [t.tile.key, t])), [tiles]);
  // favourites: apps ("app:gst") and screens ("scr:SI01") the user pinned, while they are still open to the user
  const favs: Fav[] = pins.flatMap((p): Fav[] => { const k = p.slice(4);
    if (p.startsWith('app:') && byKey[k]) return [{ id: p, n: byKey[k].tile.name, run: nt => open(byKey[k], nt) }];
    if (p.startsWith('scr:') && has(k)) return [{ id: p, n: CODES[k].title, run: () => go(k) }];
    return []; }).slice(0, 9);
  const toggle = (id: string) => { const n = pins.includes(id) ? pins.filter(x => x !== id) : [...pins, id].slice(0, 9); setPins(n); setPinned(email, n); };

  useEffect(() => { const el = box.current; if (!el) return;
    const key = (e: KeyboardEvent) => { const cur = document.activeElement as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (cur && cur !== document.body && !el.contains(cur)) return;           // the bar's search or a menu has the keys
      if (cur?.matches('input, textarea, select')) return;
      if (/^[1-9]$/.test(e.key)) { const f = favs[+e.key - 1]; if (f) { e.preventDefault(); f.run(); } return; }
      const onTile = !!cur?.matches('a.lt');
      if (onTile && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); toggle('app:' + cur!.dataset.k); return; }
      if (e.key === '/') { e.preventDefault(); search(''); return; }
      if (e.key.length === 1 && /\S/.test(e.key)) { e.preventDefault(); search(e.key); return; }
      if (!onTile || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault(); const all = [...el.querySelectorAll<HTMLElement>('a.lt')]; const i = all.indexOf(cur!);
      const to = (b?: HTMLElement | null) => { b?.focus(); b?.scrollIntoView({ block: 'nearest' }); };
      if (e.key === 'Home') return to(all[0]); if (e.key === 'End') return to(all[all.length - 1]);
      if (e.key === 'ArrowLeft') return to(all[Math.max(0, i - 1)]); if (e.key === 'ArrowRight') return to(all[Math.min(all.length - 1, i + 1)]);
      // up and down: the nearest tile in the row above or below, across sections
      const r = cur!.getBoundingClientRect(), cx = r.left + r.width / 2, down = e.key === 'ArrowDown';
      let best: HTMLElement | null = null, bd = Infinity;
      for (const b of all) { const o = b.getBoundingClientRect(); const dy = down ? o.top - r.bottom : r.top - o.bottom; if (dy < -2) continue;
        const d = dy * 4 + Math.abs(o.left + o.width / 2 - cx); if (d < bd) { bd = d; best = b; } }
      to(best); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key); });
  useEffect(() => { window.setTimeout(() => box.current?.querySelector<HTMLElement>('a.lt')?.focus({ preventScroll: true }), 30); }, []);

  const tile = (t: TileState) => { const b = badge[t.tile.key], on = pins.includes('app:' + t.tile.key);
    return <a key={t.tile.key} className={'lt s-' + t.tile.cat} data-k={t.tile.key} href={t.tile.href || '#/apps/' + t.tile.key} title={t.tile.about}
      onClick={e => { e.preventDefault(); open(t, e.shiftKey || e.ctrlKey || e.metaKey); }}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); open(t, e.shiftKey); } }}
      aria-label={tr(t.tile.name) + (b ? `, ${b.n} need${b.n === 1 ? 's' : ''} attention` : '') + (on ? ', pinned' : '')}>
      <span className="lt-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.tile.icon} /></svg></span>
      <span className="lt-t">{tr(t.tile.name)}</span>
      {b && <b className={'lt-b' + (b.bad ? ' bad' : '')}>{b.n > 99 ? '99+' : b.n}</b>}
      {on && <i className="lt-pin" aria-hidden="true" />}
    </a>; };
  const secs = SECTIONS.map(s => ({ ...s, tiles: tiles.filter(t => t.tile.cat === s.key) })).filter(s => s.tiles.length);

  return <div className="lnc" ref={box}>
    <div className="lnc-h">
      <div><p>{hello()}{name ? ', ' + name.split(' ')[0] : ''}{who ? ' · ' + who : ''} · {tiles.length} apps
        {company && <> · <button className="btn t lnc-co" onClick={switchCompany} title="Switch company">{company.name} · {/^FY/.test(company.fy) ? company.fy : 'FY ' + company.fy}</button></>}</p>
        <h1 data-snf="APP1">Launch Pad</h1></div>
      {live.length > 0 && <div className="lnc-chips" data-snf="APP1-1">{live.slice(0, 4).map(a => <button key={a.code} className="lnc-chip" onClick={() => go(a.go)}>
        <i className={a.level === 'error' ? 'bad' : 'warn'} />{a.title}</button>)}</div>}
    </div>
    {(favs.length > 0 || recent.length > 0) && <section className="lnc-bar" data-snf="APP1-2">
      {favs.length > 0 && <div><b>Favourites</b>{favs.map((f, i) => <button key={f.id} className="lnc-fav" onClick={e => f.run(e.shiftKey)} title={'Press ' + (i + 1) + ' to open · right-click to unpin'}
        onContextMenu={e => { e.preventDefault(); toggle(f.id); }}><kbd>{i + 1}</kbd>{tr(f.n)}</button>)}</div>}
      {recent.length > 0 && <div><b>Recent</b>{recent.map(c => <button key={c} className="lnc-rec" onClick={() => go(c)} title={pins.includes('scr:' + c) ? 'Right-click to unpin' : 'Right-click to pin to Favourites'}
        onContextMenu={e => { e.preventDefault(); toggle('scr:' + c); }}><code>{c}</code>{tr(CODES[c].title)}</button>)}</div>}
    </section>}
    <div className="lnc-secs">
      {secs.map(s => <section key={s.key} className={'lnc-sec' + (s.wide ? ' wide' : '')}>
        <h2 data-sn="1">{tr(s.name)} <span>{s.tiles.length} app{s.tiles.length === 1 ? '' : 's'}</span></h2>
        <div className="lnc-g">{s.tiles.map(tile)}</div></section>)}
      {!secs.length && <p className="cd empty">No apps are open to you yet. Ask the owner to give your profile access.</p>}
    </div>
    <p className="lnc-f"><span><b>Type</b> to search</span><span><b>← ↑ → ↓</b> move between tiles</span><span><b>Enter</b> open</span><span><b>F</b> pin favourite</span>
      <span><b>1–9</b> open favourite</span><span><b>Alt+A</b> switch app</span><span><b>Alt+Home</b> back here</span>
      <span className="r">Showing apps switched on for {company?.name || 'this company'} and allowed for your profile</span></p>
  </div>;
}

/** Alt+A inside any app: a small list of the user's apps to jump to, without going back to the launch pad. */
export function AppSwitcher({ tiles, current, open, close }: { tiles: TileState[]; current?: string; open: (t: TileState) => void; close: () => void }) {
  const [q, setQ] = useState(''); const [k, setK] = useState(0);
  const list = tiles.filter(t => !q.trim() || t.tile.name.toLowerCase().includes(q.trim().toLowerCase()));
  const ref = useRef<HTMLInputElement>(null); useEffect(() => { ref.current?.focus(); }, []);
  return <div className="lnc-sw-bg" onClick={close}><div className="lnc-sw" role="dialog" aria-label="Switch app" onClick={e => e.stopPropagation()}>
    <div className="lnc-sw-h"><b data-snf="APP2">Switch App</b><kbd>Alt A</kbd></div>
    <input ref={ref} value={q} placeholder="Type an app name" aria-label="Find an app" onChange={e => { setQ(e.target.value); setK(0); }}
      onKeyDown={e => { if (e.key === 'Escape') close(); else if (e.key === 'Enter' && list[k]) open(list[k]);
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setK((k + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % Math.max(list.length, 1)); } }} />
    <div className="lnc-sw-l">{list.map((t, i) => <button key={t.tile.key} className={(i === k ? 'k ' : '') + (t.tile.key === current ? 'on ' : '') + 's-' + t.tile.cat} onClick={() => open(t)}>
      <span className="lt-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.tile.icon} /></svg></span>{tr(t.tile.name)}</button>)}
      {!list.length && <p className="note">No app called “{q}”.</p>}</div>
    <a className="lnc-sw-all" href="#/apps" onClick={close}>Open the launch pad, all {tiles.length} apps</a>
  </div></div>;
}
