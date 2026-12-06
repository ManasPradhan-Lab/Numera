/* Numera shell: top menu, side panel, code search, router.
   Layout and look come from css/theme.css + css/app.css (approved home page).
   Screens register with Numera.screen(id, {...}) in web/screens/<id>.js. */
(() => {
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', doc: '<path d="M6 3h9l4 4v14H6zM9 10h7M9 14h7M9 18h4"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  build: '<path d="M3 21h18M5 21V10l7-6 7 6v11M9 21v-6h6v6"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', down: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>'
};
const I = k => `<svg class="i" viewBox="0 0 24 24">${ic[k] || ic.doc}</svg>`;

// [module, [[group, [[code, title, screen?]]]]]; screen = registered screen id, else "coming in stage"
const MODS = [['Home', []],
 ['Accounting', [['Vouchers', [['JV01', 'Journal Voucher'], ['PV01', 'Payment Voucher'], ['RV01', 'Receipt Voucher'], ['CV01', 'Contra Voucher'], ['DN01', 'Debit Note'], ['CN01', 'Credit Note']]], ['Masters', [['LD01', 'Ledgers'], ['GR01', 'Account Groups', 'settings', 'groups'], ['CC01', 'Cost Centres']]], ['Period', [['PC01', 'Year-End Close'], ['PC02', 'Lock Period']]]]],
 ['Sales', [['Documents', [['SI01', 'Sales Invoice'], ['SO01', 'Sales Order'], ['DC01', 'Delivery Challan'], ['SR01', 'Sales Return']]], ['Masters', [['CU01', 'Customers'], ['PL02', 'Price Lists']]]]],
 ['Purchase', [['Documents', [['PI01', 'Purchase Bill'], ['PO01', 'Purchase Order'], ['GR02', 'Goods Receipt'], ['PR01', 'Purchase Return']]], ['Masters', [['VE01', 'Vendors']]]]],
 ['Inventory', [['Stock', [['IT01', 'Items'], ['ST01', 'Stock Summary'], ['ST02', 'Stock Transfer'], ['BOM1', 'Bill of Materials']]]]],
 ['Banking', [['Bank', [['BR01', 'Bank Reconciliation'], ['BS01', 'Import Statement'], ['CH01', 'Cheque Register']]]]],
 ['GST', [['Returns', [['G101', 'GSTR-1'], ['G3B1', 'GSTR-3B'], ['G2B1', 'GSTR-2B Match']]], ['Documents', [['EI01', 'e-Invoice'], ['EW01', 'e-Way Bill']]], ['Other Tax', [['TD01', 'TDS']]]]],
 ['Payroll', [['People', [['EM01', 'Employees'], ['AT01', 'Attendance'], ['PY01', 'Run Payroll']]]]],
 ['Reports', [['Books', [['DB01', 'Day Book'], ['LR01', 'Ledger']]], ['Financial', [['TB01', 'Trial Balance'], ['PL01', 'Profit and Loss'], ['BS02', 'Balance Sheet']]], ['Outstanding', [['AR01', 'Receivables Ageing'], ['AP01', 'Payables Ageing']]]]],
 ['Settings', [['Setup', [['CO01', 'Company Settings', 'settings', 'settings'], ['GR01', 'Account Groups', 'settings', 'groups'], ['RF01', 'GST States, Units, Rates', 'settings', 'reference'], ['US01', 'Users and Roles', 'settings', 'roles'], ['NS01', 'Number Series']]], ['Build', [['BP01', 'Build Progress', 'progress']]]]]];
const codes = {}; MODS.forEach(m => m[1].forEach(g => g[1].forEach(([c, t, s, tab]) => codes[c] = { t, s, tab, mod: m[0] })));
codes.HOME = { t: 'Dashboard', s: 'home', mod: 'Home' };
codes.BP01.mod = 'Home';

let fav = ['BP01', 'CO01', 'GR01', 'RF01'];
let recent = [];
let mod = 'Home', current = null;
const screens = {};

const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('o'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('o'), 2600); };

