// Numera shell: ink top bar with module menus, side panel, code search, status bar.
// Layout classes come from styles/app.css (approved home page); no styling here.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PrintHead } from '../screens/flow';
import { MODULES as ALL_MODULES, CODES, hashFor, moduleFeatures, type Item, type Module } from '../lib/menu';
import { lettersFor } from '../../../shared/access';
import { appFromPath } from '../../../shared/apps';
import { Icon } from '../lib/icons';
import { tr, both, uiLang, setUiLang } from '../lib/uilang';
import { api, onLive, snapshot } from '../lib/api';
import { send } from '../lib/ui';
import { openLedger } from '../screens/ledgerreport';
import { AskPanel } from '../screens/asknumera';
import { installKeys } from '../lib/keys';
import { tileByKey, tileOfCode, tileMenu, visibleTiles, openTileKey, setOpenTile, touchTile, touchScreen, TILE_BY_KEY, type TileState } from '../lib/launcher';
import { Launcher, AppSwitcher } from '../screens/launcher';
import { openVoucher } from '../screens/voucher';
import { openInvoicePrint } from '../screens/invoice';
import { openDoc } from '../screens/orders';

export type Company = { id: string; name: string; fy: string; state: string; constitution: string; books_from: string };
export type Ctx = { tab?: string; company?: Company; toast: (t: string) => void; go: (code: string) => void };

// Approved Cell N mark + Numera wordmark (constant, from the approved home page)
const LOGO_SVG = '<svg class="logo" viewBox="0 0 337.6 80" aria-label="Numera"><g transform="scale(1.0000) translate(-20 -20)"><rect x="20" y="20" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="41" y="20" width="17" height="17" rx="4" fill="currentColor" opacity="0.2"/><rect x="62" y="20" width="17" height="17" rx="4" fill="currentColor" opacity="0.2"/><rect x="83" y="20" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="20" y="41" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="41" y="41" width="17" height="17" rx="4" class="a" opacity="1"/><rect x="62" y="41" width="17" height="17" rx="4" fill="currentColor" opacity="0.2"/><rect x="83" y="41" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="20" y="62" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="41" y="62" width="17" height="17" rx="4" fill="currentColor" opacity="0.2"/><rect x="62" y="62" width="17" height="17" rx="4" class="a" opacity="1"/><rect x="83" y="62" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="20" y="83" width="17" height="17" rx="4" fill="currentColor" opacity="1"/><rect x="41" y="83" width="17" height="17" rx="4" fill="currentColor" opacity="0.2"/><rect x="62" y="83" width="17" height="17" rx="4" fill="currentColor" opacity="0.2"/><rect x="83" y="83" width="17" height="17" rx="4" fill="currentColor" opacity="1"/></g><g fill="currentColor" transform="translate(102.0 58)"><path transform="translate(0.00 0) scale(0.03100 -0.03100)" d="M876 0V510Q876 547 872.0 604.5Q868 662 847.0 720.0Q826 778 778.5 817.0Q731 856 644 856Q609 856 569.0 845.0Q529 834 494.0 802.5Q459 771 436.5 710.0Q414 649 414 548L258 622Q258 750 310.0 862.0Q362 974 466.5 1043.0Q571 1112 730 1112Q857 1112 937.0 1069.0Q1017 1026 1061.5 960.0Q1106 894 1125.0 822.5Q1144 751 1148.0 692.0Q1152 633 1152 606V0ZM138 0V1080H380V722H414V0Z"/><path transform="translate(38.19 0) scale(0.03100 -0.03100)" d="M542 -32Q415 -32 335.0 11.0Q255 54 210.5 120.0Q166 186 147.0 257.5Q128 329 124.0 388.0Q120 447 120 474V1080H396V570Q396 533 400.0 475.5Q404 418 425.0 360.0Q446 302 493.5 263.0Q541 224 628 224Q663 224 703.0 235.0Q743 246 778.0 277.5Q813 309 835.5 370.5Q858 432 858 532L1014 458Q1014 330 962.0 218.0Q910 106 805.5 37.0Q701 -32 542 -32ZM892 0V358H858V1080H1132V0Z"/><path transform="translate(76.38 0) scale(0.03100 -0.03100)" d="M1440 0V638Q1440 745 1389.5 804.5Q1339 864 1250 864Q1193 864 1151.0 837.5Q1109 811 1085.5 763.5Q1062 716 1062 654L948 730Q948 841 1000.5 926.0Q1053 1011 1141.5 1058.5Q1230 1106 1338 1106Q1523 1106 1617.5 996.5Q1712 887 1712 710V0ZM138 0V1080H378V722H412V0ZM790 0V638Q790 745 739.5 804.5Q689 864 600 864Q515 864 463.5 805.5Q412 747 412 654L298 734Q298 840 351.0 924.0Q404 1008 493.5 1057.0Q583 1106 694 1106Q821 1106 902.5 1052.0Q984 998 1023.0 908.0Q1062 818 1062 710V0Z"/><path transform="translate(131.94 0) scale(0.03100 -0.03100)" d="M642 -30Q476 -30 349.5 41.5Q223 113 151.5 238.5Q80 364 80 526Q80 703 150.0 834.0Q220 965 343.0 1037.5Q466 1110 626 1110Q796 1110 915.0 1030.0Q1034 950 1091.0 805.0Q1148 660 1131 464H862V564Q862 729 809.5 801.5Q757 874 638 874Q499 874 433.5 789.5Q368 705 368 540Q368 389 433.5 306.5Q499 224 626 224Q706 224 763.0 259.0Q820 294 850 360L1122 282Q1061 134 929.5 52.0Q798 -30 642 -30ZM284 464V666H1000V464Z"/><path transform="translate(168.39 0) scale(0.03100 -0.03100)" d="M140 0V1080H380V816L354 850Q375 906 410.0 952.0Q445 998 496 1028Q535 1052 581.0 1065.5Q627 1079 676.0 1082.5Q725 1086 774 1080V826Q729 840 669.5 835.5Q610 831 562 808Q514 786 481.0 749.5Q448 713 431.0 663.5Q414 614 414 552V0Z"/><path transform="translate(192.70 0) scale(0.03100 -0.03100)" d="M440 -30Q324 -30 243.5 14.5Q163 59 121.5 133.5Q80 208 80 298Q80 373 103.0 435.0Q126 497 177.5 544.5Q229 592 316 624Q376 646 459.0 663.0Q542 680 647.0 695.5Q752 711 878 730L780 676Q780 772 734.0 817.0Q688 862 580 862Q520 862 455.0 833.0Q390 804 364 730L118 808Q159 942 272.0 1026.0Q385 1110 580 1110Q723 1110 834.0 1066.0Q945 1022 1002 914Q1034 854 1040.0 794.0Q1046 734 1046 660V0H808V222L842 176Q763 67 671.5 18.5Q580 -30 440 -30ZM498 184Q573 184 624.5 210.5Q676 237 706.5 271.0Q737 305 748 328Q769 372 772.5 430.5Q776 489 776 528L856 508Q735 488 660.0 474.5Q585 461 539.0 450.0Q493 439 458 426Q418 410 393.5 391.5Q369 373 357.5 351.0Q346 329 346 302Q346 265 364.5 238.5Q383 212 417.0 198.0Q451 184 498 184Z"/></g></svg>';
export const LOGO = <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: LOGO_SVG }} />;

