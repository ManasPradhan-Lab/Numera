// Keyboard use on every screen, for people who work without the mouse (the Tally habit):
//  - Enter in a form field moves to the next field (Shift+Enter goes back); Enter on the last field presses the card's main button.
//  - Ctrl+Enter or Ctrl+S presses the main (blue) button of the card being worked in.
//  - In lists, Arrow Up/Down move between rows and Enter opens the row.
//  - In grids (table cells with fields or buttons), Arrow Up/Down move to the same column in the row above/below;
//    Arrow Left/Right move between cell buttons.
//  - Alt+Arrow Left/Right switch between the tabs of a screen.
//  - Esc closes an open side form (its Close button).
const FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
const FOCUSABLE = `${FIELD}, input[type=checkbox]:not([disabled]), button:not([disabled]), [tabindex="0"]`;
const visible = (el: Element) => !!(el as HTMLElement).offsetParent || (el as HTMLElement).getClientRects().length > 0;
const cardOf = (el: Element) => el.closest('.cd') as HTMLElement | null;
const mainBtn = (card: HTMLElement | null) => card ? [...card.querySelectorAll<HTMLButtonElement>('.btn.p')].filter(b => !b.disabled && visible(b)).pop() ?? null : null;

/** A field with its own Enter handling (scan boxes, quick-add, search) keeps it. */
const ownKeys = (el: HTMLElement) => { const k = Object.keys(el).find(x => x.startsWith('__reactProps$')); return !!(k && (el as any)[k]?.onKeyDown) || !!el.closest('form') || !!el.dataset.enter; };
function fieldsIn(card: HTMLElement) { return [...card.querySelectorAll<HTMLElement>(FIELD + ', input[type=checkbox]:not([disabled])')].filter(visible); }

function gridMove(el: HTMLElement, key: string) {
  const td = el.closest('td'); const tr = td?.parentElement as HTMLTableRowElement | null; if (!td || !tr) return false;
  const col = [...tr.children].indexOf(td);
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    let row = (key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling) as HTMLTableRowElement | null;
    while (row) { const cell = row.children[col]; const t = cell?.querySelector<HTMLElement>(FOCUSABLE); if (t && visible(t)) { t.focus(); (t as HTMLInputElement).select?.(); return true; } row = (key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling) as HTMLTableRowElement | null; }
    return false;
  }
  if (el.tagName !== 'BUTTON') return false;      // left/right inside a text field moves the caret
  const all = [...tr.querySelectorAll<HTMLElement>('td button:not([disabled])')]; const i = all.indexOf(el);
  const t = all[key === 'ArrowRight' ? i + 1 : i - 1]; if (t) { t.focus(); return true; } return false;
}

export function installKeys(root: Document = document) {
  // rows that open on click can take focus, so arrows and Enter work on them
  const mark = () => root.querySelectorAll<HTMLElement>('tr.click:not([tabindex])').forEach(r => { r.tabIndex = 0; });
  const mo = new MutationObserver(mark); mo.observe(root.body, { childList: true, subtree: true }); mark();

  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement; if (!el || !(el instanceof HTMLElement) || e.defaultPrevented) return;
    if (el.closest('.top')) return;                                         // top bar search has its own keys
    const card = cardOf(el);
    if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key.toLowerCase() === 's')) {
      const b = mainBtn(card) ?? mainBtn(el.closest('main')?.querySelector('.ent .col:last-child .cd') as HTMLElement | null); if (b) { e.preventDefault(); b.click(); } return;
    }
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const tabs = [...(root.querySelector('main .tabs')?.querySelectorAll<HTMLButtonElement>('button') ?? [])]; const on = tabs.findIndex(t => t.classList.contains('on'));
      const t = tabs[on + (e.key === 'ArrowRight' ? 1 : -1)]; if (t) { e.preventDefault(); t.click(); } return;
    }
    if (e.key === 'Escape') {
      const close = [...root.querySelectorAll<HTMLButtonElement>('main .ent .col .foot .btn, main .foot.esc .btn')].filter(b => b.textContent?.trim() === 'Close' && visible(b)).pop();
      if (close && !root.querySelector('.dd.o, .res.o')) { close.click(); }
      return;
    }
    if (el.matches('tr.click')) {
      if (e.key === 'Enter') { e.preventDefault(); el.click(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = (e.key === 'ArrowDown' ? el.nextElementSibling : el.previousElementSibling) as HTMLElement | null; if (n?.matches('tr.click')) { e.preventDefault(); n.focus(); } return; }
    }
    if (el.closest('td') && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && el.tagName !== 'SELECT' && !el.hasAttribute('list') && !ownKeys(el) && !e.altKey && !e.shiftKey) {
      if (gridMove(el, e.key)) e.preventDefault(); return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && card && el.matches(FIELD) && el.tagName !== 'TEXTAREA' && !ownKeys(el)) {
      const list = fieldsIn(card); const i = list.indexOf(el); if (i < 0) return;
      e.preventDefault();
      const next = list[i + (e.shiftKey ? -1 : 1)];
      if (next) { next.focus(); (next as HTMLInputElement).select?.(); return; }
      if (e.shiftKey) return;
      // last field of a card: its main button, else the first field of the next card (header → lines on invoices and orders)
      const b = mainBtn(card); if (b) { b.focus(); return; }
      const all = [...(el.closest('main') ?? root.body).querySelectorAll<HTMLElement>(FIELD)].filter(x => visible(x) && !card.contains(x) && !ownKeys(x));
      const after = all.find(x => card.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (after) { after.focus(); (after as HTMLInputElement).select?.(); }
    }
  };
  root.addEventListener('keydown', onKey);
  // in a list, Arrow Down from anywhere outside a field starts at the first row
  const start = (e: KeyboardEvent) => { if (e.key !== 'ArrowDown' || e.defaultPrevented) return; const a = root.activeElement as HTMLElement | null;
    if (a && a !== root.body && !a.matches('.tabs button')) return; const r = root.querySelector<HTMLElement>('main tr.click'); if (r) { e.preventDefault(); r.focus(); } };
  root.addEventListener('keydown', start);
  return () => { mo.disconnect(); root.removeEventListener('keydown', onKey); root.removeEventListener('keydown', start); };
}