async function api(path) {
  if (window.NUMERA_SNAPSHOT && window.NUMERA_SNAPSHOT[path]) return window.NUMERA_SNAPSHOT[path];
  const r = await fetch(path, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

function bar() { $('#mods').innerHTML = MODS.map(([m]) => `<div class="${m == mod ? 'on' : ''}"><button data-m="${m}">${m}</button></div>`).join(''); }
function sideItem(c) { const x = codes[c]; return `<button class="si${current && current.code == c ? ' on' : ''}" data-go="${c}">${I(c == 'BP01' ? 'build' : x.s ? 'list' : 'doc')}${esc(x.t)}<code>${c}</code></button>`; }
function side() {
  if (mod == 'Home') {
    $('#side').innerHTML = `<h3>Home</h3><button class="si${current && current.code == 'HOME' ? ' on' : ''}" data-go="HOME">${I('grid')}Dashboard</button>${sideItem('BP01')}
    <h6>Favourites</h6>${fav.filter(c => codes[c]).map(sideItem).join('')}
    ${recent.length ? `<h6>Recently Opened</h6>${recent.map(sideItem).join('')}` : ''}
    <div class="sep"></div><h6>Modules</h6>${MODS.slice(1).map(([m]) => `<button class="si" data-m="${m}">${I('list')}${m}</button>`).join('')}`;
    return;
  }
  const g = MODS.find(x => x[0] == mod)[1];
  $('#side').innerHTML = `<h3>${mod}</h3>` + g.map(([h, it]) => `<h6>${h}</h6>` + it.map(([c]) => sideItem(c)).join('')).join('') +
    `<div class="sep"></div><button class="si" data-m="Home">${I('home')}Back to Home</button>`;
}
function setMod(m) { mod = m; bar(); side(); closeDD(); $('#wrap').classList.remove('m'); }
function closeDD() { $('#dd').classList.remove('o'); }
function openDD(btn) {
  const m = btn.dataset.m, g = MODS.find(x => x[0] == m)[1]; if (!g.length) { closeDD(); return; }
  const r = btn.getBoundingClientRect(), d = $('#dd');
  d.innerHTML = g.map(([h, it]) => `<div class="dh">${h}</div>` + it.map(([c, t]) => `<button data-go="${c}">${esc(t)}<code>${c}</code></button>`).join('')).join('');
  d.style.left = Math.min(r.left, innerWidth - 250) + 'px'; d.style.top = r.bottom + 'px'; d.classList.add('o');
}

function go(c) {
  closeDD(); $('#res').classList.remove('o');
  const x = codes[c];
  if (!x) { toast(`No screen called ${c}`); return; }
  if (!x.s || !screens[x.s]) { toast(`${c} · ${x.t}: not built yet. See Build Progress (BP01) for when.`); return; }
  location.hash = '#/' + x.s + (x.tab ? '/' + x.tab : '');
}
function route() {
  const [, s = 'home', tab] = (location.hash || '#/home').split('/');
  const sc = screens[s] || screens.home;
  const code = Object.keys(codes).find(k => codes[k].s == s && (!tab || codes[k].tab == tab)) || 'HOME';
  current = { code, screen: s, tab };
  if (code != 'HOME') recent = [code, ...recent.filter(x => x != code)].slice(0, 4);
  mod = codes[code].mod || 'Home'; bar(); side();
  const main = $('#main'); main.innerHTML = ''; main.scrollTop = 0;
  $('#wrap').classList.remove('m');
  clearInterval(route.timer); window.Numera.onLive = null;
  sc.mount(main, { tab, api, esc, I, toast, inr, every: (fn, ms) => { route.timer = setInterval(fn, ms); } });
}
const inr = (n, d = 0) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

function wire() {
  let hov;
  $('#mods').addEventListener('mouseover', e => { const b = e.target.closest('[data-m]'); if (!b) return; clearTimeout(hov); hov = setTimeout(() => openDD(b), 180); });
  $('#mods').addEventListener('mouseleave', () => { clearTimeout(hov); hov = setTimeout(() => { if (!$('#dd').matches(':hover')) closeDD(); }, 250); });
  $('#dd').addEventListener('mouseleave', () => { hov = setTimeout(closeDD, 250); }); $('#dd').addEventListener('mouseenter', () => clearTimeout(hov));
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    const m = e.target.closest('[data-m]'); if (m) { setMod(m.dataset.m); return; }
    const t = e.target.closest('[data-t]'); if (t) { toast(t.dataset.t); return; }
    if (!e.target.closest('.q')) $('#res').classList.remove('o'); if (!e.target.closest('#dd')) closeDD();
  });
  $('#hb').onclick = e => { e.stopPropagation(); $('#wrap').classList.toggle('m'); };
  let hits = [], k = 0;
  const find = () => {
    const v = $('#q').value.trim().toLowerCase(); if (!v) { $('#res').classList.remove('o'); return; }
    hits = Object.entries(codes).filter(([c, x]) => c.toLowerCase().startsWith(v) || x.t.toLowerCase().includes(v)).slice(0, 8); k = 0;
    $('#res').innerHTML = hits.length ? hits.map(([c, x], i) => `<button data-go="${c}" class="${i == k ? 'k' : ''}"><code>${c}</code>${esc(x.t)}</button>`).join('') : '<button disabled>No matching screen</button>';
    $('#res').classList.add('o');
  };
  $('#q').addEventListener('input', find);
  $('#q').addEventListener('keydown', e => {
    const bs = [...document.querySelectorAll('#res button[data-go]')];
    if ((e.key == 'ArrowDown' || e.key == 'ArrowUp') && bs.length) { e.preventDefault(); k = (k + (e.key == 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle('k', i == k)); }
    else if (e.key == 'Enter') { const v = $('#q').value.trim().toUpperCase(); if (!v) return; go(codes[v] ? v : (hits[k] || [v])[0]); $('#q').value = ''; }
    else if (e.key == 'Escape') { $('#q').value = ''; $('#res').classList.remove('o'); $('#q').blur(); }
  });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'k') { e.preventDefault(); $('#q').focus(); } else if (e.key == 'Escape') { closeDD(); $('#wrap').classList.remove('m'); } });
  addEventListener('hashchange', route);
  const tick = () => $('#clk').textContent = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); tick(); setInterval(tick, 30000);
}

