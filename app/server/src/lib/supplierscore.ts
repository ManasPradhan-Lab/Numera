// AI-08 Supplier compliance score: how reliably each supplier's bills reach your GSTR-2B, from the 2B files imported
// into Numera. Points: GSTIN valid and regular (not composition), share of bills reported in 2B, how late, differences
// from 2B, bills rejected in IMS. Credit at risk = tax on bills that should be in 2B by now and are not. Used on the
// Supplier Scores screen and to warn before paying a supplier whose credit is at risk.
import type pg from 'pg';
import { gstinProblem } from '../../../shared/gstin.ts';
import { normNo } from '../routes/gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const monthsBetween = (a: string, b: string) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

export type Score = { id: string; name: string; gstin: string | null; reg_type: string | null; score: number | null; grade: 'A' | 'B' | 'C' | 'none'; bills: number; due: number; reported: number;
  late: number; avgDelay: number; mismatches: number; rejected: number; atRisk: number; atRiskBills: { no: string; date: string; tax: number }[]; reasons: string[] };

export async function supplierScores(db: Db, c: string, only?: string): Promise<{ covered: string | null; scores: Score[] }> {
  const twob = (await db.query('select period, docs from gstr2b where company_id = $1 order by period', [c])).rows;
  const latest = twob.length ? twob[twob.length - 1].period : null;
  // The 2B docs by supplier GSTIN and bill number, with the month they were reported in.
  const docs = new Map<string, { period: string; d: any }>();
  for (const t of twob) for (const d of t.docs) if (d.kind === 'bill') { const k = d.ctin + '|' + normNo(d.no); if (!docs.has(k)) docs.set(k, { period: t.period, d }); }
  const sups = (await db.query(`select l.id, l.name, l.gstin, l.gst_treatment reg_type from ledger l where l.company_id = $1 and ($2::uuid is null or l.id = $2)
      and exists (select 1 from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.party_ledger_id = l.id and vt.base_type = 'purchase' and v.status = 'posted')
    order by l.name`, [c, only ?? null])).rows;
  const bills = (await db.query(`select v.party_ledger_id pid, v.ref_no, to_char(coalesce(v.ref_date, v.date),'YYYY-MM-DD') bill_date, to_char(v.date,'YYYY-MM-DD') date, v.doc->'party'->>'gstin' gstin,
      coalesce(sum(vi.taxable), 0)::float txval, coalesce(sum(case when coalesce(vi.itc, 'eligible') <> 'blocked' and not coalesce(vi.rcm, false) then vi.cgst + vi.sgst + vi.igst + vi.cess end), 0)::float tax
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join voucher_item vi on vi.voucher_id = v.id
    where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and not v.is_optional and ($2::uuid is null or v.party_ledger_id = $2)
    group by v.id order by v.date`, [c, only ?? null])).rows;
  const rejected = (await db.query(`select doc_key from ims_action where company_id = $1 and action = 'reject'`, [c])).rows.map((r: any) => r.doc_key as string);

  const scores: Score[] = [];
  for (const s of sups) {
    const mine = bills.filter((b: any) => b.pid === s.id && b.tax > 0);
    if (!mine.length) continue;   // no GST on its bills: no credit at stake
    const reasons: string[] = []; let score = 100;
    const bad = s.gstin ? gstinProblem(s.gstin) : 'no GSTIN';
    if (!s.gstin) { reasons.push('No GSTIN: no credit on its bills'); score -= 50; }
    else if (bad) { reasons.push(`GSTIN looks wrong (${bad}): its bills will not reach your 2B`); score -= 50; }
    if (s.reg_type === 'composition') { reasons.push('Composition dealer: may not charge GST, so no credit'); score -= 30; }
    // Bills that should be in an imported 2B by now: billed in or before the latest 2B month.
    const due = latest ? mine.filter((b: any) => b.bill_date.slice(0, 7) <= latest && twob.some((t: any) => t.period >= b.bill_date.slice(0, 7))) : [];
    let reported = 0, late = 0, delay = 0, mism = 0; const missing: any[] = [];
    for (const b of due) {
      const hit = s.gstin ? docs.get(s.gstin + '|' + normNo(b.ref_no)) : undefined;
      if (!hit) { missing.push(b); continue; }
      reported++; const m = monthsBetween(b.bill_date.slice(0, 7), hit.period); delay += Math.max(0, m); if (m > 0) late++;
      const tax2b = (hit.d.iamt || 0) + (hit.d.camt || 0) + (hit.d.samt || 0) + (hit.d.csamt || 0);
      if (Math.abs(hit.d.txval - b.txval) > 1 || Math.abs(tax2b - b.tax) > 1) mism++;
    }
    const rej = s.gstin ? rejected.filter(k => k.split('|')[1] === s.gstin).length : 0;
    if (due.length) {
      const rate = reported / due.length; score -= Math.round((1 - rate) * 40);
      if (rate < 1) reasons.push(`${due.length - reported} of ${due.length} bills not in your GSTR-2B`);
      if (late) { score -= Math.min(15, late * 5); reasons.push(`${late} bill${late > 1 ? 's' : ''} reported in a later month`); }
    }
    if (mism) { score -= Math.min(20, mism * 5); reasons.push(`${mism} bill${mism > 1 ? 's' : ''} differ from 2B`); }
    if (rej) { score -= Math.min(15, rej * 5); reasons.push(`${rej} bill${rej > 1 ? 's' : ''} rejected in IMS`); }
    const atRisk = r2(missing.reduce((a, b) => a + b.tax, 0));
    const known = due.length > 0 || !!bad || !s.gstin || s.reg_type === 'composition';
    score = Math.max(0, Math.min(100, score));
    scores.push({ id: s.id, name: s.name, gstin: s.gstin, reg_type: s.reg_type, score: known ? score : null, grade: !known ? 'none' : score >= 85 ? 'A' : score >= 65 ? 'B' : 'C',
      bills: mine.length, due: due.length, reported, late, avgDelay: reported ? Math.round(delay / reported * 10) / 10 : 0, mismatches: mism, rejected: rej, atRisk,
      atRiskBills: missing.map((b: any) => ({ no: b.ref_no, date: b.bill_date, tax: r2(b.tax) })), reasons: reasons.length ? reasons : known ? ['Every bill reached your 2B on time'] : ['No GSTR-2B imported for its bills yet'] });
  }
  scores.sort((a, b) => (a.score ?? 101) - (b.score ?? 101) || b.atRisk - a.atRisk);
  return { covered: latest, scores };
}
