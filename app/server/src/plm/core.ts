// PLM rules with no database: revision letters, lifecycle rules, BOM compare, cost roll-up, approvals at a stage.
export const LIFECYCLES = ['concept', 'design', 'prototype', 'released', 'obsolete'] as const;
export type Lifecycle = typeof LIFECYCLES[number];
export const ECO_KINDS = ['bom', 'document', 'lifecycle', 'obsolete'] as const;
export type EcoKind = typeof ECO_KINDS[number];
export const DOC_KINDS = ['drawing', 'spec', 'cad', 'datasheet', 'test_report', 'work_instruction', 'other'] as const;
export const ECR_KINDS = ['defect', 'cost', 'improvement', 'customer', 'supplier', 'compliance'] as const;
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const DISPOSITIONS = ['use_up', 'scrap', 'rework', 'return'] as const;

export const r2 = (n: number) => Math.round(n * 100) / 100, r4 = (n: number) => Math.round(n * 10000) / 10000;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Revision letters as drawings use them (ASME Y14.35): I, O, Q, S, X and Z are skipped because they read like numbers.
 *  A, B, ... Y, then AA, AB ... */
const LETTERS = 'ABCDEFGHJKLMNPRTUVWY';
export function nextRev(rev: string | null | undefined): string {
  const r = String(rev ?? '').trim().toUpperCase();
  if (!r) return 'A';
  if (/^\d+$/.test(r)) return String(+r + 1).padStart(r.length, '0');           // numbered prototype revisions: 01, 02 ...
  const ds = r.split('').map(ch => LETTERS.indexOf(ch));
  if (ds.some(d => d < 0)) return r + '1';
  let i = ds.length - 1;
  while (i >= 0 && ds[i] === LETTERS.length - 1) { ds[i] = 0; i--; }
  if (i < 0) return 'A' + ds.map(d => LETTERS[d]).join('');
  ds[i]++; return ds.map(d => LETTERS[d]).join('');
}
export const validRev = (r: string) => /^[A-Z]{1,3}$/.test(r) && r.split('').every(ch => LETTERS.includes(ch)) || /^\d{1,3}$/.test(r);

/** Moves allowed between lifecycle states without a change order (a released part changes only through an ECO). */
export function lifecycleMove(from: Lifecycle, to: Lifecycle, viaEco: boolean): string | null {
  if (from === to) return 'It is already in that state';
  if (!LIFECYCLES.includes(to)) return 'Choose the state';
  if (from === 'obsolete' && to !== 'obsolete') return viaEco ? null : 'An obsolete part comes back only through a change order';
  if ((from === 'released' || to === 'released' || to === 'obsolete') && !viaEco) return 'Releasing a part, changing a released part or making it obsolete needs a change order';
  return null;
}
/** Can a BOM revision of this part be released directly (without a change order)? First release and pre-release parts: yes. */
export function directRelease(lifecycle: Lifecycle, hasReleased: boolean): string | null {
  if (lifecycle === 'obsolete') return 'The part is obsolete';
  if (lifecycle === 'released' && hasReleased) return 'The part is released: a new BOM revision goes through a change order';
  return null;
}

export type Line = { part_id: string; number?: string; name?: string; qty: number; wastage_pct?: number; ref_des?: string | null };
export type Diff = { part_id: string; number?: string; name?: string; change: 'added' | 'removed' | 'qty' | 'same'; old_qty: number | null; new_qty: number | null; old_wastage?: number | null; new_wastage?: number | null };
/** Line-by-line compare of two BOM revisions (by child part; quantities of a part listed twice are added). */
export function diffBom(a: Line[], b: Line[]): Diff[] {
  const sum = (ls: Line[]) => { const m = new Map<string, Line & { w: number }>(); for (const l of ls) { const x = m.get(l.part_id); if (x) x.qty = r4(x.qty + l.qty); else m.set(l.part_id, { ...l, w: l.wastage_pct ?? 0 }); } return m; };
  const A = sum(a), B = sum(b); const out: Diff[] = [];
  for (const [id, x] of A) { const y = B.get(id);
    if (!y) out.push({ part_id: id, number: x.number, name: x.name, change: 'removed', old_qty: x.qty, new_qty: null, old_wastage: x.w, new_wastage: null });
    else out.push({ part_id: id, number: x.number, name: x.name, change: x.qty !== y.qty || x.w !== y.w ? 'qty' : 'same', old_qty: x.qty, new_qty: y.qty, old_wastage: x.w, new_wastage: y.w }); }
  for (const [id, y] of B) if (!A.has(id)) out.push({ part_id: id, number: y.number, name: y.name, change: 'added', old_qty: null, new_qty: y.qty, old_wastage: null, new_wastage: y.w });
  const ord = { removed: 0, added: 1, qty: 2, same: 3 };
  return out.sort((p, q) => ord[p.change] - ord[q.change] || String(p.number).localeCompare(String(q.number)));
}

