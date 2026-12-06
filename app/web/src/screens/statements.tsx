// PL01 Profit and Loss, BS02 Balance Sheet: Schedule III (Division I) vertical format. Click a line to see its ledgers; click a ledger for its account.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, inr, csv } from '../lib/report';
import { openLedger } from './ledgerreport';
import type { Ctx } from '../shell/Shell';

type Head = { key: string; label: string; amount: number; ledgers: { id: string; name: string; group: string; amount: number }[]; section?: string; side?: string };

function Lines({ h, note, open, toggle, go }: { h: Head; note: number; open: boolean; toggle: () => void; go: (c: string) => void }) {
  return <>
    <tr className={h.ledgers.length ? 'click' : ''} onClick={() => h.ledgers.length && toggle()}><td className="sub">{h.ledgers.length ? (open ? '▾ ' : '▸ ') : ''}{h.label}</td><td className="num note">{h.ledgers.length ? note : ''}</td><td className="num">{inr(h.amount)}</td></tr>
    {open && h.ledgers.map((l, i) => <tr key={i} className={'rl' + (l.id ? ' click' : '')} onClick={() => l.id && openLedger(l.id, go)}><td style={{ paddingInlineStart: 44 }}>{l.name}<small>{l.group}</small></td><td></td><td className="num">{inr(l.amount)}</td></tr>)}
  </>;
}

export function ProfitLoss({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [open, setOpen] = useState<Record<string, boolean>>({});
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/profit-loss?${qs}` : null);
  const H = (k: string): Head => r.heads.find((x: Head) => x.key === k);
  let note = 0; const L = (k: string) => <Lines key={k} h={H(k)} note={++note} open={!!open[k]} toggle={() => setOpen({ ...open, [k]: !open[k] })} go={go} />;
  const exp = () => r && csv(`Profit and Loss ${p.from} to ${p.to}`, [['Particulars', 'Ledger', 'Amount'], ...r.heads.flatMap((h: Head) => [[h.label, '', h.amount], ...h.ledgers.map(l => ['', l.name, l.amount])]),
    ['Changes in inventories', '', r.stock.change], ['Profit for the period', '', r.profit]]);
  return <>
    <div className="path">Reports › Financial › <b>Profit and Loss</b></div>
    <div className="ph"><div><h1>Statement of Profit and Loss</h1><p>{r ? `For the period ${ddmmyyyy(r.from)} to ${ddmmyyyy(r.to)} · Schedule III, Division I · amounts in ₹` : 'Loading…'}</p></div><PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <>
      <div className="rp-cards"><div className="cd"><span>Revenue from operations</span><b>{inr(H('rev').amount)}</b></div><div className="cd"><span>Gross profit</span><b>{inr(r.grossProfit)}</b></div>
        <div className="cd"><span>{r.profit >= 0 ? 'Net profit' : 'Net loss'}</span><b>{inr(r.profit)}</b></div></div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Note</th><th className="num">Amount ₹</th></tr></thead><tbody>
        {L('rev')}{L('oi')}
        <tr className="tot"><td>I. Total income</td><td></td><td className="num">{inr(H('rev').amount + H('oi').amount)}</td></tr>
        <tr className="sec"><td colSpan={3}>Expenses</td></tr>
        {L('pur')}
        <tr><td className="sub">Changes in inventories of stock-in-trade<small>Opening {inr(r.stock.bookClosing)} less closing {inr(r.stock.closing)}{r.stock.closingEntered ? ` (entered for ${ddmmyyyy(r.stock.closingAsOn)})` : ' (book value; enter closing stock in Lock Period, PC02)'}</small></td><td></td><td className="num">{inr(r.stock.change)}</td></tr>
        {L('dir')}{L('oe')}
        <tr className="tot"><td>II. Total expenses</td><td></td><td className="num">{inr(r.expense)}</td></tr>
        {r.unmapped.length > 0 && <tr><td className="sub">Other income and expense ledgers not under a standard head<small>{r.unmapped.map((u: any) => u.name).join(', ')}</small></td><td></td><td className="num">{inr(r.unmapped.reduce((a: number, u: any) => a + u.amount, 0))}</td></tr>}
        <tr className="big"><td>III. {r.profit >= 0 ? 'Profit' : 'Loss'} for the period (before tax)</td><td></td><td className="num">{inr(r.profit)}</td></tr>
      </tbody></table></div></div>
      <p className="note">Tax expense and exceptional items are not yet provided for. Figures are from posted, regular vouchers only (drafts, optional and cancelled vouchers are left out).</p></>}
  </>;
}

export function BalanceSheet({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(true); const [open, setOpen] = useState<Record<string, boolean>>({});
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/balance-sheet?${qs}` : null);
  let note = 0;
  const side = (s: 'L' | 'A') => { const hs: Head[] = r.heads.filter((x: Head) => x.side === s); const secs = [...new Set(hs.map(h => h.section))];
    return secs.map((sec, i) => { const items = hs.filter(h => h.section === sec);
      return [<tr key={sec} className="grp"><td>{i + 1}. {sec}</td><td></td><td className="num">{inr(items.reduce((a, h) => a + h.amount, 0))}</td></tr>,
        ...items.filter(h => h.amount || h.ledgers.length).map(h => <Lines key={h.key} h={h} note={++note} open={!!open[h.key]} toggle={() => setOpen({ ...open, [h.key]: !open[h.key] })} go={go} />)]; }); };
  const exp = () => r && csv(`Balance Sheet as on ${p.to}`, [['Side', 'Section', 'Head', 'Ledger', 'Amount'], ...r.heads.flatMap((h: Head) => [[h.side === 'L' ? 'Equity and liabilities' : 'Assets', h.section, h.label, '', h.amount], ...h.ledgers.map(l => ['', '', '', l.name, l.amount])])]);
  return <>
    <div className="path">Reports › Financial › <b>Balance Sheet</b></div>
    <div className="ph"><div><h1>Balance Sheet</h1><p>{r ? <>As on {ddmmyyyy(r.asOn)} · Schedule III, Division I · amounts in ₹ · {Math.abs(r.difference) < 0.005 ? <span className="pill ok">Balanced</span> : <span className="pill bad">Difference {inr(r.difference)}</span>}</> : 'Loading…'}</p></div>
      <PeriodBar p={p} setP={setP} single onCsv={exp} /></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <>
      {Math.abs(r.difference) >= 0.005 && <p className="msg bad">Assets and liabilities differ by {inr(r.difference)}.{Math.abs(r.openingDifference - r.difference) < 0.005 ? ' This is the difference in opening balances: check the ledgers’ opening balances (Ledgers, LD01).' : ''}</p>}
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Note</th><th className="num">Amount ₹</th></tr></thead><tbody>
        <tr className="sec"><td colSpan={3}>I. Equity and liabilities</td></tr>{side('L')}
        <tr className="big"><td>Total equity and liabilities</td><td></td><td className="num">{inr(r.liabilities)}</td></tr>
        <tr className="sec"><td colSpan={3}>II. Assets</td></tr>{side('A')}
        <tr className="big"><td>Total assets</td><td></td><td className="num">{inr(r.assets)}</td></tr>
      </tbody></table></div></div>
      <p className="note">Profit for {ddmmyyyy(r.fy.starts_on)} to {ddmmyyyy(r.asOn)}: {inr(r.profit)}, shown under Reserves and surplus. Closing stock: {inr(r.stock.closing)}{r.stock.closingEntered ? ` (entered for ${ddmmyyyy(r.stock.closingAsOn)})` : ' (book value)'}.</p></>}
  </>;
}
