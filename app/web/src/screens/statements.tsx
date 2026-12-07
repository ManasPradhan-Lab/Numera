// PL01 Profit and Loss, BS02 Balance Sheet: Schedule III (Division I) vertical format. Click a line to see its ledgers; click a ledger for its account.
import { Fragment, useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, inr, csv } from '../lib/report';
import { openLedger } from './ledgerreport';
import { openVoucher } from './voucher';
import type { Ctx } from '../shell/Shell';

type Head = { key: string; label: string; amount: number; ledgers: { id: string; name: string; group: string; amount: number }[]; section?: string; side?: string };

type Prev = { heads: Record<string, number>; ledgers: Record<string, number> } | undefined;
/** Previous-period cell: only when the report has comparatives. */
const Pc = ({ pv, v }: { pv: Prev; v: number | undefined }) => pv ? <td className="num">{inr(v || 0)}</td> : null;
function Lines({ h, note, open, toggle, go, pv }: { h: Head; note: number; open: boolean; toggle: () => void; go: (c: string) => void; pv?: Prev }) {
  // Ledgers that had a balance only last year still show, with nil this year.
  const extra = pv ? Object.keys(pv.ledgers).filter(k => k.startsWith(h.key + '|') && !h.ledgers.some(l => l.name === k.slice(h.key.length + 1))).map(k => ({ id: '', name: k.slice(h.key.length + 1), group: '', amount: 0 })) : [];
  const ls = [...h.ledgers, ...extra];
  return <>
    <tr className={ls.length ? 'click' : ''} onClick={() => ls.length && toggle()}><td className="sub">{ls.length ? (open ? '▾ ' : '▸ ') : ''}{h.label}</td><td className="num note">{ls.length ? note : ''}</td><td className="num">{inr(h.amount)}</td><Pc pv={pv} v={pv?.heads[h.key]} /></tr>
    {open && ls.map((l, i) => <tr key={i} className={'rl' + (l.id ? ' click' : '')} onClick={() => l.id && openLedger(l.id, go)}><td style={{ paddingInlineStart: 44 }}>{l.name}<small>{l.group}</small></td><td></td><td className="num">{inr(l.amount)}</td><Pc pv={pv} v={pv?.ledgers[h.key + '|' + l.name]} /></tr>)}
  </>;
}

/** ACC-23 what-if: a switch to see the report as if the held (optional) entries were posted, and the list of those entries. */
export function HeldSwitch({ on, set, n }: { on: boolean; set: (v: boolean) => void; n: number }) {
  if (!n && !on) return null;
  return <label className="chkl" style={{ alignSelf: 'center' }} title="Optional and held entries are not in the books; tick to see the figures as if they were posted"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />What if the {n} held entr{n === 1 ? 'y were' : 'ies were'} posted</label>;
}
export function HeldList({ r, go, extra }: { r: any; go: (c: string) => void; extra?: React.ReactNode }) {
  if (!r?.heldEntries?.length) return null;
  return <div className={'cd' + (r.held ? ' whatif' : '')}><h2 data-sn="1">{r.held ? 'What-if: these held entries are included above' : `${r.heldEntries.length} held entr${r.heldEntries.length === 1 ? 'y is' : 'ies are'} not included`}</h2>{extra}
    <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>No.</th><th>Type</th><th>Party / narration</th><th className="num">Amount ₹</th></tr></thead><tbody>
      {r.heldEntries.map((v: any) => <tr key={v.id} className="click" onClick={() => openVoucher(v.id, v.base_type, go)}><td>{ddmmyyyy(v.date)}</td><td className="code">{v.number}</td><td>{v.type}</td><td>{v.party || v.narration || ''}</td><td className="num">{inr(v.amount)}</td></tr>)}
    </tbody></table></div><p className="note cd-pad">Held entries are optional vouchers and entries waiting for approval. Post or approve them to make them part of the books.</p></div>;
}

