// PRN-01: the printed quotation, sales order, delivery challan, purchase order, goods receipt and rejection notes (OV01).
// They follow the party's print template (PT01) like invoices: logo, colour, font, signatory, signature picture, footer
// and standard terms per document. Every one of them is issued by us, so our name is on top and the party goes in the box.
import { ShipToBlock } from './flow';
import { ddmmyyyy } from '../lib/ui';
import { imgUrl, STD, type PrintTpl } from '../lib/printtpl';
import type { DocTermKey } from '../../../shared/printlayout';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const addrOf = (x: any) => [x?.line1 || x?.address, x?.line2, [x?.city, x?.pin].filter(Boolean).join(' - ')].filter(Boolean) as string[];

/** Rule 55: a delivery challan is made out in triplicate. */
export const CHALLAN_COPIES = ['Original for Consignee', 'Duplicate for Transporter', 'Triplicate for Consigner'];

type K = { title: string; side: 'sales' | 'purchase'; due?: string; ref: string };
const BOX: Record<string, string> = { quotation: 'Quotation to', sales_order: 'Order from', delivery_challan: 'Consignee', purchase_order: 'Order placed on (supplier)',
  goods_receipt: 'Received from (supplier)', rejection_in: 'Received back from', rejection_out: 'Returned to (supplier)' };
const PURPOSE: Record<string, string> = { delivery_challan: 'Supply against order; not a tax invoice', rejection_out: 'Goods returned to supplier; not a tax invoice',
  rejection_in: 'Goods received back from customer', goods_receipt: 'Goods received; for our records' };