/** Cost of one unit of a part: its released BOM rolled up level by level (inputs with wastage ÷ output), else its own rate.
 *  boms: part -> { output_qty, lines }; rate: part -> own rate (stock rate or the part's unit cost). Loops are caught. */
export function rollUp(part: string, boms: Map<string, { output_qty: number; lines: Line[] }>, rate: (p: string) => number | null, seen: string[] = []): { cost: number; missing: string[] } {
  if (seen.includes(part)) throw new Error('loop');
  const b = boms.get(part);
  if (!b || !b.lines.length) { const r = rate(part); return { cost: r ?? 0, missing: r == null ? [part] : [] }; }
  let cost = 0; const missing: string[] = [];
  for (const l of b.lines) { const x = rollUp(l.part_id, boms, rate, [...seen, part]); cost += x.cost * l.qty * (1 + (l.wastage_pct ?? 0) / 100); missing.push(...x.missing); }
  return { cost: r4(cost / (b.output_qty || 1)), missing: [...new Set(missing)] };
}
/** Would adding `child` under `parent` make a loop? children: part -> its child parts (released or draft BOMs). */
export function makesLoop(parent: string, child: string, children: (p: string) => string[]): boolean {
  const stack = [child]; const seen = new Set<string>();
  while (stack.length) { const p = stack.pop()!; if (p === parent) return true; if (seen.has(p)) continue; seen.add(p); stack.push(...children(p)); }
  return false;
}

/** Is a stage passed? rule none: always; any: one approval; all: every named approver (or, with none named, one approval). A rejection blocks. */
export function stagePassed(rule: string, approvers: string[], decisions: { user_id: string; action: string }[]): { passed: boolean; waiting: string[] } {
  if (rule === 'none') return { passed: true, waiting: [] };
  const last = new Map<string, string>(); for (const d of decisions) if (d.action === 'approve' || d.action === 'reject') last.set(d.user_id, d.action);
  const ok = [...last].filter(([, a]) => a === 'approve').map(([u]) => u);
  if ([...last.values()].includes('reject')) return { passed: false, waiting: approvers.filter(a => !ok.includes(a)) };
  if (!approvers.length) return { passed: ok.length > 0, waiting: [] };
  if (rule === 'any') return { passed: ok.some(u => approvers.includes(u)), waiting: ok.some(u => approvers.includes(u)) ? [] : approvers };
  const waiting = approvers.filter(a => !ok.includes(a)); return { passed: !waiting.length, waiting };
}
/** May this user decide at a stage? Named approvers only; with none named, anyone who may edit. */
export const mayApprove = (approvers: string[], user: string, canEdit: boolean) => approvers.length ? approvers.includes(user) : canEdit;

export const DEFAULT_STAGES: Record<EcoKind, { name: string; rule: 'none' | 'any' | 'all' }[]> = {
  bom: [{ name: 'Draft', rule: 'none' }, { name: 'Engineering Review', rule: 'any' }, { name: 'Production and Costing Sign-off', rule: 'all' }],
  document: [{ name: 'Draft', rule: 'none' }, { name: 'Review', rule: 'any' }],
  lifecycle: [{ name: 'Draft', rule: 'none' }, { name: 'Approval', rule: 'any' }],
  obsolete: [{ name: 'Draft', rule: 'none' }, { name: 'Engineering Review', rule: 'any' }, { name: 'Purchase and Stores Sign-off', rule: 'all' }],
};
/** Days between two ISO dates. */
export const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