export function ProfitLoss({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [open, setOpen] = useState<Record<string, boolean>>({}); const [held, setHeld] = useState(false);
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/profit-loss?${qs}${held ? '&held=1' : ''}` : null);
  const H = (k: string): Head => r.heads.find((x: Head) => x.key === k);
  const pv = r?.previous; const P = (v: number | undefined) => <Pc pv={pv} v={v} />;
  let note = 0; const L = (k: string) => <Lines key={k} h={H(k)} note={++note} open={!!open[k]} toggle={() => setOpen({ ...open, [k]: !open[k] })} go={go} pv={pv} />;
  const exp = () => r && csv(`Profit and Loss ${p.from} to ${p.to}`, [['Particulars', 'Ledger', 'Amount', ...(pv ? ['Previous period'] : [])], ...r.heads.flatMap((h: Head) => [[h.label, '', h.amount, ...(pv ? [pv.heads[h.key] || 0] : [])], ...h.ledgers.map(l => ['', l.name, l.amount, ...(pv ? [pv.ledgers[h.key + '|' + l.name] || 0] : [])])]),
    ['Changes in inventories', '', r.stock.change, ...(pv ? [pv.stockChange] : [])], ['Profit for the period', '', r.profit, ...(pv ? [pv.profit] : [])]]);
  return <>
    <div className="path">Reports › Financial › <b>Profit and Loss</b></div>
    <div className="ph"><div><h1>Statement of Profit and Loss</h1><p>{r ? `For the period ${ddmmyyyy(r.from)} to ${ddmmyyyy(r.to)} · Schedule III, Division I · amounts in ₹${r.held ? ' · WHAT-IF: held entries included' : ''}` : 'Loading…'}</p></div><PeriodBar p={p} setP={setP} onCsv={exp}><HeldSwitch on={held} set={setHeld} n={r?.heldEntries?.length || 0} /></PeriodBar></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <>
      <div className="rp-cards"><div className="cd"><span>Revenue from operations</span><b>{inr(H('rev').amount)}</b></div><div className="cd"><span>Gross profit</span><b>{inr(r.grossProfit)}</b></div>
        <div className="cd"><span>{r.profit >= 0 ? 'Net profit' : 'Net loss'}</span><b>{inr(r.profit)}</b></div></div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Note</th><th className="num">{pv ? `${ddmmyyyy(r.from)} to ${ddmmyyyy(r.to)} ₹` : 'Amount ₹'}</th>{pv && <th className="num">{ddmmyyyy(pv.from)} to {ddmmyyyy(pv.to)} ₹</th>}</tr></thead><tbody>
        {L('rev')}{L('oi')}
        <tr className="tot"><td>I. Total income</td><td></td><td className="num">{inr(H('rev').amount + H('oi').amount)}</td>{P(pv && (pv.heads.rev || 0) + (pv.heads.oi || 0))}</tr>
        <tr className="sec"><td colSpan={pv ? 4 : 3}>Expenses</td></tr>
        {L('pur')}
        <tr><td className="sub">Changes in inventories of stock-in-trade<small>Opening {inr(r.stock.bookClosing)} less closing {inr(r.stock.closing)}{r.stock.closingEntered ? ` (entered for ${ddmmyyyy(r.stock.closingAsOn)})` : ' (book value; enter closing stock in Lock Period, PC02)'}</small></td><td></td><td className="num">{inr(r.stock.change)}</td>{P(pv?.stockChange)}</tr>
        {L('dir')}{L('oe')}
        <tr className="tot"><td>II. Total expenses</td><td></td><td className="num">{inr(r.expense)}</td>{P(pv?.expense)}</tr>
        {r.unmapped.length > 0 && <tr><td className="sub">Other income and expense ledgers not under a standard head<small>{r.unmapped.map((u: any) => u.name).join(', ')}</small></td><td></td><td className="num">{inr(r.unmapped.reduce((a: number, u: any) => a + u.amount, 0))}</td>{pv && <td></td>}</tr>}
        <tr className="big"><td>III. {r.profit >= 0 ? 'Profit' : 'Loss'} for the period (before tax)</td><td></td><td className="num">{inr(r.profit)}</td>{P(pv?.profit)}</tr>
      </tbody></table></div></div>
      <HeldList r={r} go={go} extra={r.whatIf && <p className="cd-pad">{r.profit >= 0 ? 'Profit' : 'Loss'} in the books {inr(r.whatIf.booksProfit)}; with the held entries {inr(r.whatIf.withHeldProfit)} (difference {inr(r.whatIf.withHeldProfit - r.whatIf.booksProfit)}).</p>} />
      <p className="note">Tax expense and exceptional items are not yet provided for. Figures are from posted, regular vouchers only (drafts, optional and cancelled vouchers are left out){r.held ? ', except the held entries added for this what-if view' : ''}.</p></>}
  </>;
}

export function BalanceSheet({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(true); const [open, setOpen] = useState<Record<string, boolean>>({}); const [held, setHeld] = useState(false);
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/balance-sheet?${qs}${held ? '&held=1' : ''}` : null);
  let note = 0; const pv = r?.previous;
  const side = (s: 'L' | 'A') => { const hs: Head[] = r.heads.filter((x: Head) => x.side === s); const secs = [...new Set(hs.map(h => h.section))];
    return secs.map((sec, i) => { const items = hs.filter(h => h.section === sec);
      return [<tr key={sec} className="grp"><td>{i + 1}. {sec}</td><td></td><td className="num">{inr(items.reduce((a, h) => a + h.amount, 0))}</td><Pc pv={pv} v={items.reduce((a, h) => a + (pv?.heads[h.key] || 0), 0)} /></tr>,
        ...items.filter(h => h.amount || h.ledgers.length || pv?.heads[h.key]).map(h => <Lines key={h.key} h={h} note={++note} open={!!open[h.key]} toggle={() => setOpen({ ...open, [h.key]: !open[h.key] })} go={go} pv={pv} />)]; }); };
  const exp = () => r && csv(`Balance Sheet as on ${p.to}`, [['Side', 'Section', 'Head', 'Ledger', 'Amount'], ...r.heads.flatMap((h: Head) => [[h.side === 'L' ? 'Equity and liabilities' : 'Assets', h.section, h.label, '', h.amount], ...h.ledgers.map(l => ['', '', '', l.name, l.amount])])]);
  return <>
    <div className="path">Reports › Financial › <b>Balance Sheet</b></div>
    <div className="ph"><div><h1>Balance Sheet</h1><p>{r ? <>As on {ddmmyyyy(r.asOn)} · Schedule III, Division I · amounts in ₹ · {r.held && <><span className="pill warn">What-if: held entries included</span> </>}{Math.abs(r.difference) < 0.005 ? <span className="pill ok">Balanced</span> : <span className="pill bad">Difference {inr(r.difference)}</span>}</> : 'Loading…'}</p></div>
      <PeriodBar p={p} setP={setP} single onCsv={exp}><HeldSwitch on={held} set={setHeld} n={r?.heldEntries?.length || 0} /></PeriodBar></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <>
      {Math.abs(r.difference) >= 0.005 && <p className="msg bad">Assets and liabilities differ by {inr(r.difference)}.{Math.abs(r.openingDifference - r.difference) < 0.005 ? ' This is the difference in opening balances: check the ledgers’ opening balances (Ledgers, LD01).' : ''}</p>}
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Note</th><th className="num">{pv ? `As on ${ddmmyyyy(r.asOn)} ₹` : 'Amount ₹'}</th>{pv && <th className="num">As on {ddmmyyyy(pv.asOn)} ₹</th>}</tr></thead><tbody>
        <tr className="sec"><td colSpan={pv ? 4 : 3}>I. Equity and liabilities</td></tr>{side('L')}
        <tr className="big"><td>Total equity and liabilities</td><td></td><td className="num">{inr(r.liabilities)}</td><Pc pv={pv} v={pv?.liabilities} /></tr>
        <tr className="sec"><td colSpan={pv ? 4 : 3}>II. Assets</td></tr>{side('A')}
        <tr className="big"><td>Total assets</td><td></td><td className="num">{inr(r.assets)}</td><Pc pv={pv} v={pv?.assets} /></tr>
      </tbody></table></div></div>
      <p className="note">Profit for {ddmmyyyy(r.fy.starts_on)} to {ddmmyyyy(r.asOn)}: {inr(r.profit)}, shown under Reserves and surplus. Closing stock: {inr(r.stock.closing)}{r.stock.closingEntered ? ` (entered for ${ddmmyyyy(r.stock.closingAsOn)})` : ' (book value)'}.</p><HeldList r={r} go={go} /></>}
  </>;
}

