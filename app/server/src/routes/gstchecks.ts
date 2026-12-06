// GST-13 GST data-quality check (GQ01) and GST-09 GSTIN checks: what would make a return wrong or rejected,
// found before filing. Each check says how serious it is and how to fix it; nothing here changes data.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h } from './common.ts';
import { setting } from './settings.ts';
import { periodOf, normNo } from './gst.ts';
import { gstinProblem } from '../../../shared/gstin.ts';
import { notices } from './notices.ts';
import { rateMismatches } from './hsn.ts';
import { blockedCredits } from './blocked.ts';

type Db = pg.Pool | pg.PoolClient;
type Row = { ref: string; name: string; detail: string; go?: string; id?: string; inv?: boolean; bt?: string };
type Check = { code: string; area: 'Masters' | 'Entries' | 'Notices'; level: 'error' | 'warn'; title: string; fix: string; rows: Row[] };
const TAXLEDGER = `l.system_code ~ '^(cgst|sgst|igst|cess)_(out|in|rcm)$'`;
const POSTED = `v.status = 'posted' and not v.is_optional`;

export async function gstChecks(db: Db, c: string, q: any) {
  const p = periodOf(q); const out: Check[] = [];
  const add = (k: Omit<Check, 'rows'>, rows: Row[]) => out.push({ ...k, rows });
  const one = async (sql: string, args: unknown[] = []) => (await db.query(sql, [c, ...args])).rows;

  // ---------- Masters ----------
  const regs = await one(`select id, gstin, state_code from gst_registration where company_id = $1 order by gstin`);
  add({ code: 'own_gstin', area: 'Masters', level: 'error', title: 'Company GSTIN fails the check-character test', fix: 'Compare with the registration certificate. A GSTIN cannot be changed once added: add the right one on GS01 and move the branch and number series to it.' },
    regs.flatMap((r: any) => { const w = gstinProblem(r.gstin); return w ? [{ ref: r.gstin, name: 'Company registration', detail: w, go: 'GS01' }] : []; }));

  const parties = await one(`select l.id, l.name, l.gstin, l.state_code, l.gst_treatment, l.currency, g.code grp,
      (select count(*) from voucher v where v.party_ledger_id = l.id and v.doc is not null and v.date between $2 and $3 and ${POSTED})::int used
    from ledger l left join account_group g on g.id = l.group_id
    where l.company_id = $1 and l.is_active and (l.party_type is not null or g.code in ('sd','sc') or l.gstin is not null) order by l.name`, [p.from, p.to]);
  const used = (x: any) => x.used ? ` · ${x.used} invoice${x.used > 1 ? 's' : ''} this period` : '';
  add({ code: 'party_gstin', area: 'Masters', level: 'error', title: 'Party GSTIN fails the check-character test', fix: 'A mistyped GSTIN puts the buyer’s credit under someone else, and the portal rejects the invoice. Correct it on LD01 Ledgers from the party’s invoice or the GST portal search.' },
    parties.flatMap((x: any) => { const w = gstinProblem(x.gstin); return w ? [{ ref: x.gstin, name: x.name, detail: w + used(x), go: 'LD01', id: x.id }] : []; }));
  add({ code: 'party_type', area: 'Masters', level: 'warn', title: 'GST registration type does not fit the GSTIN', fix: 'A party with a GSTIN is Regular, Composition, SEZ or Deemed export; one without is Unregistered, Consumer or Overseas. Set the type on LD01.' },
    parties.flatMap((x: any) => {
      const t = x.gst_treatment;
      if (x.gstin && ['unregistered', 'consumer', 'overseas'].includes(t)) return [{ ref: x.gstin, name: x.name, detail: `Marked ${t} but has a GSTIN${used(x)}`, go: 'LD01', id: x.id }];
      if (!x.gstin && ['regular', 'composition', 'sez', 'deemed_export'].includes(t)) return [{ ref: '—', name: x.name, detail: `Marked ${t.replace('_', ' ')} but has no GSTIN: invoices go to B2C${used(x)}`, go: 'LD01', id: x.id }];
      return [];
    }));
  add({ code: 'party_state', area: 'Masters', level: 'warn', title: 'Party without a state', fix: 'The place of supply (and so CGST+SGST or IGST) comes from the party’s state. Set it on LD01; overseas parties need none.' },
    parties.filter((x: any) => !x.state_code && !x.gstin && !x.currency && x.gst_treatment !== 'overseas').map((x: any) => ({ ref: '—', name: x.name, detail: 'No state' + used(x), go: 'LD01', id: x.id })));

  const digits = Number(await setting(db, c, 'gst.hsn_digits') ?? 4) || 4;
  const items = await one(`select i.id, i.name, i.hsn, i.is_service,
      (select gst_rate::float from item_tax t where t.item_id = i.id and t.valid_from <= $3 order by valid_from desc limit 1) rate,
      (select count(*) from voucher_item vi join voucher v on v.id = vi.voucher_id where vi.item_id = i.id and v.date between $2 and $3 and ${POSTED})::int used
    from item i where i.company_id = $1 and i.is_active order by i.name`, [p.from, p.to]);
  const iu = (x: any) => x.used ? ` · on ${x.used} line${x.used > 1 ? 's' : ''} this period` : '';
  add({ code: 'item_hsn', area: 'Masters', level: 'error', title: `Items without HSN/SAC or with fewer than ${digits} digits`, fix: `Table 12 of GSTR-1 needs ${digits}-digit HSN (set by turnover on CO01 Settings; services use 6-digit SAC). Fill it on IT01 Items.` },
    items.filter((x: any) => !x.hsn || x.hsn.length < (x.is_service ? 6 : digits)).map((x: any) => ({ ref: x.hsn || '—', name: x.name, detail: (x.hsn ? `Only ${x.hsn.length} digits` : 'No HSN') + iu(x), go: 'IT01', id: x.id })));
  add({ code: 'item_rate', area: 'Masters', level: 'warn', title: 'Items without a GST rate', fix: 'With no rate the item is billed at nil tax. Set the rate (and the date it applies from) on IT01; use 0 for nil-rated or exempt goods.' },
    items.filter((x: any) => x.rate == null).map((x: any) => ({ ref: x.hsn || '—', name: x.name, detail: 'No rate as on ' + p.to + iu(x), go: 'IT01', id: x.id })));

  // ---------- Entries in the period ----------
  const noHsn = await one(`select v.id, v.number, to_char(v.date,'DD-MM-YYYY') d, count(*)::int n from voucher_item vi join voucher v on v.id = vi.voucher_id
    where v.company_id = $1 and v.date between $2 and $3 and ${POSTED} and (vi.hsn is null or vi.hsn = '') group by v.id order by v.date, v.number`, [p.from, p.to]);
  add({ code: 'item_rate_law', area: 'Masters', level: 'warn', title: 'Items whose GST rate differs from the rate in force for their HSN', fix: 'GST rates changed from 22-09-2025 (Notification 9/2025-CT(Rate)). Check the item: if the new rate applies, add it in Items with the date it applies from; old invoices keep their rate.' },
    (await rateMismatches(db, c)).map((x: any) => ({ ref: x.hsn, name: x.name, detail: `Charged ${x.rate}%; ${x.notification} lists ${x.expected}% for ${x.desc}${x.note ? ` (${x.note})` : ''}`, go: 'IT01', id: x.id })));
  add({ code: 'line_hsn', area: 'Entries', level: 'error', title: 'Invoice lines with no HSN', fix: 'These lines cannot go into the HSN summary. Add the HSN to the item, then open the invoice and save it again.' },
    noHsn.map((x: any) => ({ ref: x.number, name: x.d, detail: `${x.n} line${x.n > 1 ? 's' : ''} without HSN`, id: x.id, inv: true })));

  const itc = await one(`select v.id, v.number, v.ref_no, to_char(v.date,'DD-MM-YYYY') d, v.doc->'party'->>'name' party,
      sum(vi.cgst + vi.sgst + vi.igst + vi.cess)::float tax
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id
    where v.company_id = $1 and v.date between $2 and $3 and ${POSTED} and vt.base_type = 'purchase' and v.doc is not null
      and coalesce(v.doc->'party'->>'gstin','') = '' and vi.itc <> 'blocked' and not vi.rcm
    group by v.id having sum(vi.cgst + vi.sgst + vi.igst + vi.cess) <> 0 order by v.date, v.number`, [p.from, p.to]);
  add({ code: 'itc_no_gstin', area: 'Entries', level: 'error', title: 'Input credit taken on bills from suppliers with no GSTIN', fix: 'Credit needs a tax invoice carrying the supplier’s GSTIN (section 16(2)). Add the supplier’s GSTIN on LD01 if they are registered; if not, they should not charge GST: correct the bill.' },
    itc.map((x: any) => ({ ref: x.number, name: x.party, detail: `Bill ${x.ref_no} of ${x.d}: ₹${x.tax.toFixed(2)} tax claimed`, id: x.id, inv: true })));

  const bills = await one(`select v.id, v.number, v.ref_no, to_char(v.date,'DD-MM-YYYY') d, v.party_ledger_id, l.name party, v.doc is not null doc from voucher v
    join voucher_type vt on vt.id = v.voucher_type_id join ledger l on l.id = v.party_ledger_id
    where v.company_id = $1 and vt.base_type = 'purchase' and v.status <> 'cancelled' and v.ref_no is not null
      and v.date between (select starts_on from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on) and $3 order by v.date, v.number`, [p.from, p.to]);
  const seen = new Map<string, any[]>(); for (const b of bills) { const k = b.party_ledger_id + '|' + normNo(b.ref_no); seen.set(k, [...(seen.get(k) || []), b]); }
  add({ code: 'itc_blocked', area: 'Entries', level: 'error', title: 'Input credit taken on purchases where it is blocked (section 17(5))', fix: 'Food, cars, club fees, gifts, holiday travel and building works on your own account do not give credit unless an exception applies. Mark the item as blocked credit (the tax goes to cost) or reverse the credit in GSTR-3B 4(B)(1).' },
    (await blockedCredits(db, c, p.from, p.to)).map((x: any) => ({ ref: x.number, name: x.party || x.what, detail: `${x.what}: ${x.title}, section ${x.sec}; credit ₹${x.tax.toLocaleString('en-IN')}`, id: x.voucher_id, inv: true })));
  add({ code: 'dup_bill', area: 'Entries', level: 'error', title: 'Same supplier bill entered twice', fix: 'The bill numbers differ only in punctuation or leading zeros (e.g. KD/12 and KD-0012). Cancel the extra entry so credit is not claimed twice.' },
    [...seen.values()].filter(g => g.length > 1).map(g => ({ ref: g.map(b => b.number).join(', '), name: g[0].party, detail: 'Bills ' + g.map(b => `${b.ref_no} (${b.d})`).join(' and '), id: g[1].id, inv: !!g[1].doc, bt: 'purchase' })));

  const plain = await one(`select v.id, v.number, to_char(v.date,'DD-MM-YYYY') d, vt.name type, vt.base_type bt, string_agg(distinct l.name, ', ') ledgers,
      sum(coalesce(vl.dr,0) - coalesce(vl.cr,0))::float amt
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id join ledger l on l.id = vl.ledger_id
    where v.company_id = $1 and v.date between $2 and $3 and ${POSTED} and v.doc is null and ${TAXLEDGER}
      and not exists (select 1 from gst_setoff so where so.voucher_id = v.id) group by v.id, vt.name, vt.base_type order by v.date, v.number`, [p.from, p.to]);
  add({ code: 'plain_gst', area: 'Entries', level: 'warn', title: 'Plain vouchers posting to GST ledgers', fix: 'Returns are built from invoices, debit and credit notes; these entries change the GST ledgers but are not in GSTR-1 or 3B, so books and returns differ. Use SI01/PI01 or a note instead, or keep them only for genuine adjustments (e.g. interest, reversals) and note them in the return.' },
    plain.map((x: any) => ({ ref: x.number, name: x.type + ' · ' + x.d, detail: x.ledgers, id: x.id, bt: x.bt })));

  const late = await one(`select v.id, v.number, to_char(v.date,'DD-MM-YYYY') d, v.status, so.period, sv.number setoff from gst_setoff so
    join voucher sv on sv.id = so.voucher_id and sv.status = 'posted'
    join voucher v on v.company_id = so.company_id and to_char(v.date,'YYYY-MM') = so.period and v.doc is not null and v.id <> sv.id
    where so.company_id = $1 and so.period between to_char($2::date,'YYYY-MM') and to_char($3::date,'YYYY-MM') and greatest(v.created_at, v.updated_at) > sv.created_at
    order by v.date, v.number`, [p.from, p.to]);
  add({ code: 'after_setoff', area: 'Entries', level: 'error', title: 'Entries added or changed after the month’s set-off was posted', fix: 'The return for that month is treated as filed. Report the change as an amendment in the next GSTR-1 and adjust in the next 3B; or cancel the set-off on JV01, re-check and post it again if the return is not yet filed.' },
    late.map((x: any) => ({ ref: x.number, name: x.d, detail: `${x.status === 'cancelled' ? 'Cancelled' : 'Entered or edited'} after set-off ${x.setoff} for ${x.period}`, id: x.id, inv: true })));

  const moved = await one(`select v.id, v.number, to_char(v.date,'DD-MM-YYYY') d, l.name party, v.doc->'party'->>'gstin' on_bill, l.gstin now from voucher v join ledger l on l.id = v.party_ledger_id
    where v.company_id = $1 and v.date between $2 and $3 and ${POSTED} and v.doc is not null and coalesce(v.doc->'party'->>'gstin','') <> coalesce(l.gstin,'') order by v.date, v.number`, [p.from, p.to]);
  add({ code: 'gstin_changed', area: 'Entries', level: 'warn', title: 'Party GSTIN changed after the invoice was made', fix: 'Returns use the GSTIN printed on the invoice. If the old one was wrong, open the invoice and save it again to pick up the new GSTIN (and send the party the corrected copy).' },
    moved.map((x: any) => ({ ref: x.number, name: x.party, detail: `On invoice ${x.on_bill || 'none'}, ledger now ${x.now || 'none'} (${x.d})`, id: x.id, inv: true })));

  const rej = new Map((await one(`select doc_key, reason from ims_action where company_id = $1 and action = 'reject'`)).map((x: any) => [x.doc_key, x.reason]));
  const inBooks = rej.size ? await one(`select v.id, v.number, v.ref_no, to_char(v.date,'DD-MM-YYYY') d, v.doc->'party'->>'gstin' ctin, v.doc->'party'->>'name' party from voucher v
    join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.date between $2 and $3 and ${POSTED} and vt.base_type = 'purchase' and v.doc is not null order by v.date, v.number`, [p.from, p.to]) : [];
  add({ code: 'ims_rejected', area: 'Entries', level: 'error', title: 'Bills in the books that you rejected in IMS', fix: 'A rejected bill gives no credit in GSTR-2B. Cancel the bill if it is not yours, or change the IMS action on IM01 to accept it.' },
    inBooks.filter((x: any) => rej.has(`bill|${x.ctin}|${normNo(x.ref_no)}`)).map((x: any) => ({ ref: x.number, name: x.party, detail: `Bill ${x.ref_no} of ${x.d}: rejected (${rej.get(`bill|${x.ctin}|${normNo(x.ref_no)}`)})`, id: x.id, inv: true })));

  const nt = (await notices(db, c)).notices.filter((n: any) => n.urgent);
  add({ code: 'notice_due', area: 'Notices', level: 'error', title: 'GST notices due within 7 days or overdue', fix: 'A notice not answered in time can lead to an order without hearing you, or cancellation of registration. Reply on the portal, or ask for more time, and record it on NT01.' },
    nt.map((n: any) => ({ ref: `${n.form} ${n.ref_no}`, name: n.subject, detail: `${n.state} (${n.due_on.split('-').reverse().join('-')})${n.owner_name ? ' · with ' + n.owner_name : ''}`, go: 'NT01' })));

  const errors = out.filter(k => k.level === 'error').reduce((s, k) => s + k.rows.length, 0), warnings = out.filter(k => k.level === 'warn').reduce((s, k) => s + k.rows.length, 0);
  return { from: p.from, to: p.to, period: p.label, hsn_digits: digits, checks: out, errors, warnings, clean: !errors && !warnings };
}

export function registerGstChecks(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/checks', h(async (req) => gstChecks(db, companyOf(req), req.query)));
}
