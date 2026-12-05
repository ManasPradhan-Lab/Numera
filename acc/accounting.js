/* Numera accounting engine: groups, ledgers, vouchers, postings, balances, sample company.
   Data lives in one store of docs, each {id, kind, ...}. Kinds owned here:
   ledger, group, voucher, costcentre, bankline, audit, acsettings. */
(function () {
'use strict';
const A = (window.NumeraAcc = window.NumeraAcc || {});

/* ---------- Fixed primary and reserved groups (Indian, Tally style) ---------- */
// [id, name, parent, nature A/L/I/E, affectsGross]
const GROUPS = [
  ['cap', 'Capital Account', null, 'L'],
  ['res', 'Reserves & Surplus', 'cap', 'L'],
  ['loan', 'Loans (Liability)', null, 'L'],
  ['bod', 'Bank OD A/c', 'loan', 'L'],
  ['sec', 'Secured Loans', 'loan', 'L'],
  ['uns', 'Unsecured Loans', 'loan', 'L'],
  ['cl', 'Current Liabilities', null, 'L'],
  ['dt', 'Duties & Taxes', 'cl', 'L'],
  ['prov', 'Provisions', 'cl', 'L'],
  ['sc', 'Sundry Creditors', 'cl', 'L'],
  ['susp', 'Suspense A/c', null, 'L'],
  ['br', 'Branch / Divisions', null, 'L'],
  ['fa', 'Fixed Assets', null, 'A'],
  ['inv', 'Investments', null, 'A'],
  ['ca', 'Current Assets', null, 'A'],
  ['bank', 'Bank Accounts', 'ca', 'A'],
  ['cash', 'Cash-in-Hand', 'ca', 'A'],
  ['dep', 'Deposits (Asset)', 'ca', 'A'],
  ['la', 'Loans & Advances (Asset)', 'ca', 'A'],
  ['stock', 'Stock-in-Hand', 'ca', 'A'],
  ['sd', 'Sundry Debtors', 'ca', 'A'],
  ['misc', 'Misc. Expenses (Asset)', null, 'A'],
  ['sales', 'Sales Accounts', null, 'I', 1],
  ['di', 'Direct Incomes', null, 'I', 1],
  ['ii', 'Indirect Incomes', null, 'I'],
  ['pur', 'Purchase Accounts', null, 'E', 1],
  ['de', 'Direct Expenses', null, 'E', 1],
  ['ie', 'Indirect Expenses', null, 'E']
].map(([id, name, parent, nature, gross]) => ({ id, name, parent, nature, gross: !!gross, fixed: true }));
A.FIXED_GROUPS = GROUPS;

const VTYPES = [
  { id: 'contra', name: 'Contra', key: 'F4', pre: 'CN' },
  { id: 'payment', name: 'Payment', key: 'F5', pre: 'PY' },
  { id: 'receipt', name: 'Receipt', key: 'F6', pre: 'RC' },
  { id: 'journal', name: 'Journal', key: 'F7', pre: 'JV' },
  { id: 'sales', name: 'Sales', key: 'F8', pre: 'SGT/' },
  { id: 'purchase', name: 'Purchase', key: 'F9', pre: 'PU' },
  { id: 'creditnote', name: 'Credit note', key: 'Ctrl+F8', pre: 'CR' },
  { id: 'debitnote', name: 'Debit note', key: 'Ctrl+F9', pre: 'DR' },
  { id: 'revjournal', name: 'Reversing journal', key: 'F10', pre: 'RJ' },
  { id: 'memo', name: 'Memorandum', key: 'Ctrl+F10', pre: 'MM' }
];
A.VTYPES = VTYPES;
A.vtype = (id) => VTYPES.find((t) => t.id === id) || VTYPES[3];

/* ---------- Helpers ---------- */
const r2 = (n) => Math.round((+n || 0) * 100) / 100;
A.r2 = r2;
A.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
A.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
A.inr = (n, opt) => {
  n = r2(n);
  const neg = n < 0; n = Math.abs(n);
  const paise = opt && opt.paise !== false ? (Math.round(n * 100) % 100) : 0;
  let s = Math.floor(n).toString();
  let last3 = s.slice(-3), rest = s.slice(0, -3);
  if (rest) last3 = ',' + last3;
  rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  let out = rest + last3 + (paise ? '.' + String(paise).padStart(2, '0') : '');
  return (neg ? '-' : '') + out;
};
A.amt = (n) => (Math.abs(r2(n)) < 0.005 ? '' : A.inr(n));
A.drcr = (n) => (Math.abs(r2(n)) < 0.005 ? '0' : A.inr(Math.abs(n)) + (n > 0 ? ' Dr' : ' Cr'));
A.today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
A.fdate = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return +dd + ' ' + MON[+m - 1] + ' ' + y.slice(2); };
A.addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, dd + n)); return t.toISOString().slice(0, 10); };
A.daysBetween = (a, b) => { const p = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 86400000); };
A.fyOf = (d) => { const [y, m] = d.split('-').map(Number); const s = m >= 4 ? y : y - 1; return { from: s + '-04-01', to: (s + 1) + '-03-31', label: 'FY ' + s + '-' + String(s + 1).slice(2) }; };

/* ---------- Book: indexes over the store's docs ---------- */
/* ---------- Compose: turn the shell's docs (profile, party, item, sale, purchase, receipt, payment)
   into ledgers and vouchers, next to the accounting module's own docs. ---------- */
const VIRTUAL = [
  ['x_cash', 'Cash', 'cash'], ['x_bank', 'Bank account', 'bank'], ['x_sales', 'Sales', 'sales'], ['x_pur', 'Purchase', 'pur'],
  ['x_cgo', 'Output CGST', 'dt'], ['x_sgo', 'Output SGST', 'dt'], ['x_igo', 'Output IGST', 'dt'],
  ['x_cgi', 'Input CGST', 'dt'], ['x_sgi', 'Input SGST', 'dt'], ['x_igi', 'Input IGST', 'dt'],
  ['x_round', 'Round off', 'ie'], ['x_tdsr', 'TDS receivable (deducted by customers)', 'la'], ['x_disa', 'Discount allowed', 'ie'], ['x_claim', 'Rate difference and claims', 'ie'],
  ['x_tdsp', 'TDS payable', 'dt'], ['x_disr', 'Discount received', 'ii'],
  ['x_sal', 'Salaries and wages', 'ie'], ['x_erc', 'Employer PF and ESI contribution', 'ie'], ['x_pfp', 'PF payable', 'dt'], ['x_esip', 'ESI payable', 'dt'], ['x_ptp', 'Professional tax payable', 'dt'],
  ['x_tds192', 'TDS on salary payable (192)', 'dt'], ['x_stadv', 'Staff advances', 'la'], ['x_salp', 'Salary payable', 'prov'], ['x_reimp', 'Employee reimbursements payable', 'cl'],
  ['x_travel', 'Travelling expenses', 'ie'], ['x_fuel', 'Fuel expenses', 'ie'], ['x_food', 'Staff welfare (food)', 'ie'], ['x_courier', 'Courier and postage', 'ie'], ['x_stat', 'Printing and stationery', 'ie'], ['x_misc', 'Miscellaneous expenses', 'ie'], ['x_ostock', 'Opening stock', 'stock'], ['x_obdiff', 'Difference in opening balances', 'susp']
];
A.compose = function (docs, ctx) {
  ctx = ctx || {};
  const out = [], own = {}, parties = [], items = [], ext = [];
  let profile = null, settings = null;
  for (const d of docs) {
    if (d.kind === 'profile') profile = d;
    else if (d.kind === 'party') parties.push(d);
    else if (d.kind === 'item') items.push(d);
    else if (d.kind === 'payrun' || d.kind === 'claim' || d.kind === 'salarypay') ext.push(d);
    else if (d.kind === 'sale' || d.kind === 'purchase' || d.kind === 'receipt' || d.kind === 'payment' || d.kind === 'credit_note' || d.kind === 'debit_note') ext.push(d);
    else if (d.kind === 'ledger') own[d.id] = d;
    else { if (d.kind === 'acsettings') settings = d; out.push(d); }
  }
  const p = profile || {};
  const num = (x) => +x || 0;
  const vl = {};
  VIRTUAL.forEach(([id, name, group]) => (vl[id] = { id, kind: 'ledger', name, group, ob: 0, virtual: true }));
  if (!own.x_cash) vl.x_cash.ob = num(p.cashOb);
  if (!own.x_bank) vl.x_bank.ob = num(p.bankOb);
  vl.x_bank.billwise = false;
  const st = settings || {};
  vl.x_ostock.ob = st.openingStock != null && st.openingStock !== '' ? num(st.openingStock) : r2(items.filter((i) => !i.svc).reduce((s, i) => s + num(i.ob) * num(i.cost || i.rate), 0));
  for (const id in own) vl[id] = Object.assign({}, vl[id] || {}, own[id]);
  for (const pt of parties) {
    const sup = pt.type === 'supplier';
    const ob = sup ? -num(pt.ob) : num(pt.ob);
    vl[pt.id] = { id: pt.id, kind: 'ledger', name: pt.name || '(no name)', group: sup ? 'sc' : 'sd', ob, billwise: true, creditDays: num(pt.creditDays), gstin: pt.gstin || '', state: pt.state || '', creditLimit: num(pt.creditLimit), party: pt.type || 'customer',
      obBills: pt.obBills || (ob ? [{ t: 'new', ref: 'Opening', amt: Math.abs(ob), due: '' }] : []) };
  }
  const total = r2(Object.values(vl).reduce((s, l) => s + (l.id === 'x_obdiff' ? 0 : num(l.ob)), 0));
  vl.x_obdiff.ob = -total;
  Object.values(vl).forEach((l) => out.push(l));
  // shell transactions become read-only vouchers
  const pmap = {}; parties.forEach((x) => (pmap[x.id] = x));
  const dmap = {}; ext.forEach((x) => (dmap[x.id] = x));
  const billsFor = (d, total) => { const out = []; let left = r2(total); (d.alloc || []).forEach((a) => { const s2 = dmap[a.sale || a.purchase || a.doc]; const amt = r2(Math.min(num(a.amt), left)); if (amt > 0) { out.push({ t: 'agst', ref: s2 ? (s2.kind === 'purchase' ? s2.billNo || s2.no : s2.no) : (a.ref || ''), amt }); left = r2(left - amt); } }); if (left > 0.004) out.push(d.against ? { t: 'agst', ref: d.against, amt: left } : { t: 'onacc', ref: '', amt: left }); return out; };
  const dedLedger = (r, rec) => { r = String(r || '').toLowerCase(); if (/tds|tax/.test(r)) return rec ? 'x_tdsr' : 'x_tdsp'; if (/disc/.test(r)) return rec ? 'x_disa' : 'x_disr'; return rec ? 'x_claim' : 'x_disr'; };
  for (const d of ext) {
    if (d.kind === 'payrun') {
      if (d.status !== 'final' || !d.month) continue;
      const [y, m] = d.month.split('-').map(Number); const date = d.month + '-' + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
      const t = { gross: 0, er: 0, pf: 0, esi: 0, pt: 0, tds: 0, adv: 0, net: 0 };
      (d.lines || []).forEach((l) => { const dd = l.ded || {}, er = l.er || {}; t.gross += num(l.gross); t.er += num(er.pf) + num(er.esi); t.pf += num(dd.pf) + num(er.pf); t.esi += num(dd.esi) + num(er.esi); t.pt += num(dd.pt); t.tds += num(dd.tds); t.adv += num(dd.adv); t.net += num(l.net); });
      Object.keys(t).forEach((k) => (t[k] = r2(t[k])));
      const e = [];
      const add = (id, dr, cr) => { if (r2(dr) || r2(cr)) e.push({ ledger_id: id, dr: r2(dr), cr: r2(cr) }); };
      add('x_sal', t.gross, 0); add('x_erc', t.er, 0); add('x_pfp', 0, t.pf); add('x_esip', 0, t.esi); add('x_ptp', 0, t.pt); add('x_tds192', 0, t.tds); add('x_stadv', 0, t.adv);
      const diff = r2(t.gross + t.er - t.pf - t.esi - t.pt - t.tds - t.adv);
      add('x_salp', 0, diff); // equals net when the payrun's own totals agree
      out.push({ id: 'sh_' + d.id, kind: 'voucher', vtype: 'journal', date, no: '', extNo: 'Payroll ' + d.month, ext: { kind: 'payrun', id: d.id }, narration: 'Salary for ' + d.month + ' (' + (d.lines || []).length + ' employees, net pay ₹' + A.inr(t.net) + ')' + (Math.abs(diff - t.net) > 0.5 ? '. Net pay in the payrun differs by ₹' + A.inr(Math.abs(diff - t.net)) : ''), entries: e });
      continue;
    }
    if (d.kind === 'salarypay') {
      const amt = num(d.amount); if (!amt) continue;
      const acct = d.mode === 'cash' ? 'x_cash' : 'x_bank';
      out.push({ id: 'sh_' + d.id, kind: 'voucher', vtype: 'payment', date: d.date || '', no: '', extNo: 'Salary paid', ext: { kind: 'salarypay', id: d.id }, narration: 'Salary for ' + (d.month || '') + ' paid' + (d.ref ? ', ' + d.ref : ''), entries: [{ ledger_id: 'x_salp', dr: amt, cr: 0 }, { ledger_id: acct, dr: 0, cr: amt, bank: acct === 'x_bank' ? { mode: 'NEFT', instr: d.ref || '', bankDate: '' } : undefined }] });
      continue;
    }
    if (d.kind === 'claim') {
      if (d.status !== 'approved' && d.status !== 'paid') continue;
      const amt = num(d.amount); if (!amt) continue;
      const exp = { travel: 'x_travel', fuel: 'x_fuel', food: 'x_food', courier: 'x_courier', stationery: 'x_stat' }[String(d.cat || '').toLowerCase()] || 'x_misc';
      out.push({ id: 'sh_' + d.id, kind: 'voucher', vtype: 'journal', date: d.date || '', no: '', extNo: 'Claim', ext: { kind: 'claim', id: d.id }, narration: (d.cat || 'Expense') + ' claim' + (d.note ? ': ' + d.note : ''), entries: [{ ledger_id: exp, dr: amt, cr: 0 }, { ledger_id: 'x_reimp', dr: 0, cr: amt }] });
      if (d.status === 'paid') { const pd = (d.paidAt || d.updatedAt || d.date || '').slice(0, 10); out.push({ id: 'sh_' + d.id + '_p', kind: 'voucher', vtype: 'payment', date: pd, no: '', extNo: 'Claim paid', ext: { kind: 'claim', id: d.id }, narration: 'Reimbursement paid' + (d.note ? ': ' + d.note : ''), entries: [{ ledger_id: 'x_reimp', dr: amt, cr: 0 }, { ledger_id: 'x_cash', dr: 0, cr: amt }] }); }
      continue;
    }
    const pt = pmap[d.party] || {};
    const due = d.date ? A.addDays(d.date, num(pt.creditDays)) : '';
    const v = { id: 'sh_' + d.id, kind: 'voucher', date: d.date || '', no: d.no || '', extNo: d.no || '', ext: { kind: d.kind, id: d.id }, narration: d.notes || d.ref || '', entries: [] };
    if (d.kind === 'sale' || d.kind === 'credit_note') {
      const cn = d.kind === 'credit_note';
      v.vtype = cn ? 'creditnote' : 'sales';
      const tot = num(d.total), rnd = r2(tot - num(d.taxable) - num(d.cgst) - num(d.sgst) - num(d.igst));
      if (!cn) {
        v.entries.push({ ledger_id: d.party, dr: tot, cr: 0, bills: [{ t: 'new', ref: d.no || v.id, amt: tot, due }] }, { ledger_id: 'x_sales', dr: 0, cr: num(d.taxable) });
        [['cgst', 'x_cgo'], ['sgst', 'x_sgo'], ['igst', 'x_igo']].forEach(([k, l]) => num(d[k]) && v.entries.push({ ledger_id: l, dr: 0, cr: num(d[k]) }));
        if (rnd) v.entries.push({ ledger_id: 'x_round', dr: rnd < 0 ? -rnd : 0, cr: rnd > 0 ? rnd : 0 });
      } else {
        v.entries.push({ ledger_id: 'x_sales', dr: num(d.taxable), cr: 0 });
        [['cgst', 'x_cgo'], ['sgst', 'x_sgo'], ['igst', 'x_igo']].forEach(([k, l]) => num(d[k]) && v.entries.push({ ledger_id: l, dr: num(d[k]), cr: 0 }));
        if (rnd) v.entries.push({ ledger_id: 'x_round', dr: rnd > 0 ? rnd : 0, cr: rnd < 0 ? -rnd : 0 });
        v.entries.push({ ledger_id: d.party, dr: 0, cr: tot, bills: [{ t: d.against ? 'agst' : 'onacc', ref: d.against || '', amt: tot }] });
      }
    } else if (d.kind === 'purchase' || d.kind === 'debit_note') {
      const dn = d.kind === 'debit_note';
      v.vtype = dn ? 'debitnote' : 'purchase';
      const tot = num(d.total), rnd = r2(tot - num(d.taxable) - num(d.cgst) - num(d.sgst) - num(d.igst));
      if (!dn) {
        v.entries.push({ ledger_id: 'x_pur', dr: num(d.taxable), cr: 0 });
        [['cgst', 'x_cgi'], ['sgst', 'x_sgi'], ['igst', 'x_igi']].forEach(([k, l]) => num(d[k]) && v.entries.push({ ledger_id: l, dr: num(d[k]), cr: 0 }));
        if (rnd) v.entries.push({ ledger_id: 'x_round', dr: rnd > 0 ? rnd : 0, cr: rnd < 0 ? -rnd : 0 });
        v.entries.push({ ledger_id: d.party, dr: 0, cr: tot, bills: [{ t: 'new', ref: d.billNo || d.no || v.id, amt: tot, due }] });
      } else {
        v.entries.push({ ledger_id: d.party, dr: tot, cr: 0, bills: [{ t: d.against ? 'agst' : 'onacc', ref: d.against || '', amt: tot }] }, { ledger_id: 'x_pur', dr: 0, cr: num(d.taxable) });
        [['cgst', 'x_cgi'], ['sgst', 'x_sgi'], ['igst', 'x_igi']].forEach(([k, l]) => num(d[k]) && v.entries.push({ ledger_id: l, dr: 0, cr: num(d[k]) }));
        if (rnd) v.entries.push({ ledger_id: 'x_round', dr: rnd < 0 ? -rnd : 0, cr: rnd > 0 ? rnd : 0 });
      }
    } else {
      const amt = num(d.amount), acct = d.mode === 'cash' ? 'x_cash' : 'x_bank';
      const bank = acct === 'x_bank' ? { mode: d.mode === 'upi' ? 'UPI' : d.mode === 'cheque' ? 'Cheque' : 'NEFT', instr: d.ref || '', bankDate: d.bankDate || '' } : undefined;
      const ded = r2(num(d.ded)), gross = r2(amt + ded);
      if (d.kind === 'receipt') {
        v.vtype = 'receipt'; v.entries.push({ ledger_id: acct, dr: amt, cr: 0, bank });
        if (ded) v.entries.push({ ledger_id: dedLedger(d.dedReason, true), dr: ded, cr: 0 });
        v.entries.push({ ledger_id: d.party, dr: 0, cr: gross, bills: billsFor(d, gross) });
      } else {
        v.vtype = 'payment'; v.entries.push({ ledger_id: d.party, dr: gross, cr: 0, bills: billsFor(d, gross) });
        if (ded) v.entries.push({ ledger_id: dedLedger(d.dedReason, false), dr: 0, cr: ded });
        v.entries.push({ ledger_id: acct, dr: 0, cr: amt, bank });
      }
      if (ded && d.dedReason) v.narration = (v.narration ? v.narration + '. ' : '') + 'Deduction: ' + d.dedReason;
    }
    out.push(v);
  }
  if (profile) out.push({ kind: '_profile', p: profile });
  if (st.closingStock == null || st.closingStock === '') {
    const cs = r2(items.filter((i) => !i.svc).reduce((s, i) => s + (ctx.stockOf ? num(ctx.stockOf(i.id)) : num(i.ob)) * num(i.cost || i.rate), 0));
    out.push({ kind: '_closingStock', v: cs });
  }
  return out;
};
A.STATES = { '27': 'Maharashtra', '29': 'Karnataka', '24': 'Gujarat', '07': 'Delhi', '33': 'Tamil Nadu', '09': 'Uttar Pradesh', '36': 'Telangana', '19': 'West Bengal', '08': 'Rajasthan', '23': 'Madhya Pradesh', '30': 'Goa', '32': 'Kerala', '06': 'Haryana', '03': 'Punjab', '21': 'Odisha', '10': 'Bihar', '37': 'Andhra Pradesh' };

A.Book = function (rawDocs) {
  const docs = A.compose(rawDocs, A.ctx);
  let prof = null, csAuto = null;
  const b = { groups: [], ledgers: [], vouchers: [], centres: [], banklines: [], audit: [], settings: null };
  const userGroups = [];
  for (const d of docs) {
    if (d.kind === 'ledger') b.ledgers.push(d);
    else if (d.kind === 'group') userGroups.push(d);
    else if (d.kind === 'voucher') b.vouchers.push(d);
    else if (d.kind === 'costcentre') b.centres.push(d);
    else if (d.kind === 'bankline') b.banklines.push(d);
    else if (d.kind === 'audit') b.audit.push(d);
    else if (d.kind === 'acsettings') b.settings = d;
    else if (d.kind === '_profile') prof = d.p;
    else if (d.kind === '_closingStock') csAuto = d.v;
  }
  b.settings = Object.assign({ id: 'acsettings', kind: 'acsettings', lockDate: '', fyStart: A.fyOf(A.today()).from }, b.settings || {});
  b.profile = prof || {};
  b.settings.company = b.profile.company || 'Your company'; b.settings.gstin = b.profile.gstin || ''; b.settings.state = A.STATES[b.profile.state] || b.profile.state || '';
  b.closingStockAuto = csAuto != null;
  if (csAuto != null) b.settings.closingStock = csAuto;
  b.groups = GROUPS.concat(userGroups.map((g) => Object.assign({}, g, { nature: null })));
  b.gById = {}; b.groups.forEach((g) => (b.gById[g.id] = g));
  b.groups.forEach((g) => { if (!g.nature) { let p = g; while (p && !p.nature) p = b.gById[p.parent]; g.nature = p ? p.nature : 'A'; g.gross = p ? p.gross : false; } });
  b.lById = {}; b.ledgers.forEach((l) => (b.lById[l.id] = l));
  b.lByName = {}; b.ledgers.forEach((l) => (b.lByName[l.name.toLowerCase()] = l));
  b.vById = {}; b.vouchers.forEach((v) => (b.vById[v.id] = v));
  b.vouchers.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.seq || 0) - (y.seq || 0)));
  b.audit.sort((x, y) => (x.at < y.at ? 1 : -1));
  b.primaryOf = (gid) => { let g = b.gById[gid]; while (g && g.parent) g = b.gById[g.parent]; return g; };
  b.isUnder = (gid, anc) => { let g = b.gById[gid]; while (g) { if (g.id === anc) return true; g = b.gById[g.parent]; } return false; };
  b.ledgerUnder = (lid, anc) => { const l = b.lById[lid]; return !!l && b.isUnder(l.group, anc); };
  b.isCashBank = (lid) => b.ledgerUnder(lid, 'cash') || b.ledgerUnder(lid, 'bank') || b.ledgerUnder(lid, 'bod');
  b.isParty = (lid) => b.ledgerUnder(lid, 'sd') || b.ledgerUnder(lid, 'sc');
  b.counts = (v, to) => {
    if (v.optional || v.vtype === 'memo') return false;
    if (v.vtype === 'revjournal' && v.revUntil && to && to > v.revUntil) return false;
    return true;
  };
  b.groupPath = (gid) => { const out = []; let g = b.gById[gid]; while (g) { out.unshift(g.name); g = b.gById[g.parent]; } return out.join(' › '); };
  b.childrenOf = (gid) => b.groups.filter((g) => g.parent === gid);
  b.ledgersIn = (gid) => b.ledgers.filter((l) => l.group === gid);
  b.vno = (v) => v.extNo || ((A.vtype(v.vtype).pre || '') + String(v.no).padStart(4, '0'));
  b.nextNo = (type) => b.vouchers.filter((v) => v.vtype === type && !v.ext).reduce((m, v) => Math.max(m, +v.no || 0), 0) + 1;
  b.locked = (date) => !!b.settings.lockDate && date <= b.settings.lockDate;
  b.lineAmt = (l) => r2((+l.dr || 0) - (+l.cr || 0));
  return b;
};

/* Balances for every ledger over [from, to]. Opening = ob + movements before from (from FY start). */
A.balances = function (b, from, to) {
  const res = {};
  for (const l of b.ledgers) res[l.id] = { op: r2(l.ob || 0), dr: 0, cr: 0, cl: 0 };
  for (const v of b.vouchers) {
    if (v.date > to || !b.counts(v, to)) continue;
    for (const ln of v.entries) {
      const r = res[ln.ledger_id]; if (!r) continue;
      const a = b.lineAmt(ln);
      if (v.date < from) r.op = r2(r.op + a);
      else { if (a > 0) r.dr = r2(r.dr + a); else r.cr = r2(r.cr - a); }
    }
  }
  for (const id in res) res[id].cl = r2(res[id].op + res[id].dr - res[id].cr);
  return res;
};
/* Roll ledger balances up to a group. */
A.groupTotal = function (b, bal, gid, field) {
  let t = 0;
  for (const l of b.ledgers) if (b.isUnder(l.group, gid)) t += bal[l.id] ? bal[l.id][field || 'cl'] : 0;
  return r2(t);
};
A.openingDiff = (b) => r2(b.ledgers.reduce((s, l) => s + (+l.ob || 0), 0));

/* Profit and loss pieces for a period (FY start .. to). */
A.profitLoss = function (b, from, to) {
  const bal = A.balances(b, from, to);
  const mv = (gid) => r2(b.ledgers.filter((l) => b.isUnder(l.group, gid)).reduce((s, l) => s + (bal[l.id].dr - bal[l.id].cr), 0));
  const openingStock = A.groupTotal(b, bal, 'stock', 'op');
  const closingStock = r2(+b.settings.closingStock || 0);
  const sales = -mv('sales'), dInc = -mv('di'), pur = mv('pur'), dExp = mv('de'), iInc = -mv('ii'), iExp = mv('ie');
  const gross = r2(sales + dInc + closingStock - openingStock - pur - dExp);
  const net = r2(gross + iInc - iExp);
  return { bal, openingStock, closingStock, sales, dInc, pur, dExp, iInc, iExp, gross, net, mv };
};

