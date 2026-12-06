// TDS-01/04/05/06 and TDS-02: TDS under section 393 and TCS under section 394 of the Income-tax Act 2025.
// The amount is worked out on the bill or invoice from the party's nature, its PAN, yearly limits per party and any
// lower or nil deduction certificate (section 395), and kept in tds_entry for the register and the quarterly statements.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str, num, PAN } from './common.ts';
import { setting } from './settings.ts';

type Db = pg.Pool | pg.PoolClient;
export type Nature = { key: string; kind: 'tds' | 'tcs'; sec: string; old: string; name: string; code: string; codeInd?: string; rate: number; rateInd?: number;
  single?: number; yearly?: number; excess?: number; noPan: number; form: string; note?: string };
// Rates and limits for tax year 2026-27. noPan: rate without a valid PAN (section 397 for TDS; TCS at twice the rate or 5%).
export const NATURES: Nature[] = [
  { key: 'contract', kind: 'tds', sec: '393(1) Table Sl. 6(i)', old: '194C', name: 'Contract work and labour supply', code: '1024', codeInd: '1023', rate: 2, rateInd: 1, single: 30000, yearly: 100000, noPan: 20, form: '140' },
  { key: 'professional', kind: 'tds', sec: '393(1) Table Sl. 6(iii)', old: '194J(b)', name: 'Professional fees', code: '1027', rate: 10, yearly: 50000, noPan: 20, form: '140' },
  { key: 'technical', kind: 'tds', sec: '393(1) Table Sl. 6(iii)', old: '194J(a)', name: 'Fees for technical services, call centre', code: '1026', rate: 2, yearly: 50000, noPan: 20, form: '140' },
  { key: 'director', kind: 'tds', sec: '393(1) Table Sl. 6(iii)', old: '194J', name: 'Director’s fees and commission (not salary)', code: '1028', rate: 10, noPan: 20, form: '140' },
  { key: 'commission', kind: 'tds', sec: '393(1) Table Sl. 1(ii)', old: '194H', name: 'Commission or brokerage', code: '1006', rate: 2, yearly: 20000, noPan: 20, form: '140' },
  { key: 'insurance_comm', kind: 'tds', sec: '393(1) Table Sl. 1(i)', old: '194D', name: 'Insurance commission', code: '1005', rate: 10, rateInd: 2, yearly: 20000, noPan: 20, form: '140' },
  { key: 'rent_machinery', kind: 'tds', sec: '393(1) Table Sl. 2(ii)', old: '194I(a)', name: 'Rent of plant, machinery or equipment', code: '1008', rate: 2, single: 50000, noPan: 20, form: '140', note: 'Limit is ₹50,000 a month: one bill per month' },
  { key: 'rent_building', kind: 'tds', sec: '393(1) Table Sl. 2(ii)', old: '194I(b)', name: 'Rent of land, building or furniture', code: '1009', rate: 10, single: 50000, noPan: 20, form: '140', note: 'Limit is ₹50,000 a month: one bill per month' },
  { key: 'interest', kind: 'tds', sec: '393(1) Table Sl. 5(iii)', old: '194A', name: 'Interest (not by a bank)', code: '1022', rate: 10, yearly: 10000, noPan: 20, form: '140' },
  { key: 'perquisite', kind: 'tds', sec: '393(1) Table Sl. 8(iv)', old: '194R', name: 'Business perquisite or benefit', code: '1033', rate: 10, yearly: 20000, noPan: 20, form: '140' },
  { key: 'partner', kind: 'tds', sec: '393(3) Table Sl. 7', old: '194T', name: 'Salary, commission or interest to a partner', code: '1067', rate: 10, yearly: 20000, noPan: 20, form: '140' },
  { key: 'goods', kind: 'tds', sec: '393(1) Table Sl. 8(ii)', old: '194Q', name: 'Purchase of goods', code: '1031', rate: 0.1, excess: 5000000, noPan: 5, form: '140', note: 'Only if last year’s turnover was above ₹10 crore (setting), on purchases from the seller above ₹50 lakh in the year' },
  { key: 'scrap', kind: 'tcs', sec: '394(1) Table', old: '206C(1)', name: 'Sale of scrap', code: '1073', rate: 2, noPan: 5, form: '143' },
  { key: 'timber', kind: 'tcs', sec: '394(1) Table', old: '206C(1)', name: 'Sale of timber or forest produce', code: '1070', rate: 2, noPan: 5, form: '143' },
  { key: 'minerals', kind: 'tcs', sec: '394(1) Table', old: '206C(1)', name: 'Sale of coal, lignite or iron ore', code: '1074', rate: 2, noPan: 5, form: '143' },
  { key: 'tendu', kind: 'tcs', sec: '394(1) Table', old: '206C(1)', name: 'Sale of tendu leaves', code: '1069', rate: 2, noPan: 5, form: '143' },
  { key: 'liquor', kind: 'tcs', sec: '394(1) Table', old: '206C(1)', name: 'Sale of alcoholic liquor for human consumption', code: '1068', rate: 2, noPan: 5, form: '143' },
  { key: 'motor_vehicle', kind: 'tcs', sec: '394(1) Table', old: '206C(1F)', name: 'Sale of a motor vehicle above ₹10 lakh', code: '1075', rate: 1, single: 1000000, noPan: 5, form: '143', note: 'Limit is per vehicle sold: one vehicle per invoice' },
];
export const natureOf = (key: string | null | undefined, kind?: 'tds' | 'tcs') => NATURES.find(n => n.key === key && (!kind || n.kind === kind));
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Individuals and HUFs (4th character of the PAN P or H) have the lower rate where the Act gives one. */
export const isIndividual = (pan: string | null) => !!pan && ['P', 'H'].includes(pan[3]);

