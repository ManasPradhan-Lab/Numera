// ASK-08 suggested questions for Ask Numera. The panel shows the set for the screen it was opened on;
// the Ask page (ANA1) shows a few areas. Only questions Numera can answer today: books tools, due list,
// help pages, documents and notes. Never a question that asks it to post or change anything.
import { CODES } from './menu.ts';

export type Area = { name: string; questions: string[] };

export const AREAS: Record<string, Area> = {
  money: { name: 'Money and books', questions: ['What is our profit this year so far?', 'How much cash and bank balance do we have today?', 'Who owes us more than ₹50,000 for over 60 days?', 'Which suppliers do we have to pay this week?', 'How do I reconcile the bank?'] },
  sales: { name: 'Sales', questions: ['Top 10 customers by sales this year', 'Who owes us more than ₹50,000 for over 60 days?', 'Compare this month\'s sales with last month', 'How do I make an e-way bill?', 'How do I cancel an invoice?'] },
  purchase: { name: 'Purchase', questions: ['Which suppliers do we have to pay this week?', 'Why doesn\'t my GSTR-2B match my purchases?', 'How much did we buy from our top supplier this year?', 'How do I record a purchase return?'] },
  gst: { name: 'GST and TDS', questions: ['What GST and TDS returns are due this month?', 'How do I file GSTR-1?', 'Where do I set up e-invoice?', 'Why doesn\'t my GSTR-2B match my purchases?', 'How do I deduct TDS on rent?'] },
  stock: { name: 'Stock', questions: ['Which items are below reorder level?', 'What is the stock value in each godown?', 'Which items have not moved in 90 days?', 'How do I move stock between godowns?'] },
  hr: { name: 'Payroll and HR', questions: ['When is PF and ESI due this month?', 'How do I run payroll for this month?', 'How do I settle full and final for an employee who left?'] },
  docs: { name: 'Your documents', questions: ['When does our godown lease end?', 'What interest rate is in the bank sanction letter?', 'What is our policy on travel claims?'] },
  howto: { name: 'How do I…', questions: ['How do I add a user who can only view reports?', 'Where do I lock the books after audit?', 'How do I bring my data from Tally?', 'How do I set up a recurring invoice?'] },
  hindi: { name: 'Hindi and Hinglish', questions: ['Is mahine ki bikri kitni hui?', 'Kis party ka payment pending hai?', 'GST return kab bharna hai?', 'Godown mein kaunsa maal kam hai?'] },
};

/** Screen groups that need their own set, before the top menu decides. */
const BY_GROUP: Record<string, string> = { 'GST Returns': 'gst', 'GST Documents': 'gst', 'TDS and TCS': 'gst', 'Tax Compliance': 'gst', Banking: 'money', Documents: 'docs' };
const BY_MODULE: Record<string, string> = { Accounting: 'money', Finance: 'money', Reports: 'money', Sales: 'sales', Purchase: 'purchase', Vendors: 'purchase', Inventory: 'stock', Production: 'stock', HRMS: 'hr', Compliance: 'gst', Settings: 'howto' };

/** The area for a screen code: its group first (GST inside Accounting), then its top menu. Sales documents keep the Sales set. */
export function areaFor(code?: string): string | null {
  const it = code ? CODES[code] : undefined;
  if (!it) return null;
  if (it.group && BY_GROUP[it.group] && !(it.group === 'Documents' && it.module !== 'Finance')) return BY_GROUP[it.group];
  return BY_MODULE[it.module] ?? null;
}

/** Up to `n` questions for the panel: the screen's area first, then one each from everyday areas, no repeats. */
export function suggestFor(code?: string, n = 5): { area: string | null; title: string; questions: string[] } {
  const key = areaFor(code);
  const own = key ? AREAS[key].questions.slice(0, 3) : [];
  const rest = ['What GST and TDS returns are due this month?', 'Is mahine ki bikri kitni hui?', 'When does our godown lease end?', 'Who owes us more than ₹50,000 for over 60 days?', 'How do I file GSTR-1?'];
  const out = [...own];
  for (const q of rest) { if (out.length >= n) break; if (!out.includes(q)) out.push(q); }
  return { area: key, title: key ? `Ask about ${AREAS[key].name}` : 'Try asking', questions: out };
}

/** The Ask page's starting chips: three areas, three questions each. */
export const PAGE_AREAS: Area[] = [
  { name: 'Money and books', questions: AREAS.money.questions.slice(0, 3) },
  { name: 'GST and due dates', questions: AREAS.gst.questions.slice(0, 3) },
  { name: 'Documents and how-to', questions: [AREAS.docs.questions[0], AREAS.howto.questions[2], AREAS.hindi.questions[0]] },
];
