// HRMS additions (HR-07..HR-11):
//   HR-07 biometric attendance: read the punch file a device exports (ZKTeco/eSSL attlog, CSV or Excel with
//         code + date/time, or a daily In/Out report), match the device's user number to the employee, and mark
//         attendance from the first and last punch: present, half day or absent by hours worked, late minutes and overtime.
//   HR-08 shift rosters: shifts (times, break, grace, full/half-day hours, overtime after), a default shift per
//         employee and a day-by-day roster; night shifts take punches after midnight to the day the shift began.
//   HR-09 full and final settlement: final month's pay, leave encashment, gratuity, notice pay and loan recovery,
//         posted as one journal and paid from the bank; the employee is marked as left.
//   HR-10 recruitment (openings, candidates by stage, join = new employee) and onboarding checklist.
//   HR-11 performance appraisals: goals with weights, self and manager scores, rating, increment applied to salary.
// Reading is for the owner, accountant and CA reviewer (selfservice.ts HR_PRIVATE covers /api/hrms); changes need edit rights.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import ExcelJS from 'exceljs';
import { Bad, companyOf, mustEdit, audit, h, str, todayIst } from './common.ts';
import { monthAttendance, leaveBalance } from './hr.ts';
import { calcSlip, structureOn, components, statKind, EMPLOYER_EXP, monthName } from './payroll.ts';
import { gratuityOf, GRATUITY_LIMIT } from './benefits.ts';

type Db = pg.Pool | pg.PoolClient;
const r0 = (n: number) => Math.round(n);
const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mins = (t: string) => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const DEFAULT_SHIFT = { id: null, code: 'GEN', name: 'General', starts: '09:00', ends: '18:00', break_min: 60, grace_min: 10, full_hours: 8, half_hours: 4, ot_after_min: 30 };

// ---------- HR-07: reading device files ----------
const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** A date in any common device format, as YYYY-MM-DD (day first for d/m/y, as Indian devices write it). */
export function parseDate(s: string): string | null {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return ymd(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3})[A-Za-z]*[-/. ,]+(\d{2,4})/))) return MON[m[2].toLowerCase()] ? ymd(yr(+m[3]), MON[m[2].toLowerCase()], +m[1]) : null;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) return ymd(yr(+m[3]), +m[2], +m[1]);
  return null;
}
const yr = (y: number) => y < 100 ? 2000 + y : y;
const ymd = (y: number, m: number, d: number) => { if (m < 1 || m > 12 || d < 1 || d > 31) return null; const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return isNaN(Date.parse(s)) || new Date(s).getUTCDate() !== d ? null : s; };
/** A time as HH:MM (24 hours), from 9:05, 09:05:33 or 6:30 PM. */
export function parseTime(s: string): string | null {
  const m = String(s || '').trim().match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?/); if (!m) return null;
  let hr = +m[1]; const mi = +m[2]; if (m[3]) { const pm = /p/i.test(m[3]); if (hr === 12) hr = pm ? 12 : 0; else if (pm) hr += 12; }
  return hr < 24 && mi < 60 ? hhmm(hr * 60 + mi) : null;
}
const ID_COL = /^(emp(loyee)?[\s._-]*(code|id|no\.?|number)|user[\s._-]*(id|no)|enroll(ment)?[\s._-]*(id|no)?|badge(\s*no)?|ac[\s.-]*no\.?|card[\s._-]*(no|number)|device[\s._-]*(user|id)|staff[\s._-]*(code|id)|id|code|pin)$/i;
const DT_COL = /^(date[\s_-]*time|punch[\s_-]*(date[\s_-]*)?time|log[\s_-]*(date[\s_-]*)?time|time[\s_-]*stamp|check[\s_-]*time|att(endance)?[\s_-]*time)$/i;
const D_COL = /^(date|att(endance)?[\s_-]*date|log[\s_-]*date|punch[\s_-]*date|work[\s_-]*date)$/i;
const T_COL = /^(time|punch|punch[\s_-]*time|log[\s_-]*time)$/i;
const IN_COL = /^(in|in[\s_-]*time|first[\s_-]*in|check[\s_-]*in|time[\s_-]*in|in[\s_-]*punch)$/i;
const OUT_COL = /^(out|out[\s_-]*time|last[\s_-]*out|check[\s_-]*out|time[\s_-]*out|out[\s_-]*punch)$/i;

export type Punch = { id: string; at: string };   // at = 'YYYY-MM-DD HH:MM'
/** Punches from a device export: ZKTeco/eSSL attlog lines, or a table (CSV, tab, semicolon or Excel rows) with headings. */
export function parsePunches(rows: string[][]): { format: string; punches: Punch[]; skipped: number } {
  const punches: Punch[] = []; let skipped = 0;
  const clean = rows.map(r => r.map(c => String(c ?? '').trim())).filter(r => r.some(c => c));
  // attlog: "  12\t2026-11-03 09:02:11\t1\t0\t1\t0" (one punch per line, id first, date and time together)
  const attlog = clean.length && clean.slice(0, 5).every(r => r.length >= 2 && /^\S+$/.test(r[0]) && parseDate(r[1]) && parseTime(r[1].slice(10) || r[2] || ''));
  if (attlog) {
    for (const r of clean) { const d = parseDate(r[1]); const t = parseTime(r[1].length > 10 ? r[1].slice(10) : r[2] || ''); if (d && t) punches.push({ id: r[0].replace(/^0+(?=\d)/, ''), at: `${d} ${t}` }); else skipped++; }
    return { format: 'Device log (attlog)', punches, skipped };
  }
  const hi = clean.findIndex(r => r.some(c => ID_COL.test(c)) && r.some(c => DT_COL.test(c) || D_COL.test(c) || IN_COL.test(c)));
  if (hi < 0) throw new Bad('Could not find the columns: the file needs an employee or device code and the date and time of each punch (or In and Out times)');
  const hd = clean[hi]; const col = (re: RegExp) => hd.findIndex(c => re.test(c));
  const ic = col(ID_COL), dtc = col(DT_COL), dc = col(D_COL), tc = col(T_COL), inc = col(IN_COL), outc = col(OUT_COL);
  const format = inc >= 0 ? 'Daily In/Out report' : 'Punch list';
  for (const r of clean.slice(hi + 1)) {
    const id = (r[ic] || '').replace(/^0+(?=\d)/, ''); if (!id) { skipped++; continue; }
    const d = parseDate(dtc >= 0 ? r[dtc] : r[dc]); if (!d) { skipped++; continue; }
    const times = inc >= 0 ? [r[inc], outc >= 0 ? r[outc] : ''] : [dtc >= 0 ? (r[dtc].length > 10 ? r[dtc].slice(10) : r[tc] || '') : r[tc]];
    let any = false; for (const x of times) { const t = parseTime(x || ''); if (t) { punches.push({ id, at: `${d} ${t}` }); any = true; } }
    if (!any) skipped++;
  }
  return { format, punches, skipped };
}
async function fileRows(b: any): Promise<string[][]> {
  const name = str(b.name, 200).toLowerCase();
  if (/\.xlsx$/.test(name)) {
    if (!b.file) throw new Bad('Attach the Excel file');
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(String(b.file), 'base64') as any);
    const ws = wb.worksheets[0]; if (!ws) throw new Bad('The Excel file has no sheet'); const out: string[][] = [];
    ws.eachRow({ includeEmpty: false }, row => { const r: string[] = []; row.eachCell({ includeEmpty: true }, (cell, i) => {
      const v: any = cell.value; r[i - 1] = v instanceof Date ? v.toISOString().slice(0, 16).replace('T', ' ') : v && typeof v === 'object' && 'result' in v ? String(v.result) : cell.text; }); out.push(r); });
    return out;
  }
  const text = b.text != null ? String(b.text) : b.file ? Buffer.from(String(b.file), 'base64').toString('utf8') : '';
  if (!text.trim()) throw new Bad('The file is empty');
  if (text.length > 8 * 1024 * 1024) throw new Bad('The file is over 8 MB: export a shorter period');
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const delim = lines.slice(0, 5).some(l => l.includes('\t')) ? '\t' : lines.slice(0, 5).some(l => l.split(';').length > l.split(',').length) ? ';' : ',';
  return lines.map(l => splitCsv(l, delim));
}
const splitCsv = (l: string, d: string) => { const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === d) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; };