/* Bill-wise outstanding: per party ledger, per ref: amount (+ = Dr). */
A.bills = function (b, to) {
  const out = {};
  for (const l of b.ledgers) for (const bl of l.obBills || []) {
    const P = (out[l.id] = out[l.id] || {});
    P[bl.ref] = { ref: bl.ref, date: (b.settings.fyStart || ''), due: bl.due || '', amt: r2((l.ob >= 0 ? 1 : -1) * (+bl.amt || 0)), t: 'new', vids: [], opening: true };
  }
  for (const v of b.vouchers) {
    if ((to && v.date > to) || !b.counts(v, to)) continue;
    for (const ln of v.entries) {
      if (!ln.bills || !ln.bills.length) continue;
      const P = (out[ln.ledger_id] = out[ln.ledger_id] || {});
      const sign = b.lineAmt(ln) >= 0 ? 1 : -1;
      for (const bl of ln.bills) {
        const key = bl.t === 'onacc' ? '(On account)' : bl.ref || '(No ref)';
        const x = (P[key] = P[key] || { ref: key, date: null, due: null, amt: 0, t: bl.t, vids: [] });
        if (bl.t === 'new' || bl.t === 'adv' || !x.date) { if (!x.date || bl.t === 'new' || bl.t === 'adv') { x.date = x.date || v.date; x.due = bl.due || x.due || v.date; } }
        x.amt = r2(x.amt + sign * (+bl.amt || 0));
        x.vids.push(v.id);
      }
    }
  }
  return out;
};
A.pendingBills = (b, lid, to, exceptVid) => {
  const bk = Object.assign({}, b, { vouchers: b.vouchers.filter((v) => v.id !== exceptVid) });
  bk.counts = b.counts; bk.lineAmt = b.lineAmt;
  const P = A.bills(bk, to)[lid] || {};
  return Object.values(P).filter((x) => Math.abs(x.amt) > 0.004).sort((x, y) => ((x.due || '') < (y.due || '') ? -1 : 1));
};

/* Validate a voucher, return list of problems. */
A.validate = function (b, v) {
  const errs = [];
  const lines = v.entries.filter((l) => l.ledger_id && (+l.dr || +l.cr));
  const dr = r2(lines.reduce((s, l) => s + (+l.dr || 0), 0)), cr = r2(lines.reduce((s, l) => s + (+l.cr || 0), 0));
  if (!v.date) errs.push('Enter a date.');
  if (lines.length < 2) errs.push('A voucher needs at least one debit and one credit line.');
  if (Math.abs(dr - cr) > 0.004) errs.push('Debit ₹' + A.inr(dr) + ' and credit ₹' + A.inr(cr) + ' differ by ₹' + A.inr(Math.abs(dr - cr)) + '.');
  if (dr === 0) errs.push('Amounts are zero.');
  v.entries.forEach((l, i) => { if (!l.ledger_id && (+l.dr || +l.cr)) errs.push('Line ' + (i + 1) + ': pick a ledger.'); });
  const cb = (l) => b.isCashBank(l.ledger_id);
  if (v.vtype === 'contra' && lines.some((l) => !cb(l))) errs.push('Contra can only use cash and bank ledgers.');
  if (v.vtype === 'payment' && !lines.some((l) => cb(l) && +l.cr)) errs.push('Payment needs a cash or bank ledger on the credit side.');
  if (v.vtype === 'receipt' && !lines.some((l) => cb(l) && +l.dr)) errs.push('Receipt needs a cash or bank ledger on the debit side.');
  if (v.vtype === 'sales' && !lines.some((l) => b.ledgerUnder(l.ledger_id, 'sales'))) errs.push('Sales needs a ledger under Sales Accounts.');
  if (v.vtype === 'purchase' && !lines.some((l) => b.ledgerUnder(l.ledger_id, 'pur') || b.ledgerUnder(l.ledger_id, 'fa'))) errs.push('Purchase needs a ledger under Purchase Accounts or Fixed Assets.');
  if (v.vtype === 'revjournal' && !v.revUntil) errs.push('Set "Applicable up to" for a reversing journal.');
  lines.forEach((l) => {
    if (l.bills && l.bills.length) {
      const t = r2(l.bills.reduce((s, x) => s + (+x.amt || 0), 0)), a = Math.abs(b.lineAmt(l));
      if (Math.abs(t - a) > 0.004) errs.push((b.lById[l.ledger_id] || {}).name + ': bill-wise total ₹' + A.inr(t) + ' does not match ₹' + A.inr(a) + '.');
    }
    if (l.cc && l.cc.length) {
      const t = r2(l.cc.reduce((s, x) => s + (+x.amt || 0), 0)), a = Math.abs(b.lineAmt(l));
      if (Math.abs(t - a) > 0.004) errs.push((b.lById[l.ledger_id] || {}).name + ': cost centre total ₹' + A.inr(t) + ' does not match ₹' + A.inr(a) + '.');
    }
  });
  if (b.locked(v.date)) errs.push('Books are locked up to ' + A.fdate(b.settings.lockDate) + '. Unlock the period to post on this date.');
  return errs;
};

/* Short text summary of a voucher, for the audit trail. */
A.summary = function (b, v) {
  if (!v) return null;
  return {
    no: b.vno(v), vtype: v.vtype, date: v.date, narration: v.narration || '',
    lines: v.entries.filter((l) => l.ledger_id).map((l) => ({ ledger: (b.lById[l.ledger_id] || {}).name || l.ledger_id, dr: +l.dr || 0, cr: +l.cr || 0 })),
    flags: [v.optional && 'optional', v.postdated && 'post-dated', v.revUntil && 'reverses after ' + v.revUntil].filter(Boolean).join(', ')
  };
};

/* ---------- Sample company: Shree Ganesh Traders, Pune ---------- */
A.sampleCompany = function () {
  let seed = 20261205;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const docs = [];
  const L = {};
  const VMAP = { cash: 'x_cash', hdfc: 'x_bank', cgo: 'x_cgo', sgo: 'x_sgo', igo: 'x_igo', cgi: 'x_cgi', sgi: 'x_sgi', igi: 'x_igi' };
  const led = (id, name, group, ob, extra) => { const d = Object.assign({ id: VMAP[id] || 'l_' + id, kind: 'ledger', name, group, ob: ob || 0, sample: true }, extra || {}); L[id] = d.id; docs.push(d); return d.id; };
  const party = (id, type, name, gstin, days, ob) => { const d = { id: 'party_s' + id, kind: 'party', type, name, gstin, state: gstin.slice(0, 2), phone: '', email: '', ob: Math.abs(ob || 0), creditDays: days, sample: true }; if (type === 'customer') d.creditLimit = 800000; L[id] = d.id; docs.push(d); return d.id; };
  docs.push({ id: 'g_godown', kind: 'group', name: 'Godown expenses', parent: 'ie', sample: true });
    ['Head office, Pune', 'Godown, Hadapsar', 'Godown, Nashik', 'Delivery vehicles'].forEach((n, i) => docs.push({ id: 'cc_' + i, kind: 'costcentre', name: n, category: 'Primary cost category', sample: true }));
  // Capital and loans
  led('cap', "Proprietor's capital", 'cap', 0);
  led('draw', 'Drawings', 'cap', 0);
  led('pl', 'Profit & Loss A/c', 'res', -840000);
  led('sbicc', 'SBI cash credit ···0932', 'bod', -1800000, { bank: { acno: '38120090932', ifsc: 'SBIN0001109', branch: 'Camp, Pune' } });
  led('vloan', 'HDFC vehicle loan', 'sec', -620000);
  led('uloan', 'Loan from Ramesh Agarwal', 'uns', -500000);
  // Liabilities
  led('cgo', 'Output CGST', 'dt', -96400); led('sgo', 'Output SGST', 'dt', -96400); led('igo', 'Output IGST', 'dt', 0);
  led('cgi', 'Input CGST', 'dt', 0); led('sgi', 'Input SGST', 'dt', 0); led('igi', 'Input IGST', 'dt', 0);
  led('tdsp', 'TDS payable u/s 194C', 'dt', -4200);
  led('audp', 'Audit fees payable', 'prov', -45000);
  led('salp', 'Salary payable', 'prov', 0);
  led('elecp', 'Electricity payable', 'prov', 0);
  const cred = [['amb', 'Ambuja Cements Ltd', '27AAACA1234F1Z2', 30, -482600], ['shp', 'Shivam Pipes', '27ABKPS7781K1Z9', 21, -196400], ['ult', 'UltraTech Cement Ltd', '27AAACU5552J1ZQ', 30, -614200], ['asp', 'Asian Paints Ltd', '27AAACA3622K1Z4', 45, -238750], ['jsw', 'JSW Steel Ltd', '29AAACJ4323N1ZE', 30, 0]];
  cred.forEach(([id, n, g, d, ob]) => party(id, 'supplier', n, g, d, ob));
  // Assets
  led('prem', 'Office premises', 'fa', 1850000);
  led('veh', 'Delivery vehicle (Tata Ace)', 'fa', 740000);
  led('furn', 'Furniture and fixtures', 'fa', 215000);
  led('comp', 'Computers', 'fa', 132000);
  led('fd', 'Fixed deposit, HDFC', 'inv', 500000);
  led('hdfc', 'HDFC current ···4471', 'bank', 1450000, { bank: { acno: '50200014474471', ifsc: 'HDFC0000123', branch: 'FC Road, Pune' } });
  led('cash', 'Cash', 'cash', 62000);
  led('petty', 'Petty cash', 'cash', 8500);
  led('gdep', 'Godown rent deposit', 'dep', 150000);
  led('stadv', 'Advance to staff', 'la', 40000);
  led('tdsr', 'TDS receivable', 'la', 0);
  const debt = [['pat', 'Patil Hardware, Pune', '27AAKFP4412M1Z3', 30, 285000], ['kul', 'Kulkarni Enterprises', '27AAGFK7781L1ZA', 30, 412880], ['oms', 'Om Sai Builders', '27AACFO9921P1Z1', 15, 0], ['des', 'Deshmukh Constructions', '27AADFD3301Q1ZK', 45, 524000], ['jad', 'Jadhav Traders, Nashik', '27AAQPJ1209R1ZB', 30, 168900], ['gk', 'GK Infra, Belagavi', '29AAJFG8812C1Z7', 30, 0]];
  debt.forEach(([id, n, g, d, ob]) => party(id, 'customer', n, g, d, ob));
  // P&L ledgers
  led('s18', 'Sales, GST 18%', 'sales', 0); led('s28', 'Sales, GST 28%', 'sales', 0); led('sig', 'Sales, interstate', 'sales', 0);
  led('p18', 'Purchase, GST 18%', 'pur', 0); led('p28', 'Purchase, GST 28%', 'pur', 0); led('pig', 'Purchase, interstate', 'pur', 0);
  led('frin', 'Freight inward', 'de', 0, { cc: true }); led('load', 'Loading and unloading', 'de', 0, { cc: true });
  led('disr', 'Discount received', 'ii', 0, { sch3: 'oi' }); led('fdint', 'Interest on fixed deposit', 'ii', 0, { sch3: 'oi' });
  led('sal', 'Salaries', 'ie', 0, { cc: true, sch3: 'emp' }); led('rent', 'Godown rent', 'g_godown', 0, { cc: true }); led('elec', 'Electricity', 'g_godown', 0, { cc: true });
  led('tel', 'Telephone and internet', 'ie', 0); led('vrun', 'Vehicle running', 'ie', 0, { cc: true }); led('ccint', 'Interest on cash credit', 'ie', 0, { sch3: 'fin' });
  led('bchg', 'Bank charges', 'ie', 0); led('offx', 'Office expenses', 'ie', 0); led('audf', 'Audit fees', 'ie', 0); led('disa', 'Discount allowed', 'ie', 0);
  led('depn', 'Depreciation', 'ie', 0, { sch3: 'dep' }); led('frout', 'Freight outward', 'ie', 0, { cc: true });
  // capital = plug so openings balance
  const capDoc = docs.find((d) => d.id === L.cap);
  capDoc.ob = -r2(docs.filter((d) => d.kind === 'ledger').reduce((s, d) => s + (d.ob || 0), 0) + docs.filter((d) => d.kind === 'party').reduce((s, d) => s + (d.type === 'supplier' ? -d.ob : d.ob), 0) + 11840000);

  // Opening bills (bill-wise openings) for parties with ob
  const openBills = [];
  // Vouchers
  let seq = 0;
  const vs = [];
  const mk = (type, date, lines, extra) => { const v = Object.assign({ id: 'voucher_s' + (++seq).toString(36).padStart(4, '0'), kind: 'voucher', vtype: type, date, seq, entries: lines, narration: '', sample: true, by: pick(['Manas', 'Priya', 'Ravi']), at: date + 'T11:00:00' }, extra || {}); vs.push(v); return v; };
  const open = {}; // lid -> [{ref, amt, due}]
  const addBill = (lid, ref, amt, due) => (open[lid] = open[lid] || []).push({ ref, amt, due });
  const settle = (lid, amount) => { // FIFO against open bills
    const out = []; let left = r2(amount);
    for (const x of open[lid] || []) { if (left <= 0) break; if (x.amt <= 0) continue; const a = r2(Math.min(x.amt, left)); x.amt = r2(x.amt - a); left = r2(left - a); out.push({ t: 'agst', ref: x.ref, amt: a }); }
    if (left > 0) out.push({ t: 'onacc', ref: '', amt: left });
    return out;
  };
  debt.forEach(([id, , , d, ob]) => { if (ob > 0) { addBill(L[id], 'OB/' + id.toUpperCase(), ob, A.addDays('2026-04-01', d - 40)); } });
  cred.forEach(([id, , , d, ob]) => { if (ob < 0) { addBill(L[id], 'OB/' + id.toUpperCase(), -ob, A.addDays('2026-04-01', d - 30)); } });
  // opening bill-wise details sit on the ledger
  docs.forEach((d) => { if (d.kind === 'party' && d.ob) d.obBills = [{ t: 'new', ref: (open[d.id] || [{}])[0].ref, amt: Math.abs(d.ob), due: (open[d.id] || [{}])[0].due }]; });

  const no = {};
  const nextNo = (t) => (no[t] = (no[t] || 0) + 1);
  const months = [['2026-04', 30], ['2026-05', 31], ['2026-06', 30], ['2026-07', 31], ['2026-08', 31], ['2026-09', 30], ['2026-10', 31], ['2026-11', 30], ['2026-12', 5]];
  const gstMonth = {};
  const tax = (m, k, a) => { gstMonth[m] = gstMonth[m] || { cgo: 0, sgo: 0, igo: 0, cgi: 0, sgi: 0, igi: 0 }; gstMonth[m][k] = r2(gstMonth[m][k] + a); };
  const debtIds = debt.map((d) => d[0]), credIds = cred.map((c) => c[0]);
  const custDays = {}; debt.forEach((d) => (custDays[d[0]] = d[3])); const supDays = {}; cred.forEach((c) => (supDays[c[0]] = c[3]));
  const ccs = ['cc_0', 'cc_1', 'cc_2', 'cc_3'];
  for (const [ym, days] of months) {
    const last = ym === '2026-12';
    const nSales = last ? 3 : 12 + Math.floor(rnd() * 4);
    for (let i = 0; i < nSales; i++) {
      const date = ym + '-' + String(1 + Math.floor(rnd() * days)).padStart(2, '0');
      const c = pick(debtIds); const inter = c === 'gk'; const r28 = !inter && rnd() < 0.45;
      const taxable = Math.round((120000 + rnd() * 330000) / 100) * 100;
      const n = nextNo('sales'); const ref = 'SGT/' + String(n).padStart(4, '0');
      const rate = inter ? 0.18 : r28 ? 0.28 : 0.18; const t = r2(taxable * rate); const total = r2(taxable + t);
      const due = A.addDays(date, custDays[c]);
      const lines = [{ ledger_id: L[c], dr: total, cr: 0, bills: [{ t: 'new', ref, amt: total, due }] }, { ledger_id: L[inter ? 'sig' : r28 ? 's28' : 's18'], dr: 0, cr: taxable }];
      if (inter) { lines.push({ ledger_id: L.igo, dr: 0, cr: t }); tax(ym, 'igo', t); } else { const h = r2(t / 2); lines.push({ ledger_id: L.cgo, dr: 0, cr: h }, { ledger_id: L.sgo, dr: 0, cr: r2(t - h) }); tax(ym, 'cgo', h); tax(ym, 'sgo', r2(t - h)); }
      mk('sales', date, lines, { no: n, narration: 'Being goods sold as per invoice ' + ref, ref });
      addBill(L[c], ref, total, due);
    }
    const nPur = last ? 2 : 11 + Math.floor(rnd() * 3);
    for (let i = 0; i < nPur; i++) {
      const date = ym + '-' + String(1 + Math.floor(rnd() * days)).padStart(2, '0');
      const s = pick(credIds); const inter = s === 'jsw'; const r28 = (s === 'amb' || s === 'ult') && !inter;
      const taxable = Math.round((150000 + rnd() * 260000) / 100) * 100;
      const rate = r28 ? 0.28 : 0.18; const t = r2(taxable * rate); const total = r2(taxable + t);
      const n = nextNo('purchase'); const ref = s.toUpperCase() + '/' + (2200 + n);
      const due = A.addDays(date, supDays[s]);
      const lines = [{ ledger_id: L[inter ? 'pig' : r28 ? 'p28' : 'p18'], dr: taxable, cr: 0 }];
      if (inter) { lines.push({ ledger_id: L.igi, dr: t, cr: 0 }); tax(ym, 'igi', t); } else { const h = r2(t / 2); lines.push({ ledger_id: L.cgi, dr: h, cr: 0 }, { ledger_id: L.sgi, dr: r2(t - h), cr: 0 }); tax(ym, 'cgi', h); tax(ym, 'sgi', r2(t - h)); }
      lines.push({ ledger_id: L[s], dr: 0, cr: total, bills: [{ t: 'new', ref, amt: total, due }] });
      mk('purchase', date, lines, { no: n, narration: 'Supplier invoice ' + ref, ref });
      addBill(L[s], ref, total, due);
    }
    // receipts from customers: collect most bills older than ~25 days
    const recDate = (d) => ym + '-' + String(Math.min(days, d)).padStart(2, '0');
    for (const c of debtIds) {
      const due = (open[L[c]] || []).filter((x) => x.amt > 0 && A.daysBetween(x.due, recDate(28)) > -5);
      let amt = r2(due.reduce((s, x) => s + x.amt, 0) * (0.75 + rnd() * 0.25));
      amt = Math.round(amt / 100) * 100; if (amt < 1000 || (last && c !== 'pat')) continue;
      if (last) amt = 120000;
      const date = last ? '2026-12-05' : recDate(8 + Math.floor(rnd() * 20));
      const bills = settle(L[c], amt);
      const mode = pick(['NEFT', 'RTGS', 'Cheque', 'UPI']);
      mk('receipt', date, [{ ledger_id: L.hdfc, dr: amt, cr: 0, bank: { mode, instr: mode === 'Cheque' ? String(4000 + Math.floor(rnd() * 900)) : 'UTR' + Math.floor(rnd() * 1e9), bankDate: last ? '' : A.addDays(date, mode === 'Cheque' ? 2 : 0) } }, { ledger_id: L[c], dr: 0, cr: amt, bills }], { no: nextNo('receipt'), narration: 'Received from ' + (docs.find((d) => d.id === L[c]).name) });
    }
    for (const s of credIds) {
      const due = (open[L[s]] || []).filter((x) => x.amt > 0 && A.daysBetween(x.due, recDate(25)) > -3);
      let amt = Math.round(r2(due.reduce((t, x) => t + x.amt, 0) * (0.7 + rnd() * 0.3)) / 100) * 100;
      if (amt < 1000 || last) continue;
      const date = recDate(10 + Math.floor(rnd() * 18));
      const bills = settle(L[s], amt);
      const mode = pick(['NEFT', 'RTGS', 'Cheque']);
      mk('payment', date, [{ ledger_id: L[s], dr: amt, cr: 0, bills }, { ledger_id: L.hdfc, dr: 0, cr: amt, bank: { mode, instr: mode === 'Cheque' ? String(4500 + Math.floor(rnd() * 400)) : 'UTR' + Math.floor(rnd() * 1e9), bankDate: A.addDays(date, mode === 'Cheque' ? 3 : 0) } }], { no: nextNo('payment'), narration: 'Paid to ' + (docs.find((d) => d.id === L[s]).name) });
    }
    if (!last) {
      // monthly expenses
      const exp = [['sal', 180000, '28', 'Salaries for the month', [['cc_0', 0.4], ['cc_1', 0.35], ['cc_2', 0.25]]], ['rent', 60000, '05', 'Godown rent', [['cc_1', 0.6], ['cc_2', 0.4]]], ['elec', 9000 + Math.round(rnd() * 4000), '12', 'MSEDCL bill', [['cc_0', 0.3], ['cc_1', 0.4], ['cc_2', 0.3]]], ['tel', 4200 + Math.round(rnd() * 900), '10', 'Airtel broadband and phones', null], ['ccint', 21000 + Math.round(rnd() * 4000), '30', 'Interest debited on cash credit', null], ['bchg', 600 + Math.round(rnd() * 1500), '30', 'Bank charges', null], ['offx', 5000 + Math.round(rnd() * 6000), '18', 'Stationery and office expenses', null]];
      for (const [k, a, d, narr, cc] of exp) {
        const date = ym + '-' + (d === '30' ? String(days) : d);
        const fromAcc = k === 'ccint' ? L.sbicc : k === 'offx' ? L.cash : L.hdfc;
        const ln = { ledger_id: L[k], dr: a, cr: 0 };
        if (cc) { let left = a; ln.cc = cc.map(([c, f], i) => { const x = i === cc.length - 1 ? left : Math.round(a * f); left -= x; return { c, amt: x }; }); }
        const bl = { ledger_id: fromAcc, dr: 0, cr: a };
        if (fromAcc === L.hdfc) bl.bank = { mode: 'NEFT', instr: 'UTR' + Math.floor(rnd() * 1e9), bankDate: date };
        mk('payment', date, [ln, bl], { no: nextNo('payment'), narr });
      }
      // vehicle running, freight
      for (let i = 0; i < 3; i++) { const date = ym + '-' + String(3 + i * 9).padStart(2, '0'); const a = 4000 + Math.round(rnd() * 6000); mk('payment', date, [{ ledger_id: L[i === 2 ? 'frin' : 'vrun'], dr: a, cr: 0, cc: [{ c: i === 2 ? 'cc_1' : 'cc_3', amt: a }] }, { ledger_id: L.cash, dr: 0, cr: a }], { no: nextNo('payment'), narration: i === 2 ? 'Freight on inward cement, Shree Transport' : 'Diesel and toll, MH12 KT 4471' }); }
      { const date = ym + '-20'; const a = 18000 + Math.round(rnd() * 12000); mk('payment', date, [{ ledger_id: L.frout, dr: a, cr: 0, cc: [{ c: 'cc_3', amt: a }] }, { ledger_id: L.hdfc, dr: 0, cr: a, bank: { mode: 'NEFT', instr: 'UTR' + Math.floor(rnd() * 1e9), bankDate: date } }], { no: nextNo('payment'), narration: 'Freight outward, Shree Transport' }); }
      // cash deposit (contra)
      { const date = ym + '-15'; const a = 30000; mk('contra', date, [{ ledger_id: L.hdfc, dr: a, cr: 0, bank: { mode: 'Cash deposit', instr: '', bankDate: date } }, { ledger_id: L.cash, dr: 0, cr: a }], { no: nextNo('contra'), narration: 'Cash withdrawn ... deposited to HDFC'.replace('withdrawn ... ', '') }); }
      { const date = ym + '-02'; const a = 80000; mk('contra', date, [{ ledger_id: L.cash, dr: a, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: a, bank: { mode: 'Cheque', instr: 'Self ' + (300 + no.contra), bankDate: date } }], { no: nextNo('contra'), narration: 'Cash withdrawn for expenses' }); }
      // cash sales receipts from walk-ins (small, into cash)
      // depreciation monthly
      { const date = ym + '-' + days; mk('journal', date, [{ ledger_id: L.depn, dr: 18240, cr: 0 }, { ledger_id: L.veh, dr: 0, cr: 12330 }, { ledger_id: L.furn, dr: 0, cr: 3580 }, { ledger_id: L.comp, dr: 0, cr: 2330 }], { no: nextNo('journal'), narration: 'Depreciation for ' + MON[+ym.slice(5) - 1] + ' (WDV, Income Tax rates)', by: 'Auto' }); }
      // GST payment next month 20th for this month
      const g = gstMonth[ym];
      if (g && ym !== '2026-11') {
        const pay = r2(g.cgo + g.sgo + g.igo - g.cgi - g.sgi - g.igi);
        const nm = months[months.findIndex((m) => m[0] === ym) + 1][0];
        const date = nm + '-20';
        if (pay > 0) {
          const lines = [{ ledger_id: L.cgo, dr: g.cgo, cr: 0 }, { ledger_id: L.sgo, dr: g.sgo, cr: 0 }];
          if (g.igo) lines.push({ ledger_id: L.igo, dr: g.igo, cr: 0 });
          lines.push({ ledger_id: L.cgi, dr: 0, cr: g.cgi }, { ledger_id: L.sgi, dr: 0, cr: g.sgi });
          if (g.igi) lines.push({ ledger_id: L.igi, dr: 0, cr: g.igi });
          lines.push({ ledger_id: L.hdfc, dr: 0, cr: pay, bank: { mode: 'NEFT', instr: 'CPIN ' + (26270000 + seq), bankDate: date } });
          mk('payment', date, lines.filter((l) => l.dr || l.cr), { no: nextNo('payment'), narration: 'GST for ' + MON[+ym.slice(5) - 1] + ' paid through PMT-06 after set-off of input tax credit' });
        }
      }
    }
  }
  mk('contra', '2026-11-18', [{ ledger_id: L.sbicc, dr: 1000000, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 1000000, bank: { mode: 'RTGS', instr: 'HDFCR52026111800', bankDate: '2026-11-18' } }], { narration: 'Cash credit brought down after festive season collections' });
  mk('payment', '2026-11-10', [{ ledger_id: L.fd, dr: 800000, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 800000, bank: { mode: 'Transfer', instr: 'FD 50300112', bankDate: '2026-11-10' } }], { narration: 'New fixed deposit, 1 year at 7.1%' });
  mk('payment', '2026-10-24', [{ ledger_id: L.comp, dr: 86000, cr: 0 }, { ledger_id: L.cgi, dr: 7740, cr: 0 }, { ledger_id: L.sgi, dr: 7740, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 101480, bank: { mode: 'NEFT', instr: 'UTR77120', bankDate: '2026-10-24' } }], { narration: 'Two laptops for billing counter, Croma' });
  // April: pay the opening GST payable
  mk('payment', '2026-04-20', [{ ledger_id: L.cgo, dr: 96400, cr: 0 }, { ledger_id: L.sgo, dr: 96400, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 192800, bank: { mode: 'NEFT', instr: 'CPIN 26270000', bankDate: '2026-04-20' } }], { no: nextNo('payment'), narration: 'GST for March 2026 paid' });
  mk('payment', '2026-06-15', [{ ledger_id: L.audp, dr: 45000, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 45000, bank: { mode: 'NEFT', instr: 'UTR551203', bankDate: '2026-06-15' } }], { no: nextNo('payment'), narration: 'Audit fees for FY 2025-26, Joshi & Co' });
  mk('payment', '2026-05-07', [{ ledger_id: L.tdsp, dr: 4200, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 4200, bank: { mode: 'NEFT', instr: 'CIN 0510', bankDate: '2026-05-07' } }], { no: nextNo('payment'), narration: 'TDS for March deposited' });
  ['2026-06-30', '2026-09-30'].forEach((d) => { mk('receipt', d, [{ ledger_id: L.hdfc, dr: 9840, cr: 0, bank: { mode: 'NEFT', instr: 'FD interest', bankDate: d } }, { ledger_id: L.fdint, dr: 0, cr: 9840 }], { no: nextNo('receipt'), narration: 'Quarterly interest on HDFC fixed deposit' }); });
  ['2026-05-31', '2026-08-31', '2026-11-30'].forEach((d, i) => { const a = 30000; mk('payment', d, [{ ledger_id: L.draw, dr: a, cr: 0 }, { ledger_id: L.cash, dr: 0, cr: a }], { no: nextNo('payment'), narration: 'Personal drawings' }); });
  mk('payment', '2026-07-10', [{ ledger_id: L.vloan, dr: 155000, cr: 0 }, { ledger_id: L.ccint, dr: 18600, cr: 0 }, { ledger_id: L.hdfc, dr: 0, cr: 173600, bank: { mode: 'ECS', instr: 'EMI', bankDate: '2026-07-10' } }], { no: nextNo('payment'), narration: 'Vehicle loan EMIs, Apr to Jul' });
  // credit note and debit note
  { const amt = 9440; const k = L.kul; const bills = settle(k, amt); mk('creditnote', '2026-11-22', [{ ledger_id: L.s18, dr: 8000, cr: 0 }, { ledger_id: L.cgo, dr: 720, cr: 0 }, { ledger_id: L.sgo, dr: 720, cr: 0 }, { ledger_id: k, dr: 0, cr: amt, bills }], { no: nextNo('creditnote'), narration: '20 bags returned, damaged in transit. Against invoice ' + (bills[0] || {}).ref }); }
  { const amt = 11800; const k = L.shp; const bills = settle(k, amt); mk('debitnote', '2026-11-26', [{ ledger_id: k, dr: amt, cr: 0, bills }, { ledger_id: L.p18, dr: 0, cr: 10000 }, { ledger_id: L.cgi, dr: 0, cr: 900 }, { ledger_id: L.sgi, dr: 0, cr: 900 }], { no: nextNo('debitnote'), narration: 'Rate difference on 4 in PVC pipes' }); }
  // 5 December day
  mk('payment', '2026-12-05', [{ ledger_id: L.frout, dr: 6500, cr: 0, cc: [{ c: 'cc_3', amt: 6500 }] }, { ledger_id: L.cash, dr: 0, cr: 6500 }], { no: nextNo('payment'), narration: 'Shree Transport, delivery to Wakad site', by: 'Ravi' });
  mk('contra', '2026-12-04', [{ ledger_id: L.hdfc, dr: 50000, cr: 0, bank: { mode: 'Cash deposit', instr: '', bankDate: '' } }, { ledger_id: L.cash, dr: 0, cr: 50000 }], { no: nextNo('contra'), narration: 'Cash deposited to HDFC' });
  { const amt = 150000; const bills = settle(L.amb, amt); mk('payment', '2026-12-03', [{ ledger_id: L.amb, dr: amt, cr: 0, bills }, { ledger_id: L.hdfc, dr: 0, cr: amt, bank: { mode: 'Cheque', instr: '004512', bankDate: '' } }], { no: nextNo('payment'), narration: 'Part payment, cheque 004512' }); }
  // reversing journal, memo, optional, post-dated
  mk('revjournal', '2026-11-30', [{ ledger_id: L.elec, dr: 9600, cr: 0, cc: [{ c: 'cc_1', amt: 9600 }] }, { ledger_id: L.elecp, dr: 0, cr: 9600 }], { no: nextNo('revjournal'), revUntil: '2026-11-30', narration: 'Provision for November electricity, bill not yet received' });
  mk('memo', '2026-12-05', [{ ledger_id: L.stadv, dr: 5000, cr: 0 }, { ledger_id: L.cash, dr: 0, cr: 5000 }], { no: nextNo('memo'), narration: 'Cash given to Ravi for site expenses, to be settled with bills' });
  { const n = nextNo('sales'); mk('sales', '2026-12-05', [{ ledger_id: L.oms, dr: 236000, cr: 0, bills: [{ t: 'new', ref: 'SGT/' + String(n).padStart(4, '0'), amt: 236000, due: '2026-12-20' }] }, { ledger_id: L.s18, dr: 0, cr: 200000 }, { ledger_id: L.cgo, dr: 0, cr: 18000 }, { ledger_id: L.sgo, dr: 0, cr: 18000 }], { no: n, optional: true, narration: 'Proforma for Om Sai Builders, Baner site. Convert to regular when goods leave.' }); }
  { const bills = [{ t: 'agst', ref: (open[L.des] || []).find((x) => x.amt > 0) ? open[L.des].find((x) => x.amt > 0).ref : '', amt: 310000 }]; mk('receipt', '2026-12-15', [{ ledger_id: L.hdfc, dr: 310000, cr: 0, bank: { mode: 'Cheque', instr: '004871', bankDate: '' } }, { ledger_id: L.des, dr: 0, cr: 310000, bills }], { no: nextNo('receipt'), postdated: true, narration: 'Post-dated cheque 004871 from Deshmukh Constructions, Cosmos Bank' }); }
  // number sequence fixups: renumber all vouchers per type by date
  vs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
  const cnt = {}; vs.forEach((v, i) => { v.seq = i + 1; v.no = cnt[v.vtype] = (cnt[v.vtype] || 0) + 1; });
  // keep sales refs consistent with numbers
  vs.filter((v) => v.vtype === 'sales').forEach((v) => { const ref = 'SGT/' + String(v.no).padStart(4, '0'); if (v.ref && v.ref !== ref) { const old = v.ref; v.ref = ref; v.narration = v.narration.replace(old, ref); v.entries.forEach((l) => (l.bills || []).forEach((bb) => { if (bb.ref === old) bb.ref = ref; })); vs.forEach((w) => w !== v && w.entries.forEach((l) => (l.bills || []).forEach((bb) => { if (bb.ref === old && bb.t === 'agst') bb._new = ref; }))); } });
  vs.forEach((w) => w.entries.forEach((l) => (l.bills || []).forEach((bb) => { if (bb._new) { bb.ref = bb._new; delete bb._new; } })));
  docs.push.apply(docs, vs);
  // bank statement lines for HDFC, 1-5 Dec, not yet matched
  const st = [['2026-12-01', 'NEFT CR KULKARNI ENT', 0], ['2026-12-04', 'CASH DEP FC ROAD', 50000], ['2026-12-05', 'NEFT CR PATIL HARDWARE', 120000], ['2026-12-05', 'CHRG GST ON SMS ALERTS', -590], ['2026-12-05', 'INT CR FD 50300087', 0]];
  st.forEach(([d, desc, a], i) => { if (a) docs.push({ id: 'bankline_s' + i, kind: 'bankline', sample: true, bank: L.hdfc, date: d, desc, amt: a, matched: '' }); });
  docs.push({ id: 'acsettings', kind: 'acsettings', lockDate: '2026-09-30', closingStock: 12600000, openingStock: 11840000, fyStart: '2026-04-01', sample: true });
  docs.push({ id: 'audit_seed1', kind: 'audit', sample: true, at: '2026-11-24T18:12:00', by: 'Priya', action: 'alter', vid: (vs.find((v) => v.vtype === 'creditnote') || {}).id, no: 'CR0001', note: 'Amount changed from ₹8,260 to ₹9,440', before: null, after: null });
  return docs;
};
})();
/* Numera accounting UI core: mount, routing, events, shared bits, gateway, masters. */
(function () {
'use strict';
const A = window.NumeraAcc;
const E = A.esc;
A.views = A.views || {};
A.acts = A.acts || {};
A.ins = A.ins || {};

const ROUTES = [
  ['acc-gateway', 'Overview'], ['acc-voucher', 'Voucher entry'], ['acc-daybook', 'Day book'], ['acc-ledger', 'Ledger'], ['acc-cashbank', 'Cash and bank'],
  ['acc-registers', 'Registers'], ['acc-outstanding', 'Outstandings'], ['acc-tb', 'Trial balance'], ['acc-pl', 'Profit and loss'], ['acc-bs', 'Balance sheet'],
  ['acc-brs', 'Bank reconciliation'], ['acc-coa', 'Chart of accounts'], ['acc-close', 'Period close'], ['acc-audit', 'Audit trail']
];
A.ROUTES = ROUTES;

/* ---------- App state ---------- */
const S = (A.S = {
  root: null, store: null, book: null, route: 'acc-gateway', user: 'You',
  from: null, to: null, // report period
  ledgerId: null, coaSel: null, coaTab: 'chart', open: {}, tbDetail: false, plFmt: 'sch3', bsFmt: 'sch3',
  dbType: '', dbAll: false, dbQ: '', regType: 'journal', osTab: 'rec', brsBank: null, auditQ: '', ledMode: 'txn', osOpen: {},
  draft: null, modal: null, toast: null, pal: null, theme: 'teal', busy: null
});

A.mount = function (root, opts) {
  S.root = root; S.store = opts.store; S.user = opts.user || 'You'; S.embedded = !!opts.embedded;
  root.classList.add('acc');
  try { const t = localStorage.getItem('numera-acc-theme'); if (t) S.theme = t; } catch (e) {}
  root.classList.toggle('acc-paper', S.theme === 'paper');
  S.book = A.Book(S.store.docs());
  const t = A.today();
  S.to = t; S.from = A.fyOf(t).from;
  if (S.book.settings.sample && t > '2027-03-31') { S.to = '2027-03-31'; }
  S.route = routeFromHash() || 'acc-gateway';
  S.store.onChange(() => { S.book = A.Book(S.store.docs()); if (S.route === 'acc-voucher' && S.draft && S.draft.dirty) return; A.render(); });
  ['click', 'input', 'change', 'keydown'].forEach((t) => root.addEventListener(t, A._handlers[t]));
  document.addEventListener('keydown', onKey);
  if (!S.embedded) window.addEventListener('hashchange', () => { const r = routeFromHash(); if (r && r !== S.route) { S.route = r; A.render(); } });
  A.render();
};
function routeFromHash() { const h = (location.hash || '').slice(1); return ROUTES.some((r) => r[0] === h) ? h : null; }
A.go = (route, patch) => {
  if (patch) Object.assign(S, patch);
  const same = S.route === route; S.route = route;
  if (S.embedded && location.hash !== '#' + route) { location.hash = route; return; }
  if (!S.embedded && location.hash !== '#' + route) { try { history.replaceState(null, '', '#' + route); } catch (e) {} }
  A.render(); if (!same && window.scrollTo) window.scrollTo(0, 0);
};

A.render = function () {
  const v = A.views[S.route] || A.views['acc-gateway'];
  const active = document.activeElement && S.root.contains(document.activeElement) ? document.activeElement.id : null;
  let html = '';
  if (!S.embedded || true) html += subnav();
  html += '<div class="acc-page">' + v() + '</div>';
  if (S.modal) html += A.modals[S.modal.type](S.modal);
  if (S.pal) html += palette();
  if (S.toast) html += '<div class="acc-toast" role="status">' + S.toast.html + '</div>';
  S.root.innerHTML = html;
  if (active) { const el = document.getElementById(active); if (el) { el.focus(); if (el.select && el.dataset.sel !== '0') try { const n = el.value.length; el.setSelectionRange(n, n); } catch (e) {} } }
  if (S.focus) { const el = document.getElementById(S.focus); S.focus = null; if (el) { el.focus(); if (el.select) el.select(); } }
  if (A.after) A.after();
};
function subnav() {
  return '<nav class="acc-sub" aria-label="Accounting">' + ROUTES.map(([id, l]) => '<a href="#' + id + '"' + (S.route === id ? ' aria-current="page"' : '') + ' data-act="go" data-r="' + id + '">' + l + '</a>').join('') +
    '<span style="flex:1"></span><button type="button" class="acc-btn sm ghost" data-act="pal" title="Go to any screen or ledger">Go to <kbd>Alt+G</kbd></button></nav>';
}
A.toast = (html, ms) => { S.toast = { html }; A.render(); clearTimeout(A._tt); A._tt = setTimeout(() => { S.toast = null; A.render(); }, ms || 3500); };

/* ---------- Events ---------- */
A._handlers = { click: (e) => onClick(e), input: (e) => onInput(e), change: (e) => onChange(e), keydown: (e) => onKeyLocal(e) };
function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el || !S.root.contains(el)) return;
  const f = A.acts[el.dataset.act];
  if (f) { if (el.tagName === 'A') e.preventDefault(); f(el, e); }
}
function onInput(e) { const el = e.target; const f = el.dataset && A.ins[el.dataset.in]; if (f) f(el, e, 'input'); }
function onChange(e) { const el = e.target; const f = el.dataset && A.ins[el.dataset.ch]; if (f) f(el, e, 'change'); }
function onKeyLocal(e) { if (A.keyLocal) A.keyLocal(e); }
function onKey(e) {
  if (!S.root || !document.body.contains(S.root)) return;
  if (S.embedded && !(location.hash || '').startsWith('#acc-')) return;
  const k = e.key;
  if ((e.altKey && (k === 'g' || k === 'G')) || ((e.ctrlKey || e.metaKey) && (k === 'k' || k === 'K'))) { e.preventDefault(); S.pal = { q: '', i: 0 }; S.focus = 'acc-pal-q'; A.render(); return; }
  if (k === 'Escape') {
    if (S.pal) { S.pal = null; A.render(); return; }
    if (S.modal) { S.modal = null; A.render(); return; }
  }
  if (S.modal || S.pal) return;
  if (A.keyVoucher && A.keyVoucher(e)) return;
}
A.acts.go = (el) => A.go(el.dataset.r, el.dataset.l ? { ledgerId: el.dataset.l } : null);
A.acts.pal = () => { S.pal = { q: '', i: 0 }; S.focus = 'acc-pal-q'; A.render(); };
A.acts.theme = () => { S.theme = S.theme === 'paper' ? 'teal' : 'paper'; S.root.classList.toggle('acc-paper', S.theme === 'paper'); try { localStorage.setItem('numera-acc-theme', S.theme); } catch (e) {} A.render(); };
A.acts.closeModal = () => { S.modal = null; A.render(); };
A.acts.copy = (el) => {
  const t = S.root.querySelector('#' + el.dataset.t); if (!t) return;
  const rows = [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => '"' + c.innerText.replace(/"/g, '""').replace(/\s+/g, ' ').trim() + '"').join(','));
  const txt = rows.join('\n');
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => A.toast('Copied ' + rows.length + ' rows. Paste into Excel or Google Sheets.'), () => A.toast('Copy was blocked by the browser.'));
};
A.ins.period = (el) => { S[el.dataset.k] = el.value; A.render(); };

/* ---------- Store writes, with audit trail ---------- */
A.nowLocal = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); };
A.save = async function (doc, auditEntry) {
  S.busy = 'Saving';
  try {
    await S.store.put(doc);
    if (auditEntry) await S.store.put(Object.assign({ id: 'au_' + A.uid(), kind: 'audit', at: A.nowLocal(), by: S.user }, auditEntry));
  } finally { S.busy = null; }
};
A.remove = async function (id, auditEntry) {
  await S.store.del(id);
  if (auditEntry) await S.store.put(Object.assign({ id: 'au_' + A.uid(), kind: 'audit', at: A.nowLocal(), by: S.user }, auditEntry));
};