export function CashFlow({}: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [open, setOpen] = useState<Record<string, boolean>>({});
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/cash-flow?${qs}` : null);
  const Rows = ({ ls, k }: { ls: any[]; k: string }) => <>{ls.filter(l => l.amount || l.ledgers.length).map((l, i) => { const id = k + i; return <Fragment key={id}>
    <tr className={l.ledgers.length ? 'click' : ''} onClick={() => l.ledgers.length && setOpen({ ...open, [id]: !open[id] })}><td className="sub">{l.ledgers.length ? (open[id] ? '▾ ' : '▸ ') : ''}{l.label}</td><td className="num">{inr(l.amount)}</td></tr>
    {open[id] && l.ledgers.map((x: any, j: number) => <tr key={id + 'l' + j} className="rl"><td style={{ paddingInlineStart: 44 }}>{x.name}</td><td className="num">{inr(x.amount)}</td></tr>)}</Fragment>; })}</>;
  const exp = () => r && csv(`Cash flow ${p.from} to ${p.to}`, [['Particulars', 'Amount'], ['Profit before tax', r.profit], ...r.operating.adjustments.map((l: any) => [l.label, l.amount]), ...r.operating.workingCapital.map((l: any) => [l.label, l.amount]),
    ['A. Net cash from operating activities', r.operating.total], ...r.investing.lines.map((l: any) => [l.label, l.amount]), ['B. Net cash from investing activities', r.investing.total],
    ...r.financing.lines.map((l: any) => [l.label, l.amount]), ['C. Net cash from financing activities', r.financing.total], ['Net change (A+B+C)', r.net], ['Opening cash and bank', r.cashOpen], ['Closing cash and bank', r.cashClose]]);
  return <>
    <div className="path">Reports › Financial › <b>Cash Flow</b></div>
    <div className="ph"><div><h1>Cash Flow Statement</h1><p>{r ? <>{ddmmyyyy(r.from)} to {ddmmyyyy(r.to)} · indirect method (AS 3) · {r.difference === 0 ? <span className="pill ok">Ties to cash and bank</span> : <span className="pill bad">Out by {inr(r.difference)}</span>}</> : 'Loading…'}</p></div><PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Amount ₹</th></tr></thead><tbody>
      <tr className="sec"><td colSpan={2}>A. Cash flow from operating activities</td></tr>
      <tr><td className="sub">Profit before tax</td><td className="num">{inr(r.profit)}</td></tr>
      <Rows ls={r.operating.adjustments} k="adj" /><tr className="grp"><td>Changes in working capital</td><td></td></tr><Rows ls={r.operating.workingCapital} k="wc" />
      <tr className="tot"><td>Net cash from operating activities (A)</td><td className="num">{inr(r.operating.total)}</td></tr>
      <tr className="sec"><td colSpan={2}>B. Cash flow from investing activities</td></tr><Rows ls={r.investing.lines} k="inv" />
      <tr className="tot"><td>Net cash from investing activities (B)</td><td className="num">{inr(r.investing.total)}</td></tr>
      <tr className="sec"><td colSpan={2}>C. Cash flow from financing activities</td></tr><Rows ls={r.financing.lines} k="fin" />
      <tr className="tot"><td>Net cash from financing activities (C)</td><td className="num">{inr(r.financing.total)}</td></tr>
      <tr className="big"><td>Net increase / (decrease) in cash and cash equivalents (A + B + C)</td><td className="num">{inr(r.net)}</td></tr>
      <tr><td className="sub">Cash and cash equivalents at the beginning</td><td className="num">{inr(r.cashOpen)}</td></tr>
      <tr className="tot"><td>Cash and cash equivalents at the end</td><td className="num">{inr(r.cashClose)}</td></tr>
    </tbody></table></div></div>}
    <p className="note">Depreciation, finance costs and interest income are found by ledger name (for example "Depreciation", "Interest on loan"). Bank overdraft is shown under financing.</p>
  </>;
}

export function Ratios({}: Ctx) {
  const { p, setP, qs, ready } = usePeriod();
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/ratios?${qs}` : null);
  const groups = r ? [...new Set(r.ratios.map((x: any) => x.group))] as string[] : [];
  return <>
    <div className="path">Reports › Financial › <b>Ratio Analysis</b></div>
    <div className="ph"><div><h1>Ratio Analysis</h1><p>{r ? `${ddmmyyyy(r.from)} to ${ddmmyyyy(r.to)} · balance sheet figures as on ${ddmmyyyy(r.to)}` : 'Loading…'}</p></div>
      <PeriodBar p={p} setP={setP} onCsv={() => r && csv(`Ratios ${p.from} to ${p.to}`, [['Group', 'Ratio', 'Value', 'Unit', 'Formula', 'Numerator', 'Denominator'], ...r.ratios.map((x: any) => [x.group, x.name, x.value ?? '', x.unit, x.formula, x.parts[0], x.parts[1]])])} /></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Ratio</th><th className="num">Value</th><th>How it is worked out</th><th className="num">Numerator ₹</th><th className="num">Denominator ₹</th></tr></thead><tbody>
      {groups.map(g => [<tr key={g} className="grp"><td colSpan={5}>{g}</td></tr>, ...r.ratios.filter((x: any) => x.group === g).map((x: any) =>
        <tr key={x.name}><td className="sub">{x.name}{x.hint && <small>{x.hint}</small>}</td><td className="num"><b>{x.value == null ? '—' : x.value.toLocaleString('en-IN')}</b> {x.value == null ? '' : x.unit === '%' ? '%' : x.unit}</td>
          <td className="note">{x.formula}</td><td className="num">{inr(x.parts[0])}</td><td className="num">{inr(x.parts[1])}</td></tr>)])}</tbody></table></div></div>}
  </>;
}

