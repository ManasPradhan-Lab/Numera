// SAL-11 Invoice print template: the layout choices, shared by the API (checks, PDF) and the screens (print, designer).
// Colours are named presets: the screens draw them from theme.css tokens (--pt-<name>), the PDF from PDF_RGB below,
// which must match those tokens.
export const ACCENTS = ['ink', 'blue', 'green', 'maroon', 'teal', 'grey'] as const;
export const PDF_RGB: Record<Accent, [number, number, number]> = {
  ink: [0.043, 0.071, 0.125], blue: [0.122, 0.388, 0.878], green: [0.082, 0.502, 0.239],
  maroon: [0.502, 0.106, 0.141], teal: [0.051, 0.463, 0.431], grey: [0.353, 0.396, 0.471],
};
export const FONTS = ['sans', 'serif'] as const;
export const SIZES = ['small', 'normal', 'large'] as const;
export const PAPERS = ['a4', 'a5', 'letter'] as const;
export const LOGO_POS = ['left', 'right', 'centre'] as const;
export const COPY_MODES = ['one', 'three'] as const;
export type Accent = typeof ACCENTS[number];
/** PRN-01: quotations, orders and challans print in the same template; each can carry its own standard terms. */
export const DOC_TERMS = { quotation: 'Quotation', sales_order: 'Sales order', delivery_challan: 'Delivery challan', purchase_order: 'Purchase order' } as const;
export type DocTermKey = keyof typeof DOC_TERMS;

/** Parts of the invoice that can be shown or hidden. Rule 46 parts (GSTIN, HSN, tax, signatory) cannot be hidden. */
export const SHOW = {
  logo: 'Logo', contact: 'Our phone and email', tagline: 'Line under our name', disc_col: 'Discount column', description: 'Item description',
  batches: 'Batch numbers', hsn_summary: 'HSN summary table', words: 'Amount in words', bank: 'Bank details', upi: 'UPI QR code',
  terms: 'Terms', custom: 'Custom fields', certified: 'Certified line', signature: 'Signature image', footer: 'Footer line',
} as const;
export type ShowKey = keyof typeof SHOW;

export type Layout = {
  paper: typeof PAPERS[number]; accent: Accent; font: typeof FONTS[number]; size: typeof SIZES[number]; logo_pos: typeof LOGO_POS[number];
  copies: typeof COPY_MODES[number]; tagline: string; footer: string; terms: string; signatory: string; designation: string;
  show: Record<ShowKey, boolean>; doc_terms: Record<DocTermKey, string>;
};

export const DEFAULT_LAYOUT: Layout = {
  paper: 'a4', accent: 'ink', font: 'sans', size: 'normal', logo_pos: 'left', copies: 'one', tagline: '', footer: '', terms: '', signatory: '', designation: '',
  show: { logo: true, contact: true, tagline: true, disc_col: true, description: true, batches: true, hsn_summary: true, words: true, bank: true, upi: true,
    terms: true, custom: true, certified: true, signature: true, footer: true },
  doc_terms: { quotation: '', sales_order: '', delivery_challan: '', purchase_order: '' },
};

const pick = <T extends readonly string[]>(list: T, v: unknown, d: T[number]): T[number] => (list as readonly string[]).includes(v as string) ? v as T[number] : d;
const txt = (v: unknown, max: number) => (v == null ? '' : String(v)).replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, max);

/** Any stored or sent layout made whole and safe: unknown values fall back to the default. */
export function normLayout(x: any): Layout {
  const d = DEFAULT_LAYOUT; x = x && typeof x === 'object' ? x : {};
  const show = {} as Record<ShowKey, boolean>;
  for (const k of Object.keys(SHOW) as ShowKey[]) show[k] = typeof x.show?.[k] === 'boolean' ? x.show[k] : d.show[k];
  const doc_terms = {} as Record<DocTermKey, string>;
  for (const k of Object.keys(DOC_TERMS) as DocTermKey[]) doc_terms[k] = txt(x.doc_terms?.[k], 1000);
  return {
    paper: pick(PAPERS, x.paper, d.paper), accent: pick(ACCENTS, x.accent, d.accent), font: pick(FONTS, x.font, d.font), size: pick(SIZES, x.size, d.size),
    logo_pos: pick(LOGO_POS, x.logo_pos, d.logo_pos), copies: pick(COPY_MODES, x.copies, d.copies),
    tagline: txt(x.tagline, 120), footer: txt(x.footer, 240), terms: txt(x.terms, 1000), signatory: txt(x.signatory, 80), designation: txt(x.designation, 60), show, doc_terms,
  };
}