/** One day's attendance from that day's punches and shift. */
export function dayFromPunches(times: string[], sh: typeof DEFAULT_SHIFT, off: boolean) {
  const ms = times.map(mins).sort((a, b) => a - b); const night = mins(sh.ends) <= mins(sh.starts);
  const adj = night ? ms.map(m => m < mins(sh.starts) - 240 ? m + 1440 : m).sort((a, b) => a - b) : ms;
  const first = adj[0], last = adj[adj.length - 1];
  let worked = adj.length > 1 ? last - first : 0; if (worked > 5 * 60) worked = Math.max(0, worked - sh.break_min);
  const late = Math.max(0, first - mins(sh.starts)); const full = Number(sh.full_hours) * 60, half = Number(sh.half_hours) * 60;
  const otMin = worked - full; const ot = off ? Math.floor(worked / 30) / 2 : otMin > sh.ot_after_min ? Math.floor(otMin / 30) / 2 : 0;
  let status: string, note: string | null = null;
  if (off) status = 'OFF';
  else if (adj.length === 1) { status = 'P'; note = 'Missed punch: one punch only'; }
  else if (worked >= full - sh.grace_min) status = 'P';
  else if (worked >= half) status = 'H';
  else { status = 'A'; note = `Worked ${Math.floor(worked / 60)}h ${worked % 60}m only`; }
  return { in_time: hhmm(first), out_time: adj.length > 1 ? hhmm(last) : null, worked, late: late > sh.grace_min ? late : 0, ot, status, note };
}