const SHORTCUTS: [string, string][] = [['Ctrl K', 'Search menus or type a screen code'], ['Alt A', 'Switch app'], ['Alt Home', 'Back to the launch pad'], ['Enter', 'Next field (Shift+Enter goes back)'], ['Tab', 'Next field or button'],
  ['Ctrl S / Ctrl Enter', 'Save: presses the blue button'], ['Esc', 'Close the open form or menu'], ['↑ ↓', 'Move in lists and grids; Enter opens a row'],
  ['Alt ← →', 'Switch tabs on a screen'], ['Alt M', 'Email the open invoice'], ['Alt G', 'Godown of the current invoice or order line (Tab skips it)'], ['↓ on a menu', 'Open the top menu; ← → for the next module'], ['Alt Q', 'Ask Numera: ask anything, on any screen'], ['F1 or ?', 'This list']];
export type Me = { name: string; email: string; role: string | null; access?: { profile: { id: string; name: string; perms: Record<string, string> } | null; must_change?: boolean; home?: string | null }; modules_off?: string[]; groups_off?: string[]; console_role?: string | null;
  account?: { kind: string; plan: string | null; ends_on: string | null; days_left: number | null; read_only: string | null } } | null;
/** CON-03: the menus without the groups of modules switched off for this company (from /api/auth/me), and the codes they hid. */
export function menusFor(me?: Me): { menus: Module[]; offCodes: Set<string> } {
  const off = new Set(me?.groups_off || []); const offCodes = new Set<string>(); const onCodes = new Set<string>();
  const menus = ALL_MODULES.map(m => ({ ...m, groups: m.groups.filter(g => { const hide = off.has(m.name + '/' + g.name); for (const it of g.items) (hide ? offCodes : onCodes).add(it.code); return !hide; }) }))
    .filter(m => m.name === 'Home' || m.groups.length)
    // APP-01: a module app (/app/hrms/ ...) shows only its own module in the top menu
    .filter(m => { const only = appFromPath(location.pathname)?.module; return !only || m.name === 'Home' || m.name === only; });
  for (const c of onCodes) offCodes.delete(c);   // a code also shown in a group that is on stays open
  return { menus, offCodes };
}
export function Shell({ route, screens, me, onSignOut }: { route: { screen: string; tab?: string }; screens: Record<string, (c: Ctx) => ReactNode>; me?: Me; onSignOut?: () => void }) {
  const { menus: FULL, offCodes } = useMemo(() => menusFor(me), [me]);
  // A screen (and tab) is shut when every menu entry that opens it belongs to a module switched off for this company.
  const shut = useMemo(() => { const its = Object.values(CODES).filter(c => c.screen === route.screen && (!route.tab || !c.tab || c.tab === route.tab));
    const exact = its.filter(c => route.tab ? c.tab === route.tab : true); const pool = exact.length ? exact : its;
    return pool.length > 0 && pool.every(c => offCodes.has(c.code)) ? pool[0] : null; }, [route, offCodes]);
  const current = useMemo(() => Object.values(CODES).find(c => c.screen === route.screen && (!route.tab || c.tab === route.tab)) || CODES.HOME, [route]);
  // LNC-01: the open app (launcher tile). Its own menu only, so the screen stays quiet. A screen opened from search or a
  // link that is in another app moves to that app. The launcher itself (#/apps) has no side panel.
  const onApps = route.screen === 'apps';
  const tile = useMemo(() => { if (onApps) return undefined; const cur = tileByKey(openTileKey());
    const has = (t?: typeof cur) => !!t && (t.menu === 'Home' ? current.module === 'Home' : !!tileMenu(t, FULL)?.groups.some(g => g.items.some(i => i.code === current.code)));
    return has(cur) ? cur : tileOfCode(current.code) || (current.module === 'Home' ? TILE_BY_KEY.dashboard : undefined); }, [current, onApps, FULL]);
  useEffect(() => { if (tile && tile.key !== openTileKey()) { setOpenTile(tile.key); if (me) touchTile(me.email, tile.key); } }, [tile]);
  const MODULES = useMemo(() => { if (!tile) return FULL; if (tile.menu === 'Home') return FULL.filter(m => m.name === 'Home');
    const m = tileMenu(tile, FULL); return m && m.groups.length ? [m] : FULL; }, [tile, FULL]);
  const label = (name: string) => tile && tile.menu === name ? tile.name : name;
  // Inside one app the bar's tabs are the app's own groups (Vouchers, Masters ...), each opening its list.
  const inApp = !!tile && tile.menu !== 'Home' && MODULES.length === 1 && MODULES[0].name === tile.menu;
  const NAV: Module[] = onApps ? [] : inApp ? MODULES[0].groups.map(g => ({ name: g.name, groups: [g] })) : MODULES;
  const [sw, setSw] = useState(false);   // Alt+A app switcher
  const [mod, setMod] = useState(current.module);
  const [lng, setLng] = useState(uiLang()); // PLT-10: menu language
  const flipLang = () => { const n = lng === 'hi' ? 'en' : 'hi'; setUiLang(n); setLng(n); };
  const [dd, setDd] = useState<{ m: string; left: number; top: number } | null>(null);
  const [q, setQ] = useState(''); const [k, setK] = useState(0);
  const [msg, setMsg] = useState(''); const [menuOpen, setMenuOpen] = useState(false);
  const [company, setCompany] = useState<Company>();
  const [cos, setCos] = useState<(Company & { current?: boolean })[]>([]); const [coOpen, setCoOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [net, setNet] = useState({ ok: true, text: 'Online' });
  const [clock, setClock] = useState(new Date());
  const [pct, setPct] = useState<Record<string, { p1: number; all: number; n: number }>>({});
  const timer = useRef<number>(0), hov = useRef<number>(0), qRef = useRef<HTMLInputElement>(null);
  // PLT-17 alerts: what needs attention, refreshed on each screen change and every 5 minutes.
  const [al, setAl] = useState<{ alerts: any[]; count: number } | null>(null); const [alOpen, setAlOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [ask, setAsk] = useState(false);   // ASK-01 Ask Numera panel (Alt Q)
  const loadAlerts = () => { if (!me) return; api('/api/alerts').then(setAl).catch(() => setAl(null)); };
  useEffect(() => { loadAlerts(); const t = window.setInterval(loadAlerts, 300000); return () => clearInterval(t); }, [me, route.screen]);
  const snooze = (code: string, days: number) => send('POST', '/api/alerts/snooze', { code, days }).then(loadAlerts).catch(() => {});

  const toast = (t: string) => { setMsg(t); clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(''), 2600); };
  const go = (code: string) => {
    setDd(null); setQ('');
    const it = CODES[code]; if (!it) { toast(`No screen called ${code}`); return; }
    if (offCodes.has(code)) { toast(`${code} · ${it.title} is not switched on for this company`); return; }
    if (!it.screen || !screens[it.screen]) { toast(`${code} · ${it.title}: coming soon.`); return; }
    location.hash = hashFor(it);
  };

  useEffect(() => { if (me && current.code !== 'HOME' && current.code !== 'APP1') touchScreen(me.email, current.code); }, [current]);
  useEffect(() => { setMod(current.module); setMenuOpen(false); if (current.code !== 'HOME') setRecent(r => [current.code, ...r.filter(x => x !== current.code)].slice(0, 4)); }, [current]);
  useEffect(() => {
    api<(Company & { current?: boolean })[]>('/api/companies').then(cs => { setCos(cs); setCompany(cs.find(c => c.current) || cs[0]); }).catch(() => setNet({ ok: false, text: 'Server not reachable' }));
    const t = setInterval(() => setClock(new Date()), 30000);
    const stamp = () => { const s = snapshot(); if (s) setNet({ ok: true, text: (s.live ? 'Live · updated ' : 'Snapshot ') + new Date(s.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) }); };
    // % complete per module (Phase 1 features), refreshed with the progress data
    const loadPct = () => api('/api/progress').then((p: any) => {
      const out: Record<string, { p1: number; all: number; n: number }> = {};
      const avg = (a: any[]) => a.length ? Math.round(a.reduce((s, f) => s + f.pct, 0) / a.length) : 0;
      for (const m of MODULES.slice(1)) { const fs = moduleFeatures(m.name, p.features); out[m.name] = { p1: avg(fs.filter((f: any) => f.phase === 1)), all: avg(fs), n: fs.length }; }
      setPct(out);
    }).catch(() => {});
    if (snapshot()) loadPct(); const pt = 0;
    stamp(); const offLive = onLive(() => { stamp(); loadPct(); }); const off = () => { offLive(); clearInterval(pt); };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); qRef.current?.focus(); }
      else if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'a' || e.code === 'KeyA')) { e.preventDefault(); setSw(o => !o); }
      else if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyQ' || e.key.toLowerCase() === 'q')) { e.preventDefault(); setAsk(o => !o); }
      else if (e.altKey && e.key === 'Home') { e.preventDefault(); setSw(false); location.hash = '#/apps'; } else if (e.key === 'Escape') { setDd(null); setMenuOpen(false); setHelp(false); }
      // UX-09: F1 (or ? outside a field) shows the keyboard shortcuts
      else if (e.key === 'F1' || (e.key === '?' && !(e.target as HTMLElement)?.matches?.('input, textarea, select'))) { e.preventDefault(); setHelp(h => !h); } };
    addEventListener('keydown', key); const offKeys = installKeys();
    return () => { clearInterval(t); off(); removeEventListener('keydown', key); offKeys(); };
  }, []);

  const menuHits = q.trim() ? Object.values(CODES).filter(c => !offCodes.has(c.code)).filter(c => c.code.toLowerCase().startsWith(q.trim().toLowerCase()) || both(c.title).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  // PLT-15: records from the books as well as screens, after a short pause in typing.
  const [found, setFound] = useState<any>(null); const sTimer = useRef<number>(0);
  useEffect(() => { clearTimeout(sTimer.current); const t = q.trim(); if (!me || t.length < 2 || CODES[t.toUpperCase()]) { setFound(null); return; }
    sTimer.current = window.setTimeout(() => api('/api/search?q=' + encodeURIComponent(t)).then(r => setFound(r.q === t ? r : null)).catch(() => setFound(null)), 220); }, [q, me]);
  const f2 = (n: number) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const KIND: Record<string, string> = { quotation: 'Quotation', sales_order: 'Sales order', delivery_challan: 'Delivery challan', purchase_order: 'Purchase order', goods_receipt: 'Goods receipt', rejection_in: 'Rejection in', rejection_out: 'Rejection out' };
  type Hit = { key: string; code: string; title: string; sub?: string; group: string; run: () => void };
  const hits: Hit[] = [
    ...menuHits.map(c => ({ key: 'm' + c.code, code: c.code, title: tr(c.title), group: 'Screens', run: () => go(c.code) })),
    ...(found?.ledgers || []).map((l: any) => ({ key: 'l' + l.id, code: 'LR01', title: l.name, sub: [l.grp, l.gstin || l.pan].filter(Boolean).join(' · '), group: 'Ledgers', run: () => openLedger(l.id, go) })),
    ...(found?.items || []).map((i: any) => ({ key: 'i' + i.id, code: 'IT01', title: i.name, sub: [i.code, i.hsn ? (i.is_service ? 'SAC ' : 'HSN ') + i.hsn : ''].filter(Boolean).join(' · '), group: 'Items', run: () => go('IT01') })),
    ...(found?.vouchers || []).map((v: any) => ({ key: 'v' + v.id, code: v.number, title: v.party || v.vtype, sub: `${v.vtype} · ${v.date.split('-').reverse().join('-')} · ₹${f2(v.total)}${v.ref_no ? ' · ' + v.ref_no : ''}${v.status === 'cancelled' ? ' · cancelled' : ''}`, group: 'Vouchers and invoices',
      run: () => v.has_doc ? openInvoicePrint(v.id, go) : openVoucher(v.id, v.base_type, go) })),
    ...(found?.docs || []).map((d: any) => ({ key: 'd' + d.id, code: d.number, title: d.party || '', sub: `${KIND[d.kind] || d.kind} · ${d.date.split('-').reverse().join('-')} · ${d.status}`, group: 'Orders and challans', run: () => openDoc(d.id, go) })),
    ...(found?.notices || []).map((n: any) => ({ key: 'n' + n.id, code: n.form, title: n.subject, sub: n.ref_no, group: 'GST notices', run: () => go('NT01') })),
  ];
  const pick = (x?: Hit) => { if (!x) return; setQ(''); setFound(null); qRef.current?.blur(); x.run(); };
  const openDd = (m: string, el: HTMLElement) => { const g = NAV.find(x => x.name === m)!; if (!g.groups.length) { setDd(null); return; } const r = el.getBoundingClientRect(); setDd({ m, left: Math.min(r.left, innerWidth - 250), top: r.bottom }); };
  // BUG-09: the top menu by keyboard. Arrow Down opens a module's list, Up/Down walk it, Left/Right move to the next module, Esc closes.
  const modBtn = (name: string) => document.querySelector<HTMLButtonElement>(`.top .mods button[data-mod="${name}"]`);
  const ddFirst = () => window.setTimeout(() => document.querySelector<HTMLButtonElement>('.dd.o button:not([disabled])')?.focus(), 30);
  const modStep = (name: string, d: number) => { const i = NAV.findIndex(x => x.name === name); const n = NAV[(i + d + NAV.length) % NAV.length]; const b = modBtn(n.name); if (!b) return null; b.focus(); return { n: n.name, b }; };
  const modKey = (e: React.KeyboardEvent<HTMLButtonElement>, name: string) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); clearTimeout(hov.current); openDd(name, e.currentTarget); ddFirst(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const t = modStep(name, e.key === 'ArrowRight' ? 1 : -1); if (t && dd) openDd(t.n, t.b); }
    else if (e.key === 'Escape') setDd(null);
  };
  const ddKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!dd) return; const list = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])')]; const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = i + (e.key === 'ArrowDown' ? 1 : -1); if (n < 0) { modBtn(dd.m)?.focus(); return; } list[Math.min(n, list.length - 1)]?.focus(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const t = modStep(dd.m, e.key === 'ArrowRight' ? 1 : -1); if (t) { openDd(t.n, t.b); ddFirst(); } }
    else if (e.key === 'Escape') { e.preventDefault(); const m = dd.m; setDd(null); modBtn(m)?.focus(); }
    else if (e.key === 'Tab') setDd(null);
  };
  const built = (it: Item) => !!(it.screen && screens[it.screen]);
  // USR-02: a permission profile hides the menus and screens it gives no View right on.
  const perms = me?.access?.profile?.perms;
  const canSee = (it: Item) => { const c = CODES[it.code]; return !perms || ['PW01', 'CA01'].includes(it.code) || c?.module === 'Ask Numera' || !c?.group || lettersFor(perms, `${c.module}/${c.group}`).includes('v'); };
  // USR-01: a user's own start screen, once per sign-in, when the address names none
  useEffect(() => { const h = me?.access?.home; if (h && CODES[h] && (!location.hash || location.hash === '#/home') && !sessionStorage.getItem('nm-home-done')) { sessionStorage.setItem('nm-home-done', '1'); go(h); } }, [me?.access?.home]);
  const modSeen = (name: string) => name === 'Home' || MODULES.find(x => x.name === name)!.groups.some(g => g.items.some(canSee));
  const sideItem = (it: Item) => <button key={it.code} className={'si' + (current.code === it.code ? ' on' : '')} disabled={!built(it)} title={built(it) ? undefined : 'Coming soon: being built'} onClick={() => go(it.code)}><Icon k={it.code === 'BP01' ? 'build' : it.screen ? 'list' : 'doc'} />{tr(it.title)}<code>{it.code}</code></button>;
  const y = company ? +company.fy.slice(3, 7) : 0;
  // LNC-01 the apps this user has, for the launcher
  const tiles = useMemo(() => visibleTiles(FULL, c => !!CODES[c] && !offCodes.has(c) && canSee(CODES[c]) && !(perms && ['PW01', 'CA01'].includes(c)), c => built(CODES[c]), { console: !!me?.console_role }), [FULL, offCodes, me]);
  const openApp = (t: TileState, newTab?: boolean) => { setSw(false);
    if (newTab) { window.open(location.pathname + location.search + (t.tile.href || '#/apps/' + t.tile.key), '_blank'); return; }
    if (t.tile.href) { location.hash = t.tile.href; return; }
    setOpenTile(t.tile.key); if (me) touchTile(me.email, t.tile.key);
    if (t.start) go(t.start); else toast(`${t.tile.name}: its screens are being built`); };
  // #/apps/<app> opens that app (a tile opened in a new tab, or a link someone shared)
  useEffect(() => { if (onApps && route.tab) { const t = tiles.find(x => x.tile.key === route.tab); if (t) openApp(t); else history.replaceState(null, '', '#/apps'); } }, [route, tiles]);
  // apps in the bar's search too, above screens and records
  const qs = q.trim().toLowerCase();
  if (qs) hits.unshift(...tiles.filter(t => both(t.tile.name).toLowerCase().includes(qs)).slice(0, 4).map(t => ({ key: 'a' + t.tile.key, code: 'APP', title: tr(t.tile.name), sub: t.tile.about, group: 'Apps', run: () => openApp(t) })));
  const screen = shut ? () => <NotOn item={shut} me={me} /> : screens[route.screen] || screens.home;
  // Screen numbers (docs/screen-numbers.md): the screen's code, or its open tab (CODE-T2), at the left of the status bar.
  const sn = current.code !== 'HOME' || route.screen === 'home' ? current.code : Object.values(CODES).find(c => c.screen === route.screen)?.code || route.screen.toUpperCase();
  const [snTab, setSnTab] = useState('');
  useEffect(() => { const m = document.querySelector('.wrap > main'); if (!m) return;
    // A box drawn more than once (in a loop, or a helper used twice) gets .1, .2 ... after its number so each one can be quoted.
    const f = () => { setSnTab([...m.querySelectorAll('.tabs button.on[data-sn]')].map(b => b.getAttribute('data-sn')).join(' '));
      const by: Record<string, Element[]> = {}; m.querySelectorAll('h2[data-sn]').forEach(h => (by[h.getAttribute('data-sn')!] ||= []).push(h));
      for (const hs of Object.values(by)) hs.forEach((h, i) => { const k = hs.length > 1 ? '.' + (i + 1) : ''; if ((h.getAttribute('data-snk') || '') !== k) k ? h.setAttribute('data-snk', k) : h.removeAttribute('data-snk'); }); };
    f(); const o = new MutationObserver(f); o.observe(m, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); return () => o.disconnect(); }, [route]);

  const coMenu = <div className="co-dd" role="menu"><div className="dh" data-snf="TOP1-4">Select Company</div>{cos.map(c => <button key={c.id} className={c.id === company?.id ? 'on' : ''}
          onClick={() => { setCoOpen(false); if (c.id !== company?.id) send('POST', '/api/session/company', { company_id: c.id }).then(() => { location.hash = '#/apps'; location.reload(); }).catch(e => toast(e.message)); }}>
          <span>{c.name}<small>{c.fy} · {c.state}</small></span>{c.id === company?.id && <code>Open</code>}</button>)}<button onClick={() => { setCoOpen(false); go('NC01'); }}><span>+ New Company<small>Start books for another business</small></span></button></div>;
  return <>
    <div className="top">
      <button className="hb" aria-label="Menu" onClick={e => { e.stopPropagation(); setMenuOpen(o => !o); }}><Icon k="menu" /></button>
      <a className={'apps' + (onApps ? ' on' : '')} href="#/apps" title="Launch pad (Alt+Home) · switch app (Alt+A)"><Icon k="grid" /><span>{tr('Launch Pad')}</span></a>
      {tile && !onApps ? <div className={'brand app s-' + tile.cat}><span className="lt-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={tile.icon} /></svg></span><b>{tr(tile.name)}</b></div> : <div className="brand">{LOGO}</div>}
      <nav className="mods" onMouseLeave={() => { clearTimeout(hov.current); hov.current = window.setTimeout(() => setDd(null), 250); }}>
        {NAV.filter(m => m.name === 'Home' ? !inApp && !onApps : m.groups.some(g => g.items.some(canSee))).map(m => <div key={m.name} className={(inApp ? m.name === current.group : m.name === mod) ? 'on' : ''}><button
          onMouseEnter={e => { const el = e.currentTarget; clearTimeout(hov.current); hov.current = window.setTimeout(() => openDd(m.name, el), 180); }}
          data-mod={m.name} onClick={e => { if (inApp) openDd(m.name, e.currentTarget); else { setMod(m.name); setDd(null); } }} onKeyDown={e => modKey(e, m.name)}>{tr(inApp ? m.name : label(m.name))}</button></div>)}
      </nav>
      <span className="sp" />
      <div className="q"><Icon k="search" />
        <input ref={qRef} value={q} placeholder="Search or type a code" autoComplete="off" spellCheck={false} aria-label="Search menus"
          onChange={e => { setQ(e.target.value); setK(0); }}
          onKeyDown={e => {
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) { e.preventDefault(); setK((k + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length); }
            else if (e.key === 'Enter' && q.trim()) { const v = q.trim().toUpperCase(); if (CODES[v]) { setQ(''); go(v); } else if (hits[k]) pick(hits[k]); else go(v); }
            else if (e.key === 'Escape') { setQ(''); (e.target as HTMLInputElement).blur(); }
          }} /><kbd>Ctrl K</kbd>
        <div className={'res' + (q.trim() ? ' o' : '')} data-snf="TOP1-1">{hits.length ? hits.map((h, n) => <div key={h.key} className="res-g">{(n === 0 || hits[n - 1].group !== h.group) && <small>{h.group}</small>}
          <button className={n === k ? 'k' : ''} onMouseDown={e => e.preventDefault()} onClick={() => pick(h)}><code>{h.code}</code><span>{h.title}{h.sub && <em>{h.sub}</em>}</span></button></div>)
          : <button disabled>{q.trim().length < 2 ? 'Type a little more' : 'Nothing found'}</button>}</div>
      </div>
      <div className="ic">{!offCodes.has('ANA1') && <button className="ib" title="Ask Numera (Alt Q)" aria-expanded={ask} onClick={() => setAsk(!ask)}><Icon k="spark" /></button>}<button className="ib h" title="Keyboard shortcuts (F1)" aria-expanded={help} onClick={() => setHelp(!help)}><Icon k="help" /></button>
        {help && <div className="al" role="dialog" aria-label="Keyboard shortcuts"><div className="al-h"><b data-snf="TOP1-2">Keyboard Shortcuts</b><span>F1 or ? to show or hide</span></div>
          <dl className="kv keys-k">{SHORTCUTS.map(([k, t]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{t}</dd></div>)}</dl></div>}<button className="ib" title="Alerts" aria-expanded={alOpen} onClick={() => setAlOpen(!alOpen)}><Icon k="bell" />{al?.count ? <b className="ib-n">{al.count > 99 ? '99+' : al.count}</b> : null}</button>
        {alOpen && <div className="al" role="dialog" aria-label="Alerts"><div className="al-h"><b data-snf="TOP1-3">Alerts</b><span>{al?.count ? `${al.count} need${al.count === 1 ? 's' : ''} attention` : 'Nothing needs attention'}</span></div>
          {(al?.alerts || []).map(a => <div key={a.code} className={'al-i ' + a.level + (a.snoozed_until ? ' off' : '')}><div><b>{a.title}</b><small>{a.area} · {a.detail}</small></div>
            <div className="al-a"><button className="btn t" onClick={() => { setAlOpen(false); go(a.go); }}>Open</button>
              {a.level !== 'info' && (a.snoozed_until ? <button className="btn t" onClick={() => snooze(a.code, 0)}>Show again</button> : <button className="btn t" onClick={() => snooze(a.code, 1)}>Later today</button>)}</div></div>)}
          {!al && <p className="note">Alerts are not available.</p>}</div>}<button className="lng" title={lng === 'hi' ? 'Menus in English' : 'मेनू हिन्दी में (Menus in Hindi)'} aria-label="Menu language" onClick={flipLang}>{lng === 'hi' ? 'EN' : 'हि'}</button>{me?.console_role && <a className="lng" href="#/console" title="Numera Console: customers, subscriptions, trials, demos, modules">Console</a>}<button className="av" title={me ? `${me.name} (${me.role || 'user'}) · click to sign out` : 'Published copy'} onClick={() => me && onSignOut?.()}>{me ? me.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : 'MP'}</button></div>
    </div>
    <div className={'dd' + (dd ? ' o' : '')} style={dd ? { left: dd.left, top: dd.top } : undefined} onKeyDown={ddKey}
      onMouseEnter={() => clearTimeout(hov.current)} onMouseLeave={() => { hov.current = window.setTimeout(() => setDd(null), 250); }}>
      {dd && NAV.find(x => x.name === dd.m)?.groups.filter(g => g.items.some(canSee)).map(g => <div key={g.name}><div className="dh">{tr(g.name)}</div>{g.items.filter(canSee).map(it => <button key={it.code} disabled={!built(it)} title={built(it) ? undefined : 'Coming soon: being built'} onClick={() => go(it.code)}>{tr(it.title)}{!built(it) && <em className="soon">Soon</em>}<code>{it.code}</code></button>)}</div>)}
    </div>
    <div className={'wrap' + (menuOpen ? ' m' : '') + (onApps ? ' full' : '')} onClick={() => { setDd(null); setCoOpen(false); }}>
      <aside><div className="co-side"><button className="co" title="Switch company" aria-expanded={coOpen} onClick={e => { e.stopPropagation(); setCoOpen(!coOpen); }}><b title={company?.name}>{company?.name || 'Numera'}</b><small>{company ? company.fy + ' · Switch company' : ''}</small></button>
        {coOpen && coMenu}</div>
      {mod === 'Home' ? <>
        <h3>Home</h3>
        <button className={'si' + (current.code === 'HOME' ? ' on' : '')} onClick={() => go('HOME')}><Icon k="grid" />{tr('Dashboard')}</button>
        {snapshot() && sideItem(CODES.BP01)}
        <h6>Favourites</h6>{['LD01', 'GR01', 'CC01', 'CO01'].filter(c => canSee(CODES[c]) && !offCodes.has(c)).map(c => sideItem(CODES[c]))}
        {recent.filter(c => !offCodes.has(c) && canSee(CODES[c])).length > 0 && <><h6>Recently Opened</h6>{recent.filter(c => !offCodes.has(c) && canSee(CODES[c])).map(c => sideItem(CODES[c]))}</>}
        <div className="sep" /><button className="si" onClick={() => { location.hash = '#/apps'; }}><Icon k="grid" />{tr('All Apps')}</button>
      </> : <>
        <h3>{tr(label(mod))}</h3>
        {(MODULES.find(x => x.name === mod) || { groups: [] as Module['groups'] }).groups.filter(g => g.items.some(canSee)).map(g => <div key={g.name}><h6>{tr(g.name)}</h6>{g.items.filter(canSee).map(sideItem)}</div>)}
        <div className="sep" /><button className="si" onClick={() => { location.hash = '#/apps'; }}><Icon k="grid" />{tr('All Apps')}</button>
      </>}</aside>
      <main key={route.screen + (route.tab || '')} style={{ '--sn': JSON.stringify(sn) } as React.CSSProperties}>{me?.account?.read_only ? <div className="cd acc-warn"><b>Read-only.</b> {me.account.read_only}</div>
        : me?.account?.kind === 'trial' && me.account.days_left != null && me.account.days_left <= 7 ? <div className="cd acc-warn">Free trial: {me.account.days_left === 0 ? 'ends today' : `${me.account.days_left} day${me.account.days_left === 1 ? '' : 's'} left`}. Ask Numera to start your subscription.</div>
        : me?.account?.kind === 'demo' && me.account.days_left != null ? <div className="cd acc-warn">Demo company: changes are fine to try; it ends {me.account.days_left === 0 ? 'today' : `in ${me.account.days_left} day${me.account.days_left === 1 ? '' : 's'}`}.</div> : null}{me?.access?.must_change && current.code !== 'PW01' && <div className="cd acc-warn"><b>Please change your password.</b> The owner set it for you; choose your own now. <button className="btn p" onClick={() => go('PW01')}>Change Password</button></div>}
        {onApps ? <>{coOpen && <div className="lnc-codd" onClick={e => e.stopPropagation()}>{coMenu}</div>}<Launcher tiles={tiles} email={me?.email || ''} name={me?.name}
          who={me?.access?.profile?.name || (me?.role ? me.role.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : undefined)} company={company} alerts={al?.alerts || []}
          open={openApp} go={go} search={first => { setQ(first); setK(0); qRef.current?.focus(); }} switchCompany={e => { e.stopPropagation(); setCoOpen(!coOpen); }} /></>
          : canSee(current) ? <><PrintHead />{screen({ tab: route.tab, company, toast, go })}</> : <div className="cd empty">Your permission profile ({me?.access?.profile?.name}) does not include {current.title} ({current.code}). Ask the owner if you need it.</div>}</main>
    </div>
    <footer><span className="sn" title="Screen number: quote it when you report a problem. Boxes show their own number before their title.">{snTab ? snTab.split(' ').map(t => sn + '-' + t).join(' ') : sn}</span><span className={net.ok ? 'ok' : 'bad'}>{net.text}</span><span className="h">User <code>{me ? me.email.split('@')[0].toUpperCase() : 'VIEW'}</code></span>
      {y > 0 && <span className="h">Period 01-04-{y} to 31-03-{y + 1}</span>}
      <span className="r">{clock.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></footer>
    <div className={'toast' + (msg ? ' o' : '')}>{msg}</div>
    {!offCodes.has('ANA1') && <AskPanel open={ask} close={() => setAsk(false)} go={go} screen={current.code} />}
    {sw && <AppSwitcher tiles={tiles} current={tile?.key} open={t => openApp(t)} close={() => setSw(false)} />}
  </>;
}

/** CON-03: in place of a screen whose module is switched off for this company. */
function NotOn({ item, me }: { item: Item & { module: string }; me?: Me }) {
  return <div className="cd empty" data-snf="OFF1">
    <h1>{item.title} is not switched on</h1>
    <p>{item.module} › {item.title} ({item.code}) is part of a module this company does not have{me?.account?.plan ? ` on the ${me.account.plan} plan` : ''}. Your data is kept; ask Numera to switch it on and it comes back as it was.</p>
    <p><a href="#/apps">Back to all apps</a></p>
  </div>;
}
