// Company setup masters: GST registrations (GSTINs), branches, number series.
import type { FastifyInstance } from 'fastify';
import { gstinProblem } from '../../../shared/gstin.ts';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, GSTIN, h } from './common.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const REG = ['regular', 'composition', 'sez_unit', 'sez_developer', 'isd', 'tds', 'tcs', 'casual', 'nrtp'];

export function registerSetup(app: FastifyInstance, db: pg.Pool) {
  const owner = (req: any) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can change company setup', 403); };

  // ---------- GST registrations ----------
  app.get('/api/gst-registrations', h(async (req) => (await db.query(`select g.*, to_char(valid_from,'YYYY-MM-DD') valid_from, to_char(valid_to,'YYYY-MM-DD') valid_to, s.name state
    from gst_registration g left join state s on s.code = g.state_code where company_id = $1 order by gstin`, [companyOf(req)])).rows));

  const regInput = (b: any) => {
    const gstin = str(b?.gstin, 15).toUpperCase(); if (!GSTIN.test(gstin)) throw new Bad('GSTIN is not in the right format (15 characters, e.g. 27AABCS1234F1Z5)');
    if (!isDate(b?.valid_from)) throw new Bad('Give the date the registration is effective from');
    const reg_type = REG.includes(b?.reg_type) ? b.reg_type : 'regular';
    return { gstin, state_code: gstin.slice(0, 2), reg_type, legal_name: str(b?.legal_name, 120) || null, trade_name: str(b?.trade_name, 120) || null,
      return_freq: b?.return_freq === 'qrmp' ? 'qrmp' : 'monthly', einvoice_on: !!b?.einvoice_on, valid_from: b.valid_from, valid_to: isDate(b?.valid_to) ? b.valid_to : null };
  };
  app.post('/api/gst-registrations', h(async (req) => {
    owner(req); const c = companyOf(req); const v = regInput(req.body);
    const pan = (await db.query(`select coalesce((select substring(gstin, 3, 10) from gst_registration where company_id = $1 limit 1), '') p`, [c])).rows[0].p;
    if (pan && pan !== v.gstin.slice(2, 12)) throw new Bad('All GSTINs of a company share its PAN; this GSTIN has a different PAN');
    const cols = Object.keys(v);
    const r = (await db.query(`insert into gst_registration (company_id, ${cols.join(',')}) values ($1, ${cols.map((_, i) => '$' + (i + 2)).join(',')}) returning *`, [c, ...Object.values(v)])).rows[0];
    await audit(db, req, 'gst_registration', r.id, 'insert', null, r);
    const w = gstinProblem(r.gstin); return w ? { ...r, warnings: ['GSTIN: ' + w + '. A GSTIN cannot be changed once added, so check it against the registration certificate'] } : r;
  }));
  app.put('/api/gst-registrations/:id', h(async (req) => {
    owner(req); const c = companyOf(req);
    const old = (await db.query('select * from gst_registration where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such registration', 404);
    const v = regInput(req.body); if (v.gstin !== old.gstin) throw new Bad('A GSTIN cannot be changed once added; add a new registration instead', 409);
    const r = (await db.query(`update gst_registration set reg_type=$2, legal_name=$3, trade_name=$4, return_freq=$5, einvoice_on=$6, valid_from=$7, valid_to=$8 where id=$1 returning *`,
      [old.id, v.reg_type, v.legal_name, v.trade_name, v.return_freq, v.einvoice_on, v.valid_from, v.valid_to])).rows[0];
    await audit(db, req, 'gst_registration', old.id, 'update', old, r); return r;
  }));

  // ---------- Company profile (names, PAN, address: printed on invoices, needed for e-invoices and e-way bills) ----------
  app.get('/api/company/profile', h(async (req) => (await db.query(`select c.id, c.name, c.legal_name, c.constitution, c.pan, c.cin, c.llpin, c.iec, c.state_code, s.name state, c.address, c.phone, c.email
    from company c left join state s on s.code = c.state_code where c.id = $1`, [companyOf(req)])).rows[0]));
  app.put('/api/company/profile', h(async (req) => {
    owner(req); const c = companyOf(req); const b = req.body || {};
    const old = (await db.query('select * from company where id = $1', [c])).rows[0];
    const name = str(b.name, 120); if (!name) throw new Bad('Enter the company name');
    const pan = str(b.pan, 10).toUpperCase() || null; if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) throw new Bad('PAN is not in the right format (e.g. AABCS1234F)');
    const gpan = (await db.query(`select substring(gstin, 3, 10) p from gst_registration where company_id = $1 limit 1`, [c])).rows[0]?.p;
    if (pan && gpan && pan !== gpan) throw new Bad(`PAN does not match the company’s GSTIN (${gpan})`);
    const a = b.address && typeof b.address === 'object' ? b.address : {};
    const address = { line1: str(a.line1, 100), line2: str(a.line2, 100), city: str(a.city, 50), pin: str(a.pin, 6) };
    if (address.pin && !/^[1-9][0-9]{5}$/.test(address.pin)) throw new Bad('PIN code has 6 digits and does not start with 0');
    const email = str(b.email, 100) || null; if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('Email is not in the right format');
    const iec = str(b.iec, 10).toUpperCase() || null; if (iec && !/^[A-Z0-9]{10}$/.test(iec)) throw new Bad('IEC has 10 letters or digits (usually the PAN)');
    const r = (await db.query(`update company set name = $2, legal_name = $3, pan = $4, cin = $5, address = $6, phone = $7, email = $8, iec = $9 where id = $1 returning id, name, legal_name, pan, cin, address, phone, email, iec`,
      [c, name, str(b.legal_name, 120) || null, pan, str(b.cin, 21).toUpperCase() || null, address, str(b.phone, 20) || null, email, iec])).rows[0];
    await audit(db, req, 'company', c, 'update', old, r); return r;
  }));

  // ---------- Branches ----------
  app.get('/api/branches', h(async (req) => (await db.query(`select b.*, g.gstin, s.name state,
      (select count(*)::int from voucher v where v.branch_id = b.id) vouchers from branch b left join gst_registration g on g.id = b.gst_registration_id left join state s on s.code = b.state_code
    where b.company_id = $1 order by b.is_head_office desc, b.name`, [companyOf(req)])).rows));
  const branchInput = async (c: string, b: any) => {
    const code = str(b?.code, 12).toUpperCase(), name = str(b?.name, 80); if (!code || !name) throw new Bad('Branch code and name are needed');
    let gst: any = null;
    if (b?.gst_registration_id) { gst = (await db.query('select id, state_code from gst_registration where id = $1 and company_id = $2', [b.gst_registration_id, c])).rows[0]; if (!gst) throw new Bad('Choose a GSTIN of this company'); }
    const state = str(b?.state_code, 2) || gst?.state_code || null;
    if (gst && state !== gst.state_code) throw new Bad(`The branch is in state ${state} but the GSTIN is for state ${gst.state_code}`);
    return { code, name, state_code: state, gst_registration_id: gst?.id ?? null, address: b?.address && typeof b.address === 'object' ? b.address : {} };
  };
  app.post('/api/branches', h(async (req) => {
    owner(req); const c = companyOf(req); const v = await branchInput(c, req.body);
    const r = (await db.query(`insert into branch (company_id, code, name, state_code, gst_registration_id, address) values ($1,$2,$3,$4,$5,$6) returning *`, [c, v.code, v.name, v.state_code, v.gst_registration_id, v.address])).rows[0];
    await audit(db, req, 'branch', r.id, 'insert', null, r); return r;
  }));
  app.put('/api/branches/:id', h(async (req) => {
    owner(req); const c = companyOf(req);
    const old = (await db.query('select * from branch where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such branch', 404);
    const v = await branchInput(c, req.body);
    const r = (await db.query(`update branch set code=$2, name=$3, state_code=$4, gst_registration_id=$5, address=$6 where id=$1 returning *`, [old.id, v.code, v.name, v.state_code, v.gst_registration_id, v.address])).rows[0];
    await audit(db, req, 'branch', old.id, 'update', old, r); return r;
  }));

  // ---------- Number series ----------
  app.get('/api/number-series', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`select s.id, s.voucher_type_id, vt.name type, vt.base_type, s.branch_id, b.name branch, s.gst_registration_id, g.gstin, s.prefix, s.suffix, s.pad, s.reset_yearly, s.is_default,
        coalesce((select n.next_no from number_counter n join fiscal_year f on f.id = n.fiscal_year_id where n.series_id = s.id and current_date between f.starts_on and f.ends_on), case when s.reset_yearly then 1 else s.next_no end) next_no,
        (select count(*)::int from voucher v where v.series_id = s.id and v.number is not null) used,
        (select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') from fiscal_year f where f.company_id = s.company_id and current_date between starts_on and ends_on) fy
      from number_series s join voucher_type vt on vt.id = s.voucher_type_id join voucher_type_template t on t.code = vt.base_type
      left join branch b on b.id = s.branch_id left join gst_registration g on g.id = s.gst_registration_id
      where s.company_id = $1 order by t.sort, s.is_default desc, b.name nulls first`, [c])).rows;
  }));
  const seriesInput = (b: any) => {
    const prefix = String(b?.prefix ?? '').slice(0, 12), suffix = String(b?.suffix ?? '').slice(0, 8);
    if (/[^A-Za-z0-9/\-{}]/.test(prefix + suffix)) throw new Bad('Use only letters, digits, / and - in the prefix and suffix (GST rule for invoice numbers)');
    const pad = Math.max(1, Math.min(8, Math.round(+b?.pad || 4)));
    const sample = prefix.replace('{FY}', '26-27') + '9'.repeat(pad) + suffix.replace('{FY}', '26-27');
    if (sample.length > 16) throw new Bad(`Numbers would be ${sample.length} characters long; GST allows at most 16`);
    return { prefix, suffix, pad, reset_yearly: b?.reset_yearly !== false };
  };
  app.post('/api/number-series', h(async (req) => {
    owner(req); const c = companyOf(req); const v = seriesInput(req.body);
    const vt = (await db.query('select id from voucher_type where id = $1 and company_id = $2', [req.body?.voucher_type_id, c])).rows[0]; if (!vt) throw new Bad('Choose a voucher type');
    const br = req.body?.branch_id ? (await db.query('select id, gst_registration_id from branch where id = $1 and company_id = $2', [req.body.branch_id, c])).rows[0] : null;
    if (req.body?.branch_id && !br) throw new Bad('Choose a branch of this company');
    const dup = (await db.query('select 1 from number_series where voucher_type_id = $1 and branch_id is not distinct from $2', [vt.id, br?.id ?? null])).rowCount;
    if (dup) throw new Bad(br ? 'This branch already has a series for this voucher type' : 'This voucher type already has a series', 409);
    const r = (await db.query(`insert into number_series (company_id, voucher_type_id, branch_id, gst_registration_id, prefix, suffix, pad, reset_yearly, is_default)
      values ($1,$2,$3,$4,$5,$6,$7,$8,false) returning *`, [c, vt.id, br?.id ?? null, br?.gst_registration_id ?? null, v.prefix, v.suffix, v.pad, v.reset_yearly])).rows[0];
    await audit(db, req, 'number_series', r.id, 'insert', null, r); return r;
  }));
  app.put('/api/number-series/:id', h(async (req) => {
    owner(req); const c = companyOf(req);
    const old = (await db.query('select * from number_series where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such series', 404);
    const v = seriesInput(req.body);
    const used = +(await db.query('select count(*) n from voucher v join fiscal_year f on f.company_id = v.company_id and v.date between f.starts_on and f.ends_on and current_date between f.starts_on and f.ends_on where v.series_id = $1 and v.number is not null', [old.id])).rows[0].n;
    if (used && (v.prefix !== old.prefix || v.suffix !== old.suffix || v.pad !== old.pad)) throw new Bad('Numbers were already given this year; the format can change from the next financial year (add it then)', 409);
    const r = (await db.query('update number_series set prefix=$2, suffix=$3, pad=$4, reset_yearly=$5 where id=$1 returning *', [old.id, v.prefix, v.suffix, v.pad, v.reset_yearly])).rows[0];
    // Starting number for this year: only forward, never onto numbers already used.
    if (req.body?.next_no != null && req.body.next_no !== '') {
      const nn = Math.round(+req.body.next_no); if (!(nn >= 1)) throw new Bad('Next number must be 1 or more');
      const fy = (await db.query(`select id from fiscal_year where company_id = $1 and current_date between starts_on and ends_on`, [c])).rows[0];
      if (fy && v.reset_yearly) {
        const cur = (await db.query('select next_no from number_counter where series_id = $1 and fiscal_year_id = $2', [old.id, fy.id])).rows[0]?.next_no ?? 1;
        if (nn < cur) throw new Bad(`Numbers up to ${cur - 1} are already used this year; the next number cannot go back`, 409);
        await db.query(`insert into number_counter (series_id, fiscal_year_id, next_no) values ($1,$2,$3) on conflict (series_id, fiscal_year_id) do update set next_no = excluded.next_no`, [old.id, fy.id, nn]);
      } else {
        if (nn < old.next_no) throw new Bad(`Numbers up to ${old.next_no - 1} are already used; the next number cannot go back`, 409);
        await db.query('update number_series set next_no = $2 where id = $1', [old.id, nn]);
      }
    }
    await audit(db, req, 'number_series', old.id, 'update', old, r); return r;
  }));
}
