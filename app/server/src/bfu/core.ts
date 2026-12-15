// Bank feed rules with no database: reading statements (CSV / Excel text of Indian banks, MT940, CAMT.053, Account
// Aggregator FI data), reading a narration (mode, UTR, UPI ID, name), the running-balance check, bank rules, fitting a
// UPI credit to open invoices and checking a gateway settlement adds up.
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export type Row = { date: string; description: string; ref: string | null; withdrawal: number; deposit: number; balance: number | null; txn_id?: string | null; mode?: string | null };
export type Parsed = { format: string; source: 'csv' | 'mt940' | 'camt' | 'aa'; rows: Row[]; skipped: number; opening: number | null; closing: number | null; account?: string | null };

// ---------- dates and amounts ----------
const MON: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12 };
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => { if (y < 100) y += 2000; const s = `${y}-${pad(m)}-${pad(d)}`; return isDate(s) && new Date(s + 'T00:00:00Z').getUTCDate() === d ? s : null; };
/** Indian bank dates: 05/04/2026, 05-04-26, 05.04.2026, 05-Apr-2026, 05 Apr 26, 2026-04-05, 05/04/2026 10:12:00. Day first. */
export function toDate(v: unknown): string | null {
  const s = String(v ?? '').trim().toUpperCase(); if (!s) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s); if (m) return ymd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2,4})\b/.exec(s); if (m) return ymd(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[/.\- ]?([A-Z]{3,4})[/.\-, ]*(\d{2,4})\b/.exec(s); if (m && MON[m[2]]) return ymd(+m[3], MON[m[2]], +m[1]);
  return null;
}
/** "1,23,456.50", "1,234.00 Cr", "(500.00)", "-", "" -> number (0 for blank); sign from a Dr / Cr suffix if any. */
export function toAmount(v: unknown): { n: number; side: 'dr' | 'cr' | null } {
  let s = String(v ?? '').trim().toUpperCase(); let side: 'dr' | 'cr' | null = null;
  if (/\bCR\.?$/.test(s)) { side = 'cr'; s = s.replace(/\bCR\.?$/, ''); } else if (/\bDR\.?$/.test(s)) { side = 'dr'; s = s.replace(/\bDR\.?$/, ''); }
  let neg = false; if (/^\(.*\)$/.test(s.trim())) { neg = true; s = s.trim().slice(1, -1); }
  s = s.replace(/[₹,\s]|INR|RS\.?/g, ''); if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  if (!s || s === '-' || s === '.') return { n: 0, side };
  const n = Number(s); if (!Number.isFinite(n)) return { n: NaN, side };
  return { n: r2(neg ? -n : n), side };
}

// ---------- delimited text ----------
/** Split CSV / TSV / semicolon / pipe text (quotes allowed) into rows of cells. */
export function cells(text: string): string[][] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).slice(0, 60).filter(l => l.trim());
  const delims = ['\t', ',', ';', '|']; let delim = ',', best = -1;
  for (const d of delims) { const n = lines.reduce((s, l) => s + l.split(d).length - 1, 0); if (n > best) { best = n; delim = d; } }
  const out: string[][] = []; let row: string[] = [], cur = '', q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"' && cur.trim() === '') { q = true; cur = ''; continue; }
    if (ch === delim) { row.push(cur.trim()); cur = ''; continue; }
    if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur.trim()); if (row.some(c => c)) out.push(row); row = []; cur = ''; continue; }
    cur += ch;
  }
  row.push(cur.trim()); if (row.some(c => c)) out.push(row);
  return out;
}