export function registerHrms(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const ledgerFor = async (c: string, code: string, name: string, group: string) => (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
    ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = $4 returning id`, [c, code, name, group])).rows[0].id;
  const empOf = async (c: string, id: any) => { const e = (await db.query(`select id, code, name, department, designation, weekly_off, shift_id, device_id, manager_id, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!e) throw new Bad('No such employee', 404); return e; };

  // ---------- HR-08 shifts and roster ----------
  const shiftOut = (r: any) => ({ ...r, full_hours: Number(r.full_hours), half_hours: Number(r.half_hours) });
  const shifts = async (c: string) => (await db.query(`select id, code, name, to_char(starts,'HH24:MI') starts, to_char(ends,'HH24:MI') ends, break_min, grace_min, full_hours, half_hours, ot_after_min, is_active from shift where company_id = $1 order by code`, [c])).rows.map(shiftOut);
  const cleanShift = (b: any) => {
    const code = str(b.code, 6).toUpperCase(); if (!/^[A-Z0-9]{1,6}$/.test(code)) throw new Bad('Give a short code: letters and numbers, up to 6');
    const name = str(b.name, 60); if (!name) throw new Bad('Give the shift a name');
    const starts = parseTime(b.starts), ends = parseTime(b.ends); if (!starts || !ends) throw new Bad('Give the start and end times');
    const full = Number(b.full_hours ?? 8), half = Number(b.half_hours ?? full / 2); if (!(full > 0 && full <= 16) || !(half >= 0 && half < full)) throw new Bad('Full-day hours must be more than half-day hours');
    const n = (v: any, d: number, max: number) => { const x = v === undefined || v === '' ? d : Math.round(Number(v)); if (!(x >= 0 && x <= max)) throw new Bad('Minutes are out of range'); return x; };
    return { code, name, starts, ends, break_min: n(b.break_min, 0, 240), grace_min: n(b.grace_min, 10, 120), full_hours: full, half_hours: half, ot_after_min: n(b.ot_after_min, 30, 240), is_active: b.is_active !== false };
  };
  app.get('/api/hrms/shifts', h(async (req) => shifts(companyOf(req))));
  app.post('/api/hrms/shifts', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = cleanShift(req.body || {});
    const r = (await db.query(`insert into shift (company_id, code, name, starts, ends, break_min, grace_min, full_hours, half_hours, ot_after_min, is_active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      on conflict (company_id, code) do nothing returning id`, [c, x.code, x.name, x.starts, x.ends, x.break_min, x.grace_min, x.full_hours, x.half_hours, x.ot_after_min, x.is_active])).rows[0];
    if (!r) throw new Bad(`Shift ${x.code} already exists`, 409); await audit(db, req, 'shift', r.id, 'insert', null, x); return { id: r.id, ...x }; }));
  app.put('/api/hrms/shifts/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = cleanShift(req.body || {});
    const r = await db.query(`update shift set code=$3, name=$4, starts=$5, ends=$6, break_min=$7, grace_min=$8, full_hours=$9, half_hours=$10, ot_after_min=$11, is_active=$12 where id = $1 and company_id = $2`,
      [req.params.id, c, x.code, x.name, x.starts, x.ends, x.break_min, x.grace_min, x.full_hours, x.half_hours, x.ot_after_min, x.is_active]).catch(e => { if (e.code === '23505') throw new Bad(`Shift ${x.code} already exists`, 409); throw e; });
    if (!r.rowCount) throw new Bad('No such shift', 404); await audit(db, req, 'shift', req.params.id, 'update', null, x); return { id: req.params.id, ...x }; }));

  // Employees with their device number and default shift (for the device and roster screens).
  app.get('/api/hrms/staff', h(async (req) => { const c = companyOf(req); const on = todayIst();
    return (await db.query(`select e.id, e.code, e.name, e.department, e.designation, e.device_id, e.shift_id, s.code shift, e.weekly_off, to_char(e.doj,'YYYY-MM-DD') doj, to_char(e.dol,'YYYY-MM-DD') dol, (e.dol is null or e.dol >= $2) active
      from employee e left join shift s on s.id = e.shift_id where e.company_id = $1 order by e.code`, [c, on])).rows; }));
  app.put('/api/hrms/staff/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const e = await empOf(c, req.params.id); const b: any = req.body || {};
    const dev = b.device_id === undefined ? e.device_id : str(b.device_id, 20).replace(/^0+(?=\d)/, '') || null;
    const sh = b.shift_id === undefined ? e.shift_id : b.shift_id || null;
    if (sh && !(await db.query('select 1 from shift where id = $1 and company_id = $2', [sh, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('No such shift');
    await db.query('update employee set device_id = $3, shift_id = $4 where id = $1 and company_id = $2', [e.id, c, dev, sh]).catch(x => { if (x.code === '23505') throw new Bad(`Device number ${dev} is already given to another employee`, 409); throw x; });
    await audit(db, req, 'employee', e.id, 'update', { device_id: e.device_id, shift_id: e.shift_id }, { device_id: dev, shift_id: sh }); return { ok: true }; }));

  // Roster: a week (or any span up to 31 days) by employee; a cell is a shift, a weekly off (null), or the default.
  app.get('/api/hrms/roster', h(async (req) => { const c = companyOf(req); const from = isDate(req.query?.from) ? req.query.from : todayIst();
    const n = Math.min(Math.max(Number(req.query?.days) || 7, 1), 31); const to = addDays(from, n - 1); const days = Array.from({ length: n }, (_, i) => addDays(from, i));
    const emps = (await db.query(`select e.id, e.code, e.name, e.shift_id, e.weekly_off from employee e where e.company_id = $1 and e.doj <= $3 and (e.dol is null or e.dol >= $2) order by e.code`, [c, from, to])).rows;
    const cells = (await db.query(`select employee_id, to_char(date,'YYYY-MM-DD') d, shift_id from roster where company_id = $1 and date between $2 and $3`, [c, from, to])).rows;
    const m = new Map(cells.map((x: any) => [x.employee_id + x.d, x.shift_id]));
    // Someone with no usual shift works the first shift in use (as device attendance judges them), not "Off" (BUG-36).
    const list = await shifts(c); const def = list.find((s: any) => s.is_active)?.id ?? null;
    return { from, to, days, shifts: list, rows: emps.map((e: any) => ({ ...e, shift_id: e.shift_id ?? def, cells: days.map(d => {
      const k = e.id + d; const wd = new Date(d + 'T00:00:00Z').getUTCDay();
      return m.has(k) ? { d, shift_id: m.get(k), set: true } : { d, shift_id: e.weekly_off.includes(wd) ? null : e.shift_id ?? def, set: false }; }) })) }; }));
  app.put('/api/hrms/roster', h(async (req) => { mustEdit(req); const c = companyOf(req); const list = Array.isArray(req.body?.cells) ? req.body.cells : [];
    if (!list.length || list.length > 2000) throw new Bad('Nothing to save');
    const cl = await db.connect(); let n = 0;
    try { await cl.query('begin');
      for (const x of list) { if (!isDate(x.date)) throw new Bad('Date as YYYY-MM-DD'); await empOf(c, x.employee_id);
        if (x.shift_id === 'default') { await cl.query('delete from roster where employee_id = $1 and date = $2', [x.employee_id, x.date]); n++; continue; }
        if (x.shift_id && !(await cl.query('select 1 from shift where id = $1 and company_id = $2', [x.shift_id, c])).rowCount) throw new Bad('No such shift');
        await cl.query(`insert into roster (company_id, employee_id, date, shift_id) values ($1,$2,$3,$4) on conflict (employee_id, date) do update set shift_id = excluded.shift_id`, [c, x.employee_id, x.date, x.shift_id || null]); n++; }
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'roster', String(list[0].date), 'update', null, { cells: n }); return { ok: true, saved: n }; }));

  // ---------- HR-07 device punches ----------
  async function plan(c: string, b: any) {
    const { format, punches, skipped } = parsePunches(await fileRows(b));
    if (!punches.length) throw new Bad('No punches found in the file');
    const emps = (await db.query(`select id, code, name, device_id, shift_id, weekly_off, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee where company_id = $1`, [c])).rows;
    const byDev = new Map<string, any>(); for (const e of emps) { if (e.code) byDev.set(e.code.toUpperCase(), e); }
    for (const e of emps) if (e.device_id) byDev.set(String(e.device_id).toUpperCase(), e);   // the device number wins over the code
    const unknown = new Map<string, number>(); const mine: { e: any; at: string }[] = [];
    for (const p of punches) { const e = byDev.get(p.id.toUpperCase()); if (e) mine.push({ e, at: p.at }); else unknown.set(p.id, (unknown.get(p.id) || 0) + 1); }
    const dates = punches.map(p => p.at.slice(0, 10)).sort();
    return { format, skipped, punches: punches.length, matched: mine.length, employees: new Set(mine.map(x => x.e.id)).size, from: dates[0], to: dates[dates.length - 1],
      unknown: [...unknown].map(([id, n]) => ({ id, punches: n })), mine };
  }
  app.post('/api/hrms/punches/preview', { bodyLimit: 12 * 1024 * 1024 }, h(async (req) => { const c = companyOf(req); const { mine, ...p } = await plan(c, req.body || {});
    return { ...p, sample: mine.slice(0, 8).map(x => ({ code: x.e.code, name: x.e.name, at: x.at })) }; }));

  app.post('/api/hrms/punches/import', { bodyLimit: 12 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b: any = req.body || {}; const p = await plan(c, b); const overwrite = b.overwrite === true;
    const shiftList = await shifts(c); const shById = new Map(shiftList.map((s: any) => [s.id, s]));
    const def = shiftList.find((s: any) => s.is_active) || DEFAULT_SHIFT;
    const cl = await db.connect(); let fresh = 0, marked = 0, kept = 0; const imp = { id: '' }; const absentDays = { n: 0 };
    try {
      await cl.query('begin');
      imp.id = (await cl.query(`insert into punch_import (company_id, file_name, format, punches, unknown, from_date, to_date, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [c, str(b.name, 200) || null, p.format, p.punches, JSON.stringify(p.unknown), p.from, p.to, req.user.id])).rows[0].id;
      for (const x of p.mine) fresh += (await cl.query(`insert into punch (company_id, employee_id, at, import_id) values ($1,$2,$3,$4) on conflict do nothing`, [c, x.e.id, x.at, imp.id])).rowCount || 0;
      // Group by the day the shift began (night shifts carry early-morning punches back a day).
      const roster = new Map((await cl.query(`select employee_id, to_char(date,'YYYY-MM-DD') d, shift_id from roster where company_id = $1 and date between $2 and $3`, [c, addDays(p.from, -1), p.to])).rows.map((r: any) => [r.employee_id + r.d, r.shift_id]));
      const shiftOn = (e: any, d: string) => { const k = e.id + d; if (roster.has(k)) return { sh: roster.get(k) ? shById.get(roster.get(k)) || def : def, off: !roster.get(k) };
        const wd = new Date(d + 'T00:00:00Z').getUTCDay(); return { sh: (e.shift_id && shById.get(e.shift_id)) || def, off: e.weekly_off.includes(wd) }; };
      const days = new Map<string, { e: any; d: string; times: string[] }>();
      const dayOf = (e: any, at: string) => { let d = at.slice(0, 10); const t = at.slice(11, 16);
        const prev = shiftOn(e, addDays(d, -1)).sh; if (mins(prev.ends) <= mins(prev.starts) && mins(t) < mins(prev.ends) + 240) d = addDays(d, -1); return { d, t }; };
      for (const x of p.mine) { const { d } = dayOf(x.e, x.at); const k = x.e.id + d; if (!days.has(k)) days.set(k, { e: x.e, d, times: [] }); }
      // Each day is worked out from every punch kept for it, not only this file's: a noon export then an evening one
      // must give the morning In and the evening Out (BUG-31).
      const byId = new Map(p.mine.map(x => [x.e.id, x.e])); const ids = [...byId.keys()];
      for (const r of (await cl.query(`select employee_id, to_char(at,'YYYY-MM-DD HH24:MI') at from punch where employee_id = any($1) and at >= $2::date and at < $3::date + 2 order by at`, [ids, addDays(p.from, -1), p.to])).rows) {
        const e = byId.get(r.employee_id); const { d, t } = dayOf(e, r.at); const day = days.get(e.id + d); if (day) day.times.push(t); }
      const hol = new Set((await cl.query(`select to_char(date,'YYYY-MM-DD') d from holiday where company_id = $1 and date between $2 and $3`, [c, addDays(p.from, -1), p.to])).rows.map((r: any) => r.d));
      for (const { e, d, times } of days.values()) {
        if (d < e.doj || (e.dol && d > e.dol)) continue;
        const leave = (await cl.query(`select half_day from leave_request where employee_id = $1 and status = 'approved' and $2::date between from_date and to_date`, [e.id, d])).rows[0];
        if (leave && !leave.half_day) { kept++; continue; }    // approved leave stands
        const old = (await cl.query(`select source from attendance where employee_id = $1 and date = $2`, [e.id, d])).rows[0];
        if (old && old.source !== 'device' && !overwrite) { kept++; continue; }   // marked by hand: keep unless asked
        const { sh, off } = shiftOn(e, d); const isOff = off || hol.has(d); const x = dayFromPunches([...new Set(times)], sh, isOff);
        const status = x.status === 'OFF' ? (hol.has(d) ? 'HO' : 'WO') : leave?.half_day && x.status !== 'P' ? 'H' : x.status;
        const note = x.status === 'OFF' ? `Worked ${Math.floor(x.worked / 60)}h ${x.worked % 60}m on ${hol.has(d) ? 'a holiday' : 'a weekly off'}` : x.note;
        await cl.query(`insert into attendance (company_id, employee_id, date, status, in_time, out_time, ot_hours, note, marked_by, source, late_min, worked_min) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'device',$10,$11)
          on conflict (employee_id, date) do update set status = excluded.status, in_time = excluded.in_time, out_time = excluded.out_time, ot_hours = excluded.ot_hours, note = excluded.note,
            marked_by = excluded.marked_by, source = 'device', late_min = excluded.late_min, worked_min = excluded.worked_min`, [c, e.id, d, status, x.in_time, x.out_time, x.ot || 0, note, req.user.id, x.late || null, x.worked]);
        marked++;
      }
      // A working day in the file's period with no punch at all is an absence (BUG-32): before this it stayed unmarked
      // and was paid. Only for people on the device (a device number, or punches in this file); weekly offs, holidays,
      // approved leave and days marked by hand are left alone. A later file with punches for that day replaces it.
      let absent = 0;
      if (b.mark_absent !== false) {
        const onDevice = (await cl.query(`select id, code, name, shift_id, weekly_off, to_char(doj,'YYYY-MM-DD') doj, to_char(dol,'YYYY-MM-DD') dol from employee
          where company_id = $1 and (device_id is not null or id = any($2))`, [c, [...new Set(p.mine.map(x => x.e.id))]])).rows;
        for (const e of onDevice) for (let d = p.from; d <= p.to; d = addDays(d, 1)) {
          if (d < e.doj || (e.dol && d > e.dol) || days.has(e.id + d) || hol.has(d) || shiftOn(e, d).off) continue;
          if ((await cl.query(`select 1 from leave_request where employee_id = $1 and status = 'approved' and $2::date between from_date and to_date`, [e.id, d])).rowCount) continue;
          if ((await cl.query(`select 1 from punch where employee_id = $1 and at >= $2::date and at < $2::date + 1`, [e.id, d])).rowCount) continue;   // punched (a night shift's Out lands here)
          if ((await cl.query(`select 1 from attendance where employee_id = $1 and date = $2`, [e.id, d])).rowCount) continue;   // any mark already there stands
          await cl.query(`insert into attendance (company_id, employee_id, date, status, note, marked_by, source) values ($1,$2,$3,'A','No punch on the device',$4,'device')`, [c, e.id, d, req.user.id]);
          absent++;
        }
      }
      marked += absent; absentDays.n = absent;
      await cl.query('update punch_import set new_punches = $2, days = $3 where id = $1', [imp.id, fresh, marked]);
      await cl.query('commit');
    } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'punch_import', imp.id, 'insert', null, { file: b.name, punches: p.punches, days: marked });
    return { id: imp.id, format: p.format, punches: p.punches, new_punches: fresh, days_marked: marked, absent_days: absentDays.n, days_kept: kept, unknown: p.unknown, from: p.from, to: p.to, skipped: p.skipped };
  }));
  app.get('/api/hrms/punch-imports', h(async (req) => (await db.query(`select i.id, i.file_name, i.format, i.punches, i.new_punches, i.days, i.unknown, to_char(i.from_date,'YYYY-MM-DD') from_date, to_char(i.to_date,'YYYY-MM-DD') to_date,
      to_char(i.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, u.name by from punch_import i left join app_user u on u.id = i.created_by where i.company_id = $1 order by i.created_at desc limit 50`, [companyOf(req)])).rows));
  // A day's register from the device: in, out, hours, late and overtime by employee.
  app.get('/api/hrms/day', h(async (req) => { const c = companyOf(req); const d = isDate(req.query?.date) ? req.query.date : todayIst();
    return { date: d, rows: (await db.query(`select e.id, e.code, e.name, a.status, to_char(a.in_time,'HH24:MI') in_time, to_char(a.out_time,'HH24:MI') out_time, a.worked_min, a.late_min, a.ot_hours::float ot_hours, a.note, a.source,
        (select count(*)::int from punch p where p.employee_id = e.id and p.at::date = $2) punches
      from employee e left join attendance a on a.employee_id = e.id and a.date = $2 where e.company_id = $1 and e.doj <= $2 and (e.dol is null or e.dol >= $2) order by e.code`, [c, d])).rows }; }));

  // ---------- HR-09 full and final settlement ----------
  async function settle(req: any, c: string, b: any) {
    const e = await empOf(c, b.employee_id);
    if (!isDate(b.last_day)) throw new Bad('Give the last working day'); const resign = isDate(b.resign_date) ? b.resign_date : b.last_day;
    if (b.last_day < e.doj) throw new Bad('The last day is before the joining date'); if (resign > b.last_day) throw new Bad('The resignation date is after the last day');
    const noticeDays = Math.max(0, Math.round(Number(b.notice_days) || 0)), served = Math.max(0, Math.round(Number(b.notice_served ?? noticeDays) || 0));
    const month = b.last_day.slice(0, 7); const lines: any[] = []; let slip: any = null; const notes: string[] = [];
    const paidRun = (await db.query(`select 1 from payslip s join payroll_run p on p.id = s.run_id where s.employee_id = $1 and p.month = $2 and p.status = 'posted'`, [e.id, month])).rowCount;
    const st = await structureOn(db, e.id, b.last_day);
    if (!st) notes.push('No salary structure: the final month\'s pay is not worked out');
    else if (paidRun) notes.push(`Salary for ${monthName(month)} is already in a posted payroll run`);
    else {
      const att = (await monthAttendance(db, c, month, e.id)).rows[0]; if (!att) throw new Bad('Not in service that month');
      const after = att.cells.filter((x: any) => x.d > b.last_day && x.s !== null);
      const lopAfter = after.reduce((a: number, x: any) => a + (x.s === 'A' ? 1 : x.s === 'H' && !x.leave ? 0.5 : 0), 0);
      const t = { ...att.totals, paid_days: att.totals.paid_days - after.length + lopAfter, not_marked: att.cells.filter((x: any) => x.d <= b.last_day && x.src === 'none').length };
      slip = await calcSlip(db, c, { ...att, dol: b.last_day }, { ...att, totals: t }, month);
      for (const l of slip.lines.filter((l: any) => l.kind !== 'employer' && l.amount)) lines.push({ code: l.code, name: `${l.name} (${monthName(month)}, ${t.paid_days} days)`, kind: l.kind, amount: l.amount, from: 'slip' });
    }
    // Leave encashment: earned leave left, at (Basic + DA) / 26 a day.
    const comps = await components(db, c); const full = new Map<string, number>((st?.lines ?? []).map((l: any) => [String(l.code), Number(l.value) || 0] as [string, number]));
    const fixedOf = (code: string) => { const x: any = comps.find((k: any) => k.code === code); return x && x.calc === 'fixed' ? full.get(code) || 0 : 0; };
    const basicDa = fixedOf('BASIC') + fixedOf('DA');
    const el = (await leaveBalance(db, c, e.id, b.last_day, b.last_day)).find   /* earned up to the last day only (BUG-35) */((x: any) => x.code === 'EL');
    if (el && el.balance > 0 && basicDa > 0 && b.encash !== false) lines.push({ code: 'LEAVE_ENC', name: `Leave encashment: ${el.balance} days of earned leave at ₹${r2(basicDa / 26)} a day`, kind: 'earning', amount: r0(el.balance * basicDa / 26) });
    // Gratuity, when the years of service qualify.
    const g = await gratuityOf(db, e.id, b.last_day);
    if (g.eligible && !g.wages) {   // no posted payslip yet: wages from the salary structure (Basic + DA, with the 50% rule)
      const gross = [...full.entries()].filter(([k]) => fixedOf(k) > 0).reduce((a, [, v]) => a + v, 0);
      g.wages = r0(basicDa + Math.max(0, (gross - basicDa) - gross / 2)); g.amount = Math.min(GRATUITY_LIMIT, r0(g.wages * 15 / 26 * g.years)); }
    if (g.eligible && g.amount > 0) lines.push({ code: 'GRATUITY', name: `Gratuity: ${g.years} years at 15 days' wages (₹${g.wages.toLocaleString('en-IN')} a month)`, kind: 'earning', amount: g.amount });
    else if (g.eligible) notes.push('No gratuity: no wages found for it');
    else notes.push(`No gratuity: ${g.years} years of service, ${g.min_years} needed`);
    // Notice not served: recovered at the monthly gross / 30 a day, unless waived.
    const monthGross = slip ? slip.lines.filter((l: any) => l.kind === 'earning').reduce((a: number, l: any) => a + (l.full || 0), 0) : [...full.values()].reduce((a, v) => a + v, 0);
    const short = noticeDays - served;
    if (short > 0 && !b.waive_notice && monthGross > 0) lines.push({ code: 'NOTICE', name: `Notice pay: ${short} of ${noticeDays} days not served`, kind: 'deduction', amount: r0(monthGross / 30 * short) });
    // Loans and advances still due (after any instalment already on the final slip).
    const loans = (await call(req, 'GET', `/api/payroll/loans?employee_id=${e.id}`)).filter((l: any) => l.status === 'active' && l.balance > 0);
    const onSlip = slip ? slip.lines.filter((l: any) => l.code === 'LOAN').reduce((a: number, l: any) => a + l.amount, 0) : 0;
    const due = r2(loans.reduce((a: number, l: any) => a + l.balance, 0) - onSlip);
    if (due > 0) lines.push({ code: 'LOAN_REC', name: `Loans and advances still due (${loans.length})`, kind: 'deduction', amount: due, loans: loans.map((l: any) => ({ id: l.id, amount: l.balance })) });
    for (const x of Array.isArray(b.extra) ? b.extra.slice(0, 10) : []) { const amt = r2(Number(x.amount) || 0); if (amt > 0) lines.push({ code: x.kind === 'deduction' ? 'OTHER_DED' : 'OTHER_ADD', name: str(x.name, 80) || 'Other', kind: x.kind === 'deduction' ? 'deduction' : 'earning', amount: amt }); }
    const earn = r2(lines.filter(l => l.kind === 'earning').reduce((a, l) => a + l.amount, 0)), ded = r2(lines.filter(l => l.kind === 'deduction').reduce((a, l) => a + l.amount, 0));
    return { employee: { id: e.id, code: e.code, name: e.name, doj: e.doj, designation: e.designation }, resign_date: resign, last_day: b.last_day, reason: str(b.reason, 200) || null,
      notice_days: noticeDays, notice_served: served, lines, slip, earnings: earn, deductions: ded, total: r2(earn - ded), notes, loans: loans.map((l: any) => l.id) };
  }
  const exitOut = async (c: string, id: string) => { const x = (await db.query(`select x.*, x.total::float total, to_char(x.resign_date,'YYYY-MM-DD') resign_date, to_char(x.last_day,'YYYY-MM-DD') last_day, e.code, e.name,
      v.number voucher, pv.number pay_voucher from exit_settlement x join employee e on e.id = x.employee_id left join voucher v on v.id = x.voucher_id left join voucher pv on pv.id = x.pay_voucher_id where x.id = $1 and x.company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!x) throw new Bad('No such settlement', 404); return x; };
  app.get('/api/hrms/exits', h(async (req) => (await db.query(`select x.id, e.code, e.name, to_char(x.last_day,'YYYY-MM-DD') last_day, x.total::float total, x.status, v.number voucher, pv.number pay_voucher
    from exit_settlement x join employee e on e.id = x.employee_id left join voucher v on v.id = x.voucher_id left join voucher pv on pv.id = x.pay_voucher_id where x.company_id = $1 order by x.created_at desc`, [companyOf(req)])).rows));
  app.get('/api/hrms/exits/:id', h(async (req) => exitOut(companyOf(req), req.params.id)));
  app.post('/api/hrms/exits/preview', h(async (req) => settle(req, companyOf(req), req.body || {})));
  app.post('/api/hrms/exits', h(async (req) => { mustEdit(req); const c = companyOf(req); const s = await settle(req, c, req.body || {});
    const live = (await db.query(`select id, status from exit_settlement where employee_id = $1 and status <> 'cancelled'`, [s.employee.id])).rows[0];
    if (live && live.status !== 'draft') throw new Bad(`${s.employee.name} already has a ${live.status} settlement`, 409);
    const vals = [s.resign_date, s.last_day, s.reason, s.notice_days, s.notice_served, JSON.stringify(s.lines), s.slip ? JSON.stringify(s.slip) : null, s.total];
    const id = live ? (await db.query(`update exit_settlement set resign_date=$2, last_day=$3, reason=$4, notice_days=$5, notice_served=$6, lines=$7, slip=$8, total=$9 where id = $1 returning id`, [live.id, ...vals])).rows[0].id
      : (await db.query(`insert into exit_settlement (company_id, employee_id, resign_date, last_day, reason, notice_days, notice_served, lines, slip, total, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [c, s.employee.id, ...vals, req.user.id])).rows[0].id;
    await audit(db, req, 'exit_settlement', id, live ? 'update' : 'insert', null, { employee: s.employee.name, last_day: s.last_day, total: s.total }); return { ...(await exitOut(c, id)), notes: s.notes }; }));
  app.post('/api/hrms/exits/:id/post', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await exitOut(c, req.params.id);
    if (x.status !== 'draft') throw new Bad('Only a draft can be posted', 409);
    const fresh = await settle(req, c, { employee_id: x.employee_id, resign_date: x.resign_date, last_day: x.last_day, reason: x.reason, notice_days: x.notice_days, notice_served: x.notice_served,
      extra: x.lines.filter((l: any) => l.code.startsWith('OTHER_')).map((l: any) => ({ name: l.name, kind: l.kind, amount: l.amount })), encash: x.lines.some((l: any) => l.code === 'LEAVE_ENC'), waive_notice: !x.lines.some((l: any) => l.code === 'NOTICE') });
    if (Math.abs(fresh.total - x.total) > 0.5) throw new Bad('Attendance, salary or loans changed since this was worked out: save it again and check before posting', 409);
    const dr = new Map<string, number>(), cr = new Map<string, number>(); const add = (m: Map<string, number>, k: string, a: number) => m.set(k, r2((m.get(k) ?? 0) + a));
    const exp = await ledgerFor(c, 'salary_exp', 'Salaries and Wages', 'ie'); const compsL = new Map((await components(db, c)).map((k: any) => [k.code, k]));
    for (const l of (fresh.slip?.lines ?? []).filter((l: any) => l.amount)) {
      if (l.kind === 'earning') { add(dr, l.code === 'REIMB' ? await ledgerFor(c, 'emp_reimb', 'Employee Reimbursements Payable', 'cl') : exp, l.amount); continue; }
      const sk = statKind(l.code); const k: any = compsL.get(l.code);
      add(cr, sk ? await ledgerFor(c, sk[1].ledger, sk[1].label, sk[1].group ?? 'cl') : k?.ledger_id || await ledgerFor(c, 'pay_' + l.code.toLowerCase(), `${k?.name ?? l.name} Payable`, 'cl'), l.amount);
      if (l.kind === 'employer') { const [code, name] = EMPLOYER_EXP[sk?.[0] ?? 'pf'] ?? EMPLOYER_EXP.pf; add(dr, await ledgerFor(c, code, name, 'ie'), l.amount); }
    }
    for (const l of fresh.lines.filter((l: any) => l.from !== 'slip')) {
      if (l.code === 'LEAVE_ENC') add(dr, await ledgerFor(c, 'leave_enc', 'Leave Encashment', 'ie'), l.amount);
      else if (l.code === 'GRATUITY') { const prov = await ledgerFor(c, 'grat_prov', 'Provision for Gratuity', 'prov');
        const bal = +(await db.query(`select coalesce(sum(cr) - sum(dr), 0)::float b from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.ledger_id = $1 and v.status = 'posted'`, [prov])).rows[0].b;
        const fromProv = r2(Math.min(Math.max(bal, 0), l.amount)); if (fromProv) add(dr, prov, fromProv); if (l.amount - fromProv > 0) add(dr, await ledgerFor(c, 'grat_exp', 'Gratuity', 'ie'), r2(l.amount - fromProv)); }
      else if (l.code === 'NOTICE') add(cr, await ledgerFor(c, 'notice_rec', 'Notice Pay Recovered', 'ii'), l.amount);
      else if (l.code === 'LOAN_REC') add(cr, await ledgerFor(c, 'emp_loans', 'Loans and Advances to Employees', 'la'), l.amount);
      else if (l.code === 'OTHER_ADD') add(dr, exp, l.amount); else if (l.code === 'OTHER_DED') add(cr, exp, l.amount);
    }
    const payable = await ledgerFor(c, 'fnf_pay', 'Full and Final Settlement Payable', 'cl');
    if (fresh.total > 0) add(cr, payable, fresh.total); else if (fresh.total < 0) add(dr, payable, -fresh.total);
    const lines = [...[...dr].filter(([, a]) => a).map(([ledger_id, a]) => ({ ledger_id, dr: a })), ...[...cr].filter(([, a]) => a).map(([ledger_id, a]) => ({ ledger_id, cr: a }))];
    const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: x.last_day, narration: `Full and final settlement of ${x.name} (${x.code}), last day ${x.last_day.split('-').reverse().join('-')}`, lines });
    await db.query(`update exit_settlement set status = 'posted', voucher_id = $2, lines = $3, slip = $4 where id = $1`, [x.id, v.id, JSON.stringify(fresh.lines), fresh.slip ? JSON.stringify(fresh.slip) : null]);
    await db.query(`update employee set dol = $2 where id = $1`, [x.employee_id, x.last_day]);
    // Loans recovered here are closed; benefits.ts recovered() counts this settlement's LOAN_REC so they show nil, not a balance (BUG-34).
    const recLoans = (fresh.lines.find((l: any) => l.code === 'LOAN_REC')?.loans ?? []).map((l: any) => l.id);
    if (recLoans.length) await db.query(`update employee_loan set status = 'closed' where id = any($1)`, [recLoans]);
    const claims = (fresh.slip?.lines ?? []).filter((l: any) => l.code === 'REIMB' && l.ref).map((l: any) => l.ref);
    if (claims.length) await db.query(`update expense_claim set status = 'paid' where id = any($1) and status = 'posted'`, [claims]);
    await audit(db, req, 'exit_settlement', x.id, 'post', { status: 'draft' }, { status: 'posted', voucher: v.number, dol: x.last_day }); return exitOut(c, x.id); }));
  app.post('/api/hrms/exits/:id/pay', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await exitOut(c, req.params.id);
    if (x.status !== 'posted') throw new Bad('Post the settlement first', 409); if (!(x.total > 0)) throw new Bad('Nothing is payable to the employee', 409);
    const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','cash','bod')`, [req.body?.bank_ledger_id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!bank) throw new Bad('Choose the bank or cash account it is paid from');
    const date = isDate(req.body?.date) ? req.body.date : todayIst(); if (date < x.last_day) throw new Bad('Pay on or after the last day');
    const v = await call(req, 'POST', '/api/vouchers', { type: 'payment', date, narration: `Full and final settlement paid to ${x.name} (${x.code})`, lines: [{ ledger_id: await ledgerFor(c, 'fnf_pay', 'Full and Final Settlement Payable', 'cl'), dr: x.total }, { ledger_id: bank.id, cr: x.total }] });
    await db.query(`update exit_settlement set status = 'paid', pay_voucher_id = $2 where id = $1`, [x.id, v.id]);
    await audit(db, req, 'exit_settlement', x.id, 'update', { status: 'posted' }, { status: 'paid', voucher: v.number }); return exitOut(c, x.id); }));
  app.post('/api/hrms/exits/:id/cancel', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = await exitOut(c, req.params.id);
    if (x.status === 'cancelled') throw new Bad('Already cancelled', 409); const reason = str(req.body?.reason, 200); if (x.status !== 'draft' && !reason) throw new Bad('Give a reason for cancelling');
    if (x.pay_voucher_id) await call(req, 'POST', `/api/vouchers/${x.pay_voucher_id}/cancel`, { reason: `Settlement cancelled: ${reason}` });
    if (x.voucher_id) { await call(req, 'POST', `/api/vouchers/${x.voucher_id}/cancel`, { reason: `Settlement cancelled: ${reason}` }); await db.query('update employee set dol = null where id = $1 and dol = $2', [x.employee_id, x.last_day]);
      // Undo what Post did to loans and claims, so payroll recovers and pays them again (BUG-34).
      for (const l of (x.lines ?? []).find((l: any) => l.code === 'LOAN_REC')?.loans ?? []) await db.query(`update employee_loan set status = 'active' where id = $1 and status = 'closed'`, [l.id]);
      const claims = (x.slip?.lines ?? []).filter((l: any) => l.code === 'REIMB' && l.ref).map((l: any) => l.ref);
      if (claims.length) await db.query(`update expense_claim set status = 'posted' where id = any($1) and status = 'paid'`, [claims]); }
    await db.query(`update exit_settlement set status = 'cancelled' where id = $1`, [x.id]);
    await audit(db, req, 'exit_settlement', x.id, 'cancel', { status: x.status }, { status: 'cancelled', reason }); return { ok: true }; }));

  // ---------- HR-10 recruitment and onboarding ----------
  const STAGES = ['applied', 'screening', 'interview', 'offer', 'joined', 'rejected', 'withdrawn'];
  const ONBOARD = ['Offer letter signed', 'PAN card copy', 'Aadhaar (last 4 digits recorded)', 'Bank account details', 'Address proof', 'Educational certificates', 'Relieving letter from last employer',
    'UAN / PF details', 'Photograph', 'Salary structure set', 'Login and e-mail created', 'Induction done'];
  app.get('/api/hrms/openings', h(async (req) => (await db.query(`select o.*, (select count(*)::int from candidate x where x.opening_id = o.id) candidates,
      (select count(*)::int from candidate x where x.opening_id = o.id and x.stage = 'joined') joined from job_opening o where o.company_id = $1 order by o.status, o.created_at desc`, [companyOf(req)])).rows));
  const cleanOpening = (b: any) => { const title = str(b.title, 80); if (!title) throw new Bad('Give the job title'); const n = Math.round(Number(b.openings ?? 1)); if (!(n >= 1 && n <= 500)) throw new Bad('Openings must be 1 or more');
    const status = ['open', 'on_hold', 'closed'].includes(b.status) ? b.status : 'open'; return { title, department: str(b.department, 60) || null, openings: n, description: str(b.description, 2000) || null, status }; };
  app.post('/api/hrms/openings', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = cleanOpening(req.body || {});
    const r = (await db.query(`insert into job_opening (company_id, title, department, openings, description, status) values ($1,$2,$3,$4,$5,$6) returning *`, [c, x.title, x.department, x.openings, x.description, x.status])).rows[0];
    await audit(db, req, 'job_opening', r.id, 'insert', null, x); return r; }));
  app.put('/api/hrms/openings/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const x = cleanOpening(req.body || {});
    const r = (await db.query(`update job_opening set title=$3, department=$4, openings=$5, description=$6, status=$7 where id = $1 and company_id = $2 returning *`, [req.params.id, c, x.title, x.department, x.openings, x.description, x.status]).catch(() => ({ rows: [] }))).rows[0];
    if (!r) throw new Bad('No such opening', 404); await audit(db, req, 'job_opening', r.id, 'update', null, x); return r; }));
  app.get('/api/hrms/candidates', h(async (req) => { const c = companyOf(req); const o = req.query?.opening_id || null;
    return (await db.query(`select x.id, x.opening_id, o.title opening, x.name, x.phone, x.email, x.source, x.stage, x.expected_ctc::float expected_ctc, x.offered_ctc::float offered_ctc, to_char(x.joining_date,'YYYY-MM-DD') joining_date, x.notes, x.employee_id, to_char(x.created_at,'YYYY-MM-DD') added
      from candidate x left join job_opening o on o.id = x.opening_id where x.company_id = $1 and ($2::uuid is null or x.opening_id = $2) order by x.created_at desc limit 500`, [c, /^[0-9a-f-]{36}$/i.test(o || '') ? o : null])).rows; }));
  app.post('/api/hrms/candidates', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the candidate\'s name'); const phone = str(b.phone, 20) || null; if (phone && !/^[0-9+ -]{8,20}$/.test(phone)) throw new Bad('Phone number is not valid');
    const email = str(b.email, 120) || null; if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('E-mail is not valid');
    if (b.opening_id && !(await db.query('select 1 from job_opening where id = $1 and company_id = $2', [b.opening_id, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('No such opening');
    if (phone && (await db.query(`select 1 from candidate where company_id = $1 and phone = $2 and coalesce(opening_id::text,'') = coalesce($3::text,'') and stage not in ('rejected','withdrawn')`, [c, phone, b.opening_id || null])).rowCount) throw new Bad('This candidate is already in the list for this opening', 409);
    const r = (await db.query(`insert into candidate (company_id, opening_id, name, phone, email, source, expected_ctc, notes) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [c, b.opening_id || null, name, phone, email, str(b.source, 40) || null, Number(b.expected_ctc) > 0 ? Number(b.expected_ctc) : null, JSON.stringify(str(b.note, 1000) ? [{ at: new Date().toISOString(), by: req.user.name, stage: 'applied', text: str(b.note, 1000) }] : [])])).rows[0];
    await audit(db, req, 'candidate', r.id, 'insert', null, { name, opening: b.opening_id || null }); return { id: r.id }; }));
  app.put('/api/hrms/candidates/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const x = (await db.query('select * from candidate where id = $1 and company_id = $2', [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!x) throw new Bad('No such candidate', 404);
    const stage = b.stage ?? x.stage; if (!STAGES.includes(stage)) throw new Bad('Unknown stage'); if (stage === 'joined' && !x.employee_id) throw new Bad('Use Join to make the employee record');
    if (x.stage === 'joined' && stage !== 'joined') throw new Bad('Already joined', 409);
    const rating = b.rating == null || b.rating === '' ? null : Math.round(Number(b.rating)); if (rating !== null && !(rating >= 1 && rating <= 5)) throw new Bad('Rating is 1 to 5');
    const text = str(b.note, 1000); const notes = [...x.notes]; if (text || stage !== x.stage) notes.push({ at: new Date().toISOString(), by: req.user.name, stage, text: text || null, rating });
    const offered = b.offered_ctc === undefined ? x.offered_ctc : Number(b.offered_ctc) > 0 ? Number(b.offered_ctc) : null; const jd = b.joining_date === undefined ? x.joining_date : isDate(b.joining_date) ? b.joining_date : null;
    await db.query(`update candidate set stage = $2, notes = $3, offered_ctc = $4, joining_date = $5 where id = $1`, [x.id, stage, JSON.stringify(notes), offered, jd]);
    await audit(db, req, 'candidate', x.id, 'update', { stage: x.stage }, { stage, note: text || undefined }); return { ok: true }; }));
  app.post('/api/hrms/candidates/:id/join', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const x = (await db.query(`select x.*, to_char(x.joining_date,'YYYY-MM-DD') jd, o.title, o.department odept from candidate x left join job_opening o on o.id = x.opening_id where x.id = $1 and x.company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!x) throw new Bad('No such candidate', 404); if (x.employee_id) throw new Bad('Already joined', 409); if (!['offer', 'interview', 'screening', 'applied'].includes(x.stage)) throw new Bad(`The candidate is ${x.stage}`, 409);
    const doj = isDate(b.doj) ? b.doj : x.jd || null; if (!doj) throw new Bad('Give the joining date');
    const emp = await call(req, 'POST', '/api/hr/employees', { name: x.name, phone: x.phone, email: x.email, doj, department: str(b.department, 60) || x.odept || null, designation: str(b.designation, 60) || x.title || null,
      pf_on: b.pf_on, esi_on: b.esi_on, manager_id: b.manager_id || null });   // PF / ESI defaults as New Employee (UX-36)
    await db.query(`update candidate set stage = 'joined', employee_id = $2, joining_date = $3, notes = notes || $4::jsonb where id = $1`, [x.id, emp.id, doj, JSON.stringify([{ at: new Date().toISOString(), by: req.user.name, stage: 'joined', text: `Joined as ${emp.code}` }])]);
    await startOnboarding(c, emp.id);
    if (x.opening_id) { const o = (await db.query(`select openings, (select count(*)::int from candidate where opening_id = $1 and stage = 'joined') j from job_opening where id = $1`, [x.opening_id])).rows[0]; if (o && o.j >= o.openings) await db.query(`update job_opening set status = 'closed' where id = $1`, [x.opening_id]); }
    await audit(db, req, 'candidate', x.id, 'update', { stage: x.stage }, { stage: 'joined', employee: emp.code }); return { employee_id: emp.id, code: emp.code }; }));
  const startOnboarding = async (c: string, empId: string) => { if ((await db.query('select 1 from onboarding_task where employee_id = $1', [empId])).rowCount) return;
    for (const [i, item] of ONBOARD.entries()) await db.query('insert into onboarding_task (company_id, employee_id, item, sort) values ($1,$2,$3,$4)', [c, empId, item, i]); };
  app.get('/api/hrms/onboarding', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select t.id, t.employee_id, e.code, e.name, to_char(e.doj,'YYYY-MM-DD') doj, t.item, t.done, to_char(t.done_at at time zone 'Asia/Kolkata','YYYY-MM-DD') done_on, t.note
      from onboarding_task t join employee e on e.id = t.employee_id where t.company_id = $1 and ($2::uuid is null or t.employee_id = $2) order by e.doj desc, e.code, t.sort`, [c, /^[0-9a-f-]{36}$/i.test(req.query?.employee_id || '') ? req.query.employee_id : null])).rows;
    const by = new Map<string, any>(); for (const r of rows) { if (!by.has(r.employee_id)) by.set(r.employee_id, { employee_id: r.employee_id, code: r.code, name: r.name, doj: r.doj, tasks: [] }); by.get(r.employee_id).tasks.push({ id: r.id, item: r.item, done: r.done, done_on: r.done_on, note: r.note }); }
    return [...by.values()].map(x => ({ ...x, done: x.tasks.filter((t: any) => t.done).length, total: x.tasks.length })); }));
  app.post('/api/hrms/onboarding/:employee', h(async (req) => { mustEdit(req); const c = companyOf(req); const e = await empOf(c, req.params.employee); await startOnboarding(c, e.id); return { ok: true }; }));
  app.put('/api/hrms/onboarding/task/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const done = req.body?.done === true;
    const r = await db.query(`update onboarding_task set done = $3, done_at = case when $3 then now() end, note = coalesce($4, note) where id = $1 and company_id = $2 returning item, employee_id`, [req.params.id, c, done, str(req.body?.note, 300) || null]).catch(() => ({ rowCount: 0, rows: [] as any[] }));
    if (!r.rowCount) throw new Bad('No such task', 404); await audit(db, req, 'onboarding_task', req.params.id, 'update', null, { item: r.rows[0].item, done }); return { ok: true }; }));

  // ---------- HR-11 appraisals ----------
  app.get('/api/hrms/cycles', h(async (req) => (await db.query(`select y.id, y.name, to_char(y.period_from,'YYYY-MM-DD') period_from, to_char(y.period_to,'YYYY-MM-DD') period_to, y.status,
      (select count(*)::int from appraisal a where a.cycle_id = y.id) people, (select count(*)::int from appraisal a where a.cycle_id = y.id and a.status = 'closed') closed
    from appraisal_cycle y where y.company_id = $1 order by y.period_to desc`, [companyOf(req)])).rows));
  app.post('/api/hrms/cycles', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the cycle a name, such as "Annual review 2026-27"'); if (!isDate(b.period_from) || !isDate(b.period_to) || b.period_to < b.period_from) throw new Bad('Give the period from and to');
    const y = (await db.query(`insert into appraisal_cycle (company_id, name, period_from, period_to) values ($1,$2,$3,$4) returning id`, [c, name, b.period_from, b.period_to])).rows[0];
    const emps = (await db.query(`select id from employee where company_id = $1 and doj <= $3 and (dol is null or dol >= $2)`, [c, b.period_from, b.period_to])).rows;
    const goals = Array.isArray(b.goals) ? cleanGoals(b.goals) : [];
    for (const e of emps) await db.query(`insert into appraisal (company_id, cycle_id, employee_id, goals) values ($1,$2,$3,$4)`, [c, y.id, e.id, JSON.stringify(goals)]);
    await audit(db, req, 'appraisal_cycle', y.id, 'insert', null, { name, people: emps.length }); return { id: y.id, people: emps.length }; }));
  const cleanGoals = (list: any[]) => { if (list.length > 15) throw new Bad('Up to 15 goals'); return list.map(g => {
    const goal = str(g.goal, 200); if (!goal) throw new Bad('Each goal needs a description'); const w = Math.round(Number(g.weight) || 0); if (!(w > 0 && w <= 100)) throw new Bad('Each goal needs a weight from 1 to 100');
    const sc = (v: any) => v == null || v === '' ? null : (() => { const n = Number(v); if (!(n >= 1 && n <= 5)) throw new Bad('Scores are 1 to 5'); return Math.round(n * 2) / 2; })();
    return { goal, weight: w, self: sc(g.self), manager: sc(g.manager), comment: str(g.comment, 500) || null }; }); };
  const apOut = async (c: string, cycle: string) => (await db.query(`select a.id, a.employee_id, e.code, e.name, e.designation, m.name reviewer, a.goals, a.self_note, a.manager_note, a.rating::float rating, a.increment_pct::float increment_pct,
      to_char(a.increment_from,'YYYY-MM-DD') increment_from, a.status, a.structure_id from appraisal a join employee e on e.id = a.employee_id left join employee m on m.id = e.manager_id where a.cycle_id = $1 and a.company_id = $2 order by e.code`, [cycle, c])).rows;
  app.get('/api/hrms/cycles/:id', h(async (req) => { const c = companyOf(req); const y = (await db.query(`select id, name, to_char(period_from,'YYYY-MM-DD') period_from, to_char(period_to,'YYYY-MM-DD') period_to, status from appraisal_cycle where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!y) throw new Bad('No such cycle', 404); return { ...y, appraisals: await apOut(c, y.id) }; }));
  const NEXT: Record<string, string> = { goals: 'self', self: 'manager', manager: 'closed' };
  app.put('/api/hrms/appraisals/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const a = (await db.query(`select a.*, y.status cycle_status from appraisal a join appraisal_cycle y on y.id = a.cycle_id where a.id = $1 and a.company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!a) throw new Bad('No such appraisal', 404); if (a.status === 'closed' || a.cycle_status === 'closed') throw new Bad('This appraisal is closed', 409);
    // Each stage changes only its own part: goals and weights while setting goals, self scores in self review, the
    // manager's scores in manager review (BUG-37: any score could be set at any stage, rating included).
    let goals = Array.isArray(b.goals) ? cleanGoals(b.goals) : a.goals; let status = a.status;
    if (Array.isArray(b.goals)) {
      if (a.status !== 'goals' && goals.length !== a.goals.length) throw new Bad('The goals are fixed once sent for review', 409);
      goals = goals.map((g: any, i: number) => { const o = a.goals[i] ?? {};
        return a.status === 'goals' ? { ...g, self: null, manager: null } : a.status === 'self' ? { ...g, goal: o.goal, weight: o.weight, manager: null } : { ...g, goal: o.goal, weight: o.weight, self: o.self ?? null }; });
    }
    if (b.advance) {
      if (!goals.length) throw new Bad('Set the goals first'); const w = goals.reduce((s: number, g: any) => s + g.weight, 0); if (w !== 100) throw new Bad(`Goal weights add up to ${w}: they must add up to 100`);
      if (status === 'self' && goals.some((g: any) => g.self == null)) throw new Bad('Give a self score for every goal');
      if (status === 'manager' && goals.some((g: any) => g.manager == null)) throw new Bad('Give the manager\'s score for every goal');
      status = NEXT[status] || status;
    }
    const rating = goals.length && goals.every((g: any) => g.manager != null) ? Math.round(goals.reduce((s: number, g: any) => s + g.manager * g.weight, 0) / 100 * 100) / 100 : null;
    const inc = b.increment_pct === undefined ? a.increment_pct : b.increment_pct === '' || b.increment_pct == null ? null : Number(b.increment_pct);
    if (inc != null && !(inc >= 0 && inc <= 100)) throw new Bad('Increment is 0 to 100%');
    const incFrom = b.increment_from === undefined ? a.increment_from : isDate(b.increment_from) ? b.increment_from : null;
    await db.query(`update appraisal set goals = $2, self_note = $3, manager_note = $4, rating = $5, increment_pct = $6, increment_from = $7, status = $8 where id = $1`,
      [a.id, JSON.stringify(goals), b.self_note === undefined ? a.self_note : str(b.self_note, 2000) || null, b.manager_note === undefined ? a.manager_note : str(b.manager_note, 2000) || null, rating, inc, incFrom, status]);
    await audit(db, req, 'appraisal', a.id, 'update', { status: a.status }, { status, rating, increment_pct: inc }); return { ok: true, status, rating }; }));
  // Increment: a new salary structure from the given date, fixed amounts raised by the percentage (percent-of-basic heads follow).
  app.post('/api/hrms/appraisals/:id/apply', h(async (req) => { mustEdit(req); const c = companyOf(req);
    const a = (await db.query(`select *, to_char(increment_from,'YYYY-MM-DD') inc_from from appraisal where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!a) throw new Bad('No such appraisal', 404);
    if (a.status !== 'closed') throw new Bad('Close the review before applying the increment', 409); if (a.structure_id) throw new Bad('The increment is already applied', 409);
    if (!(Number(a.increment_pct) > 0)) throw new Bad('No increment to apply'); const from = a.inc_from || null;   // as text: a Date read back shifts a day east of UTC (BUG-33) if (!from) throw new Bad('Give the date the increment starts');
    const st = await structureOn(db, a.employee_id, from); if (!st) throw new Bad('The employee has no salary structure to raise');
    const comps = new Map((await components(db, c)).map((k: any) => [k.code, k])); const pct = Number(a.increment_pct);
    const lines = st.lines.map((l: any) => ({ code: l.code, value: (comps.get(l.code) as any)?.calc === 'fixed' ? r0(Number(l.value) * (1 + pct / 100)) : l.value }));
    await call(req, 'PUT', `/api/payroll/structure/${a.employee_id}`, { from_date: from, lines, note: `Increment ${pct}% from appraisal` });
    const sid = (await structureOn(db, a.employee_id, from))?.id; await db.query('update appraisal set structure_id = $2 where id = $1', [a.id, sid]);
    await audit(db, req, 'appraisal', a.id, 'update', null, { increment_applied: pct, from }); return { ok: true, structure_id: sid, lines }; }));
  app.post('/api/hrms/cycles/:id/close', h(async (req) => { mustEdit(req); const c = companyOf(req);
    const r = await db.query(`update appraisal_cycle set status = 'closed' where id = $1 and company_id = $2 and status = 'open'`, [req.params.id, c]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No open cycle like that', 404); await audit(db, req, 'appraisal_cycle', req.params.id, 'update', { status: 'open' }, { status: 'closed' }); return { ok: true }; }));
}
