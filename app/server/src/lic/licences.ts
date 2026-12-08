// LIC-01 Licence register and types, LIC-03 document vault, settings. Each licence has its type, number, authority, site,
// validity, owner and back-up, licensed capacity and conditions; the type's periodic returns are added when it is made.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { allTypes, typeOf, edit, canEdit, upload, books, type Db } from './common.ts';
import { CATEGORIES } from './types.ts';
import { isDate, stateOf, validTo, ruleError, STATE_NAMES, occurrences, addDays } from './core.ts';

const FILE_KINDS = ['licence', 'application', 'challan', 'certificate', 'inspection', 'report', 'other'];

/** Every licence of the company with where it stands today and its open renewal. */
export async function licenceList(db: Db, c: string, f: { all?: boolean; id?: string } = {}) {
  const on = todayIst(); const args: any[] = [c]; let w = f.all ? '' : ` and l.status in ('active','applied')`;
  if (f.id) { args.push(f.id); w = ` and l.id = $${args.length}`; }
  const rows = (await db.query(`select l.id, l.type_code, l.title, l.number, l.authority, l.site, l.branch_id, b.name branch, to_char(l.issued_on,'YYYY-MM-DD') issued_on,
      to_char(l.valid_from,'YYYY-MM-DD') valid_from, to_char(l.valid_to,'YYYY-MM-DD') valid_to, l.lead_days, l.owner_id, ou.name owner, ou.email owner_email, l.backup_id, bu.name backup, bu.email backup_email,
      l.capacity, l.conditions, l.portal, l.status, to_char(l.closed_on,'YYYY-MM-DD') closed_on, l.note,
      r.id renewal_id, r.number renewal_no, r.status renewal_status, to_char(r.applied_on,'YYYY-MM-DD') renewal_applied_on,
      (select count(*)::int from lic_file x where x.licence_id = l.id) files
    from lic_licence l left join branch b on b.id = l.branch_id left join app_user ou on ou.id = l.owner_id left join app_user bu on bu.id = l.backup_id
      left join lic_renewal r on r.licence_id = l.id and r.status in ('open','applied')
    where l.company_id = $1 ${w} order by l.valid_to nulls last, l.title`, args).catch(e => { if (e.code === '22P02') return { rows: [] as any[] }; throw e; })).rows;
  const types = new Map((await allTypes(db, c)).map(t => [t.code, t]));
  return rows.map((l: any) => { const s = stateOf(l, on, l.renewal_id ? { status: l.renewal_status, applied_on: l.renewal_applied_on } : null); const t = types.get(l.type_code);
    return { ...l, type_name: t?.name ?? l.type_code, category: t?.category ?? 'other', state: s.state, state_name: STATE_NAMES[s.state], days: s.days }; });
}