// ---------- Indian bank statement formats ----------
// Each bank's download names its columns its own way. A format lists the names for each column and words in the first
// lines that say which bank it is; the header row is the first row where a date column and an amount column are found.
type Fmt = { code: string; name: string; words: RegExp };
export const BANKS: Fmt[] = [
  { code: 'SBI', name: 'State Bank of India', words: /STATE BANK OF INDIA|\bSBIN0/ },
  { code: 'HDFC', name: 'HDFC Bank', words: /HDFC BANK|\bHDFC0/ },
  { code: 'ICICI', name: 'ICICI Bank', words: /ICICI BANK|\bICIC0/ },
  { code: 'AXIS', name: 'Axis Bank', words: /AXIS BANK|\bUTIB0/ },
  { code: 'KOTAK', name: 'Kotak Mahindra Bank', words: /KOTAK|\bKKBK0/ },
  { code: 'YES', name: 'Yes Bank', words: /YES BANK|\bYESB0/ },
  { code: 'IDFC', name: 'IDFC First Bank', words: /IDFC FIRST|\bIDFB0/ },
  { code: 'INDUSIND', name: 'IndusInd Bank', words: /INDUSIND|\bINDB0/ },
  { code: 'BOB', name: 'Bank of Baroda', words: /BANK OF BARODA|\bBARB0/ },
  { code: 'PNB', name: 'Punjab National Bank', words: /PUNJAB NATIONAL|\bPUNB0/ },
  { code: 'CANARA', name: 'Canara Bank', words: /CANARA BANK|\bCNRB0/ },
  { code: 'UNION', name: 'Union Bank of India', words: /UNION BANK OF INDIA|\bUBIN0/ },
  { code: 'BOI', name: 'Bank of India', words: /\bBANK OF INDIA\b|\bBKID0/ },
  { code: 'INDIAN', name: 'Indian Bank', words: /\bINDIAN BANK\b|\bIDIB0/ },
  { code: 'IOB', name: 'Indian Overseas Bank', words: /INDIAN OVERSEAS|\bIOBA0/ },
  { code: 'CBI', name: 'Central Bank of India', words: /CENTRAL BANK OF INDIA|\bCBIN0/ },
  { code: 'FEDERAL', name: 'Federal Bank', words: /FEDERAL BANK|\bFDRL0/ },
  { code: 'RBL', name: 'RBL Bank', words: /RBL BANK|\bRATN0/ },
  { code: 'AU', name: 'AU Small Finance Bank', words: /AU SMALL FINANCE|\bAUBL0/ },
  { code: 'SCB', name: 'Standard Chartered', words: /STANDARD CHARTERED|\bSCBL0/ },
  { code: 'HSBC', name: 'HSBC', words: /\bHSBC\b|\bHSBC0/ },
  { code: 'DBS', name: 'DBS Bank India', words: /\bDBS\b|\bDBSS0/ },
  { code: 'IDBI', name: 'IDBI Bank', words: /IDBI BANK|\bIBKL0/ },
  { code: 'COOP', name: 'Co-operative bank', words: /CO-?OPERATIVE BANK|SAHAKARI|URBAN BANK/ },
];
const COL: Record<'date' | 'desc' | 'ref' | 'wd' | 'dep' | 'amt' | 'drcr' | 'bal' | 'vdate', RegExp> = {
  date: /^(TXN|TRAN|TRANSACTION|POST(ING)?|BOOK(ING)?)?\s*\.?\s*DATE$|^DATE$|^TRANSACTION DATE|^TXN DATE|^TRAN DATE|^POSTED DATE/,
  vdate: /VALUE\s*(DT|DATE)/,
  desc: /NARRATION|DESCRIPTION|PARTICULARS|REMARKS|DETAILS|TRANSACTION REMARKS/,
  ref: /CHQ|CHEQUE|REF(ERENCE)?\s*(NO|NUMBER)?|UTR|INSTRUMENT|TRAN(SACTION)?\s*ID/,
  wd: /WITHDRAWAL|DEBIT|^DR\b|DR\.? ?AMOUNT|AMOUNT\s*\(?DR|PAID OUT|WITHDRAWL/,
  dep: /DEPOSIT|CREDIT|^CR\b|CR\.? ?AMOUNT|AMOUNT\s*\(?CR|PAID IN/,
  amt: /^(TRANSACTION\s*)?AMOUNT(\s*\(?(INR|RS)\)?)?$|^AMT$/,
  drcr: /^(DR|CR)\s*\/\s*(CR|DR)$|^TYPE$|DEBIT\s*\/\s*CREDIT|^CR\/DR|^DR\/CR|^D\/C$/,
  bal: /BALANCE|BAL\b/,
};
function headerMap(row: string[]): Record<string, number> | null {
  const m: Record<string, number> = {}; const H = row.map(c => c.toUpperCase().replace(/\s+/g, ' ').replace(/[()]/g, ' ').trim());
  const take = (k: keyof typeof COL, skip: (h: string) => boolean = () => false) => { const i = H.findIndex((h, j) => !Object.values(m).includes(j) && COL[k].test(h) && !skip(h)); if (i >= 0) m[k] = i; };
  take('vdate'); take('date', h => /VALUE/.test(h)); take('bal'); take('drcr');
  take('wd', h => /BAL/.test(h) || /\//.test(h)); take('dep', h => /BAL/.test(h) || /\//.test(h)); take('amt'); take('desc'); take('ref', h => /DATE/.test(h));
  if (m.date == null && m.vdate != null) { m.date = m.vdate; }
  return m.date != null && ((m.wd != null && m.dep != null) || m.amt != null) ? m : null;
}
/** The bank whose name (or IFSC prefix) comes first in the file: narrations name other banks' IFSCs too. */
export function bankOf(text: string): Fmt | null {
  const head = text.slice(0, 4000).toUpperCase(); let best: Fmt | null = null, at = Infinity;
  for (const b of BANKS) { const m = b.words.exec(head); if (m && m.index < at) { at = m.index; best = b; } }
  return best;
}

/** Read a statement exported as CSV or copied from Excel (any of the banks above, or any file with the usual columns). */
export function parseDelimited(text: string): Parsed {
  const all = cells(text); const bank = bankOf(text);
  let at = -1, map: Record<string, number> | null = null;
  for (let i = 0; i < Math.min(all.length, 40); i++) { const h = headerMap(all[i]); if (h) { at = i; map = h; break; } }
  if (!map) throw new Error('No column of dates and amounts found. The file needs a header row with Date, Narration / Description, Withdrawal / Debit, Deposit / Credit and Balance');
  const rows: Row[] = []; let skipped = 0;
  for (const r of all.slice(at + 1)) {
    const date = toDate(r[map.date]); if (!date) { skipped++; continue; }
    let w = 0, d = 0;
    if (map.wd != null && map.dep != null) { const a = toAmount(r[map.wd]), b = toAmount(r[map.dep]); if (Number.isNaN(a.n) || Number.isNaN(b.n)) { skipped++; continue; } w = Math.abs(a.n); d = Math.abs(b.n); }
    else { const a = toAmount(r[map.amt!]); if (Number.isNaN(a.n) || !a.n) { skipped++; continue; }
      const t = map.drcr != null ? String(r[map.drcr] || '').toUpperCase() : ''; const dr = /^D|DR|DEBIT|W/.test(t) || a.side === 'dr' || (!t && a.side == null && a.n < 0);
      if (dr) w = Math.abs(a.n); else d = Math.abs(a.n); }
    if ((w > 0) === (d > 0)) { skipped++; continue; }
    const bal = map.bal != null ? toAmount(r[map.bal]) : null;
    const balance = bal && !Number.isNaN(bal.n) && String(r[map.bal!] ?? '').trim() !== '' ? (bal.side === 'dr' ? -Math.abs(bal.n) : bal.n) : null;
    const description = String(r[map.desc ?? -1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    const ref = String(r[map.ref ?? -1] ?? '').trim().replace(/^0+$/, '').slice(0, 60) || null;
    rows.push({ date, description, ref, withdrawal: r2(w), deposit: r2(d), balance });
  }
  if (!rows.length) throw new Error('The header was found but no line had a date and an amount');
  // Some banks list the newest line first: keep the order the money moved
  if (rows.length > 1 && rows[0].date > rows[rows.length - 1].date) rows.reverse();
  const first = rows[0], last = rows[rows.length - 1];
  return { format: bank?.code ?? 'GENERIC', source: 'csv', rows, skipped, opening: first.balance != null ? r2(first.balance - first.deposit + first.withdrawal) : null, closing: last.balance };
}

/** SWIFT MT940 (corporate banking downloads of HDFC, ICICI, Axis, Kotak, SBI CMP, foreign banks). */
export function parseMT940(text: string): Parsed {
  const t = text.replace(/\r/g, ''); if (!/:20:|:61:/.test(t)) throw new Error('Not an MT940 file');
  const amt = (s: string) => Number(s.replace(',', '.'));
  const bal = (tag: string) => { const m = new RegExp(':' + tag + ':([CD])(\\d{6})([A-Z]{3})([\\d,]+)').exec(t); return m ? r2((m[1] === 'D' ? -1 : 1) * amt(m[4])) : null; };
  const acct = /:25:([^\n]+)/.exec(t)?.[1]?.trim() ?? null;
  const rows: Row[] = []; let skipped = 0;
  const parts = t.split(/\n(?=:61:)/).slice(1);
  for (const p of parts) {
    const m = /^:61:(\d{2})(\d{2})(\d{2})(\d{4})?(R?[CD])([A-Z])?([\d,]+)([A-Z]\w{3})?([^\n/]*)(?:\/\/([^\n]*))?/.exec(p);
    if (!m) { skipped++; continue; }
    const date = ymd(2000 + +m[1], +m[2], +m[3]); const a = r2(amt(m[7])); if (!date || !(a > 0)) { skipped++; continue; }
    const credit = m[5] === 'C' || m[5] === 'RD';
    const n86 = /:86:([\s\S]*?)(?=\n:[0-9]{2}[A-Z]?:|$)/.exec(p)?.[1]?.replace(/\n/g, ' ').replace(/\?\d{2}/g, ' ').replace(/\s+/g, ' ').trim() ?? '';
    const ref = (m[9] || '').trim(); const bankRef = (m[10] || '').trim();
    rows.push({ date, description: (n86 || ref).slice(0, 300), ref: (ref && ref !== 'NONREF' ? ref : bankRef || null)?.slice(0, 60) ?? null, withdrawal: credit ? 0 : a, deposit: credit ? a : 0, balance: null, txn_id: bankRef || null });
  }
  if (!rows.length) throw new Error('No :61: transaction lines in the MT940 file');
  const opening = bal('60F') ?? bal('60M'), closing = bal('62F') ?? bal('62M');
  if (opening != null) { let b = opening; for (const r of rows) { b = r2(b + r.deposit - r.withdrawal); r.balance = b; } }
  return { format: 'MT940', source: 'mt940', rows, skipped, opening, closing, account: acct };
}

/** ISO 20022 CAMT.053 bank-to-customer statement (XML). */
export function parseCamt053(xml: string): Parsed {
  if (!/<(\w+:)?BkToCstmrStmt/.test(xml)) throw new Error('Not a CAMT.053 statement');
  const x = xml.replace(/<(\/?)\w+:/g, '<$1');   // drop namespace prefixes
  const tag = (s: string, n: string) => new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`).exec(s)?.[1]?.trim() ?? '';
  const balOf = (code: string) => { for (const b of x.match(/<Bal>[\s\S]*?<\/Bal>/g) ?? []) if (tag(b, 'Cd') === code) { const a = Number(tag(b, 'Amt')); return r2(tag(b, 'CdtDbtInd') === 'DBIT' ? -a : a); } return null; };
  const rows: Row[] = []; let skipped = 0;
  for (const e of x.match(/<Ntry>[\s\S]*?<\/Ntry>/g) ?? []) {
    const a = r2(Number(tag(e, 'Amt'))); const date = toDate(tag(tag(e, 'BookgDt'), 'Dt') || tag(tag(e, 'BookgDt'), 'DtTm') || tag(tag(e, 'ValDt'), 'Dt'));
    if (!date || !(a > 0)) { skipped++; continue; }
    const credit = tag(e, 'CdtDbtInd') === 'CRDT';
    const desc = [tag(e, 'Ustrd'), tag(e, 'AddtlNtryInf'), tag(tag(e, 'RltdPties'), 'Nm')].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 300);
    const ref = tag(e, 'EndToEndId') && tag(e, 'EndToEndId') !== 'NOTPROVIDED' ? tag(e, 'EndToEndId') : tag(e, 'AcctSvcrRef');
    rows.push({ date, description: desc, ref: ref.slice(0, 60) || null, withdrawal: credit ? 0 : a, deposit: credit ? a : 0, balance: null, txn_id: tag(e, 'AcctSvcrRef') || tag(e, 'NtryRef') || null });
  }
  if (!rows.length) throw new Error('No entries (Ntry) in the CAMT.053 statement');
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const opening = balOf('OPBD') ?? balOf('PRCD'), closing = balOf('CLBD');
  if (opening != null) { let b = opening; for (const r of rows) { b = r2(b + r.deposit - r.withdrawal); r.balance = b; } }
  return { format: 'CAMT.053', source: 'camt', rows, skipped, opening, closing, account: tag(tag(x, 'Acct'), 'Id').replace(/<[^>]+>/g, '').trim() || null };
}

/** Account Aggregator FI data for a deposit account (ReBIT FI schema, decrypted JSON as the FIU gets it):
 *  { account | Account: { maskedAccNumber, Summary: { currentBalance }, Transactions: { Transaction: [ { txnId, type: CREDIT|DEBIT,
 *  mode, amount, currentBalance, transactionTimestamp, valueDate, narration, reference } ] } } }. An array of FI blocks also works. */
export function parseAA(data: any): Parsed {
  const accts: any[] = [];
  const walk = (o: any, depth = 0) => { if (!o || typeof o !== 'object' || depth > 8) return; if (Array.isArray(o)) { o.forEach(v => walk(v, depth + 1)); return; }
    const a = o.account ?? o.Account; if (a && (a.Transactions || a.transactions)) { accts.push(a); return; } if (o.Transactions || o.transactions) { accts.push(o); return; }
    for (const v of Object.values(o)) walk(v, depth + 1); };
  walk(data);
  if (!accts.length) throw new Error('No account with transactions in the Account Aggregator data');
  const rows: Row[] = []; let skipped = 0; let account: string | null = null, closing: number | null = null;
  for (const a of accts) {
    account = account ?? a.maskedAccNumber ?? a.linkedAccRef ?? null;
    const sum = a.Summary ?? a.summary; if (sum?.currentBalance != null && closing == null) closing = r2(Number(sum.currentBalance));
    const T = a.Transactions ?? a.transactions; const list = T.Transaction ?? T.transaction ?? T;
    for (const t of Array.isArray(list) ? list : [list]) {
      const amt = r2(Number(t.amount)); const date = toDate(t.valueDate || String(t.transactionTimestamp || '').slice(0, 10));
      const type = String(t.type || '').toUpperCase();
      if (!date || !(amt > 0) || !['CREDIT', 'DEBIT'].includes(type)) { skipped++; continue; }
      rows.push({ date, description: String(t.narration ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), ref: String(t.reference ?? '').trim().slice(0, 60) || null,
        withdrawal: type === 'DEBIT' ? amt : 0, deposit: type === 'CREDIT' ? amt : 0, balance: t.currentBalance != null && t.currentBalance !== '' ? r2(Number(t.currentBalance)) : null,
        txn_id: t.txnId ? String(t.txnId).slice(0, 80) : null, mode: t.mode ? String(t.mode).toUpperCase() : null });
    }
  }
  if (!rows.length) throw new Error('The Account Aggregator data has no transactions');
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const f = rows[0];
  return { format: 'AA', source: 'aa', rows, skipped, opening: f.balance != null ? r2(f.balance - f.deposit + f.withdrawal) : null, closing: closing ?? rows[rows.length - 1].balance, account };
}

/** Any statement: XML (CAMT.053), MT940, JSON (Account Aggregator) or delimited text. */
export function parseAny(text: string): Parsed {
  const t = text.trim();
  if (t.startsWith('<')) return parseCamt053(t);
  if (t.startsWith('{') || t.startsWith('[')) { let j: any; try { j = JSON.parse(t); } catch { throw new Error('The JSON could not be read'); } return parseAA(j); }
  if (/^:20:|\n:20:|\n:61:/.test(t) || /^\{1:/.test(t)) return parseMT940(t);
  return parseDelimited(t);
}

// ---------- narrations ----------
export type Read = { mode: string; utr: string | null; vpa: string | null; name: string | null };
const VPA_RE = /\b([a-z0-9][a-z0-9._]{1,255}@[a-z][a-z0-9]{1,63})\b/i;   // no '-' here: narrations use it as a separator
/** What a narration says: payment mode, UTR / RRN, UPI ID and the other party's name, from the usual Indian bank patterns
 *  (UPI/123456789012/NAME/vpa@bank/note, UPI-NAME-vpa@okaxis-HDFC0001234-123456789012-note, NEFT-HDFCN5202..-NAME,
 *  IMPS/P2A/123456789012/NAME, RTGS/UTIBR52026.../NAME, ACH D- TP ACH ..., charges, interest, cash, cheques). */
export function readNarration(desc: string, hint?: string | null, ref?: string | null): Read {
  const r = readText(desc, hint); const f = String(ref || '').trim().toUpperCase().replace(/^0+(?=\d{12}$)/, '');
  if (!r.utr && (/^[A-Z]{4}[RHN0-9][A-Z0-9]{10,17}$/.test(f) && /\d{6}/.test(f) || /^\d{12}$/.test(f))) r.utr = f;
  return r;
}
function readText(desc: string, hint?: string | null): Read {
  const s = String(desc || '').replace(/\s+/g, ' ').trim(); const U = s.toUpperCase();
  const vpa = VPA_RE.exec(s)?.[1]?.toLowerCase() ?? null;
  let mode = hint && /^(UPI|IMPS|NEFT|RTGS|ATM|CASH|CHEQUE|CARD|ACH|NACH|OTHERS|FT|INT)$/.test(hint) ? hint : '';
  if (!mode) mode = /\bUPI\b|^UPI[-/]/.test(U) || vpa ? 'UPI' : /\bIMPS\b|MMT\/IMPS/.test(U) ? 'IMPS' : /\bRTGS\b/.test(U) ? 'RTGS' : /\bNEFT\b/.test(U) ? 'NEFT'
    : /\b(NACH|ACH|ECS)\b/.test(U) ? 'ACH' : /\b(ATM|CASH WDL|NWD|CDM|CASH DEP|BY CASH)\b/.test(U) ? 'CASH' : /\b(CHQ|CHEQUE|CLG|CLEARING|MICR)\b/.test(U) ? 'CHEQUE'
    : /\b(POS|DEBIT CARD|ECOM)\b/.test(U) ? 'CARD' : /\b(INT\.? ?PD|INTEREST|INT CR|CREDIT INTEREST)\b/.test(U) ? 'INTEREST' : /\b(CHRG|CHARGES|CHGS|GST ON|SMS|AMC|COMMISSION)\b/.test(U) ? 'CHARGES' : 'OTHER';
  if (mode === 'INT') mode = 'INTEREST';
  // UTR / RRN: UPI and IMPS carry a 12-digit RRN; NEFT / RTGS a 16-22 character UTR like HDFCN52026010512345 / UTIBR52026...
  let utr = /\b([A-Z]{4}[RHN0-9][A-Z0-9]{10,17})\b/.exec(U.replace(/[-/]/g, ' '))?.[1] ?? null;
  if (utr && !/\d{6}/.test(utr)) utr = null;
  if (mode === 'UPI' || mode === 'IMPS' || !utr) { const r = /(?:^|[^0-9])(\d{12})(?:[^0-9]|$)/.exec(s)?.[1]; if (r) utr = r; }
  // Name: the part after the mode and the number in slash or dash separated narrations
  let name: string | null = null;
  const parts = s.split(/[/-]/).map(p => p.trim()).filter(Boolean);
  if (parts.length >= 3 && /^(UPI|IMPS|NEFT|RTGS|MMT)$/i.test(parts[0])) {
    const cand = parts.slice(1).filter(p => !/^\d+$/.test(p) && !VPA_RE.test(p) && !/^(P2A|P2M|P2P|CR|DR|IN|OUT|INB|MOB|IMPS)$/i.test(p) && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p) && !/^[A-Z]{4}[RHN0-9][A-Z0-9]{10,17}$/i.test(p) && /[A-Za-z]{2}/.test(p));
    if (cand.length) name = cand[0].replace(/\s+/g, ' ').slice(0, 80);
  }
  return { mode, utr, vpa, name };
}

// ---------- running balance ----------
/** Lines carry a balance: each must be the previous balance plus deposit less withdrawal. A break means lines are
 *  missing between the two (or the file is cut). Lines without balances are not checked. */
export function balanceBreaks(rows: Row[], opening: number | null = null): { ok: boolean | null; breaks: { date: string; expected: number; found: number }[] } {
  let prev = opening; const breaks: { date: string; expected: number; found: number }[] = []; let checked = 0;
  for (const r of rows) {
    if (r.balance == null) { prev = null; continue; }
    if (prev != null) { checked++; const exp = r2(prev + r.deposit - r.withdrawal); if (Math.abs(exp - r.balance) > 0.009) breaks.push({ date: r.date, expected: exp, found: r.balance }); }
    prev = r.balance;
  }
  return { ok: checked ? breaks.length === 0 : null, breaks };
}

// ---------- bank rules ----------
export type Rule = { id: string; name: string; priority: number; bank_ledger_id: string | null; side: 'in' | 'out' | 'any'; op: 'contains' | 'starts' | 'equals' | 'regex' | 'vpa';
  value: string; mode: string | null; amount_min: number | null; amount_max: number | null; target_ledger_id: string; narration: string | null; auto_post: boolean; active: boolean };
export type FedLine = { ledger_id: string; description: string; withdrawal: number; deposit: number; mode?: string | null; vpa?: string | null; utr?: string | null; name?: string | null };
export function ruleProblem(r: Partial<Rule>): string | null {
  if (!String(r.name || '').trim()) return 'Give the rule a name';
  if (!String(r.value || '').trim()) return 'Say what the narration should contain';
  if (r.op === 'regex') { try { new RegExp(String(r.value), 'i'); } catch { return 'The pattern is not a valid regular expression'; } }
  if (r.op === 'vpa' && !VPA_RE.test(String(r.value))) return 'Give a UPI ID like name@bank';
  if (r.amount_min != null && r.amount_max != null && r.amount_max < r.amount_min) return 'Amount up to is below amount from';
  return null;
}
export function ruleFits(r: Rule, l: FedLine): boolean {
  if (!r.active) return false;
  if (r.bank_ledger_id && r.bank_ledger_id !== l.ledger_id) return false;
  const inn = l.deposit > 0, amt = inn ? l.deposit : l.withdrawal;
  if (r.side === 'in' && !inn) return false; if (r.side === 'out' && inn) return false;
  if (r.mode && (l.mode || '').toUpperCase() !== r.mode.toUpperCase()) return false;
  if (r.amount_min != null && amt < r.amount_min) return false; if (r.amount_max != null && amt > r.amount_max) return false;
  const norm = (x: string) => x.toUpperCase().replace(/[^A-Z0-9@.]+/g, ' ').trim();   // punctuation and spacing do not matter
  const d = norm(l.description), v = norm(r.value);
  switch (r.op) {
    case 'contains': return d.includes(v);
    case 'starts': return d.startsWith(v);
    case 'equals': return d.trim() === v;
    case 'regex': try { return new RegExp(r.value, 'i').test(l.description); } catch { return false; }
    case 'vpa': return (l.vpa || '').toLowerCase() === r.value.toLowerCase().trim();
  }
  return false;
}
/** The first rule that fits, lowest priority number first. */
export const firstRule = (rules: Rule[], l: FedLine) => [...rules].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name)).find(r => ruleFits(r, l)) ?? null;
export const fillNarration = (tpl: string | null, l: FedLine) => (tpl || '{desc}').replace(/\{(name|vpa|utr|mode|desc)\}/g, (_, k) => String(({ name: l.name, vpa: l.vpa, utr: l.utr, mode: l.mode, desc: l.description } as any)[k] ?? '')).replace(/\s+/g, ' ').trim().slice(0, 200);

// ---------- UPI credit to an open invoice ----------
export type OpenBill = { ledger_id: string; party: string; bill: string; pending: number; date: string };
export type Fit = { ledger_id: string; party: string; bill: string | null; score: number; why: string };
const words = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').split(' ').filter(w => w.length > 2 && !/^(UPI|IMPS|NEFT|PVT|LTD|THE|AND|M\/S|MS|LLP)$/.test(w));
/** Best open invoice for a UPI / IMPS credit. Known UPI ID of a party > invoice number in the note > same amount and the payer's
 *  name. A fit is "sure" only when one candidate stands out; two equally good ones are left for a person. */
export function fitCredit(amount: number, desc: string, vpaParty: string | null, bills: OpenBill[]): { fits: Fit[]; sure: Fit | null } {
  const D = desc.toUpperCase().replace(/[^A-Z0-9]+/g, ''); const W = new Set(words(desc));
  const fits: Fit[] = [];
  for (const b of bills) {
    let score = 0; const why: string[] = [];
    const billKey = b.bill.toUpperCase().replace(/[^A-Z0-9]+/g, '');
    if (billKey.length >= 3 && D.includes(billKey)) { score += 60; why.push('invoice number in the note'); }
    if (vpaParty === b.ledger_id && Math.abs(b.pending - amount) < 0.005) { score += 40; why.push('UPI ID known for this party'); }
    if (Math.abs(b.pending - amount) < 0.005) { score += 30; why.push('same amount as pending'); }
    const pw = words(b.party); const hit = pw.filter(w => W.has(w)).length; if (pw.length && hit) { score += Math.round(20 * hit / pw.length); why.push('payer name'); }
    if (score >= 30) fits.push({ ledger_id: b.ledger_id, party: b.party, bill: b.bill, score, why: why.join(', ') });
  }
  // A known payer with no invoice of this amount: on account (the receipt can be set against bills later)
  if (vpaParty && !fits.some(f => f.ledger_id === vpaParty && f.score >= 70)) { const b = bills.find(x => x.ledger_id === vpaParty); fits.push({ ledger_id: vpaParty, party: b?.party ?? '', bill: null, score: 75, why: 'UPI ID known for this party (on account)' }); }
  fits.sort((a, b) => b.score - a.score);
  const top = fits[0]; const sure = top && top.score >= 70 && !(fits[1] && fits[1].score >= top.score - 10) && (top.bill == null || Math.abs((bills.find(b => b.bill === top.bill && b.ledger_id === top.ledger_id)?.pending ?? -1) - amount) < 0.005 || top.score >= 100) ? top : null;
  return { fits: fits.slice(0, 5), sure };
}

// ---------- gateway settlements ----------
export type SLine = { payment_id: string; kind: 'payment' | 'refund' | 'adjustment'; method: string | null; paid_on: string | null; customer: string | null; invoice_ref: string | null; gross: number; fee: number; tax: number; net: number };
/** Read a settlement report (Razorpay, PhonePe, Paytm, Cashfree, PayU ... as CSV): one row per payment or refund. */
export function parseSettlement(text: string): { lines: SLine[]; settlement_id: string | null; utr: string | null; settled_on: string | null } {
  const all = cells(text); if (all.length < 2) throw new Error('The settlement file has no rows');
  const H = all[0].map(h => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  const col = (...names: RegExp[]) => { for (const n of names) { const i = H.findIndex(h => n.test(h)); if (i >= 0) return i; } return -1; };
  const c = { id: col(/^(payment|transaction|txn|order)_?id$/, /^entity_id$/, /merchant_?(order|txn)_?id/, /^id$/), type: col(/^(type|entity|transaction_type|txn_type)$/), method: col(/method|mode|payment_instrument/),
    on: col(/^(captured|payment|transaction|txn|created)_?(at|date|on)$/, /^date$/), cust: col(/customer|email|contact|payer/), inv: col(/invoice|notes|description|receipt/),
    gross: col(/^(amount|gross|gross_amount|txn_amount|transaction_amount|order_amount|credit)$/), fee: col(/^(fee|fees|mdr|commission|pg_charges|charges)$/), tax: col(/^(tax|gst|service_tax|gst_on_fee|igst)$/),
    net: col(/^(net|net_amount|settlement_amount|settled_amount|payout_amount)$/), sid: col(/^settlement_?id$/, /payout_id/), utr: col(/^(settlement_)?utr$/, /bank_reference/), son: col(/^settled_?(at|on|date)$/, /settlement_date/) };
  if (c.id < 0 || c.gross < 0) throw new Error('The settlement file needs a payment id column and an amount column');
  const lines: SLine[] = []; let sid: string | null = null, utr: string | null = null, son: string | null = null;
  for (const r of all.slice(1)) {
    const id = String(r[c.id] || '').trim(); if (!id) continue;
    const g = Math.abs(toAmount(r[c.gross]).n); if (!Number.isFinite(g)) throw new Error(`Amount not understood for ${id}`);
    const fee = c.fee >= 0 ? Math.abs(toAmount(r[c.fee]).n) || 0 : 0, tax = c.tax >= 0 ? Math.abs(toAmount(r[c.tax]).n) || 0 : 0;
    const t = c.type >= 0 ? String(r[c.type] || '').toLowerCase() : ''; const kind = /refund|reversal|chargeback/.test(t) ? 'refund' : /adjust/.test(t) ? 'adjustment' : 'payment';
    const net = c.net >= 0 && String(r[c.net] ?? '').trim() !== '' ? Math.abs(toAmount(r[c.net]).n) : r2(g - fee - tax);
    lines.push({ payment_id: id.slice(0, 80), kind, method: c.method >= 0 ? String(r[c.method] || '').toLowerCase().slice(0, 30) || null : null, paid_on: c.on >= 0 ? toDate(r[c.on]) : null,
      customer: c.cust >= 0 ? String(r[c.cust] || '').slice(0, 120) || null : null, invoice_ref: c.inv >= 0 ? String(r[c.inv] || '').slice(0, 120) || null : null, gross: r2(g), fee: r2(fee), tax: r2(tax), net: r2(net) });
    sid = sid ?? (c.sid >= 0 ? String(r[c.sid] || '').trim() || null : null); utr = utr ?? (c.utr >= 0 ? String(r[c.utr] || '').trim() || null : null); son = son ?? (c.son >= 0 ? toDate(r[c.son]) : null);
  }
  if (!lines.length) throw new Error('No payments in the settlement file');
  return { lines, settlement_id: sid, utr, settled_on: son };
}
/** Totals of a settlement. Refunds come off the gross; net paid = gross less refunds less fee less GST on the fee. */
export function settlementTotals(lines: SLine[]) {
  const pay = lines.filter(l => l.kind !== 'refund'), ref = lines.filter(l => l.kind === 'refund');
  const gross = r2(pay.reduce((s, l) => s + l.gross, 0)), refunds = r2(ref.reduce((s, l) => s + l.gross, 0));
  const fee = r2(lines.reduce((s, l) => s + l.fee, 0)), tax = r2(lines.reduce((s, l) => s + l.tax, 0));
  return { gross, refunds, fee, tax, net: r2(gross - refunds - fee - tax), mdr_pct: gross ? r2((fee / gross) * 100) : 0 };
}
