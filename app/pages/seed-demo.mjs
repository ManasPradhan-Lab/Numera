// Sample books for the online demo: fills the demo company (owner@numera.ai) on a fresh local database with
// nine months of trading (Apr-Dec 2026), so the Pages copy shows real figures. Run once before `npm run pages`:
//   node pages/seed-demo.mjs        (LOCAL_URL, PAGES_USER, PAGES_PASSWORD as in scripts/pages.mjs)
// Uses only the public API, like a person entering the books. Never run it on a company with real data.
const BASE = (process.env.LOCAL_URL || 'http://localhost:4310/').replace(/\/$/, '');
const USER = process.env.PAGES_USER || 'owner@numera.ai', PASS = process.env.PAGES_PASSWORD || process.env.DEMO_USERS_PASSWORD || 'myP@ssw0rd';
const r0 = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: USER, password: PASS }) });
if (!r0.ok) throw new Error('sign-in failed ' + r0.status);
const H = { cookie: (r0.headers.get('set-cookie') || '').split(';')[0], 'content-type': 'application/json' };
let fails = 0, done = 0;
async function call(m, u, b) {
  const r = await fetch(BASE + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  if (r.status !== 200) { fails++; console.log('FAIL', m, u, r.status, JSON.stringify(j).slice(0, 220)); return null; }
  done++; return j;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const C = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const gst = g => { if (!g) return g; let sum = 0; for (let i = 0; i < 14; i++) { const v = C.indexOf(g[i]) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + (v % 36); } return g.slice(0, 14) + C[(36 - (sum % 36)) % 36]; };
const groups = await call('GET', '/api/groups'); const gid = c => groups.find(g => g.code === c).id;
const ledgers = await call('GET', '/api/ledgers'); const L = n => (Array.isArray(ledgers) ? ledgers : ledgers.rows).find(l => l.name === n)?.id;
const led = async (name, g, x = {}) => (await call('POST', '/api/ledgers', { name, group_id: gid(g), ...x }))?.id;

const custs = [];
for (const [n, st, gstin] of [['Apex Builders', '27', '27AABCA1234F1Z5'], ['Mehta Hardware Stores', '27', '27AAFFM5678K1Z2'], ['Shree Ganesh Constructions', '27', '27AAHCS4321L1Z9'],
  ['Patel Engineering Works', '24', '24AACCP8765M1Z3'], ['Kaveri Infra Projects', '29', '29AADCK2468N1Z7'], ['Om Sai Traders', '27', null], ['Deccan Fabricators', '36', '36AAGCD1357P1Z1'], ['Gupta Steel Mart', '09', '09AAKPG9753Q1Z4']]) {
  const id = await led(n, 'sd', { is_bill_wise: true, state_code: st, ...(gstin ? { gstin: gst(gstin) } : {}), credit_days: pick([15, 30, 45]) }); if (id) custs.push(id);
}
const sups = [];
for (const [n, st, gstin] of [['Steel Supplies India', '27', '27AABCS1111A1Z1'], ['Jindal Pipes Distributor', '27', '27AAACJ2222B1Z2'], ['Tata Wiron Agency', '27', '27AAFCT3333C1Z3'], ['Ajay Paints and Chemicals', '24', '24AABFA4444D1Z4'], ['Bharat Fasteners', '27', '27AAJFB5555E1Z5']]) {
  const id = await led(n, 'sc', { is_bill_wise: true, state_code: st, gstin: gst(gstin), credit_days: 30 }); if (id) sups.push(id);
}
const hdfc = await led('HDFC Bank Current A/c', 'bank', { bank: { acno: '50200011112222', ifsc: 'HDFC0000123' } });
const sbi = await led('SBI Cash Credit A/c', 'bank', { bank: { acno: '38123456789', ifsc: 'SBIN0001234' } });
const cash = L('Cash');
const exp = {};
for (const [k, n, g] of [['rent', 'Office and Godown Rent', 'ie'], ['power', 'Electricity Charges', 'ie'], ['phone', 'Telephone and Internet', 'ie'], ['freight', 'Freight Inward', 'de'], ['salary', 'Salaries and Wages', 'ie'], ['travel', 'Travelling Expenses', 'ie'], ['office', 'Printing and Stationery', 'ie']])
  exp[k] = await led(n, g);
const capital = await led('Rajesh Sharma Capital A/c', 'cap');
const loan = await led('HDFC Term Loan', 'sec');

const items = [];
for (const [n, hsn, uqc, rate, cost] of [['MS Pipe 2 inch', '7306', 'NOS', 820, 610], ['MS Pipe 1 inch', '7306', 'NOS', 480, 355], ['GI Sheet 8 ft', '7210', 'NOS', 1650, 1290], ['TMT Bar 12 mm', '7214', 'KGS', 68, 56],
  ['Binding Wire', '7217', 'KGS', 92, 71], ['Hex Bolt M12', '7318', 'NOS', 14, 9], ['Red Oxide Primer 4L', '3208', 'NOS', 1150, 860], ['Welding Rod Box', '8311', 'NOS', 740, 560]]) {
  const it = await call('POST', '/api/items', { name: n, hsn, uqc, gst_rate: 18 }); if (it) items.push({ id: it.id, rate, cost, kgs: uqc === 'KGS' });
}
const d = (m, day) => `${m <= 3 ? 2027 : 2026}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const pay = (date, lines) => call('POST', '/api/vouchers', { type: 'payment', date, lines });
const rcpt = (date, lines) => call('POST', '/api/vouchers', { type: 'receipt', date, lines });

await call('POST', '/api/vouchers', { type: 'journal', date: d(4, 1), narration: 'Capital brought in', lines: [{ ledger_id: hdfc, dr: 5000000 }, { ledger_id: capital, cr: 5000000 }] });
await rcpt(d(4, 2), [{ ledger_id: hdfc, dr: 2500000 }, { ledger_id: loan, cr: 2500000 }]);
await call('POST', '/api/vouchers', { type: 'contra', date: d(4, 3), lines: [{ ledger_id: cash, dr: 100000 }, { ledger_id: hdfc, cr: 100000 }] });

const months = [4, 5, 6, 7, 8, 9, 10, 11, 12];
const today = new Date(Date.now() + 5.5 * 3600e3);
for (const m of months) {
  const last = m === 12 ? Math.min(today.getUTCDate() - 1, 28) : 28;
  // buy
  for (let k = 0; k < 2; k++) {
    const day = 1 + k, sup = pick(sups);
    const lines = items.filter((_, i) => i % 2 === k).map(it => ({ item_id: it.id, qty: it.kgs ? 3800 + Math.round(rnd() * 800) : 230 + Math.round(rnd() * 60), rate: it.cost }));
    const ref = `${['SSI', 'JPD', 'TWA', 'APC', 'BF'][sups.indexOf(sup)]}/${m}/${k + 1}${Math.round(rnd() * 900 + 100)}`;
    const pi = await call('POST', '/api/invoices', { kind: 'purchase', date: d(m, day), party_id: sup, ref_no: ref, lines });
    if (pi && (m < 11 || k === 0)) await pay(d(m, Math.min(day + 12, 28)), [{ ledger_id: sup, dr: pi.total, bills: [{ ref_type: 'against', bill_name: ref, amount: pi.total }] }, { ledger_id: hdfc, cr: pi.total }]);
  }
  // sell
  for (let k = 0; k < 10; k++) {
    const day = Math.max(2, Math.min(3 + Math.round(k * 2.5), last)), cus = pick(custs);
    const lines = [0, 1, 2].map(() => { const it = pick(items); return { item_id: it.id, qty: it.kgs ? 400 + Math.round(rnd() * 700) : 25 + Math.round(rnd() * 45), rate: it.rate }; });
    const si = await call('POST', '/api/invoices', { kind: 'sales', date: d(m, day), party_id: cus, lines });
    const paid = m < 10 ? rnd() < 0.92 : m === 10 ? rnd() < 0.6 : rnd() < 0.3;
    if (si && paid) await rcpt(d(m, Math.min(day + 9, 28)), [{ ledger_id: pick([hdfc, hdfc, hdfc, hdfc, sbi]), dr: si.total }, { ledger_id: cus, cr: si.total, bills: [{ ref_type: 'against', bill_name: si.number, amount: si.total }] }]);
  }
  // run the business
  await pay(d(m, 5), [{ ledger_id: exp.rent, dr: 45000 }, { ledger_id: hdfc, cr: 45000 }]);
  await pay(d(m, 10), [{ ledger_id: exp.power, dr: 9000 + Math.round(rnd() * 6000) }, { ledger_id: hdfc, cr: 0 }].map((x, i, a) => i ? { ...x, cr: a[0].dr } : x));
  await pay(d(m, 12), [{ ledger_id: exp.phone, dr: 3499 }, { ledger_id: hdfc, cr: 3499 }]);
  const fr = 4000 + Math.round(rnd() * 8000); await pay(d(m, 15), [{ ledger_id: exp.freight, dr: fr }, { ledger_id: cash, cr: fr }]);
  const tr = 2000 + Math.round(rnd() * 5000); await pay(d(m, 18), [{ ledger_id: exp.travel, dr: tr }, { ledger_id: cash, cr: tr }]);
  if (m !== 12) await pay(d(m, 28), [{ ledger_id: exp.salary, dr: 135000 }, { ledger_id: hdfc, cr: 135000 }]);
  await pay(d(m, 20), [{ ledger_id: exp.office, dr: 1850 }, { ledger_id: cash, cr: 1850 }]);
  await pay(d(m, 7), [{ ledger_id: loan, dr: 32000 }, { ledger_id: hdfc, cr: 32000 }]);
  if (m >= 8) await call('POST', '/api/vouchers', { type: 'contra', date: d(m, 26), narration: 'Funds moved to current account', lines: [{ ledger_id: hdfc, dr: 400000 }, { ledger_id: sbi, cr: 400000 }] });
  if (m % 3 === 0) await call('POST', '/api/vouchers', { type: 'contra', date: d(m, 25), lines: [{ ledger_id: cash, dr: 50000 }, { ledger_id: hdfc, cr: 50000 }] });
}
// open orders and quotes
for (let k = 0; k < 4; k++) await call('POST', '/api/orders', { kind: 'sales_order', date: d(12, Math.max(1, today.getUTCDate() - 4 + k)), party_id: pick(custs), lines: [{ item_id: pick(items).id, qty: 50, rate: 800 }] });
for (let k = 0; k < 3; k++) await call('POST', '/api/orders', { kind: 'purchase_order', date: d(12, Math.max(1, today.getUTCDate() - 3)), party_id: pick(sups), lines: [{ item_id: pick(items).id, qty: 100, rate: 600 }] });
// people
for (const [n, g, doj] of [['Kiran Patil', 'M', '2025-06-01'], ['Sneha Kulkarni', 'F', '2024-04-15'], ['Amit Deshmukh', 'M', '2023-01-10'], ['Pooja Jadhav', 'F', '2026-05-02'], ['Rahul More', 'M', '2022-08-01'], ['Vikas Shinde', 'M', '2026-07-20']])
  await call('POST', '/api/hr/employees', { name: n, doj, pf_on: false, esi_on: false, gender: g });
console.log(`done: ${done} saved, ${fails} failed`);