export type TdsCalc = { kind: 'tds' | 'tcs'; nature: string; name: string; sec: string; pay_code: string; amount_paid: number; base: number; rate: number; tax: number;
  pan: string | null; reason: string; cert_id: string | null; cert_base: number; note: string };

/** Work out TDS or TCS on one bill. excludeVoucher: the bill being changed, left out of the year's totals. */
export async function tdsFor(db: Db, c: string, o: { kind: 'tds' | 'tcs'; party_id: string; nature: string; amount: number; date: string; excludeVoucher?: string | null }): Promise<TdsCalc | null> {
  const n = natureOf(o.nature, o.kind); if (!n) throw new Bad(`Unknown ${o.kind.toUpperCase()} nature ${o.nature}`);
  if (n.key === 'goods' && String(await setting(db, c, 'tds.goods_purchase')) !== 'true') return null;
  const p = (await db.query(`select pan, name from ledger where id = $1 and company_id = $2`, [o.party_id, c])).rows[0]; if (!p) throw new Bad('Party not found');
  const pan = p.pan && PAN.test(p.pan) ? p.pan : null;
  const fy = (await db.query(`select starts_on, ends_on from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, o.date])).rows[0];
  if (!fy) throw new Bad('The date is outside the financial years of this company');
  const prior = (await db.query(`select coalesce(sum(e.amount_paid),0)::float paid, coalesce(sum(e.base),0)::float base from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted'
    where e.company_id = $1 and e.party_ledger_id = $2 and e.nature = $3 and e.kind = $4 and e.date between $5 and $6 and e.voucher_id is distinct from $7`,
    [c, o.party_id, n.key, o.kind, fy.starts_on, fy.ends_on, o.excludeVoucher ?? null])).rows[0];
  // Purchase of goods: the ₹50 lakh counts every purchase bill from the seller in the year, also ones entered before TDS was switched on.
  if (n.key === 'goods') prior.paid = (await db.query(`select coalesce(sum((v.doc->'totals'->>'taxable')::numeric),0)::float s from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'purchase' and v.status = 'posted' and v.doc is not null and v.date between $3 and $4 and v.id is distinct from $5`,
    [c, o.party_id, fy.starts_on, fy.ends_on, o.excludeVoucher ?? null])).rows[0].s;
  const amount = r2(o.amount); const yearTotal = r2(prior.paid + amount);
  let base = 0, reason = 'normal', note = '';
  const money = (x: number) => '₹' + x.toLocaleString('en-IN');
  if (n.excess != null) {
    base = r2(Math.min(amount, Math.max(0, yearTotal - n.excess)));
    if (!base) { reason = 'below_limit'; note = `${money(yearTotal)} this year from this party; tax only on the amount above ${money(n.excess)}`; }
    else if (base < amount) { reason = 'limit_crossed'; note = `Only the part above ${money(n.excess)} for the year`; }
  } else {
    const overSingle = n.single != null && amount > n.single, overYear = n.yearly != null && yearTotal > n.yearly;
    if (n.single == null && n.yearly == null) base = amount;
    else if (overYear) {
      const earlier = r2(Math.max(0, prior.paid - prior.base));   // earlier bills of the year on which nothing was deducted
      base = r2(amount + earlier); if (earlier) { reason = 'limit_crossed'; note = `Yearly limit ${money(n.yearly!)} crossed: includes ${money(earlier)} of earlier bills`; }
    } else if (overSingle) base = amount;
    else { reason = 'below_limit'; note = n.single != null && n.yearly != null ? `Below ${money(n.single)} a bill and ${money(n.yearly)} a year (${money(yearTotal)} so far)`
      : n.single != null ? `Not above ${money(n.single)}${n.key.startsWith('rent') ? ' for the month' : ''}` : `Below ${money(n.yearly!)} for the year (${money(yearTotal)} so far)`; }
  }
  const normal = isIndividual(pan) && n.rateInd != null ? n.rateInd : n.rate;
  let tax = 0, rate = normal, cert_id: string | null = null, cert_base = 0;
  if (base > 0) {
    if (!pan) { rate = n.kind === 'tds' ? Math.max(normal, n.noPan) : Math.max(normal * 2, n.noPan); tax = base * rate / 100; reason = 'no_pan'; note = `No valid PAN for ${p.name}: higher rate ${rate}%`; }
    else {
      const cert = (await db.query(`select t.id, t.cert_no, t.rate::float rate, t.limit_amount::float lim,
          (select coalesce(sum(e.cert_base),0) from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' where e.cert_id = t.id and e.voucher_id is distinct from $5)::float used
        from tds_cert t where t.company_id = $1 and t.party_ledger_id = $2 and t.nature = $3 and $4::date between t.valid_from and t.valid_to order by t.valid_from desc limit 1`,
        [c, o.party_id, n.key, o.date, o.excludeVoucher ?? null])).rows[0];
      const room = cert ? Math.max(0, r2(cert.lim - cert.used)) : 0;
      if (cert && room > 0) {
        const low = Math.min(base, room); cert_base = low; tax = low * cert.rate / 100 + (base - low) * normal / 100; cert_id = cert.id;
        rate = r2(tax / base * 100 * 100) / 100; reason = 'lower_cert';
        note = `Certificate ${cert.cert_no} at ${cert.rate}% on ${money(low)}` + (base > low ? `; ${normal}% on the rest (certificate limit used up)` : '');
      } else { tax = base * normal / 100; if (cert) note = `Certificate ${cert.cert_no} limit used up: normal rate`; }
    }
  }
  return { kind: o.kind, nature: n.key, name: n.name, sec: n.sec, pay_code: isIndividual(pan) && n.codeInd ? n.codeInd : n.code, amount_paid: amount, base, rate, tax: Math.round(tax), pan, reason, cert_id, cert_base, note };
}

/** Keep the entry with its voucher (one TDS or TCS entry per voucher). */
export async function recordTds(db: Db, c: string, voucherId: string, partyId: string, date: string, calc: TdsCalc | null, kind: 'tds' | 'tcs') {
  // Tax already paid to the government stays linked to its challan; the amount on the bill can then no longer change.
  const was = (await db.query(`select e.tax::float tax, e.challan_id, ch.bsr_code, ch.challan_no from tds_entry e
    left join tds_challan ch on ch.id = e.challan_id left join voucher cv on cv.id = ch.voucher_id
    where e.voucher_id = $1 and e.kind = $2 and cv.status = 'posted'`, [voucherId, kind])).rows[0];
  if (was && (calc?.tax ?? 0) !== was.tax) throw new Bad(`The ${kind.toUpperCase()} of ₹${was.tax} on this bill is already paid (challan ${was.bsr_code}/${was.challan_no}); it cannot change. Enter a separate adjustment instead`, 409);
  await db.query(`delete from tds_entry where voucher_id = $1 and kind = $2`, [voucherId, kind]);
  if (!calc) return;
  await db.query(`insert into tds_entry (company_id, voucher_id, kind, party_ledger_id, nature, pay_code, date, amount_paid, base, rate, tax, pan, reason, cert_id, cert_base, note, challan_id)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [c, voucherId, kind, partyId, calc.nature, calc.pay_code, date, calc.amount_paid, calc.base, calc.rate, calc.tax, calc.pan, calc.reason, calc.cert_id, calc.cert_base, calc.note || null, was?.challan_id ?? null]);
}

const iso = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export async function register(db: Db, c: string, q: any) {
  const from = iso(q.from) ? q.from : '1900-01-01', to = iso(q.to) ? q.to : '2999-12-31'; const kind = q.kind === 'tcs' ? 'tcs' : q.kind === 'tds' ? 'tds' : null;
  const rows = (await db.query(`select e.id, e.kind, e.nature, e.pay_code, to_char(e.date,'YYYY-MM-DD') date, e.amount_paid::float amount_paid, e.base::float base, e.rate::float rate, e.tax::float tax,
      e.pan, e.reason, e.note, l.name party, l.id party_id, v.id voucher_id, v.number, v.ref_no, c.cert_no
    from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' join ledger l on l.id = e.party_ledger_id left join tds_cert c on c.id = e.cert_id
    where e.company_id = $1 and e.date between $2 and $3 and ($4::text is null or e.kind = $4) order by e.date, v.number`, [c, from, to, kind])).rows
    .map((r: any) => ({ ...r, section: natureOf(r.nature)?.sec, nature_name: natureOf(r.nature)?.name }));
  const by = new Map<string, any>();
  for (const r of rows) { const k = r.kind + '|' + r.nature; const s = by.get(k) || { kind: r.kind, nature: r.nature, name: r.nature_name, section: r.section, count: 0, paid: 0, base: 0, tax: 0 };
    s.count++; s.paid = r2(s.paid + r.amount_paid); s.base = r2(s.base + r.base); s.tax = r2(s.tax + r.tax); by.set(k, s); }
  const tot = (k: string) => r2(rows.filter((r: any) => r.kind === k).reduce((s: number, r: any) => s + r.tax, 0));
  return { from, to, rows, summary: [...by.values()], tds: tot('tds'), tcs: tot('tcs'), no_pan: rows.filter((r: any) => r.reason === 'no_pan').length };
}

/** TDS-05: each party's year so far for each nature, against the limits. */
export async function partyLimits(db: Db, c: string, q: any) {
  const on = iso(q.on) ? q.on : new Date().toLocaleDateString('en-CA');
  const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') f, to_char(ends_on,'YYYY-MM-DD') t from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, on])).rows[0];
  if (!fy) throw new Bad('No financial year for that date');
  const parties = (await db.query(`select id, name, pan, tds_section, tcs_code from ledger where company_id = $1 and (tds_section is not null or tcs_code is not null) and is_active order by name`, [c])).rows;
  const used = (await db.query(`select e.party_ledger_id, e.kind, e.nature, sum(e.amount_paid)::float paid, sum(e.base)::float base, sum(e.tax)::float tax, count(*)::int n
    from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' where e.company_id = $1 and e.date between $2 and $3 group by 1,2,3`, [c, fy.f, fy.t])).rows;
  const rows: any[] = [];
  for (const p of parties) for (const key of [p.tds_section, p.tcs_code].filter(Boolean)) {
    const n = natureOf(key); if (!n) continue;
    const u = used.find((x: any) => x.party_ledger_id === p.id && x.nature === key) || { paid: 0, base: 0, tax: 0, n: 0 };
    const lim = n.excess ?? n.yearly ?? null;
    rows.push({ party_id: p.id, party: p.name, pan: p.pan, pan_ok: !!p.pan && PAN.test(p.pan), kind: n.kind, nature: key, name: n.name, section: n.sec, bills: u.n, paid: u.paid, base: u.base, tax: u.tax,
      limit: lim, single: n.single ?? null, left: lim != null ? r2(Math.max(0, lim - u.paid)) : null, crossed: lim != null ? u.paid > lim : !!u.paid,
      rate: isIndividual(p.pan) && n.rateInd != null ? n.rateInd : n.rate });
  }
  return { fy, rows };
}

export function registerTds(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/tds/natures', h(async () => NATURES));
  app.get('/api/tds/register', h(async (req) => register(db, companyOf(req), req.query)));
  app.get('/api/tds/limits', h(async (req) => partyLimits(db, companyOf(req), req.query)));
  app.get('/api/tds/certs', h(async (req) => (await db.query(`select t.id, t.party_ledger_id, l.name party, t.nature, t.cert_no, t.rate::float rate, to_char(t.valid_from,'YYYY-MM-DD') valid_from,
      to_char(t.valid_to,'YYYY-MM-DD') valid_to, t.limit_amount::float limit_amount,
      (select coalesce(sum(e.cert_base),0) from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' where e.cert_id = t.id)::float used
    from tds_cert t join ledger l on l.id = t.party_ledger_id where t.company_id = $1 order by t.valid_to desc, l.name`, [companyOf(req)])).rows));
  app.post('/api/tds/certs', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const p = (await db.query(`select id, name, pan from ledger where id = $1 and company_id = $2`, [b.party_id, c])).rows[0]; if (!p) throw new Bad('Choose the party');
    if (!p.pan || !PAN.test(p.pan)) throw new Bad(`${p.name} has no valid PAN; a certificate is issued against a PAN`);
    const n = natureOf(b.nature, 'tds'); if (!n) throw new Bad('Choose the nature of payment the certificate is for');
    const cert_no = str(b.cert_no, 40).toUpperCase(); if (!cert_no) throw new Bad('Enter the certificate number');
    const rate = num(b.rate); if (rate < 0 || rate >= (isIndividual(p.pan) && n.rateInd != null ? n.rateInd : n.rate)) throw new Bad('The certificate rate must be below the normal rate (0 for nil deduction)');
    if (!iso(b.valid_from) || !iso(b.valid_to) || b.valid_to < b.valid_from) throw new Bad('Enter the dates the certificate is valid for');
    const lim = num(b.limit_amount); if (lim <= 0) throw new Bad('Enter the amount the certificate covers');
    const dup = await db.query(`select 1 from tds_cert where company_id = $1 and cert_no = $2`, [c, cert_no]); if (dup.rowCount) throw new Bad('That certificate is already entered', 409);
    const r = (await db.query(`insert into tds_cert (company_id, party_ledger_id, nature, cert_no, rate, valid_from, valid_to, limit_amount) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [c, p.id, n.key, cert_no, rate, b.valid_from, b.valid_to, lim])).rows[0];
    await audit(db, req, 'tds_cert', r.id, 'insert', null, { party: p.name, nature: n.key, cert_no, rate, valid_from: b.valid_from, valid_to: b.valid_to, limit_amount: lim });
    return { id: r.id };
  }));
  app.delete('/api/tds/certs/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const used = (await db.query(`select count(*)::int n from tds_entry e join voucher v on v.id = e.voucher_id and v.status = 'posted' where e.cert_id = $1 and e.company_id = $2`, [req.params.id, c])).rows[0].n;
    if (used) throw new Bad(`The certificate is used on ${used} bill${used > 1 ? 's' : ''}; it cannot be removed`, 409);
    const r = await db.query(`delete from tds_cert where id = $1 and company_id = $2 returning cert_no`, [req.params.id, c]); if (!r.rowCount) throw new Bad('Not found', 404);
    await audit(db, req, 'tds_cert', req.params.id, 'delete', { cert_no: r.rows[0].cert_no }, null);
    return { ok: true };
  }));
}