export function registerLicences(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const licence = async (c: string, id: unknown) => { const l = id ? (await db.query(`select * from lic_licence where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null; if (!l) throw new Bad('No licence like that', 404); return l; };
  const user = async (c: string, id: unknown, what: string) => { if (!id) return null; const u = (await db.query(`select u.id from user_company uc join app_user u on u.id = uc.user_id where uc.company_id = $1 and u.id = $2`, [c, id]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!u) throw new Bad(`Choose the ${what} from the company's users`); return u.id as string; };

  // ---------- types ----------
  app.get('/api/lic/types', h(async (req) => ({ types: await allTypes(db, companyOf(req)), categories: CATEGORIES })));
  app.post('/api/lic/types', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 120); if (!name) throw new Bad('Give the name of the licence');
    const code = 'X-' + (str(b.code, 20).toUpperCase().replace(/[^A-Z0-9_]/g, '') || name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20)); if (code.length < 4) throw new Bad('Give a short code (letters and digits)');
    const vm = b.validity_months === '' || b.validity_months == null ? null : Math.round(+b.validity_months); if (vm != null && !(vm >= 1 && vm <= 360)) throw new Bad('Validity is 1 to 360 months, or blank for no expiry');
    const lead = b.lead_days === '' || b.lead_days == null ? 60 : Math.round(+b.lead_days); if (!(lead >= 0 && lead <= 365)) throw new Bad('Start renewal 0 to 365 days before expiry');
    const returns = (Array.isArray(b.returns) ? b.returns : []).map((r: any) => ({ title: str(r.title, 160), form: str(r.form, 40) || undefined, freq: r.freq, due: str(r.due, 40) })).filter((r: any) => r.title);
    for (const r of returns) { const e = ruleError(r.freq, r.due); if (e || r.freq === 'once') throw new Bad(`${r.title}: ${e || 'a type\'s return repeats'}`); }
    const docs = (Array.isArray(b.docs) ? b.docs : String(b.docs || '').split('\n')).map((x: any) => str(x, 160)).filter(Boolean).slice(0, 30);
    await db.query(`insert into lic_type (company_id, code, name, category, authority, law, validity_months, lead_days, docs, returns) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      on conflict (company_id, code) do update set name = excluded.name, category = excluded.category, authority = excluded.authority, law = excluded.law, validity_months = excluded.validity_months, lead_days = excluded.lead_days, docs = excluded.docs, returns = excluded.returns`,
      [c, code, name, CATEGORIES[b.category] ? b.category : 'other', str(b.authority, 160) || null, str(b.law, 200) || null, vm, lead, docs, JSON.stringify(returns)]);
    await audit(db, req, 'lic_type', c, 'update', null, { code, name }); return { code }; }));
  app.delete('/api/lic/types/:code', h(async (req) => { edit(req); const c = companyOf(req);
    if ((await db.query(`select 1 from lic_licence where company_id = $1 and type_code = $2`, [c, req.params.code])).rowCount) throw new Bad('Licences of this kind exist: it cannot be removed');
    const r = await db.query(`delete from lic_type where company_id = $1 and code = $2`, [c, req.params.code]); if (!r.rowCount) throw new Bad('Only your own kinds can be removed', 404);
    await audit(db, req, 'lic_type', c, 'delete', { code: req.params.code }, null); return { ok: true }; }));

  // ---------- settings and pick lists ----------
  const settings = async (c: string) => (await db.query(`select auto_remind, steps, escalate_to, fee_ledger_id from lic_setting where company_id = $1`, [c])).rows[0] ?? { auto_remind: true, steps: [60, 30, 15, 7, 0], escalate_to: null, fee_ledger_id: null };
  app.get('/api/lic/settings', h(async (req) => { const c = companyOf(req); return { ...(await settings(c)), ...(await B.lists(c)), can_edit: canEdit(req) }; }));
  app.put('/api/lic/settings', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const steps = [...new Set((Array.isArray(b.steps) ? b.steps : String(b.steps ?? '').split(',')).map((x: any) => Math.round(+x)).filter((x: number) => x >= 0 && x <= 365))].sort((a: any, b: any) => b - a).slice(0, 8);
    if (!steps.length) throw new Bad('Give the days before expiry to remind (for example 60, 30, 15, 7, 0)');
    const esc = await user(c, b.escalate_to, 'person to escalate to');
    const fee = b.fee_ledger_id ? (await db.query(`select id from ledger where id = $1 and company_id = $2`, [b.fee_ledger_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]?.id : null; if (b.fee_ledger_id && !fee) throw new Bad('Choose the fees ledger of this company');
    await db.query(`insert into lic_setting (company_id, auto_remind, steps, escalate_to, fee_ledger_id) values ($1,$2,$3,$4,$5) on conflict (company_id) do update set auto_remind = excluded.auto_remind, steps = excluded.steps, escalate_to = excluded.escalate_to, fee_ledger_id = excluded.fee_ledger_id, updated_at = now()`,
      [c, b.auto_remind !== false, steps, esc, fee]);
    await audit(db, req, 'lic_setting', c, 'update', null, { steps }); return { ok: true }; }));

  // ---------- register ----------
  app.get('/api/lic/licences', h(async (req) => { const q: any = req.query || {}; let rows = await licenceList(db, companyOf(req), { all: q.all === '1' });
    if (q.type) rows = rows.filter(x => x.type_code === q.type); if (q.site) rows = rows.filter(x => (x.site || '') === q.site); if (q.state) rows = rows.filter(x => x.state === q.state); return rows; }));
  app.get('/api/lic/licences/:id', h(async (req) => { const c = companyOf(req); const l = (await licenceList(db, c, { id: req.params.id }))[0]; if (!l) throw new Bad('No licence like that', 404);
    const [periods, renewals, files, obligations, inspections, reminders] = await Promise.all([
      db.query(`select number, to_char(valid_from,'YYYY-MM-DD') valid_from, to_char(valid_to,'YYYY-MM-DD') valid_to, renewal_id from lic_period where licence_id = $1 order by valid_to desc nulls last, closed_at desc`, [l.id]),
      db.query(`select r.id, r.number, r.kind, r.status, to_char(r.applied_on,'YYYY-MM-DD') applied_on, r.app_ref, to_char(r.approved_on,'YYYY-MM-DD') approved_on, to_char(r.new_to,'YYYY-MM-DD') new_to, r.fee::float fee, r.late_fee::float late_fee, v.number voucher
        from lic_renewal r left join voucher v on v.id = r.voucher_id where r.licence_id = $1 order by r.created_at desc`, [l.id]),
      db.query(`select f.id, f.kind, f.name, f.mime, f.size, r.number renewal, to_char(f.uploaded_at at time zone 'Asia/Kolkata','YYYY-MM-DD') uploaded_on, u.name uploaded_by from lic_file f left join lic_renewal r on r.id = f.renewal_id left join app_user u on u.id = f.uploaded_by where f.licence_id = $1 order by f.uploaded_at desc`, [l.id]),
      db.query(`select id, kind, title, form, freq, due_rule, active, note from lic_obligation where licence_id = $1 order by title`, [l.id]),
      db.query(`select id, number, kind, to_char(date,'YYYY-MM-DD') date, subject, status, to_char(reply_due,'YYYY-MM-DD') reply_due from lic_inspection where licence_id = $1 order by date desc`, [l.id]),
      db.query(`select step, channel, sent_to, error, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from lic_reminder where licence_id = $1 order by at desc limit 20`, [l.id])]);
    const on = todayIst(); const t = await typeOf(db, c, l.type_code).catch(() => null);
    return { ...l, type: t, periods: periods.rows, renewals: renewals.rows, files: files.rows, inspections: inspections.rows, reminders: reminders.rows,
      obligations: obligations.rows.map((o: any) => ({ ...o, next_due: occurrences(o.freq, o.due_rule, on, addDays(on, 400))[0] ?? null })) }; }));

  const clean = async (c: string, b: any) => {
    const t = await typeOf(db, c, b.type_code);
    const title = str(b.title, 160) || t.name + (str(b.site, 80) ? ' - ' + str(b.site, 80) : '');
    for (const k of ['issued_on', 'valid_from', 'valid_to']) if (b[k] && !isDate(b[k])) throw new Bad('A date is not right');
    let vt = b.valid_to || null; if (!vt && b.valid_from && t.validity_months && b.no_expiry !== true) vt = validTo(b.valid_from, t.validity_months);
    if (b.no_expiry === true) vt = null;
    if (vt && b.valid_from && vt < b.valid_from) throw new Bad('Valid-to is before valid-from');
    const status = b.status === 'applied' ? 'applied' : 'active';
    if (status === 'active' && t.validity_months && !vt) throw new Bad(`Give the date the ${t.name} is valid to (or tick no expiry)`);
    const lead = b.lead_days === '' || b.lead_days == null ? t.lead_days : Math.round(+b.lead_days); if (!(lead >= 0 && lead <= 365)) throw new Bad('Start renewal 0 to 365 days before expiry');
    const owner = await user(c, b.owner_id, 'owner'), backup = await user(c, b.backup_id, 'back-up owner');
    const branch = b.branch_id ? (await db.query(`select id from branch where id = $1 and company_id = $2`, [b.branch_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]?.id : null; if (b.branch_id && !branch) throw new Bad('Choose a branch of this company');
    return { t, v: [t.code, title, str(b.number, 80) || null, str(b.authority, 160) || t.authority || null, str(b.site, 120) || null, branch, b.issued_on || null, b.valid_from || null, vt, lead, owner, backup,
      str(b.capacity, 500) || null, str(b.conditions, 4000) || null, str(b.portal, 120) || null, status, str(b.note, 1000) || null] };
  };
  app.post('/api/lic/licences', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const { t, v } = await clean(c, b);
    if (v[2] && (await db.query(`select 1 from lic_licence where company_id = $1 and type_code = $2 and number = $3 and status in ('active','applied')`, [c, t.code, v[2]])).rowCount) throw new Bad(`${t.name} number ${v[2]} is already in the register`, 409);
    const id = (await db.query(`insert into lic_licence (company_id, type_code, title, number, authority, site, branch_id, issued_on, valid_from, valid_to, lead_days, owner_id, backup_id, capacity, conditions, portal, status, note, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`, [c, ...v, req.user?.id ?? null])).rows[0].id;
    if (b.add_returns !== false) for (const r of t.returns) await db.query(`insert into lic_obligation (company_id, licence_id, kind, title, form, freq, due_rule) values ($1,$2,'return',$3,$4,$5,$6)`, [c, id, r.title, r.form ?? null, r.freq, r.due]);
    if (b.file) { const f = upload(b.file, b.file_name); await db.query(`insert into lic_file (company_id, licence_id, kind, name, mime, data, size, uploaded_by) values ($1,$2,'licence',$3,$4,$5,$6,$7)`, [c, id, f.name, f.mime, f.data, f.data.length, req.user?.id ?? null]); }
    await audit(db, req, 'lic_licence', id, 'insert', null, { type: t.code, number: v[2], valid_to: v[8] }); return { id }; }));
  app.put('/api/lic/licences/:id', h(async (req) => { edit(req); const c = companyOf(req); const l = await licence(c, req.params.id); if (['surrendered', 'cancelled'].includes(l.status)) throw new Bad('This licence is closed');
    const b: any = { ...req.body, type_code: l.type_code, status: req.body?.status ?? l.status }; const { v } = await clean(c, b);
    await db.query(`update lic_licence set title=$2, number=$3, authority=$4, site=$5, branch_id=$6, issued_on=$7, valid_from=$8, valid_to=$9, lead_days=$10, owner_id=$11, backup_id=$12, capacity=$13, conditions=$14, portal=$15, status=$16, note=$17, updated_at=now() where id = $1`,
      [l.id, ...v.slice(1)]);
    await audit(db, req, 'lic_licence', l.id, 'update', { number: l.number, valid_to: l.valid_to }, { number: v[2], valid_to: v[8] }); return { ok: true }; }));
  app.post('/api/lic/licences/:id/close', h(async (req) => { edit(req); const c = companyOf(req); const l = await licence(c, req.params.id); const b: any = req.body || {};
    if (!['surrendered', 'cancelled'].includes(b.status)) throw new Bad('Surrendered or cancelled?'); if (['surrendered', 'cancelled'].includes(l.status)) throw new Bad('It is already closed');
    const on = isDate(b.on) ? b.on : todayIst(); if (on > todayIst()) throw new Bad('The date cannot be in the future');
    await db.query(`update lic_renewal set status = 'cancelled' where licence_id = $1 and status in ('open','applied')`, [l.id]);
    await db.query(`update lic_licence set status = $2, closed_on = $3, note = coalesce(note || E'\\n', '') || $4, updated_at = now() where id = $1`, [l.id, b.status, on, `${b.status === 'surrendered' ? 'Surrendered' : 'Cancelled'} ${on}${str(b.reason) ? ': ' + str(b.reason, 300) : ''}`]);
    await db.query(`update lic_obligation set active = false where licence_id = $1`, [l.id]);
    await audit(db, req, 'lic_licence', l.id, 'update', { status: l.status }, { status: b.status, on }); return { ok: true }; }));
  app.delete('/api/lic/licences/:id', h(async (req) => { edit(req); const c = companyOf(req); const l = await licence(c, req.params.id);
    if ((await db.query(`select 1 from lic_renewal where licence_id = $1 and voucher_id is not null union all select 1 from lic_inspection where licence_id = $1 and voucher_id is not null`, [l.id])).rowCount) throw new Bad('Fees or penalties of this licence are in the books: surrender or cancel it instead');
    await db.query(`delete from lic_licence where id = $1`, [l.id]); await audit(db, req, 'lic_licence', l.id, 'delete', { title: l.title, number: l.number }, null); return { ok: true }; }));

  /** Rows pasted from Excel: type code or name, title, number, authority, site, issued, valid from, valid to, owner e-mail. All or nothing. */
  app.post('/api/lic/licences/import', h(async (req) => { edit(req); const c = companyOf(req); const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 500) : []; if (!rows.length) throw new Bad('Paste the rows first');
    const types = await allTypes(db, c); const users = (await B.lists(c)).users; const errs: string[] = []; const ready: any[] = [];
    const dt = (s: any) => { const x = String(s ?? '').trim(); if (!x) return null; const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(x); const d = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : x; if (!isDate(d)) throw new Error(`date "${x}"`); return d; };
    rows.forEach((r, i) => { try {
      const k = String(r.type ?? r[0] ?? '').trim(); const t = types.find(x => x.code === k.toUpperCase() || x.name.toLowerCase() === k.toLowerCase()); if (!t) throw new Error(`kind "${k}" not known (use a code like FACTORY, CTO, FSSAI_STATE, FIRE)`);
      const owner = String(r.owner ?? r[8] ?? '').trim(); const u = owner ? users.find((x: any) => x.email?.toLowerCase() === owner.toLowerCase()) : null; if (owner && !u) throw new Error(`owner "${owner}" is not a user of this company`);
      ready.push({ type_code: t.code, title: r.title ?? r[1], number: r.number ?? r[2], authority: r.authority ?? r[3], site: r.site ?? r[4], issued_on: dt(r.issued_on ?? r[5]), valid_from: dt(r.valid_from ?? r[6]), valid_to: dt(r.valid_to ?? r[7]), owner_id: u?.id ?? null, no_expiry: !t.validity_months && !(r.valid_to ?? r[7]) });
    } catch (e: any) { errs.push(`Row ${i + 1}: ${e.message}`); } });
    if (errs.length) throw new Bad(errs.slice(0, 10).join('; '));
    const cl = await db.connect(); const ids: string[] = [];
    try { await cl.query('begin');
      for (const [i, b] of ready.entries()) { let v; try { v = (await clean(c, b)).v; } catch (e: any) { throw new Bad(`Row ${i + 1}: ${e.message}`); }
        const id = (await cl.query(`insert into lic_licence (company_id, type_code, title, number, authority, site, branch_id, issued_on, valid_from, valid_to, lead_days, owner_id, backup_id, capacity, conditions, portal, status, note, created_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`, [c, ...v, req.user?.id ?? null])).rows[0].id; ids.push(id);
        for (const r of (await typeOf(cl, c, b.type_code)).returns) await cl.query(`insert into lic_obligation (company_id, licence_id, kind, title, form, freq, due_rule) values ($1,$2,'return',$3,$4,$5,$6)`, [c, id, r.title, r.form ?? null, r.freq, r.due]); }
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'lic_licence', c, 'insert', null, { import: true, rows: ids.length }); return { added: ids.length }; }));

  // ---------- files (LIC-03) ----------
  app.post('/api/lic/licences/:id/files', { bodyLimit: 8 * 1024 * 1024 }, h(async (req) => { edit(req); const c = companyOf(req); const l = await licence(c, req.params.id); const b: any = req.body || {};
    const kind = FILE_KINDS.includes(b.kind) ? b.kind : 'other'; const f = upload(b.file, b.name);
    const ren = b.renewal_id ? (await db.query(`select id from lic_renewal where id = $1 and licence_id = $2`, [b.renewal_id, l.id]).catch(() => ({ rows: [] as any[] }))).rows[0]?.id : null; if (b.renewal_id && !ren) throw new Bad('That renewal is not of this licence');
    const ins = b.inspection_id ? (await db.query(`select id from lic_inspection where id = $1 and licence_id = $2`, [b.inspection_id, l.id]).catch(() => ({ rows: [] as any[] }))).rows[0]?.id : null;
    const id = (await db.query(`insert into lic_file (company_id, licence_id, renewal_id, inspection_id, kind, name, mime, data, size, uploaded_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, l.id, ren, ins, kind, f.name, f.mime, f.data, f.data.length, req.user?.id ?? null])).rows[0].id;
    await audit(db, req, 'lic_file', id, 'insert', null, { licence: l.title, kind, name: f.name }); return { id }; }));
  app.get('/api/lic/files/:id', async (req: any, reply) => { let c: string; try { c = companyOf(req); } catch { return reply.code(403).send({ error: 'Sign in' }); }
    const r = (await db.query(`select data, mime, name from lic_file where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
    if (!r) return reply.code(404).send({ error: 'No file' });
    return reply.header('content-type', r.mime).header('x-content-type-options', 'nosniff').header('content-disposition', `inline; filename="${String(r.name).replace(/[^\w.\- ]/g, '')}"`).send(r.data); });
  app.delete('/api/lic/files/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`delete from lic_file where id = $1 and company_id = $2 returning name`, [req.params.id, c]).catch(() => ({ rowCount: 0, rows: [] as any[] })); if (!r.rowCount) throw new Bad('No file like that', 404);
    await audit(db, req, 'lic_file', req.params.id, 'delete', { name: r.rows[0].name }, null); return { ok: true }; }));
  return { licence };
}
