// LNS-01 subsidy and incentive claims from eligible to received, LNS-02 their accounting (sanction, receipt, deferred grant
// released over the asset's life, clawback), LNS-03 interest subvention worked out from the linked loan's daily outstanding,
// LNS-04 PMEGP margin money held as a TDR and set off against the loan after 3 years, and the conditions each sanction carries.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit, L_RECEIVABLE, L_GRANT, L_DEFERRED, L_TDR, L_REFUND, L_INTEREST } from './common.ts';
import { KINDS, TREATMENTS, STATUS_NAMES, canMove, subvention, releaseDue, pmegpLockIn, nextDue, isDate, r2, daysBetween, type ClaimStatus } from './core.ts';

const uuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || '')) ? String(v) : null;
const money = (v: unknown, what: string, zero = true) => { if (v === '' || v == null) return null; const n = +v; if (!(zero ? n >= 0 : n > 0) || n > 1e13) throw new Bad(what); return r2(n); };

export async function claimList(db: pg.Pool, c: string, id: string | null = null) {
  const on = todayIst();
  return (await db.query(`select k.id, k.number, k.kind, k.scheme, k.authority, k.ref_no, k.borrowing_id, b.lender loan, k.asset_ledger_id, a.name target, to_char(k.period_from,'YYYY-MM-DD') period_from, to_char(k.period_to,'YYYY-MM-DD') period_to,
      k.claimed::float, k.rate::float, k.cap::float, k.status, to_char(k.applied_on,'YYYY-MM-DD') applied_on, to_char(k.sanctioned_on,'YYYY-MM-DD') sanctioned_on, k.sanctioned::float, k.received::float, k.treatment, k.life_years,
      k.released::float, to_char(k.lock_in_until,'YYYY-MM-DD') lock_in_until, sv.number sanction_voucher, av.number adjust_voucher, k.reason, k.note,
      (select json_agg(json_build_object('id', m.id, 'kind', m.kind, 'date', to_char(m.date,'YYYY-MM-DD'), 'amount', m.amount::float, 'voucher', v.number, 'note', m.note) order by m.date, m.created_at) from lns_move m left join voucher v on v.id = m.voucher_id where m.claim_id = k.id) moves,
      (select json_agg(json_build_object('id', x.id, 'what', x.what, 'due_on', to_char(x.due_on,'YYYY-MM-DD'), 'every_months', x.every_months, 'done_on', to_char(x.done_on,'YYYY-MM-DD'), 'note', x.note) order by x.due_on) from lns_condition x where x.claim_id = k.id) conditions
    from lns_claim k left join borrowing b on b.id = k.borrowing_id left join ledger a on a.id = k.asset_ledger_id left join voucher sv on sv.id = k.sanction_voucher_id left join voucher av on av.id = k.adjust_voucher_id
    where k.company_id = $1 and ($2::uuid is null or k.id = $2) order by k.created_at desc`, [c, id])).rows.map((k: any) => {
      const conditions = (k.conditions ?? []).map((x: any) => ({ ...x, next_due: nextDue(x.due_on, x.every_months, x.done_on) }));
      const pending = k.sanctioned != null && ['sanctioned', 'received'].includes(k.status) ? r2(k.sanctioned - k.received) : null;
      const releasable = ['deferred', 'pmegp'].includes(k.treatment) && k.life_years && k.received > 0 ? releaseDue(k.treatment === 'pmegp' ? k.received : k.sanctioned ?? 0, k.life_years, k.sanctioned_on ?? on, on, k.released) : 0;
      return { ...k, kind_name: KINDS[k.kind]?.name ?? k.kind, status_name: STATUS_NAMES[k.status as ClaimStatus], treatment_name: TREATMENTS[k.treatment], moves: k.moves ?? [], conditions, pending, releasable,
        lock_in_days: k.lock_in_until ? daysBetween(on, k.lock_in_until) : null, waiting_days: ['applied', 'query'].includes(k.status) && k.applied_on ? daysBetween(k.applied_on, on) : null };
    });
}