export function TradeDocSheet({ d, K, tpl = STD, label = null }: { d: any; K: K; tpl?: PrintTpl; label?: string | null }) {
  const doc = d.doc || {}; const t = doc.totals || {}; const T = tpl.layout; const show = T.show;
  const us = doc.supplier || {}, party = doc.party || {}; const intra = doc.intra != null ? !!doc.intra : !((t.igst || 0) > 0);
  const usAddr = addrOf(us.address || {}), pAddr = addrOf(party.address || party.city ? party : d.party_contact);
  const logo = show.logo ? imgUrl(tpl, 'logo') : '', sign = show.signature ? imgUrl(tpl, 'signature') : '';
  const terms = doc.terms || T.doc_terms?.[d.kind as DocTermKey] || '';
  const disc = d.lines.some((l: any) => l.discount_pct);
  const tax = (l: any) => intra ? [Math.round(l.tax * 50) / 100, l.tax - Math.round(l.tax * 50) / 100] : [l.tax];
  return <div className={`inv pt-${T.accent} pt-f-${T.font} pt-s-${T.size} pt-p-${T.paper}`}>
    {logo && T.logo_pos === 'centre' && <div className="inv-logo c"><img src={logo} alt="" /></div>}
    <div className="inv-h"><div className="inv-from">{logo && T.logo_pos === 'left' && <img className="inv-logo" src={logo} alt="" />}<div><b className="inv-co">{us.trade || us.name}</b>{show.tagline && T.tagline && <div className="inv-tag">{T.tagline}</div>}
      {us.trade && us.name && us.trade !== us.name && <div>{us.name}</div>}{usAddr.map((x, i) => <div key={i}>{x}</div>)}{show.contact && (us.phone || us.email) && <div>{[us.phone, us.email].filter(Boolean).join(' · ')}</div>}
      {us.gstin && <div>GSTIN {us.gstin}</div>}{us.state && <div>State {d.state_names?.supplier ? d.state_names.supplier + ', ' : ''}code {us.state}</div>}</div></div>
      <div className="inv-t">{logo && T.logo_pos === 'right' && <img className="inv-logo" src={logo} alt="" />}{label && <div className="inv-copy">{label}</div>}<b className="inv-title">{K.title}</b>
        <div>No. <b className="code">{d.number}</b></div><div>Date {ddmmyyyy(d.date)}</div>{d.ref_no && d.ref_no !== '-' && <div>{K.ref} {d.ref_no}</div>}{d.due_date && K.due && <div>{K.due} {ddmmyyyy(d.due_date)}</div>}</div></div>
    <div className="inv-p"><div><span>{BOX[d.kind] || 'To'}</span><b>{party.trade || party.name || d.party}</b>{pAddr.map((x, i) => <div key={i}>{x}</div>)}{party.gstin ? <div>GSTIN {party.gstin}</div> : <div>Unregistered</div>}
      {party.state && <div>State {d.state_names?.party ? d.state_names.party + ', ' : ''}code {party.state}</div>}</div>
      {doc.ship_to && K.side === 'sales' && <ShipToBlock s={doc.ship_to} />}
      <div>{PURPOSE[d.kind] && <><span>Purpose</span><b>{PURPOSE[d.kind]}</b></>}{(d.kind === 'rejection_in' || d.kind === 'rejection_out') && d.narration && <div>Reason: {d.narration}</div>}
        {doc.pos && K.side === 'sales' && <div>Place of supply {doc.pos}{d.pos_name ? ' ' + d.pos_name : ''}</div>}
        {d.kind === 'purchase_order' && (doc.deliver_to ? <><span>Deliver to</span><b>{us.trade || us.name}, {doc.deliver_to.name}</b>{[doc.deliver_to.line1, doc.deliver_to.line2, [doc.deliver_to.city, doc.deliver_to.pin].filter(Boolean).join(' - ')].filter(Boolean).map((x: string, i: number) => <div key={i}>{x}</div>)}
          {doc.deliver_to.gstin && <div>GSTIN {doc.deliver_to.gstin}</div>}{doc.deliver_to.state && <div>State {doc.deliver_to.state_name ? doc.deliver_to.state_name + ', ' : ''}code {doc.deliver_to.state}</div>}</>
          : <><span>Deliver to</span><b>{us.trade || us.name}</b>{usAddr.map((x, i) => <div key={i}>{x}</div>)}</>)}
        {d.kind === 'quotation' && d.due_date && <div><b>Valid until {ddmmyyyy(d.due_date)}</b></div>}</div></div>
    <table className="rp inv-l"><thead><tr><th>#</th><th>Item</th><th>HSN/SAC</th><th className="num">Qty</th><th className="num">Rate</th>{disc && <th className="num">Disc %</th>}<th className="num">Taxable</th><th className="num">GST %</th>
      {intra ? <><th className="num">CGST</th><th className="num">SGST</th></> : <th className="num">IGST</th>}<th className="num no-print">Done</th><th className="num no-print">Pending</th></tr></thead>
      <tbody>{d.lines.map((l: any) => <tr key={l.line_no}><td>{l.line_no}</td><td>{l.item}{show.description && l.description && <small>{l.description}</small>}{l.from_number && <small>From {l.from_number}</small>}</td><td className="code">{l.hsn || ''}</td>
        <td className="num">{l.qty} {l.uqc}</td><td className="num">{f2(l.rate)}</td>{disc && <td className="num">{l.discount_pct || ''}</td>}<td className="num">{f2(l.taxable)}</td><td className="num">{l.gst_rate}</td>
        {tax(l).map((x, i) => <td key={i} className="num">{f2(x)}</td>)}<td className="num no-print">{l.done || ''}</td><td className="num no-print">{l.left > 0 ? l.left : ''}</td></tr>)}</tbody>
      <tfoot><tr className="tot"><td></td><td colSpan={disc ? 5 : 4}>Total</td><td className="num">{f2(t.taxable)}</td><td></td>{intra ? <><td className="num">{f2(t.cgst)}</td><td className="num">{f2(t.sgst)}</td></> : <td className="num">{f2(t.igst)}</td>}<td className="no-print" colSpan={2}></td></tr></tfoot></table>
    <div className="inv-f"><div>{show.words && doc.words && <p><b>Amount in words:</b> {doc.words}</p>}
      {d.kind === 'quotation' && show.bank && d.bank && <p><b>Bank:</b> {d.bank.name} · A/c {d.bank.acno}{d.bank.ifsc ? ' · IFSC ' + d.bank.ifsc : ''}</p>}
      {terms ? <p className="inv-terms"><b>Terms:</b> {terms}</p> : d.kind === 'quotation' ? <p className="note">Prices are subject to the terms agreed at the time of order.</p> : null}
      {d.kind === 'purchase_order' && <p className="note">Please quote this order number on your invoice and delivery challan.</p>}
      {d.cancel_reason && <p><b>Cancelled:</b> {d.cancel_reason}</p>}</div>
      <dl className="kv inv-tot"><dt>Taxable value</dt><dd>{f2(t.taxable)}</dd>{t.cgst ? <><dt>CGST</dt><dd>{f2(t.cgst)}</dd><dt>SGST</dt><dd>{f2(t.sgst)}</dd></> : null}{t.igst ? <><dt>IGST</dt><dd>{f2(t.igst)}</dd></> : null}
        {t.cess ? <><dt>Cess</dt><dd>{f2(t.cess)}</dd></> : null}{t.round ? <><dt>Round off</dt><dd>{f2(t.round)}</dd></> : null}<dt><b>{d.kind === 'quotation' ? 'Quoted total' : 'Total'} ₹</b></dt><dd><b>{f2(t.total)}</b></dd></dl></div>
    <div className="inv-s"><div>{d.kind === 'delivery_challan' || d.kind === 'rejection_out' ? <>Received the above goods in good condition.<br /><br /><br />Receiver’s signature, name and date</> : ''}</div>
      <div>For {us.trade || us.name}{sign ? <div className="inv-sign"><img src={sign} alt="" /></div> : <><br /><br /><br /></>}{T.signatory && <div><b>{T.signatory}</b>{T.designation ? ', ' + T.designation : ''}</div>}Authorised Signatory</div></div>
    {show.footer && T.footer && <div className="inv-foot">{T.footer}</div>}
  </div>;
}