export function FundsFlow({}: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [open, setOpen] = useState<Record<string, boolean>>({});
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/funds-flow?${qs}` : null);
  const Rows = ({ ls, k }: { ls: any[]; k: string }) => <>{ls.map((l, i) => { const id = k + i; return <Fragment key={id}>
    <tr className={l.ledgers.length ? 'click' : ''} onClick={() => l.ledgers.length && setOpen({ ...open, [id]: !open[id] })}><td className="sub">{l.ledgers.length ? (open[id] ? '▾ ' : '▸ ') : ''}{l.label}</td><td className="num">{inr(l.amount)}</td></tr>
    {open[id] && l.ledgers.map((x: any, j: number) => <tr key={id + 'l' + j} className="rl"><td style={{ paddingInlineStart: 44 }}>{x.name}</td><td className="num">{inr(x.amount)}</td></tr>)}</Fragment>; })}</>;
  const W = r?.workingCapital;
  const exp = () => r && csv(`Funds flow ${p.from} to ${p.to}`, [['Particulars', 'Amount'], ['Sources of funds', ''], ...r.sources.map((l: any) => [l.label, l.amount]), ['Total sources', r.totalSources],
    ['Uses of funds', ''], ...r.uses.map((l: any) => [l.label, l.amount]), ['Total uses', r.totalUses], ['Net increase / (decrease) in working capital', r.net], [],
    ['Working capital', 'Opening', 'Closing'], ...W.currentAssets.map((x: any) => [x.label, x.opening, x.closing]), ...W.currentLiabilities.map((x: any) => ['Less: ' + x.label, x.opening, x.closing]), ['Working capital', W.opening, W.closing]]);
  return <>
    <div className="path">Reports › Financial › <b>Funds Flow</b></div>
    <div className="ph"><div><h1>Funds Flow Statement</h1><p>{r ? <>For the period {ddmmyyyy(r.from)} to {ddmmyyyy(r.to)} · amounts in ₹ · {Math.abs(r.difference) < 0.005 ? <span className="pill ok">Ties to working capital</span> : <span className="pill bad">Difference {inr(r.difference)}</span>}</> : 'Loading…'}</p></div><PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <>
      <div className="rp-cards"><div className="cd"><span>Sources of funds</span><b>{inr(r.totalSources)}</b></div><div className="cd"><span>Uses of funds</span><b>{inr(r.totalUses)}</b></div>
        <div className="cd"><span>Change in working capital</span><b>{inr(W.change)}</b></div></div>
      <div className="cd"><h2 data-sn="1">Sources and uses of funds</h2><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Amount ₹</th></tr></thead><tbody>
        <tr className="sec"><td colSpan={2}>Sources of funds</td></tr><Rows ls={r.sources} k="s" />
        <tr className="tot"><td>Total sources</td><td className="num">{inr(r.totalSources)}</td></tr>
        <tr className="sec"><td colSpan={2}>Uses of funds</td></tr><Rows ls={r.uses} k="u" />
        <tr className="tot"><td>Total uses</td><td className="num">{inr(r.totalUses)}</td></tr>
        <tr className="big"><td>Net {r.net >= 0 ? 'increase' : 'decrease'} in working capital</td><td className="num">{inr(r.net)}</td></tr></tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Schedule of changes in working capital</h2><div className="tw"><table className="rp"><thead><tr><th>Particulars</th><th className="num">Opening ₹</th><th className="num">Closing ₹</th><th className="num">Increase / (decrease) ₹</th></tr></thead><tbody>
        <tr className="sec"><td colSpan={4}>Current assets</td></tr>
        {W.currentAssets.map((x: any) => <tr key={x.label}><td className="sub">{x.label}</td><td className="num">{inr(x.opening)}</td><td className="num">{inr(x.closing)}</td><td className="num">{inr(x.closing - x.opening)}</td></tr>)}
        <tr className="sec"><td colSpan={4}>Less: current liabilities</td></tr>
        {W.currentLiabilities.map((x: any) => <tr key={x.label}><td className="sub">{x.label}</td><td className="num">{inr(x.opening)}</td><td className="num">{inr(x.closing)}</td><td className="num">{inr(-(x.closing - x.opening))}</td></tr>)}
        <tr className="big"><td>Working capital</td><td className="num">{inr(W.opening)}</td><td className="num">{inr(W.closing)}</td><td className="num">{inr(W.change)}</td></tr></tbody></table></div></div>
      <p className="note">Funds from operations = profit plus depreciation and other items that use no funds. Fixed assets bought are shown before depreciation. Bank overdraft is treated as part of working capital.</p></>}
  </>;
}
