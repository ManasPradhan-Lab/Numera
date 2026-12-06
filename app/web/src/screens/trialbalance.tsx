// TB01 Trial Balance: groups with totals, open a group to see its ledgers, click a ledger for its account.
import { useMemo, useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, plain, money, csv } from '../lib/report';
import { openLedger } from './ledgerreport';
import { HeldSwitch, HeldList } from './statements';
import type { Ctx } from '../shell/Shell';

type R = { ledger_id: string; ledger: string; group_id: string | null; opening: number; debit: number; credit: number; closing: number };
export function TrialBalance({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [open, setOpen] = useState<Record<string, boolean>>({}); const [all, setAll] = useState(false); const [held, setHeld] = useState(false);
  const { data, err } = useLoad<any>(ready ? `/api/reports/trial-balance?${qs}${held ? '&held=1' : ''}` : null);
  // roll each ledger up to its top-level group
  const tree = useMemo(() => {
    if (!data) return [];
    const g = new Map<string, any>(data.groups.map((x: any) => [x.id, x]));
    const top = (id: string | null): any => { let x = id ? g.get(id) : null; while (x?.parent_id) x = g.get(x.parent_id); return x; };
    const out = new Map<string, { id: string; name: string; sort: number; rows: R[] }>();
    for (const r of data.ledgers as R[]) { const t = top(r.group_id); const k = t?.id || 'primary';
      if (!out.has(k)) out.set(k, { id: k, name: t?.name || 'Primary', sort: t?.sort ?? 0, rows: [] }); out.get(k)!.rows.push(r); }
    return [...out.values()].sort((a, b) => a.sort - b.sort).map(x => ({ ...x, opening: x.rows.reduce((a, r) => a + r.opening, 0), debit: x.rows.reduce((a, r) => a + r.debit, 0), credit: x.rows.reduce((a, r) => a + r.credit, 0), closing: x.rows.reduce((a, r) => a + r.closing, 0) }));
  }, [data]);
  const exp = () => csv(`Trial Balance ${p.from} to ${p.to}`, [['Group', 'Ledger', 'Opening', 'Debit', 'Credit', 'Closing Dr', 'Closing Cr'],
    ...tree.flatMap(t => t.rows.map(r => [t.name, r.ledger, money(r.opening), r.debit || '', r.credit || '', r.closing > 0 ? r.closing : '', r.closing < 0 ? -r.closing : '']))]);
  const T = data?.totals; const ok = T && Math.abs(T.closingDr - T.closingCr) < 0.005;
  return <>
    <div className="path">Reports › Financial › <b>Trial Balance</b></div>
    <div className="ph"><div><h1>Trial Balance</h1><p>{data ? <>{ddmmyyyy(data.from)} to {ddmmyyyy(data.to)} · {data.held && <><span className="pill warn">What-if: held entries included</span> </>}{ok ? <span className="pill ok">Debit equals credit</span> : T && <span className="pill bad">Out by {plain(T.closingDr - T.closingCr)}</span>}
      {T?.openingDifference ? <> <span className="pill warn">Opening difference {money(T.openingDifference)}</span></> : null}</> : 'Loading…'}</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp}><label className="chkl" style={{ alignSelf: 'center' }}><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Show all ledgers</label><HeldSwitch on={held} set={setHeld} n={data?.heldEntries?.length || 0} /></PeriodBar></div>
    {err && <p className="msg bad">{err}</p>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Opening ₹</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th><th className="num">Closing Dr ₹</th><th className="num">Closing Cr ₹</th></tr></thead>
      <tbody>{tree.map(t => [<tr key={t.id} className="grp click" onClick={() => setOpen({ ...open, [t.id]: !open[t.id] })}>
          <td>{open[t.id] || all ? '▾' : '▸'} {t.name}</td><td className="num">{money(t.opening)}</td><td className="num">{plain(t.debit)}</td><td className="num">{plain(t.credit)}</td>
          <td className="num">{t.closing > 0 ? plain(t.closing) : ''}</td><td className="num">{t.closing < 0 ? plain(t.closing) : ''}</td></tr>,
        ...(open[t.id] || all ? t.rows.map(r => <tr key={r.ledger_id} className="rl click" onClick={() => openLedger(r.ledger_id, go)}><td>{r.ledger}</td><td className="num">{money(r.opening)}</td><td className="num">{plain(r.debit)}</td><td className="num">{plain(r.credit)}</td>
          <td className="num">{r.closing > 0 ? plain(r.closing) : ''}</td><td className="num">{r.closing < 0 ? plain(r.closing) : ''}</td></tr>) : [])])}
        {data && !tree.length && <tr><td colSpan={6} className="empty">No balances yet.</td></tr>}</tbody>
      {T && <tfoot><tr className="big"><td>Grand total</td><td className="num">{money(T.openingDifference) || '0.00'}</td><td className="num">{plain(T.debit)}</td><td className="num">{plain(T.credit)}</td><td className="num">{plain(T.closingDr)}</td><td className="num">{plain(T.closingCr)}</td></tr></tfoot>}</table></div></div>
    <HeldList r={data} go={go} />
  </>;
}