/* ---------- Shared pieces ---------- */
A.periodTools = (opts) => {
  const o = opts || {};
  return '<div class="acc-tools">' + (o.asAt ? '' : '<label class="f">From<input type="date" id="acc-from" value="' + E(S.from) + '" data-ch="period" data-k="from"></label>') +
    '<label class="f">' + (o.asAt ? 'As at' : 'To') + '<input type="date" id="acc-to" value="' + E(S.to) + '" data-ch="period" data-k="to"></label>' +
    (o.extra || '') + (o.copy ? '<button type="button" class="acc-btn" data-act="copy" data-t="' + o.copy + '" title="Copy as CSV for Excel">Copy for Excel</button>' : '') + '</div>';
};
A.ledName = (id) => { const l = S.book.lById[id]; return l ? l.name : '(deleted ledger)'; };
A.ledLink = (id) => '<a href="#acc-ledger" data-act="go" data-r="acc-ledger" data-l="' + E(id) + '">' + E(A.ledName(id)) + '</a>';
A.vLabel = (v) => A.vtype(v.vtype).name;
A.particulars = (v) => {
  const b = S.book; const es = v.entries.filter((x) => x.ledger_id);
  const main = es.find((x) => b.isParty(x.ledger_id)) || es.find((x) => !b.isCashBank(x.ledger_id) && !b.ledgerUnder(x.ledger_id, 'dt')) || es[0];
  return main ? A.ledName(main.ledger_id) : '';
};
A.vAmount = (v) => A.r2(v.entries.reduce((s, x) => s + (+x.dr || 0), 0));
A.flags = (v) => (v.optional ? ' <span class="acc-pill a">Optional</span>' : '') + (v.vtype === 'memo' ? ' <span class="acc-pill">Memo, not in books</span>' : '') + (v.postdated && v.date > A.today() ? ' <span class="acc-pill i">Post-dated</span>' : '') + (v.vtype === 'revjournal' ? ' <span class="acc-pill">Reverses after ' + A.fdate(v.revUntil) + '</span>' : '');
A.empty = (t) => '<div class="acc-card mu" style="text-align:center;padding:36px">' + t + '</div>';
A.ledgerOptions = (sel, filter) => S.book.ledgers.filter(filter || (() => true)).sort((a, b) => a.name.localeCompare(b.name)).map((l) => '<option value="' + E(l.id) + '"' + (l.id === sel ? ' selected' : '') + '>' + E(l.name) + '</option>').join('');
A.groupOptions = (sel) => {
  const b = S.book; const out = [];
  const walk = (pid, d) => b.groups.filter((g) => g.parent === pid).forEach((g) => { out.push('<option value="' + E(g.id) + '"' + (g.id === sel ? ' selected' : '') + '>' + '  '.repeat(d) + E(g.name) + '</option>'); walk(g.id, d + 1); });
  walk(null, 0); return out.join('');
};

/* ---------- Go-to palette ---------- */
function palItems() {
  const q = (S.pal.q || '').toLowerCase();
  const items = ROUTES.map(([id, l]) => ({ l, s: 'Screen', act: () => A.go(id) }))
    .concat(A.VTYPES.map((t) => ({ l: 'New ' + t.name, s: t.key, act: () => { A.newDraft(t.id); A.go('acc-voucher'); } })))
    .concat(S.book.ledgers.map((l) => ({ l: l.name, s: 'Ledger', act: () => A.go('acc-ledger', { ledgerId: l.id }) })));
  return items.filter((x) => !q || x.l.toLowerCase().includes(q)).slice(0, 12);
}
function palette() {
  const it = palItems();
  return '<div class="acc-modal" data-act="palBg"><div class="acc-pal" role="dialog" aria-label="Go to"><h2>Go to</h2><input id="acc-pal-q" placeholder="Screen, voucher type or ledger" value="' + E(S.pal.q) + '" data-in="palq" autocomplete="off"><ul>' +
    it.map((x, i) => '<li><button type="button" class="' + (i === S.pal.i ? 'on' : '') + '" data-act="palGo" data-i="' + i + '"><span>' + E(x.l) + '</span><span class="mu sm">' + E(x.s) + '</span></button></li>').join('') + '</ul></div></div>';
}
A.ins.palq = (el) => { S.pal.q = el.value; S.pal.i = 0; A.render(); };
A.acts.palGo = (el) => { const it = palItems()[+el.dataset.i]; S.pal = null; if (it) it.act(); else A.render(); };
A.acts.palBg = (el, e) => { if (e.target === el) { S.pal = null; A.render(); } };
document.addEventListener('keydown', (e) => {
  if (!S.pal) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = palItems().length; S.pal.i = (S.pal.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % Math.max(n, 1); A.render(); }
  if (e.key === 'Enter') { e.preventDefault(); const it = palItems()[S.pal.i]; S.pal = null; if (it) it.act(); else A.render(); }
});

/* ---------- Gateway ---------- */
A.views['acc-gateway'] = function () {
  const b = S.book, s = b.settings;
  const bal = A.balances(b, S.from, S.to);
  const sum = (g) => A.groupTotal(b, bal, g);
  const pl = A.profitLoss(b, S.from, S.to);
  const cashBank = A.r2(sum('cash') + sum('bank'));
  const gst = -sum('g_gst') || -sum('dt');
  const today = b.vouchers.filter((v) => v.date === S.to);
  const exc = b.vouchers.filter((v) => v.optional || v.vtype === 'memo' || (v.postdated && v.date > A.today())).length;
  const unrec = b.vouchers.filter((v) => v.date <= S.to && b.counts(v, S.to) && v.entries.some((x) => b.ledgerUnder(x.ledger_id, 'bank') && !(x.bank && x.bank.bankDate))).length;
  const kp = (l, v, sub, r) => '<a class="acc-kpi" href="#' + r + '" data-act="go" data-r="' + r + '"><small>' + l + '</small><strong class="num">₹' + A.inr(v, { paise: false }) + '</strong><span>' + sub + '</span></a>';
  return '<div class="acc-head"><div><h1>Accounting</h1><p>' + E(s.company) + ' · ' + A.fyOf(S.to).label + ' · books from ' + A.fdate(s.fyStart) + (s.lockDate ? ' · locked up to ' + A.fdate(s.lockDate) : '') + '</p></div>' + A.periodTools({ asAt: true }) + '</div>' +
    '<div class="acc-kpis">' + kp('Cash and bank', cashBank, b.ledgers.filter((l) => b.isCashBank(l.id)).length + ' accounts', 'acc-cashbank') + kp('Receivables', sum('sd'), 'Sundry debtors', 'acc-outstanding') + kp('Payables', -sum('sc'), 'Sundry creditors', 'acc-outstanding') + kp(pl.net >= 0 ? 'Net profit so far' : 'Net loss so far', Math.abs(pl.net), 'Gross profit ₹' + A.inr(pl.gross, { paise: false }), 'acc-pl') + kp('GST payable (net)', gst, 'Output less input credit', 'acc-tb') + '</div>' +
    '<div class="acc-row"><div class="acc-grow" style="display:flex;flex-direction:column;gap:16px">' +
    '<section class="acc-card"><div class="acc-head" style="margin-bottom:10px"><h2>New voucher</h2><span class="mu sm">Same keys as Tally. Press them on any accounting screen.</span></div><div class="acc-vgrid">' +
    A.VTYPES.map((t) => '<button type="button" class="acc-vbtn" data-act="newV" data-t="' + t.id + '"><b>' + t.name + '</b><span><kbd>' + t.key + '</kbd></span></button>').join('') + '</div>' +
    '<p class="mu sm" style="margin:10px 0 0">Optional and post-dated are flags on any voucher: tick them on the entry screen. Item invoices are entered in Sales and Purchase.</p></section>' +
    '<section class="acc-card tight"><div class="acc-head" style="padding:14px 16px 6px"><h2>Day book, ' + A.fdate(S.to) + '</h2><a href="#acc-daybook" data-act="go" data-r="acc-daybook">Open day book</a></div>' + A.dayTable(today, 'acc-gw-db') + '</section></div>' +
    '<div class="acc-side" style="display:flex;flex-direction:column;gap:16px"><section class="acc-card"><h2 style="margin-bottom:6px">Books and reports</h2><div class="acc-links" style="grid-template-columns:1fr">' +
    [['acc-daybook', 'Day book', b.vouchers.length + ' vouchers'], ['acc-ledger', 'Ledger', ''], ['acc-cashbank', 'Cash and bank books', ''], ['acc-registers', 'Journal and other registers', ''], ['acc-outstanding', 'Bills receivable and payable', ''], ['acc-tb', 'Trial balance', ''], ['acc-pl', 'Profit and loss', 'Schedule III'], ['acc-bs', 'Balance sheet', 'Schedule III'], ['acc-brs', 'Bank reconciliation', unrec + ' to reconcile'], ['acc-close', 'Period close and exceptions', exc + ' to review'], ['acc-audit', 'Audit trail', b.audit.length + ' changes'], ['acc-coa', 'Chart of accounts', b.ledgers.length + ' ledgers']]
      .map(([r, l, n]) => '<a href="#' + r + '" data-act="go" data-r="' + r + '">' + l + '<span>' + n + '</span></a>').join('') + '</div></section>' +
    '<section class="acc-card"><h2 style="margin-bottom:6px">Keyboard</h2><div class="acc-keys" style="flex-direction:column"><span><kbd>Alt+G</kbd> go to any screen or ledger</span><span><kbd>F4</kbd> to <kbd>F10</kbd> voucher types</span><span><kbd>Enter</kbd> next field, adds a line when out of balance</span><span><kbd>Ctrl+A</kbd> or <kbd>Ctrl+Enter</kbd> save voucher</span><span><kbd>Alt+C</kbd> create a ledger while entering</span><span><kbd>Esc</kbd> close or go back</span></div>' +
    '<button type="button" class="acc-btn sm" style="margin-top:12px" data-act="theme">Theme: ' + (S.theme === 'paper' ? 'Paper and ink' : 'Classic teal') + '</button></section></div></div>';
};
A.acts.newV = (el) => { A.newDraft(el.dataset.t); A.go('acc-voucher'); };

