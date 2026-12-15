// SAL-11 / PRN-01: the print template a document prints with, and where its logo and signature pictures are.
import { DEFAULT_LAYOUT, type Layout } from '../../../shared/printlayout';

export type PrintTpl = { id: string | null; layout: Layout; has_logo?: boolean; has_signature?: boolean; v?: number };
export const STD: PrintTpl = { id: null, layout: DEFAULT_LAYOUT };
export const imgUrl = (t: PrintTpl, which: 'logo' | 'signature') => t.id && (which === 'logo' ? t.has_logo : t.has_signature) ? `/api/print-templates/${t.id}/${which}${t.v ? '?v=' + t.v : ''}` : '';
