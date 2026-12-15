// CS-01..02 Company secretarial: directors and KMP; board, committee and general meetings with notice period, attendance, quorum,
// resolutions and minutes, and the year's meeting checks (CS-01); statutory registers and the MCA filing calendar worked out from the
// company's own meetings, directors and charges, with filings recorded by SRN (CS-02). Companies Act, 2013 and its rules as in force.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const monthsBack = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() - n); return x.toISOString().slice(0, 10); };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const dmy = (d: string) => d.split('-').reverse().join('-');
export const fyOf = (d: string) => { const y = +d.slice(0, 4) - (d.slice(5) < '04-01' ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const fyEnd = (fy: string) => `${+fy.slice(0, 4) + 1}-03-31`;
const fyStart = (fy: string) => `${fy.slice(0, 4)}-04-01`;
const COMPANY = ['pvt_ltd', 'public_ltd', 'opc'];
const KIND: Record<string, string> = { board: 'Board meeting', audit_committee: 'Audit Committee', nrc: 'Nomination and Remuneration Committee', csr_committee: 'CSR Committee', stakeholders_committee: 'Stakeholders Relationship Committee', agm: 'Annual General Meeting', egm: 'Extraordinary General Meeting' };
const general = (k: string) => k === 'agm' || k === 'egm';
const DIN_ROLES = ['director', 'managing_director', 'whole_time_director', 'independent_director', 'nominee_director'];

/** Board meetings of a year: at least four, not more than 120 days between two (s.173(1)). */
export function boardChecks(dates: string[], fy: string, on: string, opts: { opc?: boolean; directors?: number } = {}) {
  const out: { ok: boolean; text: string }[] = [];
  // s.173(5): a one person company holds one board meeting in each half of the calendar year, at least 90 days apart; none needed with a single director.
  if (opts.opc) {
    if ((opts.directors ?? 2) <= 1) return [{ ok: true, text: 'One person company with a single director: no board meetings needed (s.173(5))' }];
    const all = [...dates].sort(); const y = +fy.slice(0, 4);
    for (const [a, b, name] of [[`${y}-01-01`, `${y}-06-30`, `Jan-Jun ${y}`], [`${y}-07-01`, `${y}-12-31`, `Jul-Dec ${y}`], [`${y + 1}-01-01`, `${y + 1}-06-30`, `Jan-Jun ${y + 1}`]]) {
      const n = all.filter(d => d >= a && d <= b).length; if (b < on || n) out.push({ ok: n > 0, text: n ? `${n} board meeting${n > 1 ? 's' : ''} in ${name}` : `No board meeting in ${name}: one is needed in each half of the calendar year` }); }
    for (let i = 1; i < all.length; i++) if (all[i] >= fyStart(fy) && all[i] <= fyEnd(fy) && days(all[i - 1], all[i]) < 90) out.push({ ok: false, text: `Only ${days(all[i - 1], all[i])} days between meetings of ${dmy(all[i - 1])} and ${dmy(all[i])} (at least 90)` });
    return out; }
  const ds = [...dates].filter(d => d >= fyStart(fy) && d <= fyEnd(fy)).sort(); const end = fyEnd(fy) < on ? fyEnd(fy) : on;
  out.push({ ok: ds.length >= 4 || fyEnd(fy) > on, text: `${ds.length} board meetings held in FY ${fy}${ds.length < 4 ? (fyEnd(fy) > on ? ' so far (at least four in the year)' : ': at least four are needed') : ''}` });
  const pts = [...ds]; for (let i = 1; i < pts.length; i++) { const g = days(pts[i - 1], pts[i]); if (g > 120) out.push({ ok: false, text: `${g} days between meetings of ${dmy(pts[i - 1])} and ${dmy(pts[i])} (no more than 120)` }); }
  const last = pts[pts.length - 1]; if (last && days(last, end) > 120) out.push({ ok: false, text: `${days(last, end)} days since the last meeting on ${dmy(last)}: hold one now` });
  return out;
}
/** Quorum: board one third of directors or two, whichever is more (s.174); general meetings of a private company two members present, a public company five (s.103). */
export function quorumNeeded(kind: string, directors: number, constitution: string) {
  if (general(kind)) return constitution === 'public_ltd' ? 5 : constitution === 'opc' ? 1 : 2; return Math.max(2, Math.ceil(directors / 3));
}
/** Notice: board seven days (s.173(3)); general meetings 21 clear days (s.101(1)), day of notice and of the meeting left out. */
export function noticeShort(kind: string, notice: string, date: string) { const clear = days(notice, date) - (general(kind) ? 1 : 0); const need = general(kind) ? 21 : 7; return clear < need ? { clear, need } : null; }

export type Due = { key: string; form: string; what: string; due_on: string; basis: string };
/** MCA filings and meetings due, worked out from the year and the company's own facts. */
export function dueList(fy: string, f: { constitution: string; agm?: { date: string; auditor: boolean } | null; directors: any[]; charges: any[]; resolutions: { key: string; date: string; text: string }[] }) {
  const out: Due[] = []; const y = +fy.slice(0, 4) + 1;   // calendar year in which the FY ends
  if (f.constitution === 'llp') {
    out.push({ key: `Form 11|${fy}`, form: 'Form 11', what: `Annual return FY ${fy}`, due_on: `${y}-05-30`, basis: 'LLP Rules: within 60 days of the year end' });
    out.push({ key: `Form 8|${fy}`, form: 'Form 8', what: `Statement of account and solvency FY ${fy}`, due_on: `${y}-10-30`, basis: 'LLP Rules: within 30 days from six months of the year end' });
    return out; }
  const agmBy = `${y}-09-30`; const agm = f.agm?.date ?? null;
  if (f.constitution === 'opc') {   // s.96(1): no AGM; s.137(1) proviso: AOC-4 within 180 days of the year end; s.92(4): MGT-7A 60 days from the day the AGM would have been due
    out.push({ key: `AOC-4|${fy}`, form: 'AOC-4', what: `Financial statements FY ${fy}`, due_on: addDays(`${y}-03-31`, 180), basis: 's.137(1) proviso: one person company, 180 days from the year end' });
    out.push({ key: `MGT-7|${fy}`, form: 'MGT-7A', what: `Annual return FY ${fy}`, due_on: addDays(agmBy, 60), basis: 's.92(4): no AGM, 60 days from 30 September' });
  } else {
  out.push({ key: `AGM|${fy}`, form: 'AGM', what: `Annual general meeting for FY ${fy}`, due_on: agmBy, basis: 's.96: within six months of the year end' });
  out.push({ key: `AOC-4|${fy}`, form: 'AOC-4', what: `Financial statements FY ${fy}`, due_on: addDays(agm ?? agmBy, 30), basis: `s.137: 30 days from the AGM${agm ? ` of ${dmy(agm)}` : ' (AGM date not entered: last day for the AGM used)'}` });
  out.push({ key: `MGT-7|${fy}`, form: f.constitution === 'public_ltd' ? 'MGT-7' : 'MGT-7A', what: `Annual return FY ${fy}`, due_on: addDays(agm ?? agmBy, 60), basis: `s.92: 60 days from the AGM` });
  if (f.agm?.auditor) out.push({ key: `ADT-1|${fy}`, form: 'ADT-1', what: 'Appointment of auditor', due_on: addDays(agm!, 15), basis: 's.139: 15 days from the AGM that appointed the auditor' });
  }
  out.push({ key: `DPT-3|${fy}`, form: 'DPT-3', what: `Return of deposits and outstanding money as on 31-03-${y}`, due_on: `${y}-06-30`, basis: 'Deposits Rules r.16: by 30 June' });
  out.push({ key: `MSME-1|${fy}|H1`, form: 'MSME-1', what: `Dues to micro and small suppliers over 45 days, Apr-Sep ${y - 1}`, due_on: `${y - 1}-10-31`, basis: 'Half-yearly return, if any such dues' });
  out.push({ key: `MSME-1|${fy}|H2`, form: 'MSME-1', what: `Dues to micro and small suppliers over 45 days, Oct ${y - 1}-Mar ${y}`, due_on: `${y}-04-30`, basis: 'Half-yearly return, if any such dues' });
  for (const d of f.directors) {
    if (d.din && DIN_ROLES.includes(d.role) && !d.ceased_on) { const base = d.kyc_fy ?? fyOf(d.appointed_on); const due = `${+base.slice(0, 4) + 1 + 3}-06-30`;
      if (due <= `${y}-12-31`) out.push({ key: `DIR-3 KYC|${d.din}|${due.slice(0, 4)}`, form: 'DIR-3 KYC', what: `KYC of ${d.name} (DIN ${d.din})`, due_on: due, basis: 'Rule 12A: by 30 June after every third financial year' }); }
    if (d.appointed_on >= fyStart(fy) && d.appointed_on <= fyEnd(fy)) out.push({ key: `DIR-12|${d.id}|in`, form: 'DIR-12', what: `Appointment of ${d.name}`, due_on: addDays(d.appointed_on, 30), basis: 's.170 / r.18: within 30 days' });
    if (d.ceased_on && d.ceased_on >= fyStart(fy) && d.ceased_on <= fyEnd(fy)) out.push({ key: `DIR-12|${d.id}|out`, form: 'DIR-12', what: `Cessation of ${d.name}`, due_on: addDays(d.ceased_on, 30), basis: 's.168 / r.18: within 30 days' });
  }
  for (const c of f.charges) {
    if (c.entry_on >= fyStart(fy) && c.entry_on <= fyEnd(fy)) out.push({ key: `CHG-1|${c.id}`, form: 'CHG-1', what: `Charge for ${c.party}`, due_on: addDays(c.entry_on, 30), basis: 's.77: within 30 days of creation' });
    if (c.ended_on && c.ended_on >= fyStart(fy) && c.ended_on <= fyEnd(fy)) out.push({ key: `CHG-4|${c.id}`, form: 'CHG-4', what: `Satisfaction of charge of ${c.party}`, due_on: addDays(c.ended_on, 30), basis: 's.82: within 30 days of satisfaction' });
  }
  for (const r of f.resolutions) if (r.date >= fyStart(fy) && r.date <= fyEnd(fy)) out.push({ key: `MGT-14|${r.key}`, form: 'MGT-14', what: r.text, due_on: addDays(r.date, 30), basis: 's.117: within 30 days of the resolution' });
  return out.sort((a, b) => a.due_on.localeCompare(b.due_on) || a.form.localeCompare(b.form));
}

export function registerSecretarial(app: FastifyInstance, db: pg.Pool) {
  const co = async (c: string) => (await db.query(`select constitution, name, cin from company where id = $1`, [c])).rows[0];
  const mustCompany = async (c: string) => { const x = await co(c); if (![...COMPANY, 'llp'].includes(x.constitution)) throw new Bad('Secretarial records are for companies and LLPs'); return x; };

  // ---------- directors ----------
  const directors = async (c: string) => (await db.query(`select id, name, din, pan, role, email, to_char(appointed_on,'YYYY-MM-DD') appointed_on, to_char(ceased_on,'YYYY-MM-DD') ceased_on, kyc_fy from cs_director where company_id = $1 order by (ceased_on is not null), appointed_on, name`, [c])).rows;
  app.get('/api/cs/directors', h(async (req) => directors(companyOf(req))));
  const cleanD = (b: any) => { const name = str(b.name); if (!name) throw new Bad('Give the name'); const role = ['director', 'managing_director', 'whole_time_director', 'independent_director', 'nominee_director', 'company_secretary', 'cfo', 'ceo', 'manager'].includes(b.role) ? b.role : 'director';
    const din = str(b.din) || null; if (din && !/^\d{8}$/.test(din)) throw new Bad('DIN has 8 digits'); if (DIN_ROLES.includes(role) && !din) throw new Bad('A director needs a DIN');
    const pan = str(b.pan)?.toUpperCase() || null; if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) throw new Bad('PAN looks wrong');
    if (!isDate(b.appointed_on)) throw new Bad('Give the date of appointment'); if (b.ceased_on && (!isDate(b.ceased_on) || b.ceased_on < b.appointed_on)) throw new Bad('Cessation must be on or after appointment');
    const kyc = str(b.kyc_fy) || null; if (kyc && !/^\d{4}-\d{2}$/.test(kyc)) throw new Bad('Give the KYC year like 2025-26');
    return [name, din, pan, role, str(b.email) || null, b.appointed_on, b.ceased_on || null, kyc]; };
  app.post('/api/cs/directors', h(async (req) => { mustEdit(req); const c = companyOf(req); await mustCompany(c); const v = cleanD(req.body || {});
    const r = (await db.query(`insert into cs_director (company_id, name, din, pan, role, email, appointed_on, ceased_on, kyc_fy) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, ...v]).catch(e => { if (e.code === '23505') throw new Bad(`DIN ${v[1]} is already a director here`, 409); throw e; })).rows[0];
    await audit(db, req, 'cs_director', r.id, 'insert', null, { name: v[0], role: v[3] }); return { id: r.id }; }));
  app.put('/api/cs/directors/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = cleanD(req.body || {});
    const r = await db.query(`update cs_director set name=$3, din=$4, pan=$5, role=$6, email=$7, appointed_on=$8, ceased_on=$9, kyc_fy=$10 where id = $1 and company_id = $2`, [req.params.id, c, ...v]).catch(e => { if (e.code === '23505') throw new Bad(`DIN ${v[1]} is already a director here`, 409); return { rowCount: 0 }; });
    if (!r.rowCount) throw new Bad('No director like that', 404); await audit(db, req, 'cs_director', req.params.id, 'update', null, { name: v[0], ceased_on: v[6] }); return { ok: true }; }));

  // ---------- CS-01 meetings ----------
  const meetings = async (c: string, id?: string) => (await db.query(`select id, number, kind, to_char(date,'YYYY-MM-DD') date, time, venue, mode, to_char(notice_on,'YYYY-MM-DD') notice_on, short_notice, members_present, agenda, attendance, chair, minutes,
      to_char(minutes_draft_on,'YYYY-MM-DD') minutes_draft_on, to_char(minutes_signed_on,'YYYY-MM-DD') minutes_signed_on, status, cancel_reason from cs_meeting where company_id = $1 ${id ? 'and id = $2' : ''} order by date desc, number desc`, id ? [c, id] : [c])).rows
    .map((m: any) => { const flags: string[] = []; const today = todayIst();
      if (m.notice_on) { const s = noticeShort(m.kind, m.notice_on, m.date); if (s && !m.short_notice) flags.push(`Notice ${s.clear} ${general(m.kind) ? 'clear ' : ''}days, ${s.need} needed`); } else if (m.status !== 'cancelled') flags.push('Notice date not entered');
      if (m.status === 'held' && !m.minutes_signed_on && days(m.date, today) > 30) flags.push('Minutes not signed within 30 days');
      if (m.minutes_signed_on && days(m.date, m.minutes_signed_on) > 30) flags.push(`Minutes signed ${days(m.date, m.minutes_signed_on)} days after the meeting`);
      return { ...m, kind_name: KIND[m.kind], flags }; });
  const mOf = async (c: string, id: string) => { const m = (await meetings(c, id).catch(() => []))[0]; if (!m) throw new Bad('No meeting like that', 404); return m; };
  app.get('/api/cs/meetings', h(async (req) => meetings(companyOf(req))));
  app.get('/api/cs/meetings/:id', h(async (req) => mOf(companyOf(req), req.params.id)));
  const cleanAgenda = (a: any) => (Array.isArray(a) ? a : []).map((x: any) => ({ item: str(x?.item) || '', kind: ['ordinary', 'special', 'board', 'noting'].includes(x?.kind) ? x.kind : 'board', text: str(x?.text) || '', result: ['passed', 'deferred', 'withdrawn', 'not_passed'].includes(x?.result) ? x.result : null,
    mgt14: x?.kind === 'special' || !!x?.mgt14, auditor: !!x?.auditor })).filter((x: any) => x.item);
  app.post('/api/cs/meetings', h(async (req) => { mustEdit(req); const c = companyOf(req); await mustCompany(c); const b: any = req.body || {};
    const kind = KIND[b.kind] ? b.kind : null; if (!kind) throw new Bad('Choose the kind of meeting'); if (!isDate(b.date)) throw new Bad('Give the meeting date'); if (b.notice_on && (!isDate(b.notice_on) || b.notice_on > b.date)) throw new Bad('Notice must be on or before the meeting');
    const agenda = cleanAgenda(b.agenda); if (!agenda.length) throw new Bad('Give at least one agenda item');
    const fy = fyOf(b.date); const pre = kind === 'board' ? 'BM' : kind === 'agm' ? 'AGM' : kind === 'egm' ? 'EGM' : 'CM'; let number = '';
    for (let k = 0; k < 5 && !number; k++) { const n = +(await db.query(`select count(*)::int n from cs_meeting where company_id = $1 and number like $2`, [c, `${pre}/${fy}/%`])).rows[0].n + 1 + k; const try_ = `${pre}/${fy}/${n}`;
      const r = await db.query(`insert into cs_meeting (company_id, number, kind, date, time, venue, mode, notice_on, short_notice, agenda) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (company_id, number) do nothing returning id`,
        [c, try_, kind, b.date, str(b.time) || null, str(b.venue) || null, ['physical', 'video', 'hybrid'].includes(b.mode) ? b.mode : 'physical', b.notice_on || null, !!b.short_notice, JSON.stringify(agenda)]);
      if (r.rowCount) { number = try_; await audit(db, req, 'cs_meeting', r.rows[0].id, 'insert', null, { number, kind }); return { id: r.rows[0].id, number, flags: (await mOf(c, r.rows[0].id)).flags }; } }
    throw new Bad('Could not number the meeting', 409); }));
  app.put('/api/cs/meetings/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const m = await mOf(c, req.params.id); const b: any = req.body || {};
    if (m.status === 'cancelled') throw new Bad('The meeting is cancelled'); if (m.minutes_signed_on) throw new Bad('Minutes are signed: the record cannot change');
    const date = isDate(b.date) ? b.date : m.date; const notice = b.notice_on === '' ? null : isDate(b.notice_on) ? b.notice_on : m.notice_on; if (notice && notice > date) throw new Bad('Notice must be on or before the meeting');
    const agenda = 'agenda' in b ? cleanAgenda(b.agenda) : m.agenda; if (!agenda.length) throw new Bad('Give at least one agenda item');
    await db.query(`update cs_meeting set date=$2, time=$3, venue=$4, mode=$5, notice_on=$6, short_notice=$7, agenda=$8, chair=$9, minutes=$10, minutes_draft_on=$11 where id = $1`,
      [m.id, date, 'time' in b ? str(b.time) || null : m.time, 'venue' in b ? str(b.venue) || null : m.venue, ['physical', 'video', 'hybrid'].includes(b.mode) ? b.mode : m.mode, notice, 'short_notice' in b ? !!b.short_notice : m.short_notice,
        JSON.stringify(agenda), 'chair' in b ? str(b.chair) || null : m.chair, 'minutes' in b ? str(b.minutes, 20000) || null : m.minutes, isDate(b.minutes_draft_on) ? b.minutes_draft_on : m.minutes_draft_on]);
    await audit(db, req, 'cs_meeting', m.id, 'update', null, { number: m.number }); return { ok: true }; }));
  // Held: attendance against directors in office on the day, quorum checked; results of each item.
  app.post('/api/cs/meetings/:id/held', h(async (req) => { mustEdit(req); const c = companyOf(req); const m = await mOf(c, req.params.id); const b: any = req.body || {}; const x = await co(c);
    if (m.status !== 'planned') throw new Bad(`The meeting is ${m.status}`); if (m.date > todayIst()) throw new Bad('The meeting date is still ahead');
    const inOffice = (await directors(c)).filter((d: any) => DIN_ROLES.includes(d.role) && d.appointed_on <= m.date && (!d.ceased_on || d.ceased_on >= m.date));
    const present: string[] = Array.isArray(b.present) ? b.present : []; for (const p of present) if (!inOffice.some((d: any) => d.id === p)) throw new Bad('Only directors in office on the day can attend');
    const att = inOffice.map((d: any) => ({ director_id: d.id, name: d.name, present: present.includes(d.id), mode: b.video?.includes?.(d.id) ? 'video' : 'in person' }));
    const need = quorumNeeded(m.kind, inOffice.length, x.constitution);
    if (general(m.kind)) { const mp = Math.round(+b.members_present || 0); if (mp < need) throw new Bad(`Quorum not present: ${need} members needed, ${mp} present`); }
    else if (present.length < need) throw new Bad(`Quorum not present: ${need} directors needed, ${present.length} present`);
    const results: Record<number, string> = b.results ?? {}; const agenda = m.agenda.map((a: any, i: number) => ({ ...a, result: ['passed', 'deferred', 'withdrawn', 'not_passed'].includes(results[i]) ? results[i] : a.result ?? (a.kind === 'noting' ? null : 'passed') }));
    const chair = str(b.chair); if (!chair) throw new Bad('Give who chaired the meeting');
    await db.query(`update cs_meeting set status = 'held', attendance = $2, agenda = $3, chair = $4, members_present = $5 where id = $1`, [m.id, JSON.stringify(att), JSON.stringify(agenda), chair, general(m.kind) ? Math.round(+b.members_present) : null]);
    await audit(db, req, 'cs_meeting', m.id, 'update', { status: 'planned' }, { status: 'held', present: present.length }); return { quorum: need, present: general(m.kind) ? +b.members_present : present.length }; }));
  app.post('/api/cs/meetings/:id/sign', h(async (req) => { mustEdit(req); const c = companyOf(req); const m = await mOf(c, req.params.id); const b: any = req.body || {};
    if (m.status !== 'held') throw new Bad('Mark the meeting held first'); if (m.minutes_signed_on) throw new Bad('Already signed'); if (!m.minutes && !str(b.minutes, 20000)) throw new Bad('Write the minutes first');
    const on = isDate(b.signed_on) ? b.signed_on : todayIst(); if (on < m.date) throw new Bad('Minutes cannot be signed before the meeting');
    await db.query(`update cs_meeting set minutes = coalesce($2, minutes), minutes_signed_on = $3, minutes_draft_on = coalesce(minutes_draft_on, $3) where id = $1`, [m.id, str(b.minutes, 20000) || null, on]);
    await audit(db, req, 'cs_meeting', m.id, 'update', null, { minutes_signed_on: on }); const late = days(m.date, on) > 30; return { late, days: days(m.date, on) }; }));
  app.post('/api/cs/meetings/:id/cancel', h(async (req) => { mustEdit(req); const c = companyOf(req); const m = await mOf(c, req.params.id); const why = str(req.body?.reason);
    if (m.status !== 'planned') throw new Bad(`The meeting is ${m.status}`); if (!why) throw new Bad('Give the reason');
    await db.query(`update cs_meeting set status = 'cancelled', cancel_reason = $2 where id = $1`, [m.id, why]); await audit(db, req, 'cs_meeting', m.id, 'cancel', null, { reason: why }); return { ok: true }; }));
  app.get('/api/cs/checks', h(async (req) => { const c = companyOf(req); const fy = /^\d{4}-\d{2}$/.test(req.query?.fy || '') ? req.query.fy : fyOf(todayIst()); const ms = await meetings(c); const on = todayIst();
    const held = ms.filter((m: any) => m.status === 'held' && m.date >= fyStart(fy) && m.date <= fyEnd(fy));
    const x = await co(c); const opc = x?.constitution === 'opc';
    const dirs = opc ? (await directors(c)).filter((d: any) => DIN_ROLES.includes(d.role) && (!d.ceased_on || d.ceased_on >= fyStart(fy)) && d.appointed_on <= fyEnd(fy)).length : undefined;
    const out = boardChecks(ms.filter((m: any) => m.status === 'held' && m.kind === 'board').map((m: any) => m.date), fy, on, { opc, directors: dirs });
    const prev = `${+fy.slice(0, 4) - 1}-${fy.slice(2, 4)}`; const agm = ms.find((m: any) => m.kind === 'agm' && m.status === 'held' && m.date >= fyStart(fy) && m.date <= fyEnd(fy));
    const agmBy = `${fy.slice(0, 4)}-09-30`; if (opc) out.push({ ok: true, text: 'No AGM needed for a one person company (s.96(1))' }); else out.push(agm ? { ok: agm.date <= agmBy, text: `AGM for FY ${prev} held on ${dmy(agm.date)}${agm.date > agmBy ? ' (after 30 September)' : ''}` } : { ok: on <= agmBy, text: on <= agmBy ? `AGM for FY ${prev} due by ${dmy(agmBy)}` : `AGM for FY ${prev} not entered (due by ${dmy(agmBy)})` });
    for (const m of held.concat(ms.filter((m: any) => m.status === 'planned' && m.date >= fyStart(fy) && m.date <= fyEnd(fy)))) for (const f of m.flags) out.push({ ok: false, text: `${m.number}: ${f}` });
    return { fy, checks: out }; }));

  // ---------- CS-02 registers ----------
  const REG: Record<string, string> = { members: 'Register of members (MGT-1)', charges: 'Register of charges (CHG-7)', contracts: 'Register of contracts with related parties (MBP-4)', loans: 'Register of loans, guarantees and investments (MBP-2)' };
  app.get('/api/cs/registers', h(async (req) => { const c = companyOf(req); const kind = REG[req.query?.kind] ? req.query.kind : 'members';
    const rows = (await db.query(`select id, kind, to_char(entry_on,'YYYY-MM-DD') entry_on, party, data, to_char(ended_on,'YYYY-MM-DD') ended_on, note from cs_register where company_id = $1 and kind = $2 order by entry_on, created_at`, [c, kind])).rows;
    const live = rows.filter((r: any) => !r.ended_on);
    const totals = kind === 'members' ? { shares: live.reduce((a: number, r: any) => a + (+r.data.shares || 0), 0), holders: new Set(live.map((r: any) => r.party.toLowerCase())).size }
      : kind === 'charges' ? { amount: live.reduce((a: number, r: any) => a + (+r.data.amount || 0), 0), open: live.length } : { entries: rows.length };
    return { kind, title: REG[kind], rows, totals }; }));
  const cleanR = (kind: string, b: any) => { const party = str(b.party); if (!party) throw new Bad(kind === 'members' ? 'Give the member name' : kind === 'charges' ? 'Give the charge holder' : 'Give the party'); if (!isDate(b.entry_on)) throw new Bad('Give the date');
    if (b.ended_on && (!isDate(b.ended_on) || b.ended_on < b.entry_on)) throw new Bad('End date must be on or after the entry'); const d = b.data || {}; let data: any;
    if (kind === 'members') { const shares = Math.round(+d.shares); if (!(shares > 0)) throw new Bad('Give the number of shares'); data = { folio: str(d.folio) || null, shares, class: str(d.class) || 'Equity', nominal: +d.nominal > 0 ? +d.nominal : 10, address: str(d.address) || null, pan: str(d.pan)?.toUpperCase() || null }; }
    else if (kind === 'charges') { const amount = +d.amount; if (!(amount > 0)) throw new Bad('Give the amount secured'); data = { amount, assets: str(d.assets) || null, charge_id: str(d.charge_id) || null, kind: str(d.kind) || 'Hypothecation' }; }
    else if (kind === 'contracts') { data = { nature: str(d.nature) || null, value: +d.value || 0, relation: str(d.relation) || null, approved_on: isDate(d.approved_on) ? d.approved_on : null, arm_length: !!d.arm_length }; if (!data.nature) throw new Bad('Give the nature of the contract'); }
    else { const amount = +d.amount; if (!(amount > 0)) throw new Bad('Give the amount'); data = { kind: ['loan', 'guarantee', 'security', 'investment'].includes(d.kind) ? d.kind : 'loan', amount, purpose: str(d.purpose) || null, rate: +d.rate || null, resolution: str(d.resolution) || null }; }
    return { party, data }; };
  app.post('/api/cs/registers', h(async (req) => { mustEdit(req); const c = companyOf(req); await mustCompany(c); const b: any = req.body || {}; const kind = REG[b.kind] ? b.kind : null; if (!kind) throw new Bad('Choose the register');
    const x = cleanR(kind, b); const r = (await db.query(`insert into cs_register (company_id, kind, entry_on, party, data, ended_on, note) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, kind, b.entry_on, x.party, JSON.stringify(x.data), b.ended_on || null, str(b.note) || null])).rows[0];
    await audit(db, req, 'cs_register', r.id, 'insert', null, { kind, party: x.party }); return { id: r.id }; }));
  app.put('/api/cs/registers/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const old = (await db.query(`select kind from cs_register where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!old) throw new Bad('No entry like that', 404);
    const b: any = req.body || {}; const x = cleanR(old.kind, b);
    await db.query(`update cs_register set entry_on = $2, party = $3, data = $4, ended_on = $5, note = $6 where id = $1`, [req.params.id, b.entry_on, x.party, JSON.stringify(x.data), b.ended_on || null, str(b.note) || null]);
    await audit(db, req, 'cs_register', req.params.id, 'update', null, { party: x.party, ended_on: b.ended_on || null }); return { ok: true }; }));

  // ---------- CS-02 MCA calendar ----------
  const calendar = async (c: string, fy: string) => { const x = await co(c); if (![...COMPANY, 'llp'].includes(x.constitution)) return { applies: false, items: [] as any[] };
    const ms = await meetings(c); const nextFy = `${+fy.slice(0, 4) + 1}-${String((+fy.slice(0, 4) + 2) % 100).padStart(2, '0')}`;
    const agmM = ms.find((m: any) => m.kind === 'agm' && m.status === 'held' && fyOf(m.date) === nextFy && m.date <= `${+fy.slice(0, 4) + 1}-12-31`);
    const charges = (await db.query(`select id, party, to_char(entry_on,'YYYY-MM-DD') entry_on, to_char(ended_on,'YYYY-MM-DD') ended_on from cs_register where company_id = $1 and kind = 'charges'`, [c])).rows;
    const resolutions = ms.filter((m: any) => m.status === 'held').flatMap((m: any) => m.agenda.map((a: any, i: number) => ({ a, i, m }))).filter(({ a }: any) => a.mgt14 && a.result === 'passed').map(({ a, i, m }: any) => ({ key: `${m.id}|${i}`, date: m.date, text: `${m.number}: ${a.item}` }));
    const due = [...dueList(fy, { constitution: x.constitution, agm: agmM ? { date: agmM.date, auditor: agmM.agenda.some((a: any) => a.auditor && a.result === 'passed') } : null, directors: await directors(c), charges, resolutions: [] }),
      ...dueList(nextFy, { constitution: x.constitution, agm: null, directors: [], charges, resolutions }).filter(d => /^(CHG|MGT-14|DIR-12)/.test(d.form))];
    for (const d of (await directors(c))) for (const k of dueList(nextFy, { constitution: x.constitution, directors: [d], charges: [], resolutions: [] }).filter(k => k.form === 'DIR-12')) if (!due.some(z => z.key === k.key)) due.push(k);
    const filed = (await db.query(`select id, key, form, to_char(due_on,'YYYY-MM-DD') due_on, to_char(filed_on,'YYYY-MM-DD') filed_on, srn, fee::float fee, note from cs_filing where company_id = $1`, [c])).rows; const on = todayIst();
    const items = due.filter((d, i, a) => a.findIndex(z => z.key === d.key) === i).map(d => { const f = filed.find((z: any) => z.key === d.key); const done = d.form === 'AGM' ? (agmM ? { filed_on: agmM.date, srn: agmM.number } : null) : f;
      return { ...d, filed: done ?? null, filing_id: f?.id ?? null, state: done ? ((done.filed_on > d.due_on) ? 'late' : 'done') : d.due_on < on ? (d.form === 'MSME-1' ? 'check' : 'overdue') : days(on, d.due_on) <= 30 ? 'due' : 'upcoming' }; })
      .sort((a, b) => a.due_on.localeCompare(b.due_on));
    return { applies: true, constitution: x.constitution, items }; };
  app.get('/api/cs/calendar', h(async (req) => { const c = companyOf(req); const fy = /^\d{4}-\d{2}$/.test(req.query?.fy || '') ? req.query.fy : fyOf(monthsBack(todayIst(), 9)); return { fy, ...(await calendar(c, fy)) }; }));
  app.post('/api/cs/filings', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const key = str(b.key), form = str(b.form); if (!key || !form) throw new Bad('Choose the filing');
    if (!isDate(b.filed_on)) throw new Bad('Give the date filed'); if (b.filed_on > todayIst()) throw new Bad('The filing date cannot be ahead'); const srn = str(b.srn)?.toUpperCase() || null; if (srn && !/^[A-Z][0-9A-Z]{7,11}$/.test(srn)) throw new Bad('SRN looks wrong (a letter then 8 to 11 letters or digits)');
    // UX-44: only a filing the calendar asks for; UX-43: an event-based form cannot be filed before its event.
    const base = fyOf(monthsBack(todayIst(), 9)); const shift = (f: string, n: number) => `${+f.slice(0, 4) + n}-${String((+f.slice(0, 4) + n + 1) % 100).padStart(2, '0')}`;
    const tail = /\|(\d{4}-\d{2})$/.exec(key)?.[1]; let item: any = null;
    for (const f of [...new Set([tail, base, shift(base, -1), shift(base, 1)].filter(Boolean) as string[])]) { item = (await calendar(c, f)).items.find((i: any) => i.key === key); if (item) break; }
    if (!item || item.form !== form) throw new Bad('That filing is not in the MCA calendar: choose it from the calendar');
    const EVENT_DAYS: Record<string, [number, string]> = { 'ADT-1': [15, 'the AGM that appointed the auditor'], 'MGT-14': [30, 'the resolution'] };
    const ev = EVENT_DAYS[form]; if (ev && b.filed_on < addDays(item.due_on, -ev[0])) throw new Bad(`${form} cannot be filed before ${ev[1]} (${addDays(item.due_on, -ev[0]).split('-').reverse().join('-')})`);
    const r = (await db.query(`insert into cs_filing (company_id, key, form, due_on, filed_on, srn, fee, note) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (company_id, key) do update set filed_on = excluded.filed_on, srn = excluded.srn, fee = excluded.fee, note = excluded.note returning id`,
      [c, key, form, item.due_on, b.filed_on, srn, +b.fee > 0 ? +b.fee : null, str(b.note) || null])).rows[0];
    await audit(db, req, 'cs_filing', r.id, 'insert', null, { key, srn }); return { id: r.id }; }));
  app.delete('/api/cs/filings/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const r = await db.query(`delete from cs_filing where id = $1 and company_id = $2 returning key`, [req.params.id, c]).catch(() => ({ rowCount: 0, rows: [] }));
    if (!r.rowCount) throw new Bad('No filing like that', 404); await audit(db, req, 'cs_filing', req.params.id, 'delete', { key: r.rows[0].key }, null); return { ok: true }; }));
  app.get('/api/cs/summary', h(async (req) => { const c = companyOf(req); const x = await co(c); if (![...COMPANY, 'llp'].includes(x.constitution)) return { applies: false };
    const fy = fyOf(monthsBack(todayIst(), 9)); const cal = await calendar(c, fy); const ms = await meetings(c); const cur = fyOf(todayIst());
    return { applies: true, overdue: cal.items.filter((i: any) => i.state === 'overdue').length, due: cal.items.filter((i: any) => i.state === 'due').length, board_meetings: ms.filter((m: any) => m.kind === 'board' && m.status === 'held' && fyOf(m.date) === cur).length,
      unsigned: ms.filter((m: any) => m.status === 'held' && !m.minutes_signed_on).length, directors: (await directors(c)).filter((d: any) => !d.ceased_on && DIN_ROLES.includes(d.role)).length }; }));
}