/* Day book style table used by several screens. */
A.dayTable = function (vs, id, opt) {
  const o = opt || {};
  if (!vs.length) return '<p class="mu" style="padding:8px 16px 16px;margin:0">No vouchers in this period.</p>';
  let dr = 0;
  const rows = vs.map((v) => { const a = A.vAmount(v); if (S.book.counts(v, S.to)) dr += a; return '<tr class="click" data-act="openV" data-id="' + E(v.id) + '"><td class="num">' + A.fdate(v.date) + '</td><td>' + E(A.particulars(v)) + A.flags(v) + (v.narration ? '<div class="mu sm">' + E(v.narration).slice(0, 90) + '</div>' : '') + '</td><td>' + A.vLabel(v) + '</td><td class="num">' + E(S.book.vno(v)) + '</td><td class="n">' + A.inr(a) + '</td>' + (o.by ? '<td class="mu sm">' + E(v.by || '') + '</td>' : '') + '</tr>'; }).join('');
  return '<div class="acc-scroll"><table id="' + id + '"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>No.</th><th class="n">Amount</th>' + (o.by ? '<th>By</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody>' + (o.total ? '<tfoot><tr class="acc-tot"><td colspan="4">Total of vouchers in books</td><td class="n">' + A.inr(dr) + '</td>' + (o.by ? '<td></td>' : '') + '</tr></tfoot>' : '') + '</table></div>';
};
A.acts.openV = (el) => { const v = S.book.vById[el.dataset.id]; if (!v) return; A.loadDraft(v); A.go('acc-voucher'); };

/* ---------- Chart of accounts and masters ---------- */
A.views['acc-coa'] = function () {
  const b = S.book;
  const tabs = [['chart', 'Groups and ledgers'], ['cc', 'Cost centres'], ['vt', 'Voucher types'], ['co', 'Company and stock']];
  let body = '';
  if (S.coaTab === 'chart') body = coaChart();
  else if (S.coaTab === 'cc') body = coaCentres();
  else if (S.coaTab === 'vt') body = coaVtypes();
  else body = coaCompany();
  return '<div class="acc-head"><div><h1>Chart of accounts</h1><p>28 standard Indian groups (as in Tally), your own sub-groups and ' + b.ledgers.length + ' ledgers.</p></div><div class="acc-tools"><button type="button" class="acc-btn pri" data-act="newLedger">New ledger <kbd>Alt+C</kbd></button><button type="button" class="acc-btn" data-act="newGroup">New group</button></div></div>' +
    '<div class="acc-vtabs" role="tablist">' + tabs.map(([id, l]) => '<button type="button" role="tab" aria-pressed="' + (S.coaTab === id) + '" data-act="coaTab" data-t="' + id + '">' + l + '</button>').join('') + '</div>' + body;
};
A.acts.coaTab = (el) => { S.coaTab = el.dataset.t; A.render(); };
function coaChart() {
  const b = S.book; const bal = A.balances(b, S.from, S.to);
  const q = (S.coaQ || '').toLowerCase();
  const rows = [];
  const walk = (pid, d) => {
    b.groups.filter((g) => g.parent === pid).forEach((g) => {
      const tot = A.groupTotal(b, bal, g.id);
      const has = b.groups.some((x) => x.parent === g.id) || b.ledgersIn(g.id).length;
      const open = q || S.open['g' + g.id];
      if (!q || g.name.toLowerCase().includes(q) || b.ledgers.some((l) => b.isUnder(l.group, g.id) && l.name.toLowerCase().includes(q)))
        rows.push('<tr class="grp' + (open ? ' open' : '') + '"><td class="ind' + d + '"><button type="button" class="tg" data-act="tog" data-k="g' + g.id + '" aria-expanded="' + !!open + '"><span class="chev" aria-hidden="true">' + (has ? '›' : '') + '</span>' + E(g.name) + (g.fixed ? '' : ' <span class="acc-pill">yours</span>') + '</button></td><td class="mu sm">' + ({ A: 'Asset', L: 'Liability', I: 'Income', E: 'Expense' }[g.nature]) + (g.gross ? ', trading' : '') + '</td><td class="n">' + A.drcr(tot) + '</td><td>' + (g.fixed ? '' : '<button type="button" class="acc-btn sm ghost" data-act="editGroup" data-id="' + E(g.id) + '">Edit</button>') + '</td></tr>');
      if (open) {
        walk(g.id, d + 1);
        b.ledgersIn(g.id).filter((l) => !q || l.name.toLowerCase().includes(q)).sort((x, y) => x.name.localeCompare(y.name)).forEach((l) => rows.push('<tr class="click' + (S.coaSel === l.id ? ' act' : '') + '" data-act="editLedger" data-id="' + E(l.id) + '"><td class="ind' + Math.min(d + 1, 3) + '">' + E(l.name) + (l.billwise ? ' <span class="acc-pill">bill-wise</span>' : '') + (l.cc ? ' <span class="acc-pill">cost centres</span>' : '') + '</td><td class="mu sm">' + (l.gstin ? E(l.gstin) : '') + '</td><td class="n">' + A.drcr(bal[l.id].cl) + '</td><td><button type="button" class="acc-btn sm ghost" data-act="go" data-r="acc-ledger" data-l="' + E(l.id) + '">View</button></td></tr>'));
      }
    });
  };
  walk(null, 0);
  return '<div class="acc-tools"><input type="search" id="acc-coa-q" placeholder="Find a group or ledger" value="' + E(S.coaQ || '') + '" data-in="coaQ" style="min-width:260px"><button type="button" class="acc-btn sm" data-act="expAll">Expand all</button><button type="button" class="acc-btn sm" data-act="colAll">Collapse</button><span class="mu sm">Closing balances as at ' + A.fdate(S.to) + '</span></div>' +
    '<section class="acc-card tight"><div class="acc-scroll"><table class="acc-tree"><thead><tr><th>Group or ledger</th><th>Nature</th><th class="n">Closing balance</th><th></th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div></section>';
}
A.ins.coaQ = (el) => { S.coaQ = el.value; A.render(); };
A.acts.tog = (el) => { S.open[el.dataset.k] = !S.open[el.dataset.k]; A.render(); };
A.acts.expAll = () => { S.book.groups.forEach((g) => (S.open['g' + g.id] = true)); A.render(); };
A.acts.colAll = () => { S.open = {}; A.render(); };
function coaCentres() {
  const b = S.book; const use = {};
  b.vouchers.forEach((v) => b.counts(v, S.to) && v.date >= S.from && v.date <= S.to && v.entries.forEach((x) => (x.cc || []).forEach((c) => { use[c.c] = use[c.c] || {}; use[c.c][x.ledger_id] = A.r2((use[c.c][x.ledger_id] || 0) + (+c.amt || 0) * (+x.dr ? 1 : -1)); })));
  return '<section class="acc-card"><div class="acc-head"><div><h2>Cost centres</h2><p>Split expenses by godown, branch, vehicle or project. Turn on "Cost centres apply" on a ledger to allocate it in vouchers.</p></div><div class="acc-tools"><input id="acc-cc-new" placeholder="New cost centre name"><button type="button" class="acc-btn" data-act="addCC">Add</button></div></div>' +
    (b.centres.length ? '<div class="acc-scroll"><table id="acc-cc"><thead><tr><th>Cost centre</th><th>Category</th><th>Ledgers allocated (this period)</th><th class="n">Net</th></tr></thead><tbody>' + b.centres.map((c) => { const u = use[c.id] || {}; const tot = Object.values(u).reduce((s, x) => s + x, 0); return '<tr><td>' + E(c.name) + '</td><td class="mu">' + E(c.category || 'Primary cost category') + '</td><td class="sm">' + Object.keys(u).map((l) => E(A.ledName(l)) + ' ₹' + A.inr(u[l])).join(' · ') + '</td><td class="n">' + A.drcr(tot) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="mu">No cost centres yet.</p>') + '</section>';
}
A.acts.addCC = async () => { const el = document.getElementById('acc-cc-new'); const n = (el.value || '').trim(); if (!n) return; await A.save({ id: 'cc_' + A.uid(), kind: 'costcentre', name: n, category: 'Primary cost category' }); A.toast('Cost centre added.'); };
function coaVtypes() {
  const b = S.book;
  return '<section class="acc-card tight"><div class="acc-head" style="padding:14px 16px 6px"><div><h2>Voucher types</h2><p>Numbering is automatic per type and financial year. Gaps are kept when a voucher is deleted, so the audit trail stays clean.</p></div></div><div class="acc-scroll"><table><thead><tr><th>Voucher type</th><th>Key</th><th>Prefix</th><th class="n">Vouchers</th><th>Next number</th><th>Effect on books</th></tr></thead><tbody>' +
    A.VTYPES.map((t) => '<tr><td>' + t.name + '</td><td><kbd>' + t.key + '</kbd></td><td class="num">' + E(t.pre) + '</td><td class="n">' + b.vouchers.filter((v) => v.vtype === t.id).length + '</td><td class="num">' + E(t.pre + String(b.nextNo(t.id)).padStart(4, '0')) + '</td><td class="mu sm">' + ({ contra: 'Cash and bank only: deposits, withdrawals, transfers', payment: 'Money out of cash or bank', receipt: 'Money into cash or bank', journal: 'Adjustments with no cash or bank', sales: 'Sales accounting invoice, with GST', purchase: 'Purchase accounting invoice, with GST', creditnote: 'Sales returns and price reductions', debitnote: 'Purchase returns and supplier price changes', revjournal: 'Counts only up to its "applicable up to" date, then reverses itself', memo: 'Not posted. Convert to a regular voucher when final' }[t.id]) + '</td></tr>').join('') + '</tbody></table></div></section>';
}
function coaCompany() {
  const s = S.book.settings;
  return '<section class="acc-card"><h2>Company</h2><p class="mu" style="margin:4px 0 0">' + E(s.company) + (s.gstin ? ' · GSTIN ' + E(s.gstin) : '') + (s.state ? ' · ' + E(s.state) : '') + '. Change these in <a href="#settings">Company and look</a>.</p><div class="acc-fgrid" style="margin-top:12px"><label class="f">Books begin from<input type="date" id="acc-co-fy" value="' + E(s.fyStart) + '"></label><label class="f">Closing stock value (₹)<input id="acc-co-stock" inputmode="decimal" value="' + E(s.closingStock) + '"></label></div><p class="mu sm">Closing stock comes from Inventory when items are tracked there. Enter it here for an accounts-only company.</p><button type="button" class="acc-btn pri" data-act="saveCo">Save company details</button></section>';
}
A.acts.saveCo = async () => {
  const g = (id) => document.getElementById(id).value;
  const s = Object.assign({}, S.book.settings, { fyStart: g('acc-co-fy'), closingStock: A.r2(g('acc-co-stock').replace(/,/g, '')) });
  ['company', 'gstin', 'state'].forEach((k) => delete s[k]);
  await A.save(s, { action: 'master', no: 'Company', note: 'Company details changed' }); A.toast('Company details saved.');
};

/* Ledger and group modals */
A.modals = A.modals || {};
A.acts.newLedger = () => { S.modal = { type: 'ledger', l: { name: '', group: 'sd', ob: 0 } }; S.focus = 'acc-l-name'; A.render(); };
A.acts.editLedger = (el) => { const l = S.book.lById[el.dataset.id]; if (!l) return; S.coaSel = l.id; S.modal = { type: 'ledger', l: JSON.parse(JSON.stringify(l)), edit: true }; A.render(); };
A.modals.ledger = (m) => {
  const l = m.l, b = S.book;
  const ob = +l.ob || 0;
  const g = l.group;
  const isParty = b.isUnder(g, 'sd') || b.isUnder(g, 'sc');
  const isBank = b.isUnder(g, 'bank') || b.isUnder(g, 'bod');
  const isPL = ['sales', 'di', 'ii', 'pur', 'de', 'ie'].some((x) => b.isUnder(g, x));
  const used = m.edit && b.vouchers.some((v) => v.entries.some((x) => x.ledger_id === l.id));
  return '<div class="acc-modal"><form class="" data-form="ledger" onsubmit="return false"><h2>' + (m.edit ? 'Alter ledger' : 'Create ledger') + '</h2>' +
    '<div class="acc-fgrid"><label class="f" style="grid-column:1/-1">Name<input id="acc-l-name" value="' + E(l.name) + '" required></label>' +
    '<label class="f">Under group<select id="acc-l-group" data-ch="lgroup">' + A.groupOptions(g) + '</select></label>' +
    '<label class="f">Opening balance (₹)<input id="acc-l-ob" inputmode="decimal" value="' + (ob ? A.inr(Math.abs(ob)) : '') + '"></label>' +
    '<label class="f">Dr or Cr<select id="acc-l-obs"><option value="Dr"' + (ob >= 0 ? ' selected' : '') + '>Dr</option><option value="Cr"' + (ob < 0 ? ' selected' : '') + '>Cr</option></select></label>' +
    (isParty ? '<label class="f">GSTIN<input id="acc-l-gstin" value="' + E(l.gstin || '') + '" placeholder="27ABCDE1234F1Z5"></label><label class="f">State<input id="acc-l-state" value="' + E(l.state || b.settings.state) + '"></label><label class="f">PAN<input id="acc-l-pan" value="' + E(l.pan || (l.gstin ? l.gstin.slice(2, 12) : '')) + '"></label><label class="f">Credit period (days)<input id="acc-l-days" inputmode="numeric" value="' + E(l.creditDays || '') + '"></label><label class="f">Credit limit (₹)<input id="acc-l-limit" inputmode="decimal" value="' + E(l.creditLimit || '') + '"></label>' : '') +
    (isBank ? '<label class="f">Account number<input id="acc-l-acno" value="' + E((l.bank || {}).acno || '') + '"></label><label class="f">IFSC<input id="acc-l-ifsc" value="' + E((l.bank || {}).ifsc || '') + '"></label><label class="f">Branch<input id="acc-l-branch" value="' + E((l.bank || {}).branch || '') + '"></label>' : '') +
    (isPL ? '<label class="f">Schedule III line<select id="acc-l-sch3">' + [['', 'Default for the group'], ['emp', 'Employee benefits expense'], ['fin', 'Finance costs'], ['dep', 'Depreciation and amortisation'], ['oth', 'Other expenses'], ['oi', 'Other income']].map(([v, t]) => '<option value="' + v + '"' + ((l.sch3 || '') === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' : '') +
    '</div><div class="acc-tools"><label class="c"><input type="checkbox" id="acc-l-bw"' + (l.billwise || (isParty && !m.edit) ? ' checked' : '') + '> Maintain bill-wise details</label><label class="c"><input type="checkbox" id="acc-l-cc"' + (l.cc ? ' checked' : '') + '> Cost centres apply</label></div>' +
    '<p class="mu sm" style="margin:0">' + E(b.groupPath(g)) + '</p>' +
    '<div class="acc-tools"><button type="button" class="acc-btn pri" data-act="saveLedger">Save ledger</button><button type="button" class="acc-btn" data-act="closeModal">Cancel</button>' + (m.edit ? '<span style="flex:1"></span><button type="button" class="acc-btn bad" data-act="delLedger"' + (used ? ' disabled title="Used in vouchers. Delete those first."' : '') + '>Delete</button>' : '') + '</div></form></div>';
};
A.ins.lgroup = (el) => { readLedgerForm(); S.modal.l.group = el.value; A.render(); };
function readLedgerForm() {
  const m = S.modal, l = m.l, g = (id) => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value) : undefined; };
  l.name = (g('acc-l-name') || '').trim(); l.group = g('acc-l-group');
  const ob = A.r2(String(g('acc-l-ob') || '0').replace(/,/g, '')); l.ob = g('acc-l-obs') === 'Cr' ? -ob : ob;
  if (g('acc-l-gstin') !== undefined) { l.gstin = g('acc-l-gstin').trim().toUpperCase(); l.state = g('acc-l-state'); l.pan = g('acc-l-pan'); l.creditDays = +g('acc-l-days') || 0; l.creditLimit = A.r2(String(g('acc-l-limit') || '').replace(/,/g, '')) || 0; }
  if (g('acc-l-acno') !== undefined) l.bank = { acno: g('acc-l-acno'), ifsc: g('acc-l-ifsc'), branch: g('acc-l-branch') };
  if (g('acc-l-sch3') !== undefined) l.sch3 = g('acc-l-sch3');
  l.billwise = !!g('acc-l-bw'); l.cc = !!g('acc-l-cc');
}
A.acts.saveLedger = async () => {
  readLedgerForm(); const m = S.modal, l = m.l, b = S.book;
  if (!l.name) return A.toast('Enter a ledger name.');
  const dup = b.lByName[l.name.toLowerCase()]; if (dup && dup.id !== l.id) return A.toast('A ledger with this name already exists.');
  if (l.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(l.gstin)) return A.toast('That GSTIN does not look right: 15 characters, like 27ABCDE1234F1Z5.');
  const doc = Object.assign({ kind: 'ledger' }, l, { id: l.id || 'l_' + A.uid() });
  if (doc.billwise && doc.ob && !(doc.obBills && doc.obBills.length)) doc.obBills = [{ t: 'new', ref: 'Opening', amt: Math.abs(doc.ob), due: b.settings.fyStart }];
  if (doc.obBills && doc.obBills.length === 1) doc.obBills[0].amt = Math.abs(doc.ob);
  await A.save(doc, { action: 'master', no: doc.name, note: (m.edit ? 'Ledger altered' : 'Ledger created') + ' under ' + (b.gById[doc.group] || {}).name + (doc.ob ? ', opening ' + A.drcr(doc.ob) : '') });
  const cb = m.onSaved; S.modal = null; A.toast('Ledger saved: ' + E(doc.name));
  if (cb) setTimeout(() => cb(doc), 30);
};
A.acts.delLedger = async () => { const l = S.modal.l; await A.remove(l.id, { action: 'master', no: l.name, note: 'Ledger deleted' }); S.modal = null; A.toast('Ledger deleted.'); };
A.acts.newGroup = () => { S.modal = { type: 'group', g: { name: '', parent: 'ie' } }; S.focus = 'acc-g-name'; A.render(); };
A.acts.editGroup = (el) => { const g = S.book.gById[el.dataset.id]; S.modal = { type: 'group', g: Object.assign({}, g), edit: true }; A.render(); };
A.modals.group = (m) => '<div class="acc-modal"><div><h2>' + (m.edit ? 'Alter group' : 'Create group') + '</h2><div class="acc-fgrid"><label class="f">Name<input id="acc-g-name" value="' + E(m.g.name) + '"></label><label class="f">Under<select id="acc-g-parent">' + A.groupOptions(m.g.parent) + '</select></label></div><p class="mu sm" style="margin:0">A sub-group takes its nature (asset, liability, income or expense) from the group above it.</p><div class="acc-tools"><button type="button" class="acc-btn pri" data-act="saveGroup">Save group</button><button type="button" class="acc-btn" data-act="closeModal">Cancel</button>' + (m.edit ? '<span style="flex:1"></span><button type="button" class="acc-btn bad" data-act="delGroup"' + (S.book.ledgersIn(m.g.id).length || S.book.childrenOf(m.g.id).length ? ' disabled title="Move its ledgers first"' : '') + '>Delete</button>' : '') + '</div></div></div>';
A.acts.saveGroup = async () => { const n = document.getElementById('acc-g-name').value.trim(), p = document.getElementById('acc-g-parent').value; if (!n) return A.toast('Enter a group name.'); const g = S.modal.g; if (g.id && p === g.id) return A.toast('A group cannot sit under itself.'); const doc = { id: g.id || 'g_' + A.uid(), kind: 'group', name: n, parent: p }; await A.save(doc, { action: 'master', no: n, note: 'Group ' + (S.modal.edit ? 'altered' : 'created') + ' under ' + S.book.gById[p].name }); S.modal = null; S.open['g' + p] = true; A.toast('Group saved.'); };
A.acts.delGroup = async () => { const g = S.modal.g; await A.remove(g.id, { action: 'master', no: g.name, note: 'Group deleted' }); S.modal = null; A.toast('Group deleted.'); };
})();
/* Numera accounting: voucher entry for every voucher type, keyboard first. */
(function () {
'use strict';
const A = window.NumeraAcc, S = A.S, E = A.esc;

const firstSide = { contra: 'dr', payment: 'dr', receipt: 'dr', journal: 'dr', sales: 'dr', purchase: 'dr', creditnote: 'dr', debitnote: 'dr', revjournal: 'dr', memo: 'dr' };
const emptyLine = (side) => ({ ledger_id: '', name: '', dr: '', cr: '', side: side || 'dr' });
A.newDraft = function (type, keepDate) {
  const b = S.book;
  const date = keepDate || (S.draft && S.draft.date) || (S.to && S.to < A.today() ? S.to : A.today());
  const d = { vtype: type, date, no: b.nextNo(type), entries: [], narration: '', optional: false, postdated: false, revUntil: '', dirty: false, act: 0 };
  const L = (id) => (b.lById[id] ? id : '');
  const nm = (id) => (b.lById[id] ? b.lById[id].name : '');
  const add = (id, side) => d.entries.push(Object.assign(emptyLine(side), { ledger_id: L(id), name: nm(id) }));
  if (type === 'contra') { add('x_bank', 'dr'); add('x_cash', 'cr'); }
  else if (type === 'payment') { add('', 'dr'); add('x_bank', 'cr'); }
  else if (type === 'receipt') { add('x_bank', 'dr'); add('', 'cr'); }
  else if (type === 'sales') { add('', 'dr'); add(b.ledgers.find((l) => b.isUnder(l.group, 'sales')) ? b.ledgers.find((l) => b.isUnder(l.group, 'sales')).id : '', 'cr'); }
  else if (type === 'purchase') { add(b.ledgers.find((l) => b.isUnder(l.group, 'pur')) ? b.ledgers.find((l) => b.isUnder(l.group, 'pur')).id : '', 'dr'); add('', 'cr'); }
  else if (type === 'creditnote') { add(b.ledgers.find((l) => b.isUnder(l.group, 'sales')) ? b.ledgers.find((l) => b.isUnder(l.group, 'sales')).id : '', 'dr'); add('', 'cr'); }
  else if (type === 'debitnote') { add('', 'dr'); add(b.ledgers.find((l) => b.isUnder(l.group, 'pur')) ? b.ledgers.find((l) => b.isUnder(l.group, 'pur')).id : '', 'cr'); }
  else { add('', 'dr'); add('', 'cr'); }
  if (type === 'revjournal') d.revUntil = A.addDays(date, 25).slice(0, 8) + '28';
  d.act = d.entries.findIndex((x) => !x.ledger_id); if (d.act < 0) d.act = 0;
  S.draft = d; S.vErrs = null;
  S.focus = 'acc-e' + d.act + '-name';
};
A.loadDraft = function (v) {
  const b = S.book;
  const d = JSON.parse(JSON.stringify(v));
  d.entries = d.entries.map((x) => Object.assign(x, { name: (b.lById[x.ledger_id] || {}).name || '', side: +x.dr ? 'dr' : 'cr', dr: +x.dr ? A.inr(x.dr) : '', cr: +x.cr ? A.inr(x.cr) : '' }));
  d.dirty = false; d.act = 0; d.orig = v.id;
  S.draft = d; S.vErrs = null;
};
const num = (s) => A.r2(String(s == null ? '' : s).replace(/[,₹\s]/g, '')) || 0;
const lineAmt = (x) => (x.side === 'dr' ? num(x.dr) : num(x.cr));
function totals(d) { let dr = 0, cr = 0; d.entries.forEach((x) => { if (x.side === 'dr') dr += num(x.dr); else cr += num(x.cr); }); return { dr: A.r2(dr), cr: A.r2(cr), diff: A.r2(dr - cr) }; }

A.views['acc-voucher'] = function () {
  if (!S.draft) A.newDraft('journal');
  const d = S.draft, b = S.book, t = A.vtype(d.vtype);
  const ro = !!d.ext || (b.locked(d.date) && !!d.orig);
  const tt = totals(d);
  const bal = A.balances(b, S.from > d.date ? A.fyOf(d.date).from : S.from, d.date);
  const tabs = A.VTYPES.map((x) => '<button type="button" aria-pressed="' + (x.id === d.vtype) + '" data-act="vType" data-t="' + x.id + '"' + (d.orig ? ' disabled' : '') + '>' + x.name + ' <kbd>' + x.key + '</kbd></button>').join('');
  const lines = d.entries.map((x, i) => {
    const l = b.lById[x.ledger_id];
    const cb = l ? bal[l.id] : null;
    const info = l ? E(b.groupPath(l.group).split(' › ').slice(-1)[0]) + ' · Cur bal ' + A.drcr(cb ? cb.cl : 0) : (x.name ? '<span class="bad">Not a ledger. <button type="button" class="acc-btn sm ghost" data-act="createFromLine" data-i="' + i + '">Create "' + E(x.name) + '"</button></span>' : '');
    return '<tr class="' + (i === d.act ? 'act' : '') + '" data-act="actLine" data-i="' + i + '"><td class="side"><button type="button" data-act="flip" data-i="' + i + '" title="Switch debit or credit" aria-label="Line ' + (i + 1) + ' is ' + (x.side === 'dr' ? 'debit' : 'credit') + '. Switch."' + (ro ? ' disabled' : '') + '>' + (x.side === 'dr' ? 'Dr' : 'Cr') + '</button></td>' +
      '<td><input id="acc-e' + i + '-name" list="acc-ledlist" value="' + E(x.name) + '" placeholder="' + (i === 0 ? 'Type a ledger name' : 'Ledger') + '" data-in="eName" data-ch="eNameC" data-i="' + i + '" autocomplete="off"' + (ro ? ' readonly' : '') + ' aria-label="Ledger, line ' + (i + 1) + '"><div class="lbal">' + info + '</div></td>' +
      '<td style="width:150px"><input id="acc-e' + i + '-dr" class="amt" inputmode="decimal" value="' + E(x.side === 'dr' ? x.dr : '') + '" data-in="eAmt" data-ch="eAmtC" data-i="' + i + '" data-k="dr"' + (ro || x.side !== 'dr' ? ' readonly tabindex="-1"' : '') + ' aria-label="Debit, line ' + (i + 1) + '"></td>' +
      '<td style="width:150px"><input id="acc-e' + i + '-cr" class="amt" inputmode="decimal" value="' + E(x.side === 'cr' ? x.cr : '') + '" data-in="eAmt" data-ch="eAmtC" data-i="' + i + '" data-k="cr"' + (ro || x.side !== 'cr' ? ' readonly tabindex="-1"' : '') + ' aria-label="Credit, line ' + (i + 1) + '"></td>' +
      '<td style="width:40px">' + (ro || d.entries.length <= 2 ? '' : '<button type="button" class="acc-btn sm ghost" data-act="rmLine" data-i="' + i + '" aria-label="Remove line ' + (i + 1) + '">✕</button>') + '</td></tr>';
  }).join('');
  const datalist = '<datalist id="acc-ledlist">' + b.ledgers.slice().sort((x, y) => x.name.localeCompare(y.name)).map((l) => '<option value="' + E(l.name) + '">' + E((b.gById[l.group] || {}).name || '') + '</option>').join('') + '</datalist>';
  const head = '<div class="acc-head"><div><h1>' + (d.orig ? (ro ? 'View ' : 'Alter ') : '') + t.name + ' voucher</h1><p>' + help(d.vtype) + '</p></div><div class="acc-tools">' + (d.orig ? '<button type="button" class="acc-btn" data-act="vNew">New ' + t.name.toLowerCase() + '</button>' : '') + '<a class="acc-btn" href="#acc-daybook" data-act="go" data-r="acc-daybook">Day book</a></div></div>';
  let banner = '';
  if (d.ext) banner = '<div class="acc-banner i">This ' + t.name.toLowerCase() + ' was entered in ' + ({ sale: 'Sales', purchase: 'Purchases', receipt: 'Receipts and payments', payment: 'Receipts and payments', credit_note: 'Sales', debit_note: 'Purchases', payrun: 'Payroll', claim: 'Expense claims', salarypay: 'Payroll' }[d.ext.kind] || 'another screen') + '. Its accounting entries are shown here; change it there. <a href="#' + (d.ext.kind === 'sale' ? 'sale/' : d.ext.kind === 'purchase' ? 'purchase/' : 'money') + (d.ext.kind === 'sale' || d.ext.kind === 'purchase' ? E(d.ext.id) : '') + '">Open it</a></div>';
  else if (ro) banner = '<div class="acc-banner">Books are locked up to ' + A.fdate(b.settings.lockDate) + '. This voucher can be viewed but not changed. Unlock the period in <a href="#acc-close" data-act="go" data-r="acc-close">Period close</a>.</div>';
  else if (d.vtype === 'memo') banner = '<div class="acc-banner i">Memorandum vouchers are not posted to the books. Use them for advances or estimates you will settle later, then convert to a regular voucher.</div>';
  else if (d.optional) banner = '<div class="acc-banner i">Optional voucher: kept aside and not posted until you make it regular. Good for quotations, proformas and what-if entries.</div>';
  const right = ro ? '' : sidePanel(d, bal);
  return head + '<div class="acc-vtabs" role="group" aria-label="Voucher type">' + tabs + '</div>' + banner +
    '<div class="acc-row"><section class="acc-card acc-grow" style="padding:14px 14px 10px"><div class="acc-vhead">' +
    '<label class="f">No.<input value="' + E(d.ext ? d.extNo : (t.pre + String(d.no).padStart(4, '0'))) + '" readonly style="width:120px" tabindex="-1"></label>' +
    '<label class="f">Date<input type="date" id="acc-v-date" value="' + E(d.date) + '" data-ch="vDate"' + (ro ? ' readonly' : '') + '></label>' +
    (d.vtype === 'revjournal' ? '<label class="f">Applicable up to<input type="date" id="acc-v-rev" value="' + E(d.revUntil) + '" data-ch="vRev"' + (ro ? ' readonly' : '') + '></label>' : '') +
    (d.vtype !== 'memo' && !d.ext ? '<label class="c"><input type="checkbox" id="acc-v-opt" data-ch="vOpt"' + (d.optional ? ' checked' : '') + (ro ? ' disabled' : '') + '> Optional <kbd>Ctrl+L</kbd></label>' : '') +
    (!d.ext ? '<label class="c"><input type="checkbox" id="acc-v-pdc" data-ch="vPdc"' + (d.postdated || d.date > A.today() ? ' checked' : '') + (ro ? ' disabled' : '') + '> Post-dated</label>' : '') +
    '<span style="flex:1"></span><span class="mu sm">' + E(A.fyOf(d.date || A.today()).label) + '</span></div>' +
    '<div class="acc-scroll" style="margin-top:10px"><table class="acc-grid"><thead><tr><th></th><th>Particulars</th><th class="n">Debit (₹)</th><th class="n">Credit (₹)</th><th></th></tr></thead><tbody>' + lines + '</tbody></table></div>' + datalist +
    (ro ? '' : '<div class="acc-tools" style="padding:6px 4px"><button type="button" class="acc-btn sm" data-act="addLine">+ Line <kbd>Alt+A</kbd></button>' + (['sales', 'purchase', 'creditnote', 'debitnote'].includes(d.vtype) ? '<button type="button" class="acc-btn sm" data-act="addGst" data-r="18">Add GST 18%</button><button type="button" class="acc-btn sm" data-act="addGst" data-r="28">28%</button><button type="button" class="acc-btn sm" data-act="addGst" data-r="5">5%</button><button type="button" class="acc-btn sm" data-act="addGst" data-r="12">12%</button>' : '') + '<button type="button" class="acc-btn sm" data-act="newLedgerV">Create ledger <kbd>Alt+C</kbd></button></div>') +
    '<div class="acc-diff"><span>Total Dr ₹' + A.inr(tt.dr) + '</span><span>Total Cr ₹' + A.inr(tt.cr) + '</span>' + (Math.abs(tt.diff) > 0.004 ? '<span class="acc-pill r">Difference ₹' + A.inr(Math.abs(tt.diff)) + ' ' + (tt.diff > 0 ? 'Dr' : 'Cr') + '</span>' : (tt.dr ? '<span class="acc-pill g">Balanced</span>' : '')) + '</div>' +
    '<label class="f">Narration<textarea id="acc-v-narr" data-in="vNarr" rows="2"' + (ro ? ' readonly' : '') + ' placeholder="Being …">' + E(d.narration) + '</textarea></label>' +
    (S.vErrs && S.vErrs.length ? '<ul class="acc-errs" role="alert">' + S.vErrs.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>' : '') +
    (ro ? '' : '<div class="acc-tools" style="margin-top:12px"><button type="button" class="acc-btn pri" data-act="vSave">' + (d.orig ? 'Save changes' : 'Save') + ' <kbd>Ctrl+A</kbd></button>' + (d.orig ? '<button type="button" class="acc-btn" data-act="vDup">Duplicate</button>' + (d.optional ? '<button type="button" class="acc-btn" data-act="vRegular">Make regular</button>' : '') + (d.vtype === 'memo' ? '<button type="button" class="acc-btn" data-act="vConvert">Convert to journal</button>' : '') + '<span style="flex:1"></span><button type="button" class="acc-btn bad" data-act="vDel">Delete <kbd>Alt+D</kbd></button>' : '<button type="button" class="acc-btn ghost" data-act="vClear">Clear</button>') + '</div>') +
    '<div class="acc-keys" style="margin-top:12px"><span><kbd>Enter</kbd> next field</span><span><kbd>Alt+A</kbd> add line</span><span><kbd>Alt+C</kbd> new ledger</span><span><kbd>Ctrl+A</kbd> save</span><span><kbd>F4</kbd>–<kbd>F10</kbd> change type</span><span><kbd>Esc</kbd> day book</span></div>' +
    '</section>' + right + '</div>';
};
function help(t) {
  return {
    contra: 'Cash deposited, withdrawn, or moved between bank accounts. Only cash and bank ledgers.',
    payment: 'Money going out of cash or bank: suppliers, expenses, GST, loans.',
    receipt: 'Money coming into cash or bank from customers or other income.',
    journal: 'Adjustments with no cash or bank: depreciation, provisions, transfers, set-offs.',
    sales: 'Sales as an accounting invoice: party debit, sales and GST credit. For item invoices use Sales.',
    purchase: 'Supplier bill as an accounting invoice: purchase and input GST debit, party credit.',
    creditnote: 'Goods returned by a customer or a price reduced after the sale.',
    debitnote: 'Goods returned to a supplier or a price change on a purchase bill.',
    revjournal: 'An adjustment that counts in reports only up to a date, then reverses itself.',
    memo: 'A note of an entry that is not posted yet.'
  }[t];
}
function sidePanel(d, bal) {
  const b = S.book, x = d.entries[d.act];
  const l = x && b.lById[x.ledger_id];
  let h = '<aside class="acc-side" style="display:flex;flex-direction:column;gap:16px">';
  if (!l) {
    h += '<section class="acc-card"><h2>Line details</h2><p class="mu">Pick a ledger on a line to see its balance, bill-wise details, cost centres or bank details here.</p></section>';
  } else {
    const amt = lineAmt(x);
    h += '<section class="acc-card"><h2>' + E(l.name) + '</h2><p class="mu sm" style="margin:4px 0 0">' + E(b.groupPath(l.group)) + (l.gstin ? ' · GSTIN ' + E(l.gstin) : '') + '</p><p style="margin:8px 0 0">Current balance <b class="num">' + A.drcr(bal[l.id] ? bal[l.id].cl : 0) + '</b>' + (l.creditLimit ? '<br><span class="mu sm">Credit limit ₹' + A.inr(l.creditLimit) + (bal[l.id] && bal[l.id].cl + (x.side === 'dr' ? amt : 0) > l.creditLimit ? ' <span class="acc-pill r">over limit</span>' : '') + '</span>' : '') + '</p></section>';
    if (l.billwise) h += billPanel(d, x, l, amt);
    if (l.cc) h += ccPanel(d, x, amt);
    if (b.ledgerUnder(l.id, 'bank') || b.ledgerUnder(l.id, 'bod')) h += bankPanel(d, x);
  }
  return h + '</aside>';
}
function billPanel(d, x, l, amt) {
  const b = S.book; x.bills = x.bills || [];
  const pend = A.pendingBills(b, l.id, '9999-12-31', d.orig);
  const sum = A.r2(x.bills.reduce((s, y) => s + num(y.amt), 0));
  const rows = x.bills.map((y, j) => '<tr><td><select data-ch="bType" data-j="' + j + '" aria-label="Type of reference">' + [['new', 'New ref'], ['agst', 'Agst ref'], ['adv', 'Advance'], ['onacc', 'On account']].map(([v, t]) => '<option value="' + v + '"' + (y.t === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></td><td><input value="' + E(y.ref || '') + '" data-ch="bRef" data-j="' + j + '" list="acc-reflist" aria-label="Reference"' + (y.t === 'onacc' ? ' disabled' : '') + '></td><td>' + (y.t === 'new' || y.t === 'adv' ? '<input type="date" value="' + E(y.due || '') + '" data-ch="bDue" data-j="' + j + '" aria-label="Due date">' : '') + '</td><td><input class="amt" style="text-align:right" value="' + E(y.amt ? A.inr(y.amt) : '') + '" data-ch="bAmt" data-j="' + j + '" inputmode="decimal" aria-label="Amount"></td><td><button type="button" class="acc-btn sm ghost" data-act="bRm" data-j="' + j + '" aria-label="Remove">✕</button></td></tr>').join('');
  return '<section class="acc-card"><div class="acc-head"><h2>Bill-wise details</h2><span class="sm ' + (Math.abs(sum - amt) > 0.004 ? 'bad' : 'ok') + '">₹' + A.inr(sum) + ' of ₹' + A.inr(amt) + '</span></div>' +
    '<table class="acc-alloc" style="margin-top:8px"><tbody>' + (rows || '<tr><td class="mu sm" colspan="5">No allocation yet.</td></tr>') + '</tbody></table><datalist id="acc-reflist">' + pend.map((p) => '<option value="' + E(p.ref) + '">').join('') + '</datalist>' +
    '<div class="acc-tools" style="margin-top:8px"><button type="button" class="acc-btn sm" data-act="bAuto">Auto-allocate</button><button type="button" class="acc-btn sm" data-act="bAdd">+ Reference</button></div>' +
    (pend.length ? '<h3 style="margin-top:14px">Pending bills</h3><table style="margin-top:4px"><tbody>' + pend.slice(0, 8).map((p) => { const od = p.due && p.due < d.date ? A.daysBetween(p.due, d.date) : 0; return '<tr class="click" data-act="bPick" data-ref="' + E(p.ref) + '" data-amt="' + Math.abs(p.amt) + '"><td>' + E(p.ref) + '<div class="mu sm">' + (p.due ? 'Due ' + A.fdate(p.due) : '') + (od ? ' · <span class="bad">' + od + ' days overdue</span>' : '') + '</div></td><td class="n">' + A.drcr(p.amt) + '</td></tr>'; }).join('') + '</tbody></table><p class="mu sm" style="margin:6px 0 0">Click a bill to settle it against this line.</p>' : '<p class="mu sm" style="margin:10px 0 0">No pending bills for this party.</p>') + '</section>';
}
function ccPanel(d, x, amt) {
  const b = S.book; x.cc = x.cc || [];
  const sum = A.r2(x.cc.reduce((s, y) => s + num(y.amt), 0));
  return '<section class="acc-card"><div class="acc-head"><h2>Cost centres</h2><span class="sm ' + (Math.abs(sum - amt) > 0.004 && x.cc.length ? 'bad' : 'ok') + '">₹' + A.inr(sum) + ' of ₹' + A.inr(amt) + '</span></div><table class="acc-alloc" style="margin-top:8px"><tbody>' +
    x.cc.map((y, j) => '<tr><td><select data-ch="cCen" data-j="' + j + '" aria-label="Cost centre">' + b.centres.map((c) => '<option value="' + E(c.id) + '"' + (c.id === y.c ? ' selected' : '') + '>' + E(c.name) + '</option>').join('') + '</select></td><td style="width:120px"><input style="text-align:right" value="' + E(y.amt ? A.inr(y.amt) : '') + '" data-ch="cAmt" data-j="' + j + '" inputmode="decimal" aria-label="Amount"></td><td><button type="button" class="acc-btn sm ghost" data-act="cRm" data-j="' + j + '" aria-label="Remove">✕</button></td></tr>').join('') +
    '</tbody></table><div class="acc-tools" style="margin-top:8px"><button type="button" class="acc-btn sm" data-act="cAdd"' + (b.centres.length ? '' : ' disabled') + '>+ Cost centre</button>' + (b.centres.length ? '' : '<span class="mu sm">Add cost centres in Chart of accounts.</span>') + '</div></section>';
}
function bankPanel(d, x) {
  x.bank = x.bank || { mode: 'NEFT', instr: '', bankDate: '' };
  return '<section class="acc-card"><h2>Bank details</h2><div class="acc-fgrid" style="margin-top:8px;grid-template-columns:repeat(auto-fill,minmax(130px,1fr))"><label class="f">Mode<select data-ch="kMode">' + ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash deposit', 'Transfer', 'ECS'].map((m) => '<option' + (x.bank.mode === m ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></label><label class="f">' + (x.bank.mode === 'Cheque' ? 'Cheque no.' : 'UTR or ref') + '<input value="' + E(x.bank.instr || '') + '" data-ch="kInstr"></label><label class="f">Bank date<input type="date" value="' + E(x.bank.bankDate || '') + '" data-ch="kDate"></label></div><p class="mu sm" style="margin:6px 0 0">A bank date marks this entry as reconciled.</p></section>';
}

/* ---------- Draft editing ---------- */
const D = () => S.draft;
const touch = () => { D().dirty = true; S.vErrs = null; };
function syncLine(i) { // auto-fill bills and cost centres when untouched
  const d = D(), x = d.entries[i], b = S.book, l = b.lById[x.ledger_id]; if (!l) return;
  const amt = lineAmt(x);
  if (l.billwise && (!x.bills || x.billsAuto || !x.bills.length)) {
    const newRef = (d.vtype === 'sales' && x.side === 'dr') || (d.vtype === 'purchase' && x.side === 'cr');
    if (newRef) x.bills = [{ t: 'new', ref: d.vtype === 'sales' ? A.vtype('sales').pre + String(d.no).padStart(4, '0') : '', amt, due: A.addDays(d.date, l.creditDays || 0) }];
    else x.bills = autoAlloc(l.id, amt, x.side);
    x.billsAuto = true;
  }
  if (l.cc && (!x.cc || x.ccAuto || !x.cc.length) && b.centres.length) { x.cc = [{ c: b.centres[0].id, amt }]; x.ccAuto = true; }
}
function autoAlloc(lid, amt, side) {
  const b = S.book; const pend = A.pendingBills(b, lid, '9999-12-31', D().orig);
  const want = side === 'cr' ? 1 : -1; // credit to a debtor settles Dr bills
  const out = []; let left = A.r2(amt);
  for (const p of pend) { if (left <= 0) break; if (Math.sign(p.amt) !== want) continue; const a = A.r2(Math.min(Math.abs(p.amt), left)); out.push({ t: 'agst', ref: p.ref, amt: a }); left = A.r2(left - a); }
  if (left > 0) out.push({ t: b.ledgerUnder(lid, 'sd') && side === 'cr' || b.ledgerUnder(lid, 'sc') && side === 'dr' ? 'adv' : 'new', ref: out.length ? '' : 'On account', amt: left, due: D().date });
  if (left > 0 && out[out.length - 1].ref === 'On account') out[out.length - 1] = { t: 'onacc', ref: '', amt: left };
  return out;
}
A.acts.vType = (el) => { if (D() && D().dirty && !confirmLose()) return; A.newDraft(el.dataset.t, D() && D().date); A.render(); };
function confirmLose() { return true; }
A.acts.vNew = () => { A.newDraft(D().vtype, D().date); A.render(); };
A.acts.vClear = () => { A.newDraft(D().vtype, D().date); A.render(); };
A.acts.actLine = (el, e) => { const i = +el.dataset.i; if (D().act !== i) { D().act = i; if (!e.target.closest('input,button')) A.render(); else renderKeep(); } };
function renderKeep() { const ae = document.activeElement && document.activeElement.id; A.render(); if (ae) { const el = document.getElementById(ae); if (el) el.focus(); } }
A.acts.flip = (el) => { const x = D().entries[+el.dataset.i]; const a = lineAmt(x); x.side = x.side === 'dr' ? 'cr' : 'dr'; x.dr = x.side === 'dr' ? (a ? A.inr(a) : '') : ''; x.cr = x.side === 'cr' ? (a ? A.inr(a) : '') : ''; if (x.billsAuto) x.bills = null; syncLine(+el.dataset.i); touch(); A.render(); };
A.acts.rmLine = (el) => { const d = D(); d.entries.splice(+el.dataset.i, 1); d.act = Math.min(d.act, d.entries.length - 1); touch(); A.render(); };
A.acts.addLine = () => addLine(true);
function addLine(focus) {
  const d = D(), t = totals(d);
  const side = t.diff > 0 ? 'cr' : t.diff < 0 ? 'dr' : (d.entries.length ? (d.entries[d.entries.length - 1].side === 'dr' ? 'cr' : 'dr') : 'dr');
  const ln = emptyLine(side); if (t.diff) ln[side] = A.inr(Math.abs(t.diff));
  d.entries.push(ln); d.act = d.entries.length - 1; touch();
  if (focus) S.focus = 'acc-e' + d.act + '-name';
  A.render();
}
A.ins.eName = (el) => { const x = D().entries[+el.dataset.i]; x.name = el.value; touch(); };
A.ins.eNameC = (el) => {
  const i = +el.dataset.i, d = D(), x = d.entries[i], b = S.book;
  const l = b.lByName[el.value.trim().toLowerCase()] || b.ledgers.find((y) => y.name.toLowerCase().startsWith(el.value.trim().toLowerCase()) && el.value.trim().length > 2);
  x.ledger_id = l ? l.id : ''; x.name = l ? l.name : el.value; x.bills = null; x.cc = null; x.bank = null;
  if (l && !lineAmt(x)) { const t = totals(d); const need = x.side === 'dr' ? -t.diff : t.diff; if (need > 0) x[x.side] = A.inr(need); }
  if (l && (b.ledgerUnder(l.id, 'bank') || b.ledgerUnder(l.id, 'bod'))) x.bank = { mode: 'NEFT', instr: '', bankDate: '' };
  d.act = i; syncLine(i); touch(); S.focus = l ? 'acc-e' + i + '-' + x.side : el.id; A.render();
};
A.ins.eAmt = (el) => { const x = D().entries[+el.dataset.i]; x[el.dataset.k] = el.value; touch(); liveTotals(); };
A.ins.eAmtC = (el) => {
  const i = +el.dataset.i, d = D(), x = d.entries[i]; const v = num(el.value); x[el.dataset.k] = v ? A.inr(v) : ''; syncLine(i);
  // one other line has a ledger but no amount: fill it so the voucher balances
  const blanks = d.entries.filter((y, j) => j !== i && y.ledger_id && !lineAmt(y));
  if (v && blanks.length === 1) { const t = totals(d); const y = blanks[0]; const need = y.side === 'dr' ? -t.diff : t.diff; if (need > 0) { y[y.side] = A.inr(need); syncLine(d.entries.indexOf(y)); } }
  touch(); A.render();
};
function liveTotals() { const t = totals(D()); const el = S.root.querySelector('.acc-diff'); if (el) el.innerHTML = '<span>Total Dr ₹' + A.inr(t.dr) + '</span><span>Total Cr ₹' + A.inr(t.cr) + '</span>' + (Math.abs(t.diff) > 0.004 ? '<span class="acc-pill r">Difference ₹' + A.inr(Math.abs(t.diff)) + ' ' + (t.diff > 0 ? 'Dr' : 'Cr') + '</span>' : (t.dr ? '<span class="acc-pill g">Balanced</span>' : '')); }
A.ins.vDate = (el) => { D().date = el.value; D().postdated = el.value > A.today(); touch(); A.render(); };
A.ins.vRev = (el) => { D().revUntil = el.value; touch(); };
A.ins.vOpt = (el) => { D().optional = el.checked; touch(); A.render(); };
A.ins.vPdc = (el) => { D().postdated = el.checked; touch(); };
A.ins.vNarr = (el) => { D().narration = el.value; touch(); };
A.acts.addGst = (el) => {
  const d = D(), b = S.book, rate = +el.dataset.r;
  const out = d.vtype === 'sales' || d.vtype === 'creditnote';
  const baseGroups = out ? ['sales'] : ['pur', 'fa', 'de', 'ie'];
  const base = d.entries.filter((x) => x.ledger_id && baseGroups.some((g) => b.ledgerUnder(x.ledger_id, g))).reduce((s, x) => s + lineAmt(x), 0);
  if (!base) return A.toast('Enter the taxable amount on a ' + (out ? 'sales' : 'purchase or expense') + ' ledger first.');
  const party = d.entries.find((x) => b.isParty(x.ledger_id));
  const pl = party && b.lById[party.ledger_id];
  const myState = b.profile.state || (b.settings.gstin || '').slice(0, 2) || '27';
  const inter = pl && pl.gstin ? pl.gstin.slice(0, 2) !== myState : pl && pl.state ? pl.state !== myState && pl.state !== A.STATES[myState] : false;
  const side = (d.vtype === 'sales' || d.vtype === 'debitnote') ? 'cr' : 'dr';
  const tax = A.r2(base * rate / 100);
  const pre = out ? 'o' : 'i';
  d.entries = d.entries.filter((x) => !['x_cg' + pre, 'x_sg' + pre, 'x_ig' + pre].includes(x.ledger_id) || lineAmt(x));
  const push = (id, a) => d.entries.push(Object.assign(emptyLine(side), { ledger_id: id, name: b.lById[id].name, [side]: A.inr(a) }));
  if (inter) push('x_ig' + pre, tax); else { const h = A.r2(tax / 2); push('x_cg' + pre, h); push('x_sg' + pre, A.r2(tax - h)); }
  if (party) { const t = totals(d); const pa = A.r2(lineAmt(party) + Math.abs(t.diff)); party[party.side] = A.inr(pa); if (party.billsAuto) party.bills = null; syncLine(d.entries.indexOf(party)); }
  touch(); A.render(); A.toast((inter ? 'IGST' : 'CGST and SGST') + ' at ' + rate + '% added on ₹' + A.inr(base) + (inter ? ' (other state)' : ' (same state)') + '.');
};
// bill-wise
const AX = () => D().entries[D().act];
A.ins.bType = (el) => { const y = AX().bills[+el.dataset.j]; y.t = el.value; if (y.t === 'onacc') y.ref = ''; AX().billsAuto = false; touch(); A.render(); };
A.ins.bRef = (el) => { AX().bills[+el.dataset.j].ref = el.value; AX().billsAuto = false; touch(); };
A.ins.bDue = (el) => { AX().bills[+el.dataset.j].due = el.value; AX().billsAuto = false; touch(); };
A.ins.bAmt = (el) => { AX().bills[+el.dataset.j].amt = num(el.value); AX().billsAuto = false; touch(); A.render(); };
A.acts.bRm = (el) => { AX().bills.splice(+el.dataset.j, 1); AX().billsAuto = false; touch(); A.render(); };
A.acts.bAdd = () => { const x = AX(); const left = A.r2(lineAmt(x) - (x.bills || []).reduce((s, y) => s + num(y.amt), 0)); (x.bills = x.bills || []).push({ t: 'agst', ref: '', amt: Math.max(left, 0) }); x.billsAuto = false; touch(); A.render(); };
A.acts.bAuto = () => { const x = AX(); x.bills = null; x.billsAuto = true; syncLine(D().act); touch(); A.render(); };
A.acts.bPick = (el) => { const x = AX(); x.billsAuto = false; x.bills = (x.bills || []).filter((y) => y.ref !== el.dataset.ref && num(y.amt)); const left = A.r2(lineAmt(x) - x.bills.reduce((s, y) => s + num(y.amt), 0)); const a = left > 0 ? Math.min(left, +el.dataset.amt) : +el.dataset.amt; x.bills.push({ t: 'agst', ref: el.dataset.ref, amt: A.r2(a) }); if (!lineAmt(x)) { x[x.side] = A.inr(a); } touch(); A.render(); };
// cost centres
A.ins.cCen = (el) => { AX().cc[+el.dataset.j].c = el.value; AX().ccAuto = false; touch(); };
A.ins.cAmt = (el) => { AX().cc[+el.dataset.j].amt = num(el.value); AX().ccAuto = false; touch(); A.render(); };
A.acts.cRm = (el) => { AX().cc.splice(+el.dataset.j, 1); AX().ccAuto = false; touch(); A.render(); };
A.acts.cAdd = () => { const x = AX(); const left = A.r2(lineAmt(x) - (x.cc || []).reduce((s, y) => s + num(y.amt), 0)); (x.cc = x.cc || []).push({ c: S.book.centres[0].id, amt: Math.max(left, 0) }); x.ccAuto = false; touch(); A.render(); };
// bank
A.ins.kMode = (el) => { AX().bank.mode = el.value; touch(); A.render(); };
A.ins.kInstr = (el) => { AX().bank.instr = el.value; touch(); };
A.ins.kDate = (el) => { AX().bank.bankDate = el.value; touch(); };
// create ledger while entering
A.acts.newLedgerV = () => openLedgerFor(D().act, '');
A.acts.createFromLine = (el) => openLedgerFor(+el.dataset.i, D().entries[+el.dataset.i].name);
function openLedgerFor(i, name) {
  const d = D(), t = d.vtype;
  const guess = t === 'sales' && i === 0 ? 'sd' : t === 'purchase' && d.entries[i] && d.entries[i].side === 'cr' ? 'sc' : t === 'payment' ? 'ie' : t === 'receipt' ? 'sd' : 'ie';
  S.modal = { type: 'ledger', l: { name: name || '', group: guess, ob: 0 }, onSaved: (doc) => { const x = d.entries[i]; if (x) { x.ledger_id = doc.id; x.name = doc.name; d.act = i; syncLine(i); S.focus = 'acc-e' + i + '-' + x.side; } A.render(); } };
  S.focus = 'acc-l-name'; A.render();
}

/* ---------- Save, delete ---------- */
function toDoc(d) {
  const b = S.book;
  const entries = d.entries.filter((x) => x.ledger_id && lineAmt(x)).map((x) => {
    const e = { ledger_id: x.ledger_id, dr: x.side === 'dr' ? num(x.dr) : 0, cr: x.side === 'cr' ? num(x.cr) : 0 };
    const l = b.lById[x.ledger_id];
    if (l && l.billwise && x.bills && x.bills.length) e.bills = x.bills.filter((y) => num(y.amt)).map((y) => ({ t: y.t, ref: y.t === 'onacc' ? '' : (y.ref || ''), amt: num(y.amt), due: y.due || undefined }));
    if (l && l.cc && x.cc && x.cc.length) e.cc = x.cc.filter((y) => num(y.amt)).map((y) => ({ c: y.c, amt: num(y.amt) }));
    if (x.bank && (b.ledgerUnder(x.ledger_id, 'bank') || b.ledgerUnder(x.ledger_id, 'bod'))) e.bank = { mode: x.bank.mode || '', instr: x.bank.instr || '', bankDate: x.bank.bankDate || '' };
    return JSON.parse(JSON.stringify(e));
  });
  const doc = { id: d.orig || 'voucher_' + A.uid(), kind: 'voucher', vtype: d.vtype, no: d.no, date: d.date, entries, narration: d.narration || '', by: d.by || S.user };
  if (d.optional) doc.optional = true;
  if (d.postdated || d.date > A.today()) doc.postdated = true;
  if (d.vtype === 'revjournal') doc.revUntil = d.revUntil;
  if (d.seq) doc.seq = d.seq;
  if (d.sample) doc.sample = true;
  return doc;
}
A.acts.vSave = async () => {
  const d = D(), b = S.book; if (d.ext) return;
  const sales = d.vtype === 'sales';
  d.entries.forEach((x, i) => { if (x.billsAuto) { x.bills = null; syncLine(i); } });
  const doc = toDoc(d);
  if (!d.orig) { doc.no = b.nextNo(d.vtype); if (sales) doc.entries.forEach((e) => (e.bills || []).forEach((y) => { if (y.t === 'new' && /^SGT\//.test(y.ref)) y.ref = A.vtype('sales').pre + String(doc.no).padStart(4, '0'); })); }
  const errs = A.validate(b, doc);
  if (d.orig && b.locked(b.vById[d.orig] ? b.vById[d.orig].date : d.date) && !errs.length) errs.push('The original date is in a locked period.');
  if (errs.length) { S.vErrs = errs; A.render(); return; }
  const before = d.orig ? A.summary(b, b.vById[d.orig]) : null;
  try {
    await A.save(doc, { action: d.orig ? 'alter' : 'create', vid: doc.id, no: b.vno(doc), vtype: doc.vtype, vdate: doc.date, before, after: A.summary(b, doc) });
  } catch (e) { S.vErrs = ['Could not save: ' + (e && e.message ? e.message : 'please try again') + '.']; A.render(); return; }
  const label = A.vtype(doc.vtype).name + ' ' + b.vno(doc);
  const was = d.orig;
  S.book = A.Book(S.store.docs());
  A.newDraft(doc.vtype, doc.date);
  A.toast((was ? 'Saved changes to ' : 'Saved ') + E(label) + '. <a href="#acc-daybook" data-act="go" data-r="acc-daybook">Day book</a>', 4000);
};
A.acts.vDup = () => { const d = D(); const c = JSON.parse(JSON.stringify(d)); delete c.orig; delete c.id; delete c.seq; delete c.sample; c.no = S.book.nextNo(c.vtype); c.dirty = true; c.entries.forEach((x) => { x.bills = null; x.billsAuto = true; if (x.bank) x.bank.bankDate = ''; }); S.draft = c; c.entries.forEach((x, i) => syncLine(i)); A.render(); A.toast('Copy ready. Change what you need and save.'); };
A.acts.vRegular = () => { D().optional = false; touch(); A.acts.vSave(); };
A.acts.vConvert = () => { const d = D(); d.vtype = 'journal'; touch(); A.acts.vSave(); };
A.acts.vDel = () => { S.modal = { type: 'confirmDel' }; A.render(); };
A.modals.confirmDel = () => { const d = D(); return '<div class="acc-modal"><div role="dialog" aria-label="Delete voucher"><h2>Delete ' + E(A.vtype(d.vtype).name + ' ' + S.book.vno(d)) + '?</h2><p class="mu" style="margin:0">It is removed from the books. The audit trail keeps a copy of what it contained, and its number is not reused.</p><div class="acc-tools"><button type="button" class="acc-btn pri" data-act="vDelYes" style="background:var(--bad);border-color:var(--bad)">Delete voucher</button><button type="button" class="acc-btn" data-act="closeModal">Keep it</button></div></div></div>'; };
A.acts.vDelYes = async () => {
  const d = D(), b = S.book, v = b.vById[d.orig];
  S.modal = null;
  if (!v) return A.render();
  if (b.locked(v.date)) { S.vErrs = ['Books are locked for this date.']; return A.render(); }
  await A.remove(v.id, { action: 'delete', vid: v.id, no: b.vno(v), vtype: v.vtype, vdate: v.date, before: A.summary(b, v), after: null });
  A.newDraft(v.vtype, v.date); A.toast('Voucher deleted. A copy is in the audit trail.');
};

/* ---------- Keyboard ---------- */
const FKEYS = { F4: 'contra', F5: 'payment', F6: 'receipt', F7: 'journal', F8: 'sales', F9: 'purchase', F10: 'revjournal' };
A.keyVoucher = function (e) {
  const k = e.key;
  const onAcc = S.route && S.route.startsWith('acc-');
  if (!onAcc) return false;
  let type = null;
  if (!e.ctrlKey && !e.altKey && FKEYS[k]) type = FKEYS[k];
  if ((e.ctrlKey || e.altKey) && k === 'F8') type = 'creditnote';
  if ((e.ctrlKey || e.altKey) && k === 'F9') type = 'debitnote';
  if ((e.ctrlKey || e.altKey) && k === 'F10') type = 'memo';
  if (type) { e.preventDefault(); if (S.route === 'acc-voucher' && S.draft && S.draft.orig) { A.newDraft(type); } else A.newDraft(type, S.draft && S.draft.date); A.go('acc-voucher'); return true; }
  if (S.route !== 'acc-voucher') return false;
  if ((e.ctrlKey || e.metaKey) && (k === 'a' || k === 'A' || k === 'Enter')) { if (e.target && e.target.tagName === 'TEXTAREA' && k === 'a') { /* let select-all work in narration */ } e.preventDefault(); A.acts.vSave(); return true; }
  if (e.altKey && (k === 'c' || k === 'C')) { e.preventDefault(); A.acts.newLedgerV(); return true; }
  if (e.altKey && (k === 'a' || k === 'A')) { e.preventDefault(); addLine(true); return true; }
  if (e.altKey && (k === 'd' || k === 'D') && S.draft.orig) { e.preventDefault(); A.acts.vDel(); return true; }
  if ((e.ctrlKey || e.metaKey) && (k === 'l' || k === 'L')) { e.preventDefault(); S.draft.optional = !S.draft.optional; touch(); A.render(); return true; }
  if (k === 'Escape' && !S.modal) { e.preventDefault(); A.go('acc-daybook'); return true; }
  return false;
};
A.keyLocal = function (e) {
  if (S.route !== 'acc-voucher' || e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target; if (!el || el.tagName !== 'INPUT' || !el.id || !/^acc-e\d+-(name|dr|cr)$/.test(el.id)) return;
  e.preventDefault();
  const m = el.id.match(/^acc-e(\d+)-(name|dr|cr)$/); const i = +m[1], f = m[2], d = D();
  if (f === 'name') { el.blur(); A.ins.eNameC(el); const x = d.entries[i]; S.focus = x.ledger_id ? 'acc-e' + i + '-' + x.side : el.id; A.render(); return; }
  A.ins.eAmtC(el);
  const t = totals(d);
  if (i < d.entries.length - 1) { S.focus = 'acc-e' + (i + 1) + '-name'; A.render(); }
  else if (Math.abs(t.diff) > 0.004) addLine(true);
  else { S.focus = 'acc-v-narr'; A.render(); }
};
})();
/* Numera accounting: books (day book, ledger, cash and bank, registers, outstandings) and statements (TB, P&L, BS). */
(function () {
'use strict';
const A = window.NumeraAcc, S = A.S, E = A.esc;
const inP = (v) => v.date >= S.from && v.date <= S.to;

/* ---------- Day book ---------- */
A.views['acc-daybook'] = function () {
  const b = S.book, q = (S.dbQ || '').toLowerCase();
  let vs = b.vouchers.filter(inP).filter((v) => (!S.dbType || v.vtype === S.dbType) && (S.dbAll || b.counts(v, S.to)));
  if (q) vs = vs.filter((v) => (A.particulars(v) + ' ' + v.narration + ' ' + b.vno(v) + ' ' + v.entries.map((x) => A.ledName(x.ledger_id)).join(' ')).toLowerCase().includes(q) || String(A.vAmount(v)).includes(q.replace(/,/g, '')));
  vs = vs.slice().reverse();
  const extra = '<label class="f">Voucher type<select data-ch="dbType"><option value="">All</option>' + A.VTYPES.map((t) => '<option value="' + t.id + '"' + (S.dbType === t.id ? ' selected' : '') + '>' + t.name + '</option>').join('') + '</select></label><label class="c" style="align-self:center"><input type="checkbox" data-ch="dbAll"' + (S.dbAll ? ' checked' : '') + '> Show optional and memo</label>';
  return '<div class="acc-head"><div><h1>Day book</h1><p>' + vs.length + ' vouchers from ' + A.fdate(S.from) + ' to ' + A.fdate(S.to) + '. Click one to view or alter it.</p></div>' + A.periodTools({ extra, copy: 'acc-db' }) + '</div>' +
    '<div class="acc-tools"><input type="search" id="acc-db-q" placeholder="Search party, narration, number or amount" value="' + E(S.dbQ || '') + '" data-in="dbQ" style="min-width:320px"><button type="button" class="acc-btn sm" data-act="dbToday">Today</button><button type="button" class="acc-btn sm" data-act="dbMonth">This month</button><button type="button" class="acc-btn sm" data-act="dbFy">This year</button></div>' +
    '<section class="acc-card tight">' + (vs.length > 400 ? '<p class="mu sm" style="padding:10px 16px 0;margin:0">Showing the latest 400. Narrow the dates or search to see others.</p>' : '') + A.dayTable(vs.slice(0, 400), 'acc-db', { total: true, by: true }) + '</section>';
};
A.ins.dbType = (el) => { S.dbType = el.value; A.render(); };
A.ins.dbAll = (el) => { S.dbAll = el.checked; A.render(); };
A.ins.dbQ = (el) => { S.dbQ = el.value; clearTimeout(A._dbq); A._dbq = setTimeout(A.render, 180); };
A.acts.dbToday = () => { S.from = S.to = A.today(); A.render(); };
A.acts.dbMonth = () => { const t = S.to || A.today(); S.from = t.slice(0, 8) + '01'; A.render(); };
A.acts.dbFy = () => { S.from = A.fyOf(S.to || A.today()).from; A.render(); };

/* ---------- Ledger ---------- */
A.views['acc-ledger'] = function () {
  const b = S.book;
  if (!S.ledgerId || !b.lById[S.ledgerId]) S.ledgerId = (b.ledgers.find((l) => b.isParty(l.id)) || b.ledgers[0] || {}).id;
  const l = b.lById[S.ledgerId];
  if (!l) return A.empty('No ledgers yet. Create one in Chart of accounts.');
  const extra = '<label class="f">Ledger<select data-ch="pickLed" id="acc-led-pick" style="max-width:280px">' + A.ledgerOptions(l.id) + '</select></label><label class="f">View<select data-ch="ledMode"><option value="txn"' + (S.ledMode === 'txn' ? ' selected' : '') + '>Transactions</option><option value="month"' + (S.ledMode === 'month' ? ' selected' : '') + '>Monthly summary</option>' + (l.billwise ? '<option value="bills"' + (S.ledMode === 'bills' ? ' selected' : '') + '>Pending bills</option>' : '') + '</select></label>';
  return '<div class="acc-head"><div><h1>' + E(l.name) + '</h1><p>' + E(b.groupPath(l.group)) + (l.gstin ? ' · GSTIN ' + E(l.gstin) : '') + (l.creditDays ? ' · ' + l.creditDays + ' days credit' : '') + ' · <button type="button" class="acc-btn sm ghost" data-act="editLedger" data-id="' + E(l.id) + '">Alter ledger</button></p></div>' + A.periodTools({ extra, copy: 'acc-led' }) + '</div>' + ledgerBody(l);
};
function ledgerBody(l) {
  const b = S.book;
  const bal = A.balances(b, S.from, S.to)[l.id];
  if (S.ledMode === 'bills' && l.billwise) return billsTable(l);
  if (S.ledMode === 'month') {
    const rows = []; let run = bal.op;
    const ms = []; let d = S.from.slice(0, 7);
    while (d <= S.to.slice(0, 7)) { ms.push(d); const [y, m] = d.split('-').map(Number); d = m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); }
    ms.forEach((m) => {
      let dr = 0, cr = 0;
      b.vouchers.forEach((v) => { if (v.date.slice(0, 7) !== m || v.date < S.from || v.date > S.to || !b.counts(v, S.to)) return; v.entries.forEach((x) => { if (x.ledger_id === l.id) { dr += +x.dr || 0; cr += +x.cr || 0; } }); });
      run = A.r2(run + dr - cr);
      rows.push('<tr class="click" data-act="ledMonth" data-m="' + m + '"><td>' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m.slice(5) - 1] + ' ' + m.slice(0, 4) + '</td><td class="n">' + A.amt(dr) + '</td><td class="n">' + A.amt(cr) + '</td><td class="n">' + A.drcr(run) + '</td></tr>');
    });
    return '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-led"><thead><tr><th>Month</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Closing balance</th></tr></thead><tbody><tr class="sub"><td>Opening balance</td><td></td><td></td><td class="n">' + A.drcr(bal.op) + '</td></tr>' + rows.join('') + '</tbody><tfoot><tr class="acc-tot"><td>Total</td><td class="n">' + A.inr(bal.dr) + '</td><td class="n">' + A.inr(bal.cr) + '</td><td class="n">' + A.drcr(bal.cl) + '</td></tr></tfoot></table></div></section>';
  }
  let run = bal.op;
  const rows = [];
  b.vouchers.forEach((v) => {
    if (!inP(v) || !b.counts(v, S.to)) return;
    const mine = v.entries.filter((x) => x.ledger_id === l.id); if (!mine.length) return;
    const dr = mine.reduce((s, x) => s + (+x.dr || 0), 0), cr = mine.reduce((s, x) => s + (+x.cr || 0), 0);
    run = A.r2(run + dr - cr);
    const others = v.entries.filter((x) => x.ledger_id !== l.id && (dr ? +x.cr : +x.dr)).map((x) => A.ledName(x.ledger_id));
    const bk = mine.find((x) => x.bank);
    rows.push('<tr class="click" data-act="openV" data-id="' + E(v.id) + '"><td class="num">' + A.fdate(v.date) + '</td><td>' + (dr ? 'To ' : 'By ') + E(others[0] || A.ledName(v.entries.find((x) => x.ledger_id !== l.id) ? v.entries.find((x) => x.ledger_id !== l.id).ledger_id : '')) + (others.length > 1 ? ' <span class="mu sm">+' + (others.length - 1) + ' more</span>' : '') + (v.narration ? '<div class="mu sm">' + E(v.narration.slice(0, 80)) + '</div>' : '') + (bk && bk.bank && bk.bank.instr ? '<div class="mu sm">' + E(bk.bank.mode + ' ' + bk.bank.instr) + (bk.bank.bankDate ? ' · cleared ' + A.fdate(bk.bank.bankDate) : ' · <span class="bad">not cleared</span>') + '</div>' : '') + '</td><td>' + A.vLabel(v) + '</td><td class="num">' + E(b.vno(v)) + '</td><td class="n">' + A.amt(dr) + '</td><td class="n">' + A.amt(cr) + '</td><td class="n">' + A.drcr(run) + '</td></tr>');
  });
  return '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-led"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>No.</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr></thead><tbody><tr class="sub"><td>' + A.fdate(S.from) + '</td><td>Opening balance</td><td></td><td></td><td class="n">' + (bal.op > 0 ? A.inr(bal.op) : '') + '</td><td class="n">' + (bal.op < 0 ? A.inr(-bal.op) : '') + '</td><td class="n">' + A.drcr(bal.op) + '</td></tr>' + rows.join('') + '</tbody><tfoot><tr class="acc-tot"><td colspan="4">Current total · ' + rows.length + ' entries</td><td class="n">' + A.inr(bal.dr) + '</td><td class="n">' + A.inr(bal.cr) + '</td><td class="n">' + A.drcr(bal.cl) + '</td></tr></tfoot></table></div></section>';
}
function billsTable(l) {
  const b = S.book; const pend = A.pendingBills(b, l.id, S.to);
  const rows = pend.map((p) => { const od = p.due && p.due < S.to ? A.daysBetween(p.due, S.to) : 0; return '<tr><td>' + E(p.ref) + (p.opening ? ' <span class="acc-pill">opening</span>' : '') + '</td><td class="num">' + A.fdate(p.date) + '</td><td class="num">' + A.fdate(p.due) + '</td><td class="n">' + (od > 0 ? '<span class="bad">' + od + '</span>' : '') + '</td><td class="n">' + A.drcr(p.amt) + '</td></tr>'; });
  const tot = pend.reduce((s, p) => s + p.amt, 0);
  return '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-led"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th class="n">Days overdue</th><th class="n">Pending</th></tr></thead><tbody>' + (rows.join('') || '<tr><td colspan="5" class="mu">Nothing pending.</td></tr>') + '</tbody><tfoot><tr class="acc-tot"><td colspan="4">Total pending</td><td class="n">' + A.drcr(tot) + '</td></tr></tfoot></table></div></section>';
}
A.ins.pickLed = (el) => { S.ledgerId = el.value; A.render(); };
A.ins.ledMode = (el) => { S.ledMode = el.value; A.render(); };
A.acts.ledMonth = (el) => { const m = el.dataset.m; const [y, mm] = m.split('-').map(Number); S.from = m + '-01'; const last = new Date(Date.UTC(y, mm, 0)).getUTCDate(); S.to = m + '-' + String(last).padStart(2, '0'); S.ledMode = 'txn'; A.render(); };

/* ---------- Cash and bank books ---------- */
A.views['acc-cashbank'] = function () {
  const b = S.book; const bal = A.balances(b, S.from, S.to);
  const acs = b.ledgers.filter((l) => b.isCashBank(l.id));
  const tot = acs.reduce((s, l) => s + bal[l.id].cl, 0);
  return '<div class="acc-head"><div><h1>Cash and bank books</h1><p>Every cash and bank account, with money in and out for the period. Open one for its full book.</p></div>' + A.periodTools({ copy: 'acc-cb' }) + '</div>' +
    '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-cb"><thead><tr><th>Account</th><th>Group</th><th class="n">Opening</th><th class="n">Money in</th><th class="n">Money out</th><th class="n">Closing</th><th></th></tr></thead><tbody>' +
    acs.map((l) => { const x = bal[l.id]; return '<tr class="click" data-act="go" data-r="acc-ledger" data-l="' + E(l.id) + '"><td><b>' + E(l.name) + '</b>' + (l.bank && l.bank.acno ? '<div class="mu sm">A/c ' + E(l.bank.acno) + ' · ' + E(l.bank.ifsc || '') + '</div>' : '') + '</td><td class="mu">' + E((b.gById[l.group] || {}).name) + '</td><td class="n">' + A.drcr(x.op) + '</td><td class="n">' + A.amt(x.dr) + '</td><td class="n">' + A.amt(x.cr) + '</td><td class="n"><b>' + A.drcr(x.cl) + '</b></td><td>' + (b.ledgerUnder(l.id, 'cash') ? '' : '<button type="button" class="acc-btn sm" data-act="brsFor" data-l="' + E(l.id) + '">Reconcile</button>') + '</td></tr>'; }).join('') +
    '</tbody><tfoot><tr class="acc-tot"><td colspan="5">Cash and bank, net</td><td class="n">' + A.drcr(tot) + '</td><td></td></tr></tfoot></table></div></section>' +
    '<p class="mu sm" style="margin:0">A bank account with a credit balance (cash credit or overdraft) is money you owe the bank.</p>';
};
A.acts.brsFor = (el, e) => { e.stopPropagation(); A.go('acc-brs', { brsBank: el.dataset.l }); };

/* ---------- Registers ---------- */
A.views['acc-registers'] = function () {
  const b = S.book, t = S.regType;
  const vs = b.vouchers.filter((v) => v.vtype === t && inP(v));
  const by = {};
  vs.forEach((v) => { const m = v.date.slice(0, 7); by[m] = by[m] || { n: 0, amt: 0, opt: 0 }; if (b.counts(v, S.to)) { by[m].n++; by[m].amt += A.vAmount(v); } else by[m].opt++; });
  const months = Object.keys(by).sort();
  const max = Math.max(1, ...months.map((m) => by[m].amt));
  const tot = months.reduce((s, m) => s + by[m].amt, 0), n = months.reduce((s, m) => s + by[m].n, 0);
  const extra = '<label class="f">Register<select data-ch="regType">' + A.VTYPES.map((x) => '<option value="' + x.id + '"' + (x.id === t ? ' selected' : '') + '>' + x.name + ' register</option>').join('') + '</select></label>';
  return '<div class="acc-head"><div><h1>' + A.vtype(t).name + ' register</h1><p>' + n + ' vouchers worth ₹' + A.inr(tot) + '. Click a month for its vouchers.</p></div>' + A.periodTools({ extra, copy: 'acc-reg' }) + '</div>' +
    '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-reg"><thead><tr><th>Month</th><th class="n">Vouchers</th><th style="width:40%"></th><th class="n">Amount</th></tr></thead><tbody>' +
    (months.map((m) => '<tr class="click" data-act="regMonth" data-m="' + m + '"><td>' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m.slice(5) - 1] + ' ' + m.slice(0, 4) + (by[m].opt ? ' <span class="acc-pill a">' + by[m].opt + ' not posted</span>' : '') + '</td><td class="n">' + by[m].n + '</td><td><div class="acc-bar"><i style="width:' + Math.round(by[m].amt / max * 100) + '%"></i></div></td><td class="n">' + A.inr(by[m].amt) + '</td></tr>').join('') || '<tr><td colspan="4" class="mu">No ' + A.vtype(t).name.toLowerCase() + ' vouchers in this period.</td></tr>') +
    '</tbody><tfoot><tr class="acc-tot"><td>Total</td><td class="n">' + n + '</td><td></td><td class="n">' + A.inr(tot) + '</td></tr></tfoot></table></div></section>';
};
A.ins.regType = (el) => { S.regType = el.value; A.render(); };
A.acts.regMonth = (el) => { const m = el.dataset.m; const [y, mm] = m.split('-').map(Number); S.from = m + '-01'; S.to = m + '-' + String(new Date(Date.UTC(y, mm, 0)).getUTCDate()).padStart(2, '0'); S.dbType = S.regType; A.go('acc-daybook'); };

/* ---------- Outstandings ---------- */
A.views['acc-outstanding'] = function () {
  const b = S.book; const rec = S.osTab === 'rec';
  const all = A.bills(b, S.to);
  const bal = A.balances(b, S.from, S.to);
  const parties = b.ledgers.filter((l) => b.ledgerUnder(l.id, rec ? 'sd' : 'sc'));
  const buckets = [[0, 30], [31, 60], [61, 90], [91, 1e9]];
  let T = [0, 0, 0, 0, 0, 0];
  const rows = parties.map((l) => {
    const bills = Object.values(all[l.id] || {}).filter((x) => Math.abs(x.amt) > 0.004);
    const sgn = rec ? 1 : -1;
    const bk = [0, 0, 0, 0]; let notDue = 0, onacc = 0;
    bills.forEach((x) => { const a = sgn * x.amt; if (x.t === 'onacc' || a < 0) { onacc += a; return; } const od = x.due ? A.daysBetween(x.due, S.to) : 0; if (od <= 0) notDue += a; else buckets.forEach(([lo, hi], i) => { if (od >= lo && od <= hi) bk[i] += a; }); });
    const total = A.r2(sgn * bal[l.id].cl);
    if (Math.abs(total) < 0.005 && !bills.length) return '';
    T = [T[0] + total, T[1] + notDue, T[2] + bk[0], T[3] + bk[1], T[4] + bk[2], T[5] + bk[3]];
    const open = S.osOpen[l.id];
    let h = '<tr class="click" data-act="osTog" data-l="' + E(l.id) + '"><td><b>' + E(l.name) + '</b><div class="mu sm">' + bills.length + ' bills' + (onacc ? ' · on account ₹' + A.inr(onacc) : '') + '</div></td><td class="n"><b>' + A.inr(total) + '</b></td><td class="n">' + A.amt(notDue) + '</td>' + bk.map((x, i) => '<td class="n' + (i >= 2 && x > 0 ? ' bad' : '') + '">' + A.amt(x) + '</td>').join('') + '</tr>';
    if (open) h += bills.sort((x, y) => ((x.due || '') < (y.due || '') ? -1 : 1)).map((x) => { const od = x.due ? A.daysBetween(x.due, S.to) : 0; return '<tr class="sub"><td class="ind1">' + E(x.ref) + ' · ' + A.fdate(x.date) + (x.due ? ' · due ' + A.fdate(x.due) : '') + '</td><td class="n">' + A.inr(sgn * x.amt) + '</td><td colspan="5" class="mu">' + (od > 0 ? od + ' days overdue' : 'not due') + '</td></tr>'; }).join('') + '<tr class="sub"><td class="ind1" colspan="7"><a href="#acc-ledger" data-act="go" data-r="acc-ledger" data-l="' + E(l.id) + '">Open ledger</a> · <button type="button" class="acc-btn sm ghost" data-act="osPay" data-l="' + E(l.id) + '">' + (rec ? 'Record receipt' : 'Record payment') + '</button></td></tr>';
    return h;
  }).join('');
  return '<div class="acc-head"><div><h1>' + (rec ? 'Bills receivable' : 'Bills payable') + '</h1><p>Bill-wise, by due date, as at ' + A.fdate(S.to) + '. Click a party for its bills.</p></div>' + A.periodTools({ asAt: true, copy: 'acc-os' }) + '</div>' +
    '<div class="acc-vtabs"><button type="button" aria-pressed="' + rec + '" data-act="osTab" data-t="rec">Receivables</button><button type="button" aria-pressed="' + !rec + '" data-act="osTab" data-t="pay">Payables</button></div>' +
    '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-os"><thead><tr><th>Party</th><th class="n">Balance</th><th class="n">Not yet due</th><th class="n">1–30 days</th><th class="n">31–60</th><th class="n">61–90</th><th class="n">Over 90</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="mu">Nothing outstanding.</td></tr>') + '</tbody><tfoot><tr class="acc-tot"><td>Total</td>' + T.map((x) => '<td class="n">' + A.inr(x) + '</td>').join('') + '</tr></tfoot></table></div></section>' +
    (rec ? '' : '<p class="mu sm" style="margin:0">Payments to MSME suppliers past 45 days are disallowed under section 43B(h) until paid. Mark suppliers as MSME in their ledger to track this.</p>');
};
A.acts.osTab = (el) => { S.osTab = el.dataset.t; A.render(); };
A.acts.osTog = (el) => { S.osOpen[el.dataset.l] = !S.osOpen[el.dataset.l]; A.render(); };
A.acts.osPay = (el) => { const rec = S.osTab === 'rec'; A.newDraft(rec ? 'receipt' : 'payment'); const d = S.draft, l = S.book.lById[el.dataset.l]; const x = rec ? d.entries[1] : d.entries[0]; x.ledger_id = l.id; x.name = l.name; d.act = rec ? 1 : 0; A.go('acc-voucher'); S.focus = 'acc-e' + d.act + '-' + x.side; A.render(); };

/* ---------- Trial balance ---------- */
A.views['acc-tb'] = function () {
  const b = S.book; const bal = A.balances(b, S.from, S.to);
  let dr = 0, cr = 0;
  const rows = [];
  const X = S.tbFull; const sumF = (gid, f) => b.ledgers.filter((l) => b.isUnder(l.group, gid)).reduce((s2, l) => s2 + bal[l.id][f], 0);
  const T = { op: 0, dr: 0, cr: 0 };
  const dc = (v) => '<td class="n">' + (v > 0.004 ? A.inr(v) : '') + '</td><td class="n">' + (v < -0.004 ? A.inr(-v) : '') + '</td>';
  const line = (name, v, cls, ind, act, ex) => { rows.push('<tr class="' + cls + '"' + (act || '') + '><td class="ind' + ind + '">' + name + '</td>' + (X && ex ? dc(ex.op) + '<td class="n">' + A.amt(ex.dr) + '</td><td class="n">' + A.amt(ex.cr) + '</td>' : '') + dc(v) + '</tr>'); };
  const walk = (pid, d) => b.groups.filter((g) => g.parent === pid).forEach((g) => {
    const v = A.groupTotal(b, bal, g.id);
    const any = b.ledgers.some((l) => b.isUnder(l.group, g.id) && (Math.abs(bal[l.id].cl) > 0.004));
    if (!any) return;
    if (d === 0) { if (v > 0) dr += v; else cr -= v; T.op += sumF(g.id, 'op'); T.dr += sumF(g.id, 'dr'); T.cr += sumF(g.id, 'cr'); }
    const k = 'tb' + g.id, open = S.tbDetail || S.open[k];
    line('<button type="button" class="tg" data-act="tog" data-k="' + k + '" aria-expanded="' + !!open + '"><span class="chev" aria-hidden="true">›</span>' + E(g.name) + '</button>', v, 'grp' + (open ? ' open' : ''), Math.min(d, 3), '', { op: sumF(g.id, 'op'), dr: sumF(g.id, 'dr'), cr: sumF(g.id, 'cr') });
    if (open) { walk(g.id, d + 1); b.ledgersIn(g.id).filter((l) => Math.abs(bal[l.id].cl) > 0.004).sort((x, y) => x.name.localeCompare(y.name)).forEach((l) => line(E(l.name) + (l.id === 'x_ostock' ? ' <span class="mu sm">(opening value)</span>' : ''), bal[l.id].cl, 'click', Math.min(d + 1, 3), ' data-act="go" data-r="acc-ledger" data-l="' + E(l.id) + '"', bal[l.id])); }
  });
  walk(null, 0);
  const diff = A.r2(dr - cr);
  return '<div class="acc-head"><div><h1>Trial balance</h1><p>Closing balances from ' + A.fdate(S.from) + ' to ' + A.fdate(S.to) + '. Optional and memo vouchers are left out.</p></div>' + A.periodTools({ copy: 'acc-tbt', extra: '<label class="c" style="align-self:center"><input type="checkbox" data-ch="tbDetail"' + (S.tbDetail ? ' checked' : '') + '> Show all ledgers</label><label class="c" style="align-self:center"><input type="checkbox" data-ch="tbFull"' + (S.tbFull ? ' checked' : '') + '> Opening and transactions</label>' }) + '</div>' +
    '<section class="acc-card tight acc-tree"><div class="acc-scroll"><table id="acc-tbt"><thead>' + (X ? '<tr><th></th><th class="n" colspan="2" style="text-align:center">Opening</th><th class="n" colspan="2" style="text-align:center">Transactions</th><th class="n" colspan="2" style="text-align:center">Closing</th></tr>' : '') + '<tr><th>Particulars</th>' + (X ? '<th class="n">Debit</th><th class="n">Credit</th><th class="n">Debit</th><th class="n">Credit</th>' : '') + '<th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>' + rows.join('') + '</tbody><tfoot><tr class="acc-tot"><td>Grand total</td>' + (X ? '<td class="n">' + A.inr(b.ledgers.reduce((s2, l) => s2 + Math.max(bal[l.id].op, 0), 0)) + '</td><td class="n">' + A.inr(-b.ledgers.reduce((s2, l) => s2 + Math.min(bal[l.id].op, 0), 0)) + '</td><td class="n">' + A.inr(T.dr) + '</td><td class="n">' + A.inr(T.cr) + '</td>' : '') + '<td class="n">' + A.inr(dr) + '</td><td class="n">' + A.inr(cr) + '</td></tr></tfoot></table></div></section>' +
    (Math.abs(diff) > 0.004 ? '<div class="acc-banner">The totals differ by ₹' + A.inr(Math.abs(diff)) + '. Check opening balances.</div>' : '<div class="acc-banner i">Debits equal credits. Closing stock of ₹' + A.inr(b.settings.closingStock || 0) + ' is shown in the balance sheet, not here.</div>');
};
A.ins.tbDetail = (el) => { S.tbDetail = el.checked; A.render(); };
A.ins.tbFull = (el) => { S.tbFull = el.checked; A.render(); };

/* ---------- Profit and loss ---------- */
function sch3Exp(b, pl) {
  const out = { emp: 0, fin: 0, dep: 0, oth: 0 };
  b.ledgers.forEach((l) => { if (!b.isUnder(l.group, 'ie') && !b.isUnder(l.group, 'de')) return; const x = pl.bal[l.id]; const v = A.r2(x.dr - x.cr); const k = l.sch3 && out[l.sch3] != null ? l.sch3 : /salar|wage|bonus|staff|pf |esi/i.test(l.name) ? 'emp' : /interest|bank charge/i.test(l.name) && !/receiv/i.test(l.name) ? 'fin' : /depreciat|amorti/i.test(l.name) ? 'dep' : 'oth'; out[k] += v; });
  return out;
}
const fmtFmt = (k) => '<label class="f">Format<select data-ch="' + k + '"><option value="sch3"' + (S[k] === 'sch3' ? ' selected' : '') + '>Schedule III (vertical)</option><option value="tally"' + (S[k] === 'tally' ? ' selected' : '') + '>Two sides (Tally style)</option></select></label>';
A.ins.plFmt = (el) => { S.plFmt = el.value; A.render(); };
A.ins.bsFmt = (el) => { S.bsFmt = el.value; A.render(); };
A.views['acc-pl'] = function () {
  const b = S.book; const pl = A.profitLoss(b, S.from, S.to);
  const head = '<div class="acc-head"><div><h1>Statement of profit and loss</h1><p>' + E(b.settings.company) + ' · ' + A.fdate(S.from) + ' to ' + A.fdate(S.to) + '</p></div>' + A.periodTools({ extra: fmtFmt('plFmt'), copy: 'acc-plt' }) + '</div>';
  if (S.plFmt === 'tally') return head + tallyPL(b, pl);
  const ex = sch3Exp(b, pl);
  const oi = A.r2(pl.dInc + pl.iInc);
  const totInc = A.r2(pl.sales + oi);
  const chg = A.r2(pl.openingStock - pl.closingStock);
  const totExp = A.r2(pl.pur + chg + ex.emp + ex.fin + ex.dep + ex.oth);
  const R = (no, t, v, cls) => '<tr class="' + (cls || '') + '"><td class="mu" style="width:46px">' + no + '</td><td>' + t + '</td><td class="n">' + (v == null ? '' : (v < 0 ? '(' + A.inr(-v) + ')' : A.inr(v))) + '</td></tr>';
  return head + '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-plt"><thead><tr><th></th><th>Particulars</th><th class="n">₹</th></tr></thead><tbody>' +
    R('I', 'Revenue from operations', pl.sales) + R('II', 'Other income', oi) + R('III', 'Total income (I + II)', totInc, 'grp') +
    R('IV', 'Expenses', null, 'grp') + R('', 'Purchases of stock-in-trade', pl.pur) + R('', 'Changes in inventories of stock-in-trade', chg) + R('', 'Employee benefits expense', ex.emp) + R('', 'Finance costs', ex.fin) + R('', 'Depreciation and amortisation expense', ex.dep) + R('', 'Other expenses', ex.oth) + R('', 'Total expenses (IV)', totExp, 'grp') +
    R('V', 'Profit before exceptional items and tax (III − IV)', A.r2(totInc - totExp), 'grp') + R('VI', 'Exceptional items', 0) + R('VII', 'Profit before tax', A.r2(totInc - totExp)) + R('VIII', 'Tax expense', 0, 'sub') +
    '</tbody><tfoot><tr class="acc-tot"><td>IX</td><td>' + (pl.net >= 0 ? 'Profit' : 'Loss') + ' for the period</td><td class="n">' + A.inr(Math.abs(A.r2(totInc - totExp))) + '</td></tr></tfoot></table></div></section>' +
    '<p class="mu sm" style="margin:0">Opening stock ₹' + A.inr(pl.openingStock) + ', closing stock ₹' + A.inr(pl.closingStock) + (b.closingStockAuto ? ' (from stock in Items)' : ' (entered in Chart of accounts › Company and stock)') + '. Tax expense is worked out at year end. Gross profit ₹' + A.inr(pl.gross) + ' (' + (pl.sales ? (pl.gross / pl.sales * 100).toFixed(1) : '0') + '% of sales).</p>';
};
function tallyPL(b, pl) {
  const grpLines = (gid, sign) => b.ledgers.filter((l) => b.isUnder(l.group, gid)).map((l) => ({ n: l.name, v: A.r2(sign * (pl.bal[l.id].dr - pl.bal[l.id].cr)), id: l.id })).filter((x) => Math.abs(x.v) > 0.004);
  const side = (items) => items.map(([t, v, sub]) => '<tr class="' + (sub ? 'sub' : 'grp') + '"><td' + (sub ? ' class="ind1"' : '') + '>' + E(t) + '</td><td class="n">' + A.amt(v) + '</td></tr>').join('');
  const blk = (name, gid, sign) => { const ls = grpLines(gid, sign); const t = ls.reduce((s, x) => s + x.v, 0); return t || ls.length ? [[name, t]].concat(ls.map((x) => [x.n, x.v, 1])) : []; };
  const L1 = [['Opening stock', pl.openingStock]].concat(blk('Purchase accounts', 'pur', 1), blk('Direct expenses', 'de', 1));
  const R1 = blk('Sales accounts', 'sales', -1).concat(blk('Direct incomes', 'di', -1), [['Closing stock', pl.closingStock]]);
  if (pl.gross >= 0) L1.push(['Gross profit c/o', pl.gross]); else R1.push(['Gross loss c/o', -pl.gross]);
  const t1 = Math.max(L1.filter((x) => !x[2]).reduce((s, x) => s + x[1], 0), R1.filter((x) => !x[2]).reduce((s, x) => s + x[1], 0));
  const L2 = (pl.gross < 0 ? [['Gross loss b/f', -pl.gross]] : []).concat(blk('Indirect expenses', 'ie', 1));
  const R2 = (pl.gross >= 0 ? [['Gross profit b/f', pl.gross]] : []).concat(blk('Indirect incomes', 'ii', -1));
  if (pl.net >= 0) L2.push(['Net profit', pl.net]); else R2.push(['Net loss', -pl.net]);
  const t2 = Math.max(L2.filter((x) => !x[2]).reduce((s, x) => s + x[1], 0), R2.filter((x) => !x[2]).reduce((s, x) => s + x[1], 0));
  const col = (h, a, c, t1v, t2v) => '<div><table><thead><tr><th>' + h + '</th><th class="n">₹</th></tr></thead><tbody>' + side(a) + '<tr class="acc-tot"><td>Total</td><td class="n">' + A.inr(t1v) + '</td></tr>' + side(c) + '</tbody><tfoot><tr class="acc-tot"><td>Total</td><td class="n">' + A.inr(t2v) + '</td></tr></tfoot></table></div>';
  return '<section class="acc-card tight"><div class="acc-two" id="acc-plt">' + col('Particulars (Dr)', L1, L2, t1, t2) + col('Particulars (Cr)', R1, R2, t1, t2) + '</div></section>';
}

/* ---------- Balance sheet ---------- */
A.bsLines = function (b, to) {
  const from = A.fyOf(to).from > b.settings.fyStart ? A.fyOf(to).from : b.settings.fyStart;
  const pl = A.profitLoss(b, from, to);
  const bal = pl.bal;
  const g = (id) => A.groupTotal(b, bal, id);
  const neg = (x) => A.r2(-x);
  const cash = A.r2(b.ledgers.filter((l) => b.ledgerUnder(l.id, 'cash') || b.ledgerUnder(l.id, 'bank')).reduce((s, l) => s + Math.max(bal[l.id].cl, 0), 0));
  const bankOD = A.r2(b.ledgers.filter((l) => b.ledgerUnder(l.id, 'bank')).reduce((s, l) => s + Math.min(bal[l.id].cl, 0), 0));
  const dt = g('dt');
  const L = [
    ['Owner’s funds', null],
    ['Capital', neg(g('cap') - g('res'))],
    ['Reserves and surplus (incl. profit for the period)', A.r2(neg(g('res')) + pl.net)],
    ['Non-current liabilities', null],
    ['Long-term borrowings', neg(g('sec') + g('uns'))],
    ['Current liabilities', null],
    ['Short-term borrowings', A.r2(neg(g('bod')) - bankOD)],
    ['Trade payables', neg(g('sc'))],
    ['Other current liabilities' + (dt > 0 ? '' : ' (incl. GST and TDS payable)'), A.r2(neg(g('cl') - g('sc') - g('prov') - (dt > 0 ? dt : 0)) + neg(g('br')) + neg(g('susp')))],
    ['Short-term provisions', neg(g('prov'))]
  ];
  const As = [
    ['Non-current assets', null],
    ['Property, plant and equipment', g('fa')],
    ['Non-current investments', g('inv')],
    ['Long-term loans and advances (security deposits)', g('dep')],
    ['Current assets', null],
    ['Inventories (closing stock)', pl.closingStock],
    ['Trade receivables', g('sd')],
    ['Cash and cash equivalents', cash],
    ['Short-term loans and advances', g('la')],
    ['Other current assets' + (dt > 0 ? ' (incl. GST input credit)' : ''), A.r2(g('misc') + (dt > 0 ? dt : 0))]
  ];
  const tL = A.r2(L.reduce((s, x) => s + (x[1] || 0), 0)), tA = A.r2(As.reduce((s, x) => s + (x[1] || 0), 0));
  return { L, As, tL, tA, pl, bal };
};
A.views['acc-bs'] = function () {
  const b = S.book; const x = A.bsLines(b, S.to);
  const head = '<div class="acc-head"><div><h1>Balance sheet</h1><p>' + E(b.settings.company) + ' · as at ' + A.fdate(S.to) + '</p></div>' + A.periodTools({ asAt: true, extra: fmtFmt('bsFmt'), copy: 'acc-bst' }) + '</div>';
  const ok = Math.abs(x.tL - x.tA) < 0.01;
  const foot = ok ? '<div class="acc-banner i">Balanced: equity and liabilities equal assets at ₹' + A.inr(x.tA) + '.</div>' : '<div class="acc-banner">Out by ₹' + A.inr(Math.abs(x.tL - x.tA)) + '. Look at Difference in opening balances in the trial balance.</div>';
  if (S.bsFmt === 'tally') {
    const pg = (ids, sign) => ids.map((id) => [b.gById[id].name, A.r2(sign * A.groupTotal(b, x.bal, id))]).filter((r) => Math.abs(r[1]) > 0.004);
    const Ls = pg(['cap', 'loan', 'cl', 'susp', 'br'], -1); Ls.push(['Profit & Loss A/c (current period)', x.pl.net]);
    const As = pg(['fa', 'inv'], 1); const ca = A.groupTotal(b, x.bal, 'ca') - A.groupTotal(b, x.bal, 'stock') + x.pl.closingStock; As.push(['Current Assets (with closing stock)', A.r2(ca)]); As.push(...pg(['misc'], 1));
    const col = (h, a) => '<div><table><thead><tr><th>' + h + '</th><th class="n">₹</th></tr></thead><tbody>' + a.map((r) => '<tr class="grp"><td>' + E(r[0]) + '</td><td class="n">' + A.inr(r[1]) + '</td></tr>').join('') + '</tbody><tfoot><tr class="acc-tot"><td>Total</td><td class="n">' + A.inr(a.reduce((s, r) => s + r[1], 0)) + '</td></tr></tfoot></table></div>';
    return head + '<section class="acc-card tight"><div class="acc-two" id="acc-bst">' + col('Liabilities', Ls) + col('Assets', As) + '</div></section>' + foot;
  }
  const R = (t, v) => v == null ? '<tr class="grp"><td>' + E(t) + '</td><td></td></tr>' : '<tr><td class="ind1">' + E(t) + '</td><td class="n">' + (v < 0 ? '(' + A.inr(-v) + ')' : A.inr(v)) + '</td></tr>';
  return head + '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-bst"><thead><tr><th>Particulars</th><th class="n">₹</th></tr></thead><tbody>' +
    '<tr class="grp"><td>I. EQUITY AND LIABILITIES</td><td></td></tr>' + x.L.map((r) => R(r[0], r[1])).join('') + '<tr class="acc-tot"><td>Total</td><td class="n">' + A.inr(x.tL) + '</td></tr>' +
    '<tr class="grp"><td style="padding-top:18px">II. ASSETS</td><td></td></tr>' + x.As.map((r) => R(r[0], r[1])).join('') + '</tbody><tfoot><tr class="acc-tot"><td>Total</td><td class="n">' + A.inr(x.tA) + '</td></tr></tfoot></table></div></section>' + foot +
    '<p class="mu sm" style="margin:0">Laid out as Schedule III, Division I of the Companies Act, 2013. For a proprietorship or firm, "Owner’s funds" stands for shareholders’ funds. Previous-year figures and notes come once a year is closed.</p>';
};
})();
/* Numera accounting: bank reconciliation, period close and exceptions, audit trail. */
(function () {
'use strict';
const A = window.NumeraAcc, S = A.S, E = A.esc;

/* ---------- Bank reconciliation ---------- */
A.views['acc-brs'] = function () {
  const b = S.book;
  const banks = b.ledgers.filter((l) => b.ledgerUnder(l.id, 'bank') || b.ledgerUnder(l.id, 'bod'));
  if (!banks.length) return A.empty('No bank accounts yet. Create a ledger under Bank Accounts.');
  if (!S.brsBank || !b.lById[S.brsBank]) S.brsBank = (banks.find((l) => l.id === 'x_bank') || banks[0]).id;
  const L = b.lById[S.brsBank];
  const bal = A.balances(b, S.from, S.to)[L.id];
  // entries in books on this bank up to the date
  const ents = [];
  b.vouchers.forEach((v) => { if (v.date > S.to || !b.counts(v, S.to)) return; v.entries.forEach((x, i) => { if (x.ledger_id === L.id) ents.push({ v, x, i, amt: A.r2((+x.dr || 0) - (+x.cr || 0)) }); }); });
  const open = ents.filter((e) => !(e.x.bank && e.x.bank.bankDate && e.x.bank.bankDate <= S.to));
  const notPresented = A.r2(open.filter((e) => e.amt < 0).reduce((s, e) => s - e.amt, 0));
  const notCleared = A.r2(open.filter((e) => e.amt > 0).reduce((s, e) => s + e.amt, 0));
  const asPerBank = A.r2(bal.cl + notPresented - notCleared);
  const lines = b.banklines.filter((x) => x.bank === L.id).sort((x, y) => (x.date < y.date ? -1 : 1));
  const unmatched = lines.filter((x) => !x.matched);
  const sugg = (ln) => open.filter((e) => Math.abs(e.amt - ln.amt) < 0.01 && Math.abs(A.daysBetween(e.v.date, ln.date)) <= 10).sort((p, q) => Math.abs(A.daysBetween(p.v.date, ln.date)) - Math.abs(A.daysBetween(q.v.date, ln.date)))[0];
  const stRows = unmatched.map((ln) => {
    const s = sugg(ln);
    return '<tr><td class="num">' + A.fdate(ln.date) + '</td><td>' + E(ln.desc) + (s ? '<div class="sm" style="color:var(--ai)">Matches ' + E(A.vLabel(s.v) + ' ' + b.vno(s.v)) + ' of ' + A.fdate(s.v.date) + ', ' + E(A.particulars(s.v)) + '</div>' : '<div class="mu sm">No entry in the books yet</div>') + '</td><td class="n">' + (ln.amt > 0 ? A.inr(ln.amt) : '') + '</td><td class="n">' + (ln.amt < 0 ? A.inr(-ln.amt) : '') + '</td><td>' + (s ? '<button type="button" class="acc-btn sm pri" data-act="brsMatch" data-bl="' + E(ln.id) + '" data-v="' + E(s.v.id) + '" data-i="' + s.i + '">Match</button>' : '<button type="button" class="acc-btn sm" data-act="brsCreate" data-bl="' + E(ln.id) + '">Create voucher</button>') + ' <button type="button" class="acc-btn sm ghost" data-act="brsDrop" data-bl="' + E(ln.id) + '" aria-label="Remove statement line">✕</button></td></tr>';
  }).join('');
  const bkRows = open.sort((p, q) => (p.v.date < q.v.date ? -1 : 1)).map((e) => '<tr><td class="num">' + A.fdate(e.v.date) + '</td><td>' + E(A.particulars(e.v)) + '<div class="mu sm">' + E(A.vLabel(e.v) + ' ' + b.vno(e.v)) + (e.x.bank && e.x.bank.instr ? ' · ' + E(e.x.bank.mode + ' ' + e.x.bank.instr) : '') + '</div></td><td class="n">' + A.amt(e.amt > 0 ? e.amt : 0) + '</td><td class="n">' + A.amt(e.amt < 0 ? -e.amt : 0) + '</td><td>' + (e.v.ext ? '<span class="mu sm">Set in ' + (e.v.ext.kind === 'receipt' || e.v.ext.kind === 'payment' ? 'Receipts and payments' : 'its screen') + '</span>' : '<input type="date" aria-label="Bank date" data-ch="brsDate" data-v="' + E(e.v.id) + '" data-i="' + e.i + '" style="min-height:32px">') + '</td></tr>').join('');
  const extra = '<label class="f">Bank account<select data-ch="brsBank">' + banks.map((l) => '<option value="' + E(l.id) + '"' + (l.id === L.id ? ' selected' : '') + '>' + E(l.name) + '</option>').join('') + '</select></label>';
  return '<div class="acc-head"><div><h1>Bank reconciliation</h1><p>Match the bank statement with your books. A bank date on an entry marks it cleared.</p></div>' + A.periodTools({ asAt: true, extra }) + '</div>' +
    '<div class="acc-row"><div class="acc-grow" style="display:flex;flex-direction:column;gap:16px">' +
    '<section class="acc-card tight"><div class="acc-head" style="padding:14px 16px 4px"><div><h2>Bank statement lines to match</h2><p class="sm">' + unmatched.length + ' of ' + lines.length + ' lines open</p></div><button type="button" class="acc-btn sm" data-act="brsImport">Paste statement</button></div>' + (stRows ? '<div class="acc-scroll"><table><thead><tr><th>Date</th><th>Description</th><th class="n">Deposit</th><th class="n">Withdrawal</th><th></th></tr></thead><tbody>' + stRows + '</tbody></table></div>' : '<p class="mu" style="padding:0 16px 16px;margin:0">All statement lines are matched. Paste the next statement when it arrives.</p>') + '</section>' +
    '<section class="acc-card tight"><div class="acc-head" style="padding:14px 16px 4px"><div><h2>Book entries not yet in the bank</h2><p class="sm">Enter the date it appears on the statement</p></div></div>' + (bkRows ? '<div class="acc-scroll"><table id="acc-brst"><thead><tr><th>Date</th><th>Particulars</th><th class="n">Deposit</th><th class="n">Withdrawal</th><th>Bank date</th></tr></thead><tbody>' + bkRows + '</tbody></table></div>' : '<p class="mu" style="padding:0 16px 16px;margin:0">Everything in the books has cleared.</p>') + '</section></div>' +
    '<aside class="acc-side"><section class="acc-card"><h2>Reconciliation statement</h2><p class="mu sm" style="margin:4px 0 10px">' + E(L.name) + ' as at ' + A.fdate(S.to) + '</p><table><tbody>' +
    '<tr><td>Balance as per books</td><td class="n">' + A.drcr(bal.cl) + '</td></tr>' +
    '<tr><td>Add: cheques and payments issued, not yet presented</td><td class="n">' + A.inr(notPresented) + '</td></tr>' +
    '<tr><td>Less: deposits made, not yet cleared</td><td class="n">' + A.inr(notCleared) + '</td></tr>' +
    '<tr class="acc-tot"><td>Balance as per bank</td><td class="n">' + A.drcr(asPerBank) + '</td></tr></tbody></table>' +
    '<p class="mu sm" style="margin:10px 0 0">' + open.length + ' entries open. Statement lines not in the books (bank charges, interest) are listed on the left: create vouchers for them.</p></section></aside></div>';
};
A.ins.brsBank = (el) => { S.brsBank = el.value; A.render(); };
async function setBankDate(vid, i, date, extra) {
  const b = S.book, v = b.vById[vid]; if (!v || v.ext) return;
  if (b.locked(v.date)) return A.toast('That voucher is in a locked period.');
  const doc = JSON.parse(JSON.stringify(v)); const x = doc.entries[+i];
  x.bank = Object.assign({ mode: '', instr: '' }, x.bank || {}, { bankDate: date });
  await A.save(doc, { action: 'alter', vid, no: b.vno(v), vtype: v.vtype, vdate: v.date, note: 'Bank date set to ' + A.fdate(date) + (extra || '') });
}
A.ins.brsDate = async (el) => { if (!el.value) return; await setBankDate(el.dataset.v, el.dataset.i, el.value); A.toast('Marked as cleared on ' + A.fdate(el.value) + '.'); };
A.acts.brsMatch = async (el) => {
  const ln = S.book.banklines.find((x) => x.id === el.dataset.bl); if (!ln) return;
  await setBankDate(el.dataset.v, el.dataset.i, ln.date, ' (matched to statement)');
  await A.save(Object.assign({}, ln, { matched: el.dataset.v }));
  A.toast('Matched.');
};
A.acts.brsDrop = async (el) => { await A.remove(el.dataset.bl); };
A.acts.brsCreate = (el) => {
  const b = S.book, ln = b.banklines.find((x) => x.id === el.dataset.bl); if (!ln) return;
  const type = ln.amt > 0 ? 'receipt' : 'payment';
  A.newDraft(type, ln.date);
  const d = S.draft; const bankLine = d.entries.find((x) => x.ledger_id === 'x_bank') || d.entries[type === 'receipt' ? 0 : 1];
  bankLine.ledger_id = ln.bank; bankLine.name = b.lById[ln.bank].name; bankLine[bankLine.side] = A.inr(Math.abs(ln.amt)); bankLine.bank = { mode: 'NEFT', instr: '', bankDate: ln.date };
  const other = d.entries.find((x) => x !== bankLine);
  const guess = /CHRG|CHARGE|FEE|GST ON/i.test(ln.desc) ? b.ledgers.find((l) => /bank charge/i.test(l.name)) : /INT/i.test(ln.desc) ? b.ledgers.find((l) => /interest/i.test(l.name) && b.isUnder(l.group, 'ii')) : null;
  if (guess) { other.ledger_id = guess.id; other.name = guess.name; }
  other[other.side] = A.inr(Math.abs(ln.amt));
  d.narration = 'As per bank statement: ' + ln.desc; d.dirty = true; d.fromLine = ln.id;
  A.go('acc-voucher');
};
A.acts.brsImport = () => { S.modal = { type: 'brsImport' }; S.focus = 'acc-brs-paste'; A.render(); };
A.modals = A.modals || {};
A.modals.brsImport = () => '<div class="acc-modal"><div role="dialog" aria-label="Paste bank statement"><h2>Paste bank statement</h2><p class="mu" style="margin:0">Copy rows from your bank’s Excel or CSV download: date, description, amount (minus for withdrawals), or date, description, withdrawal, deposit. Dates like 05/12/2026 or 2026-12-05.</p><textarea id="acc-brs-paste" rows="8" placeholder="05/12/2026, NEFT CR PATIL HARDWARE, 120000&#10;05/12/2026, CHRG GST ON SMS ALERTS, -590"></textarea><div class="acc-tools"><button type="button" class="acc-btn pri" data-act="brsImportGo">Add lines</button><button type="button" class="acc-btn" data-act="closeModal">Cancel</button></div></div></div>';
A.acts.brsImportGo = async () => {
  const txt = document.getElementById('acc-brs-paste').value;
  const rows = txt.split(/\r?\n/).map((r) => r.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '').trim())).filter((r) => r.length >= 3);
  let n = 0;
  for (const r of rows) {
    let d = r[0]; const m = d.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) d = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const nums = r.slice(2).map((c) => +c.replace(/[,₹\s]/g, ''));
    let amt = nums.length >= 2 && (nums[0] || nums[1]) ? (nums[1] || 0) - (nums[0] || 0) : nums[0];
    if (!amt) continue;
    await A.save({ id: 'bankline_' + A.uid(), kind: 'bankline', bank: S.brsBank, date: d, desc: r[1].slice(0, 120), amt: A.r2(amt), matched: '' }); n++;
  }
  S.modal = null; A.toast(n ? n + ' statement lines added.' : 'No rows could be read. Check the columns.');
};

/* ---------- Period close and exceptions ---------- */
A.views['acc-close'] = function () {
  const b = S.book, s = b.settings, t = A.today();
  const fy = A.fyOf(S.to);
  const months = []; let d = fy.from.slice(0, 7);
  for (let i = 0; i < 12; i++) { months.push(d); const [y, m] = d.split('-').map(Number); d = m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); }
  const end = (m) => { const [y, mm] = m.split('-').map(Number); return m + '-' + String(new Date(Date.UTC(y, mm, 0)).getUTCDate()).padStart(2, '0'); };
  const grid = months.map((m) => { const e = end(m); const n = b.vouchers.filter((v) => v.date.slice(0, 7) === m).length; const lk = s.lockDate && e <= s.lockDate; const fut = m > t.slice(0, 7); return '<div class="' + (lk ? 'lk' : '') + '"><b>' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m.slice(5) - 1] + ' ' + m.slice(2, 4) + '</b><div class="mu sm">' + n + ' vouchers</div><div class="sm">' + (lk ? 'Locked' : fut ? 'Not started' : '<button type="button" class="acc-btn sm" data-act="lockTo" data-d="' + e + '">Lock to here</button>') + '</div></div>'; }).join('');
  // checks
  const bal = A.balances(b, fy.from, S.to);
  const odiff = b.lById.x_obdiff ? b.lById.x_obdiff.ob : 0;
  const susp = A.groupTotal(b, bal, 'susp') - (odiff || 0);
  const unrec = b.vouchers.filter((v) => v.date <= S.to && b.counts(v, S.to) && v.entries.some((x) => (b.ledgerUnder(x.ledger_id, 'bank') || b.ledgerUnder(x.ledger_id, 'bod')) && !(x.bank && x.bank.bankDate))).length;
  const opt = b.vouchers.filter((v) => v.optional), memo = b.vouchers.filter((v) => v.vtype === 'memo'), pdc = b.vouchers.filter((v) => v.postdated && v.date > t);
  const wrong = b.ledgers.filter((l) => (b.ledgerUnder(l.id, 'sd') && bal[l.id].cl < -1) || (b.ledgerUnder(l.id, 'sc') && bal[l.id].cl > 1) || (b.ledgerUnder(l.id, 'cash') && bal[l.id].cl < -0.5));
  // negative cash on any day
  const negCash = [];
  b.ledgers.filter((l) => b.ledgerUnder(l.id, 'cash')).forEach((l) => { let run = +l.ob || 0; let worst = null; b.vouchers.forEach((v) => { if (!b.counts(v, S.to) || v.date > S.to) return; v.entries.forEach((x) => { if (x.ledger_id === l.id) { run += (+x.dr || 0) - (+x.cr || 0); if (run < -0.5 && !worst) worst = v.date; } }); }); if (worst) negCash.push(l.name + ' first went negative on ' + A.fdate(worst)); });
  const depMonths = new Set(b.vouchers.filter((v) => b.counts(v, S.to) && v.entries.some((x) => /depreciat/i.test(A.ledName(x.ledger_id)) && +x.dr)).map((v) => v.date.slice(0, 7)));
  const dueMonths = months.filter((m) => end(m) <= S.to);
  const depMissing = dueMonths.filter((m) => !depMonths.has(m));
  const ck = (ok, warn, title, body, link) => '<div class="acc-check"><i class="' + (ok ? 'y' : warn ? 'n' : 'x') + '" aria-hidden="true">' + (ok ? '✓' : '!') + '</i><div style="flex:1"><b>' + title + '</b><div class="mu sm">' + body + '</div></div>' + (link || '') + '</div>';
  const go = (r, l) => '<a class="acc-btn sm" href="#' + r + '" data-act="go" data-r="' + r + '">' + l + '</a>';
  const checks = [
    ck(Math.abs(odiff) < 0.01, false, 'Opening balances agree', Math.abs(odiff) < 0.01 ? 'Debit and credit openings match.' : 'Openings differ by ' + A.drcr(-odiff) + '. Fix the opening balance of the ledger that is wrong.', go('acc-tb', 'Trial balance')),
    ck(Math.abs(susp) < 0.01, true, 'Suspense account is clear', Math.abs(susp) < 0.01 ? 'Nothing parked in suspense.' : A.drcr(susp) + ' is waiting in suspense.', go('acc-coa', 'Find it')),
    ck(!unrec, true, 'Bank accounts reconciled', unrec ? unrec + ' bank entries have no bank date yet.' : 'Every bank entry has cleared.', go('acc-brs', 'Reconcile')),
    ck(!depMissing.length, true, 'Depreciation posted', depMissing.length ? 'No depreciation entry for ' + depMissing.map((m) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m.slice(5) - 1]).join(', ') + '.' : 'Posted for every month so far.', '<button type="button" class="acc-btn sm" data-act="newV" data-t="journal">Journal</button>'),
    ck(!opt.length, true, 'Optional vouchers reviewed', opt.length ? opt.length + ' optional vouchers are not in the books: make them regular or delete them.' : 'None waiting.', '<button type="button" class="acc-btn sm" data-act="showOpt">Show</button>'),
    ck(!memo.length, true, 'Memorandum vouchers settled', memo.length ? memo.length + ' memo vouchers to convert or delete.' : 'None waiting.', '<button type="button" class="acc-btn sm" data-act="showOpt">Show</button>'),
    ck(!pdc.length, true, 'Post-dated vouchers', pdc.length ? pdc.length + ' post-dated vouchers (₹' + A.inr(pdc.reduce((s2, v) => s2 + A.vAmount(v), 0)) + ') will enter the books on their dates.' : 'None pending.', ''),
    ck(!wrong.length, true, 'No balances on the wrong side', wrong.length ? wrong.slice(0, 4).map((l) => E(l.name) + ' ' + A.drcr(bal[l.id].cl)).join(', ') + (wrong.length > 4 ? ' and ' + (wrong.length - 4) + ' more' : '') + '. Usually an advance or a missing bill.' : 'Customers are Dr, suppliers Cr, cash never negative at close.', go('acc-outstanding', 'Outstandings')),
    ck(!negCash.length, false, 'Cash never went negative', negCash.length ? E(negCash.join('; ')) + '. A cash book cannot go below zero: a receipt is missing or dated late.' : 'Checked day by day.', ''),
    ck(+s.closingStock > 0, true, 'Closing stock value', +s.closingStock > 0 ? '₹' + A.inr(s.closingStock) + (b.closingStockAuto ? ' from Items.' : ' entered by hand.') : 'Enter closing stock, or keep stock in Items.', go('acc-coa', 'Set it'))
  ];
  const done = checks.filter((c) => c.includes('class="y"')).length;
  // carry forward
  const bsL = A.bsLines(b, fy.to < S.to ? fy.to : S.to);
  const cf = b.ledgers.filter((l) => ['cap', 'loan', 'cl', 'susp', 'br', 'fa', 'inv', 'ca', 'misc'].some((g) => b.isUnder(l.group, g)) && l.id !== 'x_ostock' && Math.abs(bal[l.id].cl) > 0.004);
  return '<div class="acc-head"><div><h1>Period close</h1><p>Lock finished months so nobody changes them, review exceptions, then carry balances into the next year.</p></div>' + A.periodTools({ asAt: true }) + '</div>' +
    '<section class="acc-card"><div class="acc-head"><div><h2>Lock the books</h2><p>' + (s.lockDate ? 'Locked up to <b>' + A.fdate(s.lockDate) + '</b>. Vouchers on or before this date cannot be created, altered or deleted.' : 'Nothing is locked.') + '</p></div><div class="acc-tools"><label class="f">Lock up to<input type="date" id="acc-lock" value="' + E(s.lockDate || '') + '"></label><button type="button" class="acc-btn pri" data-act="lockSet">Save lock date</button>' + (s.lockDate ? '<button type="button" class="acc-btn" data-act="lockClear">Unlock all</button>' : '') + '</div></div><div class="acc-months" style="margin-top:12px">' + grid + '</div><p class="mu sm" style="margin:10px 0 0">Lock each month once its GST returns are filed. Every lock and unlock is written to the audit trail.</p></section>' +
    '<section class="acc-card"><div class="acc-head"><h2>Year-end checks and exceptions</h2><span class="acc-pill ' + (done === checks.length ? 'g' : 'a') + '">' + done + ' of ' + checks.length + ' done</span></div>' + checks.join('') + '</section>' +
    '<section class="acc-card tight"><div class="acc-head" style="padding:14px 16px 4px"><div><h2>Carry forward to ' + A.fyOf(A.addDays(fy.to, 1)).label + '</h2><p class="sm">Opening balances for the new year. Income and expense close into Profit &amp; Loss A/c.</p></div><button type="button" class="acc-btn sm" data-act="copy" data-t="acc-cf">Copy for Excel</button></div><div class="acc-scroll"><table id="acc-cf"><thead><tr><th>Ledger</th><th>Group</th><th class="n">Opening Dr</th><th class="n">Opening Cr</th></tr></thead><tbody>' +
    cf.map((l) => { let v = bal[l.id].cl; if (b.isUnder(l.group, 'res') && /profit/i.test(l.name)) v = A.r2(v - bsL.pl.net); return '<tr><td>' + E(l.name) + '</td><td class="mu">' + E((b.gById[l.group] || {}).name) + '</td><td class="n">' + (v > 0 ? A.inr(v) : '') + '</td><td class="n">' + (v < 0 ? A.inr(-v) : '') + '</td></tr>'; }).join('') +
    (b.lById.l_pl ? '' : '<tr><td>Profit &amp; Loss A/c</td><td class="mu">Reserves &amp; Surplus</td><td class="n">' + (bsL.pl.net < 0 ? A.inr(-bsL.pl.net) : '') + '</td><td class="n">' + (bsL.pl.net > 0 ? A.inr(bsL.pl.net) : '') + '</td></tr>') +
    '<tr><td>Opening stock</td><td class="mu">Stock-in-Hand</td><td class="n">' + A.inr(bsL.pl.closingStock) + '</td><td></td></tr></tbody></table></div><p class="mu sm" style="padding:0 16px 14px;margin:0">Starting the new year (with bills and cheques carried forward) is done from Company settings once these checks are clear.</p></section>';
};
A.acts.lockTo = (el) => setLock(el.dataset.d);
A.acts.lockSet = () => setLock(document.getElementById('acc-lock').value);
A.acts.lockClear = () => setLock('');
async function setLock(d) {
  const s = Object.assign({}, S.book.settings); const was = s.lockDate;
  ['company', 'gstin', 'state'].forEach((k) => delete s[k]);
  if (S.book.closingStockAuto) delete s.closingStock;
  s.lockDate = d || '';
  await A.save(s, { action: 'lock', no: 'Lock date', note: d ? 'Books locked up to ' + A.fdate(d) + (was ? ' (was ' + A.fdate(was) + ')' : '') : 'Books unlocked (was ' + A.fdate(was) + ')' });
  A.toast(d ? 'Locked up to ' + A.fdate(d) + '.' : 'Unlocked.');
}
A.acts.showOpt = () => { S.dbAll = true; S.dbType = ''; S.dbQ = ''; S.from = S.book.settings.fyStart; A.go('acc-daybook'); };

/* ---------- Audit trail ---------- */
A.views['acc-audit'] = function () {
  const b = S.book, q = (S.auditQ || '').toLowerCase();
  let es = b.audit;
  if (S.auditAct) es = es.filter((e) => e.action === S.auditAct);
  if (q) es = es.filter((e) => JSON.stringify(e).toLowerCase().includes(q));
  const lab = { create: ['Created', 'g'], alter: ['Altered', 'a'], delete: ['Deleted', 'r'], master: ['Master', ''], lock: ['Lock', 'i'] };
  const diff = (e) => {
    if (e.note) return E(e.note);
    const fmt = (s) => s ? s.lines.map((l) => E(l.ledger) + ' ' + (l.dr ? A.inr(l.dr) + ' Dr' : A.inr(l.cr) + ' Cr')).join(' · ') + (s.narration ? '<br><i>' + E(s.narration) + '</i>' : '') : '';
    if (e.action === 'create') return fmt(e.after);
    if (e.action === 'delete') return '<s>' + fmt(e.before) + '</s>';
    const ch = [];
    if (e.before && e.after) {
      if (e.before.date !== e.after.date) ch.push('Date ' + A.fdate(e.before.date) + ' → ' + A.fdate(e.after.date));
      const key = (l) => l.ledger + '|' + (l.dr ? 'Dr' : 'Cr');
      const bm = {}, am = {}; e.before.lines.forEach((l) => (bm[key(l)] = (bm[key(l)] || 0) + (l.dr || l.cr))); e.after.lines.forEach((l) => (am[key(l)] = (am[key(l)] || 0) + (l.dr || l.cr)));
      new Set(Object.keys(bm).concat(Object.keys(am))).forEach((k) => { if (A.r2(bm[k] || 0) !== A.r2(am[k] || 0)) { const [n, s2] = k.split('|'); ch.push(E(n) + ' ' + s2 + ' ' + (bm[k] ? '₹' + A.inr(bm[k]) : 'none') + ' → ' + (am[k] ? '₹' + A.inr(am[k]) : 'removed')); } });
      if (e.before.narration !== e.after.narration) ch.push('Narration changed');
      if (e.before.flags !== e.after.flags) ch.push('Flags: ' + (e.before.flags || 'none') + ' → ' + (e.after.flags || 'none'));
    }
    return ch.join('<br>') || 'Saved with no change to amounts';
  };
  const rows = es.slice(0, 300).map((e) => '<tr' + (e.vid && b.vById[e.vid] ? ' class="click" data-act="openV" data-id="' + E(e.vid) + '"' : '') + '><td class="num">' + E((e.at || '').replace('T', ' ').slice(0, 16)) + '</td><td>' + E(e.by || '') + '</td><td><span class="acc-pill ' + (lab[e.action] || ['', ''])[1] + '">' + (lab[e.action] || [e.action])[0] + '</span></td><td>' + E(e.vtype ? A.vtype(e.vtype).name + ' ' : '') + E(e.no || '') + (e.vdate ? '<div class="mu sm">dated ' + A.fdate(e.vdate) + '</div>' : '') + '</td><td class="sm">' + diff(e) + '</td></tr>').join('');
  return '<div class="acc-head"><div><h1>Audit trail</h1><p>Every voucher and master created, altered or deleted, with who and when. It cannot be turned off or edited, as the Companies (Accounts) Rules require from 1 April 2023.</p></div><div class="acc-tools"><input type="search" placeholder="Search number, ledger or user" value="' + E(S.auditQ || '') + '" data-in="auditQ" id="acc-au-q"><select data-ch="auditAct" aria-label="Action"><option value="">All changes</option>' + Object.keys(lab).map((k) => '<option value="' + k + '"' + (S.auditAct === k ? ' selected' : '') + '>' + lab[k][0] + '</option>').join('') + '</select><button type="button" class="acc-btn" data-act="copy" data-t="acc-au">Copy for Excel</button></div></div>' +
    '<section class="acc-card tight"><div class="acc-scroll"><table id="acc-au"><thead><tr><th>When</th><th>By</th><th>Action</th><th>Voucher or master</th><th>What changed</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5" class="mu">No changes recorded yet. Changes appear here as soon as anyone saves.</td></tr>') + '</tbody></table></div></section>' +
    '<p class="mu sm" style="margin:0">' + es.length + ' entries. Sample data loaded at once is not logged entry by entry.</p>';
};
A.ins.auditQ = (el) => { S.auditQ = el.value; clearTimeout(A._aq); A._aq = setTimeout(A.render, 200); };
A.ins.auditAct = (el) => { S.auditAct = el.value; A.render(); };
})();
/* Numera accounting: plug into the Numera app shell (window.Numera), sample books, start screen. */
(function () {
'use strict';
const A = window.NumeraAcc, S = A.S, E = A.esc;
const KINDS = ['profile', 'party', 'item', 'sale', 'purchase', 'receipt', 'payment', 'credit_note', 'debit_note', 'ledger', 'group', 'voucher', 'costcentre', 'bankline', 'audit', 'acsettings'];
const OWN = ['ledger', 'group', 'voucher', 'costcentre', 'bankline', 'audit', 'acsettings'];

function shellStore(N) {
  return {
    docs: () => { const out = []; KINDS.forEach((k) => { if (k === 'profile') { const p = N.get('profile'); if (p) out.push(p); } else out.push.apply(out, N.list(k)); }); return out; },
    put: (d) => { const body = Object.assign({}, d); delete body.id; return N.put(d.kind, body, d.id); },
    del: (id) => N.del(id),
    onChange: () => {}
  };
}
function localStore() {
  let m = {}; const subs = [];
  try { m = JSON.parse(localStorage.getItem('numera-acc-local') || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem('numera-acc-local', JSON.stringify(m)); } catch (e) {} subs.forEach((f) => f()); };
  return { docs: () => Object.keys(m).map((id) => Object.assign({ id }, m[id])), put: async (d) => { const b = Object.assign({}, d); delete b.id; m[d.id] = b; save(); return d.id; }, del: async (id) => { delete m[id]; save(); }, onChange: (f) => subs.push(f), _bulk: async (docs) => { docs.forEach((d) => { const b = Object.assign({}, d); delete b.id; m[d.id] = b; }); save(); } };
}

/* Wrap mount so it can be called many times by the shell. */
const baseMount = A.mount;
let listening = false;
A.mountInto = function (el, route, store, user, embedded) {
  el.innerHTML = '<div class="acc-wrap"></div>';
  const root = el.firstChild;
  S.route = route || 'acc-gateway';
  if (!listening) { listening = true; baseMount(root, { store, user, embedded }); }
  else {
    S.root = root; S.store = store; S.user = user || S.user; S.embedded = embedded;
    root.classList.add('acc'); root.classList.toggle('acc-paper', S.theme === 'paper');
    ['click', 'input', 'change', 'keydown'].forEach((t) => root.addEventListener(t, A._handlers[t]));
    S.book = A.Book(store.docs()); S.route = route || 'acc-gateway'; A.render();
  }
};

/* Sample books */
A.loadSample = async function () {
  const docs = A.sampleCompany();
  const N = window.Numera;
  // reuse the shell's parties when names match
  const have = {}; (N ? N.list('party') : S.book.ledgers.filter((l) => l.party)).forEach((p) => (have[(p.name || '').toLowerCase()] = p.id));
  let json = JSON.stringify(docs);
  docs.filter((d) => d.kind === 'party' && have[d.name.toLowerCase()]).forEach((d) => { json = json.split('"' + d.id + '"').join('"' + have[d.name.toLowerCase()] + '"'); });
  const out = JSON.parse(json).filter((d) => !(d.kind === 'party' && Object.values(have).includes(d.id)));
  const exist = new Set(S.store.docs().map((d) => d.id));
  const todo = out.filter((d) => !exist.has(d.id));
  S.busy = { done: 0, total: todo.length };
  A.render();
  if (S.store._bulk) { await S.store._bulk(todo); S.busy = null; S.book = A.Book(S.store.docs()); A.render(); return; }
  let i = 0, fails = 0;
  const worker = async () => {
    while (i < todo.length) {
      const d = todo[i++];
      for (let tries = 0; tries < 4; tries++) {
        try { await S.store.put(d); break; } catch (e) { fails++; await new Promise((r) => setTimeout(r, 600 * (tries + 1) + Math.random() * 400)); }
      }
      S.busy.done++;
      if (S.busy.done % 20 === 0) A.renderSoon();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  S.busy = null; S.book = A.Book(S.store.docs()); A.render();
  A.toast('Sample books loaded: ' + todo.length + ' entries.');
};
A.clearSample = async function () {
  const ids = S.store.docs().filter((d) => d.sample && (OWN.includes(d.kind) || (d.kind === 'party' && /^party_s/.test(d.id)))).map((d) => d.id);
  S.busy = { done: 0, total: ids.length, del: true }; A.render();
  let i = 0;
  const worker = async () => { while (i < ids.length) { const id = ids[i++]; try { await S.store.del(id); } catch (e) {} S.busy.done++; if (S.busy.done % 20 === 0) A.renderSoon(); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  S.busy = null; S.book = A.Book(S.store.docs()); A.render(); A.toast('Sample books removed.');
};
A.acts.loadSample = () => A.loadSample();
A.acts.clearSampleAsk = () => { S.modal = { type: 'clearSample' }; A.render(); };
A.modals.clearSample = () => '<div class="acc-modal"><div role="dialog" aria-label="Remove sample books"><h2>Remove the sample books?</h2><p class="mu" style="margin:0">This deletes the sample ledgers, vouchers and parties added for accounting. Anything you entered yourself stays.</p><div class="acc-tools"><button type="button" class="acc-btn pri" data-act="clearSampleGo">Remove sample books</button><button type="button" class="acc-btn" data-act="closeModal">Cancel</button></div></div></div>';
A.acts.clearSampleGo = () => { S.modal = null; A.clearSample(); };
A.acts.startOwn = async () => { await A.save({ id: 'acsettings', kind: 'acsettings', lockDate: '', fyStart: A.fyOf(A.today()).from }, { action: 'master', no: 'Books', note: 'Books started' }); A.go('acc-coa'); };
A.renderSoon = () => { clearTimeout(A._rs); A._rs = setTimeout(() => A.render(), 120); };

// Wrap the gateway to add the start card and sample controls
const gw = A.views['acc-gateway'];
A.views['acc-gateway'] = function () {
  const b = S.book;
  const started = S.store.docs().some((d) => d.kind === 'acsettings');
  const hasSample = S.store.docs().some((d) => d.sample && OWN.includes(d.kind));
  if (S.busy) return '<section class="acc-card" style="max-width:640px"><h1>' + (S.busy.del ? 'Removing sample books' : 'Setting up sample books') + '</h1><p class="mu">' + S.busy.done + ' of ' + S.busy.total + ' entries ' + (S.busy.del ? 'removed' : 'saved to your account') + '. Keep this page open.</p><div class="acc-bar" style="height:10px"><i style="width:' + Math.round(S.busy.done / Math.max(1, S.busy.total) * 100) + '%"></i></div></section>';
  if (!started) {
    return '<div class="acc-head"><div><h1>Accounting</h1><p>Double-entry books for ' + E(b.settings.company) + ', built the way Tally users expect.</p></div></div>' +
      '<div class="acc-row"><section class="acc-card acc-grow"><h2>Start your books</h2><p>Your sales, purchases, receipts and payments already post here automatically. Add ledgers, opening balances and other vouchers to complete the books.</p><div class="acc-tools"><button type="button" class="acc-btn pri" data-act="startOwn">Start my books</button><button type="button" class="acc-btn" data-act="loadSample">Load sample books</button></div><p class="mu sm" style="margin:12px 0 0">Sample books: a Pune building-materials trader, April to 5 December 2026. About 440 vouchers of every type, bill-wise details, cost centres, a bank statement to reconcile and a locked first half. You can remove them later.</p></section>' +
      '<section class="acc-card acc-side"><h2>What is here</h2><ul class="mu" style="margin:8px 0 0;padding-left:18px;line-height:1.7"><li>All voucher types with Tally keys</li><li>Chart of accounts with the 28 Indian groups</li><li>Day book, ledgers, cash and bank books, registers</li><li>Bills receivable and payable with ageing</li><li>Trial balance, P&amp;L and balance sheet (Schedule III)</li><li>Bank reconciliation, period lock, year-end checks</li><li>Audit trail of every change</li></ul></section></div>' + gw().replace(/^[\s\S]*?<div class="acc-kpis">/, '<div class="acc-kpis">');
  }
  return gw() + (hasSample ? '<p class="mu sm" style="margin:0">Sample books are loaded. <button type="button" class="acc-btn sm ghost" data-act="clearSampleAsk">Remove sample books</button></p>' : '<p class="mu sm" style="margin:0"><button type="button" class="acc-btn sm ghost" data-act="loadSample">Load sample books</button> to try every screen with realistic data.</p>');
};

/* After a voucher made from a bank statement line is saved, mark that line matched. */
const vs = A.acts.vSave;
A.acts.vSave = async () => {
  const line = S.draft && S.draft.fromLine;
  const before = S.book.vouchers.length;
  await vs();
  if (line && S.draft && !S.draft.fromLine) {
    const b = A.Book(S.store.docs()); const ln = b.banklines.find((x) => x.id === line);
    const nv = b.vouchers.filter((v) => !v.ext).sort((x, y) => (x.id < y.id ? 1 : -1));
    if (ln && b.vouchers.length > before) { const v = b.vouchers.find((x) => x.narration && x.narration.indexOf(ln.desc) >= 0 && x.date === ln.date) || nv[0]; await A.save(Object.assign({}, ln, { matched: v ? v.id : 'manual' })); }
  }
};

/* Titles for the shell's top bar */
const TITLES = {}; A.ROUTES.forEach(([id, l]) => (TITLES[id] = l));

function boot() {
  const N = window.Numera;
  if (N && N.register) {
    A.ctx = { stockOf: N.stockOf };
    const user = () => { const p = N.profile ? N.profile() : {}; return p.owner || p.user || 'You'; };
    N.register({
      id: 'acc', label: 'Accounting',
      menu: [['acc-gateway', 'Accounting overview'], ['acc-voucher', 'Voucher entry'], ['acc-daybook', 'Day book'], ['acc-ledger', 'Ledgers'], ['acc-outstanding', 'Outstandings'], ['acc-tb', 'Trial balance'], ['acc-pl', 'Profit and loss'], ['acc-bs', 'Balance sheet'], ['acc-brs', 'Bank reconciliation'], ['acc-coa', 'Chart of accounts'], ['acc-close', 'Period close'], ['acc-audit', 'Audit trail']].map(([route, label]) => ({ route, label })),
      owns: (r) => r.startsWith('acc-'),
      title: (r) => TITLES[r] || 'Accounting',
      mount: (el, o) => { const p = N.profile ? N.profile() : {}; S.theme = p.theme === 'ink' ? 'paper' : 'teal'; A.mountInto(el, o.route, shellStore(N), user(), true); },
      refresh: () => { if (S.busy) return A.renderSoon(); const nb = A.Book(S.store.docs()); S.book = nb; if (S.route === 'acc-voucher' && S.draft && S.draft.dirty) return; A.renderSoon(); }
    });
    // let other modules read the books
    A.current = () => A.Book(shellStore(N).docs());
  } else if (document.getElementById('acc-standalone')) {
    A.mountInto(document.getElementById('acc-standalone'), (location.hash || '#acc-gateway').slice(1), localStore(), 'You', false);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