export function registerLnsClaims(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const claimOf = async (c: string, id: unknown) => { const k = (await claimList(db, c, uuid(id)))[0]; if (!k) throw new Bad('No such claim', 404); return k; };
  /** The ledger a sanction is credited to: depends on how the claim is accounted. */
  const creditFor = async (c: string, k: any) => {
    if (k.treatment === 'income') return B.ledger(c, L_GRANT); if (k.treatment === 'deferred') return B.ledger(c, L_DEFERRED);
    if (k.treatment === 'reduce_expense') return k.asset_ledger_id || (k.kind === 'interest_subvention' || k.kind === 'export_ies' ? B.ledger(c, L_INTEREST) : null);
    if (k.treatment === 'asset_cost') return k.asset_ledger_id; return null;
  };

  app.get('/api/lns/meta', h(async (req) => ({ kinds: KINDS, treatments: TREATMENTS, statuses: STATUS_NAMES, ...(await B.lists(companyOf(req))) })));
  app.get('/api/lns/claims', h(async (req) => { const c = companyOf(req); const s = String(req.query?.status || ''); return (await claimList(db, c)).filter(k => !s || k.status === s); }));
  app.get('/api/lns/claims/:id', h(async (req) => claimOf(companyOf(req), req.params.id)));

  const clean = async (c: string, b: any, old: any = null) => {
    const kind = b.kind ?? old?.kind; if (!KINDS[kind]) throw new Bad('Choose the kind of subsidy or incentive');
    const scheme = str(b.scheme ?? old?.scheme, 120); if (!scheme) throw new Bad('Name the scheme (for example the state industrial policy or PMEGP)');
    const treatment = b.treatment || old?.treatment || KINDS[kind].treatment; if (!TREATMENTS[treatment]) throw new Bad('Choose how it is accounted');
    if (treatment === 'pmegp' && kind !== 'pmegp_margin') throw new Bad('The PMEGP treatment is only for PMEGP margin money');
    const borrowing = b.borrowing_id ? (await B.loan(c, b.borrowing_id)).id : null;
    if ((kind === 'interest_subvention' || kind === 'pmegp_margin') && !borrowing) throw new Bad(kind === 'pmegp_margin' ? 'Link the PMEGP loan from Treasury' : 'Link the loan the subvention is on');
    const target = b.asset_ledger_id ? await B.ledgerIn(c, b.asset_ledger_id, treatment === 'asset_cost' ? ['fa'] : null, treatment === 'asset_cost' ? 'Choose the fixed asset ledger' : 'Choose a ledger of this company') : null;
    if (treatment === 'asset_cost' && !target) throw new Bad('Choose the fixed asset the subsidy is taken off');
    if (treatment === 'reduce_expense' && !target && !['interest_subvention', 'export_ies'].includes(kind)) throw new Bad('Choose the expense ledger the subsidy reduces');
    for (const k of ['period_from', 'period_to']) if (b[k] && !isDate(b[k])) throw new Bad('Give dates as yyyy-mm-dd');
    if (b.period_from && b.period_to && b.period_to < b.period_from) throw new Bad('The period ends before it starts');
    const rate = b.rate === '' || b.rate == null ? null : +b.rate; if (rate != null && !(rate > 0 && rate <= 20)) throw new Bad('Subvention rate: up to 20% a year');
    if (kind === 'interest_subvention' && rate == null) throw new Bad('Give the subvention rate (% a year)');
    const life = b.life_years === '' || b.life_years == null ? null : Math.round(+b.life_years); if (life != null && !(life >= 1 && life <= 60)) throw new Bad('Asset life: 1 to 60 years');
    if (treatment === 'deferred' && !life) throw new Bad('Give the asset life in years to release the grant over');
    return { kind, scheme, authority: str(b.authority, 120) || null, ref_no: str(b.ref_no, 60) || null, borrowing, target, period_from: b.period_from || null, period_to: b.period_to || null,
      claimed: money(b.claimed, 'Give the amount claimed') ?? 0, rate, cap: money(b.cap, 'The limit must be more than nil', false), treatment, life, lock_in_until: isDate(b.lock_in_until) ? b.lock_in_until : null, note: str(b.note, 500) || null };
  };
  app.post('/api/lns/claims', h(async (req) => { edit(req); const c = companyOf(req); const x = await clean(c, req.body || {});
    let id = ''; for (let k = 0; k < 5 && !id; k++) {
      const n = 'SC/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from lns_claim where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      id = (await db.query(`insert into lns_claim (company_id, number, kind, scheme, authority, ref_no, borrowing_id, asset_ledger_id, period_from, period_to, claimed, rate, cap, treatment, life_years, lock_in_until, note, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) on conflict (company_id, number) do nothing returning id`,
        [c, n, x.kind, x.scheme, x.authority, x.ref_no, x.borrowing, x.target, x.period_from, x.period_to, x.claimed, x.rate, x.cap, x.treatment, x.life, x.lock_in_until, x.note, req.user.id])).rows[0]?.id ?? ''; }
    if (!id) throw new Bad('Could not number it: try again', 409); await audit(db, req, 'lns_claim', id, 'insert', null, { kind: x.kind, scheme: x.scheme, claimed: x.claimed }); return { id }; }));
  app.put('/api/lns/claims/:id', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id);
    if (k.sanction_voucher || k.moves.length) { // after money is in the books only the paperwork can change
      await db.query(`update lns_claim set authority = $2, ref_no = $3, lock_in_until = $4, life_years = coalesce($5, life_years), note = $6, updated_at = now() where id = $1`,
        [k.id, str(req.body?.authority, 120) || k.authority, str(req.body?.ref_no, 60) || k.ref_no, isDate(req.body?.lock_in_until) ? req.body.lock_in_until : k.lock_in_until, req.body?.life_years ? Math.round(+req.body.life_years) : null, str(req.body?.note, 500) || k.note]);
      return { ok: true, limited: true }; }
    const x = await clean(c, req.body || {}, k);
    await db.query(`update lns_claim set kind=$2, scheme=$3, authority=$4, ref_no=$5, borrowing_id=$6, asset_ledger_id=$7, period_from=$8, period_to=$9, claimed=$10, rate=$11, cap=$12, treatment=$13, life_years=$14, lock_in_until=$15, note=$16, updated_at=now() where id=$1`,
      [k.id, x.kind, x.scheme, x.authority, x.ref_no, x.borrowing, x.target, x.period_from, x.period_to, x.claimed, x.rate, x.cap, x.treatment, x.life, x.lock_in_until, x.note]); return { ok: true }; }));
  app.delete('/api/lns/claims/:id', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id);
    if (!['eligible', 'rejected', 'lapsed'].includes(k.status) || k.moves.length) throw new Bad('Only a claim not yet applied, rejected or lapsed can be deleted', 409);
    await db.query(`delete from lns_claim where id = $1`, [k.id]); return { ok: true }; }));

  // ---------- LNS-03 interest subvention ----------
  app.get('/api/lns/claims/:id/subvention', h(async (req) => { const c = companyOf(req); const k = await claimOf(c, req.params.id);
    if (!k.borrowing_id || !k.rate) throw new Bad('The claim needs a linked loan and a subvention rate');
    const from = isDate(req.query?.from) ? req.query.from : k.period_from, to = isDate(req.query?.to) ? req.query.to : k.period_to;
    if (!from || !to || to < from) throw new Bad('Give the period of the claim'); if (daysBetween(from, to) > 1830) throw new Bad('At most 5 years at a time');
    const L = await B.loan(c, k.borrowing_id); const m = await B.loanMoves(c, L.ledger_id, from, to);
    const out = subvention(m.opening, m.moves, from, to, k.rate, L.rate, k.cap); const interest = r2(out.average * L.rate / 100 * out.days / 365);
    return { ...out, from, to, loan: `${L.lender} · ${L.ledger}`, loan_rate: L.rate, interest_estimate: interest }; }));

  // ---------- LNS-01 / LNS-02 status and money ----------
  app.post('/api/lns/claims/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id); const b = req.body || {};
    const to = String(b.status || '') as ClaimStatus; if (!['applied', 'query', 'sanctioned', 'rejected', 'lapsed'].includes(to)) throw new Bad('Choose applied, query, sanctioned, rejected or lapsed');
    if (!canMove(k.status, to)) throw new Bad(`A claim that is ${STATUS_NAMES[k.status as ClaimStatus].toLowerCase()} cannot be marked ${STATUS_NAMES[to].toLowerCase()}`, 409);
    const date = isDate(b.date) ? b.date : todayIst();
    if (to === 'applied' && !(k.claimed > 0) && !(+b.claimed > 0)) throw new Bad('Give the amount claimed before applying');
    if (['rejected', 'lapsed'].includes(to) && !str(b.reason, 300)) throw new Bad('Say why');
    let voucher: any = null;
    if (to === 'sanctioned') {
      const amount = money(b.sanctioned ?? k.claimed, 'Give the sanctioned amount', false)!; if (k.cap != null && amount > k.cap + 0.004) throw new Bad(`More than the scheme's limit of ₹${k.cap}`);
      const lock = isDate(b.lock_in_until) ? b.lock_in_until : k.lock_in_until;
      if (k.treatment !== 'pmegp') { const cr = await creditFor(c, k); if (!cr) throw new Bad('Choose the ledger the subsidy goes to');
        voucher = await B.journal(req, { date, ref: str(b.ref_no, 30) || k.ref_no, narration: `${k.kind_name} sanctioned under ${k.scheme}${k.authority ? ' by ' + k.authority : ''} (${k.number})`,
          lines: [{ ledger_id: await B.ledger(c, L_RECEIVABLE), dr: amount }, { ledger_id: cr, cr: amount }] }); }
      await db.query(`update lns_claim set status = 'sanctioned', sanctioned_on = $2, sanctioned = $3, ref_no = coalesce($4, ref_no), lock_in_until = $5, sanction_voucher_id = $6, updated_at = now() where id = $1`,
        [k.id, date, amount, str(b.ref_no, 60) || null, lock, voucher?.id ?? null]);
    } else await db.query(`update lns_claim set status = $2, applied_on = case when $2 = 'applied' and applied_on is null then $3::date else applied_on end, claimed = coalesce($4, claimed), reason = coalesce($5, reason), updated_at = now() where id = $1`,
      [k.id, to, date, b.claimed ? r2(+b.claimed) : null, str(b.reason, 300) || null]);
    await audit(db, req, 'lns_claim', k.id, 'update', { status: k.status }, { status: to }); return { ok: true, voucher: voucher?.number ?? null }; }));

  /** Money received. PMEGP: the bank keeps it as a TDR (no bank entry), the lock-in runs 3 years from the first disbursement. */
  app.post('/api/lns/claims/:id/receive', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id); const b = req.body || {};
    if (!['sanctioned', 'received'].includes(k.status)) throw new Bad('Money is received against a sanctioned claim', 409);
    const date = isDate(b.date) ? b.date : todayIst(); const amount = money(b.amount ?? k.pending, 'Give the amount received', false)!;
    if (amount > (k.pending ?? 0) + 0.004) throw new Bad(`Only ₹${k.pending} is still to come`);
    let v; let lock = k.lock_in_until;
    if (k.treatment === 'pmegp') {
      v = await B.journal(req, { date, narration: `PMEGP margin money ${k.number} held by ${k.loan ?? 'the bank'} as a 3-year TDR`, lines: [{ ledger_id: await B.ledger(c, L_TDR), dr: amount }, { ledger_id: await B.ledger(c, L_DEFERRED), cr: amount }] });
      const L = await B.loan(c, k.borrowing_id); lock = lock ?? pmegpLockIn((await B.firstDisbursement(c, L.ledger_id)) ?? date);
    } else v = await B.receipt(req, { date, amount, bank: await B.bank(c, b.bank_ledger_id), from: await B.ledger(c, L_RECEIVABLE), ref: str(b.ref, 30) || k.ref_no, narration: `${k.kind_name} received under ${k.scheme} (${k.number})` });
    await db.query(`insert into lns_move (claim_id, kind, date, amount, bank_ledger_id, voucher_id, note) values ($1,'receipt',$2,$3,$4,$5,$6)`, [k.id, date, amount, k.treatment === 'pmegp' ? null : b.bank_ledger_id, v.id, str(b.note, 200) || null]);
    const got = r2(k.received + amount);
    await db.query(`update lns_claim set received = $2, status = case when $2 >= sanctioned - 0.004 then 'received' else status end, lock_in_until = $3, updated_at = now() where id = $1`, [k.id, got, lock]);
    return { voucher: v.number, received: got, lock_in_until: lock }; }));

  /** Release a deferred grant (or PMEGP margin money) to income for the part of the asset life that has passed. */
  app.post('/api/lns/claims/:id/release', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id); const date = isDate(req.body?.date) ? req.body.date : todayIst();
    if (!['deferred', 'pmegp'].includes(k.treatment)) throw new Bad('Only a deferred grant is released over time');
    if (!k.life_years) throw new Bad('Give the asset life first');
    const amount = releaseDue(k.treatment === 'pmegp' ? k.received : k.sanctioned ?? 0, k.life_years, k.sanctioned_on ?? date, date, k.released); if (!(amount > 0)) throw new Bad('Nothing to release yet');
    const v = await B.journal(req, { date, narration: `${k.kind_name} ${k.number}: share of the grant for the asset's use to ${date.split('-').reverse().join('-')} (${k.life_years} years)`,
      lines: [{ ledger_id: await B.ledger(c, L_DEFERRED), dr: amount }, { ledger_id: await B.ledger(c, L_GRANT), cr: amount }] });
    await db.query(`insert into lns_move (claim_id, kind, date, amount, voucher_id) values ($1,'release',$2,$3,$4)`, [k.id, date, amount, v.id]);
    await db.query(`update lns_claim set released = released + $2, updated_at = now() where id = $1`, [k.id, amount]); return { voucher: v.number, amount }; }));

  /** PMEGP after the lock-in: the TDR is set off against the loan. */
  app.post('/api/lns/claims/:id/adjust', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id); const date = isDate(req.body?.date) ? req.body.date : todayIst();
    if (k.treatment !== 'pmegp') throw new Bad('Only PMEGP margin money is set off against the loan'); if (k.adjust_voucher) throw new Bad('Already set off', 409);
    if (!(k.received > 0)) throw new Bad('No margin money received yet'); if (k.lock_in_until && date < k.lock_in_until) throw new Bad(`The lock-in runs to ${k.lock_in_until.split('-').reverse().join('-')}`);
    const L = await B.loan(c, k.borrowing_id);
    const v = await B.journal(req, { date, narration: `PMEGP margin money ${k.number} set off against ${L.lender} loan after the 3-year lock-in`, lines: [{ ledger_id: L.ledger_id, dr: k.received }, { ledger_id: await B.ledger(c, L_TDR), cr: k.received }] });
    await db.query(`update lns_claim set adjust_voucher_id = $2, updated_at = now() where id = $1`, [k.id, v.id]); return { voucher: v.number }; }));

  /** The authority takes the subsidy back (unit closed in the lock-in, conditions broken). */
  app.post('/api/lns/claims/:id/clawback', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id); const b = req.body || {};
    if (!['sanctioned', 'received'].includes(k.status)) throw new Bad('Only a sanctioned subsidy can be clawed back', 409); const reason = str(b.reason, 300); if (!reason) throw new Bad('Say why it is taken back');
    const date = isDate(b.date) ? b.date : todayIst(); const amount = money(b.amount ?? k.received, 'Give the amount to pay back', false)!;
    let v: any = null;
    if (amount > 0 && k.received > 0) {
      const unreleased = r2(k.received - k.released);
      const dr = k.treatment === 'deferred' || k.treatment === 'pmegp' ? await B.ledger(c, L_DEFERRED) : k.treatment === 'asset_cost' || k.treatment === 'reduce_expense' ? (await creditFor(c, k)) : await B.ledger(c, L_REFUND);
      const lines = k.treatment === 'deferred' || k.treatment === 'pmegp' ? [{ ledger_id: dr!, amount: Math.min(amount, unreleased) }, { ledger_id: await B.ledger(c, L_REFUND), amount: r2(amount - Math.min(amount, unreleased)) }] : [{ ledger_id: dr!, amount }];
      v = k.treatment === 'pmegp' && !k.adjust_voucher ? await B.journal(req, { date, narration: `PMEGP margin money ${k.number} taken back: ${reason}`, lines: [...lines.map(l => ({ ledger_id: l.ledger_id, dr: l.amount })), { ledger_id: await B.ledger(c, L_TDR), cr: amount }] })
        : await B.payment(req, { date, bank: await B.bank(c, b.bank_ledger_id), narration: `${k.kind_name} ${k.number} paid back to ${k.authority ?? 'the authority'}: ${reason}`, lines });
      await db.query(`insert into lns_move (claim_id, kind, date, amount, bank_ledger_id, voucher_id, note) values ($1,'clawback',$2,$3,$4,$5,$6)`, [k.id, date, amount, b.bank_ledger_id || null, v.id, reason]);
    }
    await db.query(`update lns_claim set status = 'clawed_back', reason = $2, updated_at = now() where id = $1`, [k.id, reason]); return { voucher: v?.number ?? null }; }));

  // ---------- conditions ----------
  app.post('/api/lns/claims/:id/conditions', h(async (req) => { edit(req); const c = companyOf(req); const k = await claimOf(c, req.params.id); const b = req.body || {};
    const what = str(b.what, 200); if (!what) throw new Bad('Say what has to be done'); if (!isDate(b.due_on)) throw new Bad('Give the date it is due');
    const every = b.every_months ? Math.round(+b.every_months) : null; if (every != null && !(every >= 1 && every <= 60)) throw new Bad('Repeats every 1 to 60 months');
    return { id: (await db.query(`insert into lns_condition (claim_id, what, due_on, every_months, note) values ($1,$2,$3,$4,$5) returning id`, [k.id, what, b.due_on, every, str(b.note, 200) || null])).rows[0].id }; }));
  /** Done: a repeating condition moves to its next date; a one-off is closed. */
  app.post('/api/lns/conditions/:id/done', h(async (req) => { edit(req); const c = companyOf(req); const date = isDate(req.body?.date) ? req.body.date : todayIst();
    const x = (await db.query(`select x.*, to_char(x.due_on,'YYYY-MM-DD') due from lns_condition x join lns_claim k on k.id = x.claim_id where x.id = $1 and k.company_id = $2`, [uuid(req.params.id), c])).rows[0]; if (!x) throw new Bad('No such condition', 404);
    if (x.every_months) { const n = nextDue(x.due, x.every_months, date)!; await db.query(`update lns_condition set due_on = $2, done_on = null, note = coalesce($3, note) where id = $1`, [x.id, n, str(req.body?.note, 200) || null]); return { next_due: n }; }
    await db.query(`update lns_condition set done_on = $2, note = coalesce($3, note) where id = $1`, [x.id, date, str(req.body?.note, 200) || null]); return { next_due: null }; }));
  app.delete('/api/lns/conditions/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`delete from lns_condition x using lns_claim k where x.id = $1 and k.id = x.claim_id and k.company_id = $2`, [uuid(req.params.id), c]); if (!r.rowCount) throw new Bad('No such condition', 404); return { ok: true }; }));
}