async function company() {
  try {
    const cs = await api('/api/companies'); const c = cs[0]; if (!c) return;
    $('#coName').textContent = c.name; $('#coFy').textContent = `${c.fy} · powered by Numera`;
    const y = +c.fy.slice(3, 7); $('#period').textContent = `Period 01-04-${y} to 31-03-${y + 1}`;
    window.Numera.company = c;
  } catch (e) { $('#net').textContent = 'Server not reachable'; $('#net').className = 'bad'; }
}

// Published copy (no server): figures are embedded, then kept current from the page's live data store.
// Claude writes the newest progress to progress/current each time a build step lands.
function stamp(t, live) { $('#net').textContent = (live ? 'Live · updated ' : 'Snapshot ') + new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function applyLive(d) {
  const S = window.NUMERA_SNAPSHOT, base = S['/api/progress'];
  if (!d || !d.summary || !Array.isArray(d.stages)) return;
  const empty = () => Object.fromEntries(base.steps.map(x => [x.key, { done: false, detail: [], missing: [] }]));
  const f = d.f || {};
  const { f: _, ...rest } = d;
  S['/api/progress'] = { steps: base.steps, source: base.source, ...rest,
    tests: { ranAt: d.tests?.ranAt, results: (d.tests?.results || []).map(t => ({ ms: 0, ...t })) },
    features: base.features.map(x => f[x.id] ? { ...x, pct: f[x.id].pct, status: f[x.id].status, steps: { ...empty(), ...f[x.id].steps } } : { ...x, pct: 0, status: 'not_started', steps: empty() }) };
  S.at = d.generatedAt; stamp(d.generatedAt, true);
  if (window.Numera.onLive) window.Numera.onLive();
}
async function live() {
  try {
    const db = await window.claude?.use?.('db'); if (!db) return;
    db.doc('progress/current').onSnapshot(s => { if (s.exists) applyLive(s.data()); }, () => {});
  } catch (e) { /* stays on the embedded snapshot */ }
}

window.Numera = {
  screen(id, def) { screens[id] = def; },
  start() { wire(); bar(); side(); company().then(route); if (window.NUMERA_SNAPSHOT) { stamp(window.NUMERA_SNAPSHOT.at, false); live(); } },
  api, esc, I, toast, inr, go
};
})();
