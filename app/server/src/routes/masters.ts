// Accounting masters: account groups, ledgers (incl. parties and banks), cost centres.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, num, GSTIN, PAN, h } from './common.ts';
import { natureOf } from './tds.ts';
import { gstinProblem } from '../../../shared/gstin.ts';

export function registerMasters(app: FastifyInstance, db: pg.Pool) {
  // ---------- groups ----------
  app.get('/api/groups', h(async (req) => (await db.query(`
    select g.id, g.code, g.name, g.parent_id, p.name parent, g.nature, g.affects_gross, g.schedule3, g.is_fixed,
      (select count(*)::int from ledger l where l.group_id = g.id) ledgers
    from account_group g left join account_group p on p.id = g.parent_id where g.company_id = $1 order by g.sort, g.name`, [companyOf(req)])).rows));

  app.post('/api/groups', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const name = str(req.body?.name, 80); if (!name) throw new Bad('Group name is needed');
    const parent = (await db.query('select * from account_group where id = $1 and company_id = $2', [req.body?.parent_id, c])).rows[0];
    if (!parent) throw new Bad('Choose the group it falls under');
    const r = (await db.query(`insert into account_group (company_id, name, parent_id, nature, affects_gross, schedule3, sort)
      values ($1,$2,$3,$4,$5,$6,$7) returning *`, [c, name, parent.id, parent.nature, parent.affects_gross, parent.schedule3, parent.sort + 1])).rows[0];
    await audit(db, req, 'account_group', r.id, 'insert', null, r);
    return r;
  }));

  app.put('/api/groups/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const g = (await db.query('select * from account_group where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!g) throw new Bad('No such group', 404);
    const name = str(req.body?.name, 80); if (!name) throw new Bad('Group name is needed');
    const r = (await db.query('update account_group set name = $2 where id = $1 returning *', [g.id, name])).rows[0];
    await audit(db, req, 'account_group', g.id, 'update', g, r);
    return r;
  }));

  app.delete('/api/groups/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const g = (await db.query('select * from account_group where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!g) throw new Bad('No such group', 404);
    if (g.is_fixed) throw new Bad('Fixed groups of the chart of accounts cannot be deleted', 409);
    const used = (await db.query('select (select count(*) from ledger where group_id = $1) + (select count(*) from account_group where parent_id = $1) n', [g.id])).rows[0].n;
    if (+used) throw new Bad('Move its ledgers and sub-groups first', 409);
    await db.query('delete from account_group where id = $1', [g.id]);
    await audit(db, req, 'account_group', g.id, 'delete', g, null);
    return { ok: true };
  }));

  // ---------- ledgers ----------
  app.get('/api/ledgers', h(async (req) => {
    const c = companyOf(req);
    const fy = (await db.query('select starts_on, ends_on from fiscal_year where company_id = $1 order by starts_on desc limit 1', [c])).rows[0];
    return (await db.query(`
      select l.id, l.name, l.alias, l.system_code, l.group_id, g.name group_name, g.code group_code, g.nature, l.opening_balance::float opening,
        l.party_type, l.gstin, l.pan, l.tds_section, l.tcs_code, l.state_code, l.gst_treatment, l.is_bill_wise, l.credit_days, l.is_active, nullif(l.currency,'INR') currency, l.opening_fx::float opening_fx, l.msme_type, l.udyam_no, l.price_list_id, l.salesman_id, l.beat_id, l.credit_limit::float credit_limit, l.interest_rate::float interest_rate, l.interest_grace, coalesce(tb.closing, l.opening_balance)::float closing,
        (select count(*)::int from voucher_line vl where vl.ledger_id = l.id) entries
      from ledger l left join account_group g on g.id = l.group_id
      left join trial_balance($1, $2, $3) tb on tb.ledger_id = l.id
      where l.company_id = $1 and ($4 = '' or l.name ilike '%' || $4 || '%' or coalesce(l.alias,'') ilike '%' || $4 || '%')
      order by g.sort nulls first, l.name`, [c, fy.starts_on, fy.ends_on, str(req.query?.q, 60)])).rows;
  }));

  app.get('/api/ledgers/:id', h(async (req) => {
    const r = (await db.query('select *, opening_balance::float opening from ledger where id = $1 and company_id = $2', [req.params.id, companyOf(req)])).rows[0];
    if (!r) throw new Bad('No such ledger', 404); return r;
  }));

  // GST-09: a GSTIN whose check character does not fit is saved (test and old data have them) but flagged.
  const withWarnings = (r: any) => { const w = gstinProblem(r.gstin); return w ? { ...r, warnings: ['GSTIN: ' + w] } : r; };

  const ledgerInput = async (c: string, b: any, oldGstin: string | null = null) => {
    const name = str(b?.name, 120); if (!name) throw new Bad('Ledger name is needed');
    const group = (await db.query('select id, nature from account_group where id = $1 and company_id = $2', [b?.group_id, c])).rows[0];
    if (!group) throw new Bad('Choose the group for this ledger');
    const gstin = str(b?.gstin, 15).toUpperCase() || null;
    if (gstin && !GSTIN.test(gstin)) throw new Bad('GSTIN is not in the right format (15 characters, e.g. 27AABCS1234F1Z5)');
    let state = str(b?.state_code, 2) || null;
    if (gstin) { if (state && state !== gstin.slice(0, 2)) throw new Bad(`State does not match the GSTIN (GSTIN is for state ${gstin.slice(0, 2)})`); state = gstin.slice(0, 2); }
    const pan = str(b?.pan, 10).toUpperCase() || (gstin ? gstin.slice(2, 12) : null);
    if (pan && !PAN.test(pan)) throw new Bad('PAN is not in the right format (e.g. AABCS1234F)');
    if (gstin && pan && gstin.slice(2, 12) !== pan) throw new Bad('PAN does not match the GSTIN');
    // BUG-12: a new or changed GSTIN must pass the check character; old records copied as they are can be kept with accept_gstin.
    const bad = gstin && gstin !== oldGstin ? gstinProblem(gstin) : null;
    if (bad && b?.accept_gstin !== true) throw new Bad(`GSTIN ${gstin}: ${bad}. Check it on the GST portal (Search Taxpayer); if it is right as printed on the party's bill, tick "Save with this GSTIN".`, 422);
    const amt = num(b?.opening);
    const opening = String(b?.opening_dc || 'Dr') === 'Cr' ? -Math.abs(amt) : Math.abs(amt);
    const pt = ['customer', 'supplier', 'both'].includes(b?.party_type) ? b.party_type : null;
    const gt = ['regular', 'composition', 'unregistered', 'consumer', 'sez', 'overseas', 'deemed_export'].includes(b?.gst_treatment) ? b.gst_treatment : (gstin ? 'regular' : null);
    const credit_days = b?.credit_days === '' || b?.credit_days == null ? null : Math.max(0, Math.round(+b.credit_days));
    const interest_rate = b?.interest_rate === '' || b?.interest_rate == null ? null : +b.interest_rate;
    if (interest_rate != null && !(interest_rate >= 0 && interest_rate <= 60)) throw new Bad('Interest rate must be from 0 to 60% a year');
    const interest_grace = b?.interest_grace === '' || b?.interest_grace == null ? null : Math.max(0, Math.min(365, Math.round(+b.interest_grace) || 0));
    const credit_limit = b?.credit_limit === '' || b?.credit_limit == null ? null : num(b.credit_limit);
    const msme_type = ['micro', 'small', 'medium'].includes(b?.msme_type) ? b.msme_type : null;
    const udyam_no = str(b?.udyam_no, 19).toUpperCase() || null;
    const msme_activity = msme_type && ['manufacturing', 'services', 'trading'].includes(b?.msme_activity) ? b.msme_activity : null;
    if (udyam_no && !/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(udyam_no)) throw new Bad('Udyam number looks like UDYAM-MH-26-0012345');
    const contact = b?.contact && typeof b.contact === 'object' ? { ...b.contact } : {};
    for (const k of Object.keys(contact)) if (typeof contact[k] === 'string') contact[k] = contact[k].trim();
    if (contact.pin && !/^[1-9][0-9]{5}$/.test(contact.pin)) throw new Bad('PIN code has 6 digits and does not start with 0');
    const currency = str(b?.currency, 3).toUpperCase() || null;
    if (currency && !(await db.query('select 1 from currency where code = $1', [currency])).rowCount) throw new Bad('Unknown currency ' + currency);
    const opening_fx = currency && currency !== 'INR' ? (String(b?.opening_dc || 'Dr') === 'Cr' ? -Math.abs(num(b?.opening_fx)) : Math.abs(num(b?.opening_fx))) : 0;
    // TDS nature (on bills from this party) and TCS nature (on invoices to it): only changed when the form sends them.
    const tax: any = {};
    if (b && 'tds_section' in b) { tax.tds_section = str(b.tds_section, 30) || null; if (tax.tds_section && !natureOf(tax.tds_section, 'tds')) throw new Bad('Choose the TDS nature of payment from the list'); }
    if (b && 'tcs_code' in b) { tax.tcs_code = str(b.tcs_code, 30) || null; if (tax.tcs_code && !natureOf(tax.tcs_code, 'tcs')) throw new Bad('Choose the TCS nature from the list'); }
    // Price list: only changed when the form sends it, so older screens do not clear it.
    const plist = b && 'price_list_id' in b ? { price_list_id: b.price_list_id || null } : {};
    if (plist.price_list_id && !(await db.query('select 1 from price_list where id = $1 and company_id = $2', [plist.price_list_id, c])).rowCount) throw new Bad('Choose a price list of this company');
    // SAL-12: the customer's own salesman (else its beat's); only changed when sent.
    const smn = b && 'salesman_id' in b ? { salesman_id: b.salesman_id || null } : {};
    if (smn.salesman_id && !(await db.query('select 1 from salesman where id = $1 and company_id = $2', [smn.salesman_id, c])).rowCount) throw new Bad('Choose a salesman of this company');
    return { ...plist, ...smn, ...tax, currency: currency === 'INR' ? null : currency, opening_fx, msme_type, udyam_no, msme_activity, name, alias: str(b?.alias, 60) || null, group_id: group.id, opening_balance: opening, is_bill_wise: !!b?.is_bill_wise, party_type: pt,
      gstin, state_code: state, pan, gst_treatment: gt, credit_days, credit_limit, interest_rate, interest_grace, cost_centres_on: !!b?.cost_centres_on,
      contact, bank: b?.bank && typeof b.bank === 'object' ? b.bank : null };
  };

  app.post('/api/ledgers', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const v = await ledgerInput(c, req.body);
    const cols = Object.keys(v);
    const r = (await db.query(`insert into ledger (company_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')}) returning *`, [c, ...Object.values(v)])).rows[0];
    await audit(db, req, 'ledger', r.id, 'insert', null, r);
    return withWarnings(r);
  }));

  app.put('/api/ledgers/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const old = (await db.query('select * from ledger where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!old) throw new Bad('No such ledger', 404);
    const v: Record<string, unknown> = await ledgerInput(c, req.body, old.gstin);
    if ((v.currency ?? null) !== (old.currency === 'INR' ? null : old.currency ?? null) && (await db.query('select 1 from voucher_line where ledger_id = $1 limit 1', [old.id])).rowCount)
      throw new Bad('The currency of a ledger cannot change once it has entries');
    if (old.system_code) { v.name = old.name; if (old.system_code === 'pl') v.group_id = null; }   // Numera's own ledgers keep name and place
    const cols = Object.keys(v);
    const r = (await db.query(`update ledger set ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() where id = $1 returning *`, [old.id, ...Object.values(v)])).rows[0];
    await audit(db, req, 'ledger', old.id, 'update', old, r);
    return withWarnings(r);
  }));

  app.delete('/api/ledgers/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const old = (await db.query('select * from ledger where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!old) throw new Bad('No such ledger', 404);
    if (old.system_code) throw new Bad('Numera needs this ledger; it cannot be deleted', 409);
    const n = +(await db.query('select count(*) n from voucher_line where ledger_id = $1', [old.id])).rows[0].n;
    if (n) throw new Bad(`It has ${n} entries. Mark it inactive instead.`, 409);
    await db.query('delete from ledger where id = $1', [old.id]);
    await audit(db, req, 'ledger', old.id, 'delete', old, null);
    return { ok: true };
  }));

  // Opening balances must agree: total debit = total credit (difference shown, as Tally does)
  app.get('/api/ledgers-opening-check', h(async (req) => {
    const r = (await db.query(`select coalesce(sum(greatest(opening_balance,0)),0)::float dr, coalesce(sum(greatest(-opening_balance,0)),0)::float cr from ledger where company_id = $1`, [companyOf(req)])).rows[0];
    return { ...r, difference: Math.round((r.dr - r.cr) * 100) / 100 };
  }));

  // ---------- cost centres ----------
  app.get('/api/cost-centres', h(async (req) => (await db.query(`
    select cc.id, cc.name, cc.parent_id, p.name parent, cat.name category, cc.category_id, cc.is_job, cc.job_status, cc.job_budget::float, cc.job_value::float, cc.customer_ledger_id,
      to_char(cc.starts_on,'YYYY-MM-DD') starts_on, to_char(cc.closed_on,'YYYY-MM-DD') closed_on, cc.notes
    from cost_centre cc left join cost_centre p on p.id = cc.parent_id left join cost_category cat on cat.id = cc.category_id
    where cc.company_id = $1 order by cc.name`, [companyOf(req)])).rows));

  app.post('/api/cost-centres', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const name = str(req.body?.name, 80); if (!name) throw new Bad('Cost centre name is needed');
    const catName = str(req.body?.category, 60) || 'Primary Cost Category';
    const cat = req.body?.category_id ? (await db.query('select id from cost_category where id = $1 and company_id = $2', [req.body.category_id, c])).rows[0]?.id : (await db.query(`insert into cost_category (company_id, name) values ($1,$2) on conflict (company_id, name) do update set name = excluded.name returning id`, [c, catName])).rows[0].id;
    if (!cat) throw new Bad('Choose a category of this company');
    const parent = req.body?.parent_id ? (await db.query('select id from cost_centre where id = $1 and company_id = $2', [req.body.parent_id, c])).rows[0]?.id : null;
    if ((await db.query('select 1 from cost_centre where company_id = $1 and lower(name) = lower($2)', [c, name])).rowCount) throw new Bad(`There is already a cost centre called ${name}`, 409);
    const b = req.body || {}; const nn = (v: unknown) => v === '' || v == null ? null : Math.round(Number(v) * 100) / 100;
    const r = (await db.query(`insert into cost_centre (company_id, category_id, parent_id, name, is_job, job_budget, job_value, customer_ledger_id, starts_on, notes)
      values ($1,$2,$3,$4,$5,$6,$7,(select id from ledger where id::text = $8 and company_id = $1),$9,$10) returning *`,
      [c, cat, parent, name, !!b.is_job, nn(b.job_budget), nn(b.job_value), b.customer_ledger_id || null, /^\d{4}-\d{2}-\d{2}$/.test(b.starts_on || '') ? b.starts_on : null, str(b.notes, 500) || null])).rows[0];
    await audit(db, req, 'cost_centre', r.id, 'insert', null, r);
    return r;
  }));

  app.delete('/api/cost-centres/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const old = (await db.query('select * from cost_centre where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!old) throw new Bad('No such cost centre', 404);
    if ((await db.query('select 1 from cost_allocation where cost_centre_id = $1 limit 1', [old.id])).rowCount) throw new Bad(`${old.name} is used in entries; it cannot be deleted`, 409);
    if ((await db.query('select 1 from cost_centre where parent_id = $1 limit 1', [old.id])).rowCount) throw new Bad(`Move the cost centres under ${old.name} first`, 409);
    await db.query('delete from cost_centre where id = $1', [old.id]);
    await audit(db, req, 'cost_centre', old.id, 'delete', old, null);
    return { ok: true };
  }));

  app.get('/api/states', h(async () => (await db.query('select code, name from state where is_active order by name')).rows));
}
