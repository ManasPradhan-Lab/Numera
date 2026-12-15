// FLW-07 place of supply suggestion for a sale with a delivery (ship-to) address. Used by the invoice and order screens.
/** FLW-07 Place of supply for goods when the delivery address is chosen (IGST Act s.10(1)): where the goods end their
 *  journey when they go to the buyer (a); the buyer's own state when they go to someone else on the buyer's direction (b).
 *  Only a suggestion with a "Use" button: nothing changes by itself. */
export function posSuggestion(a: any, party: { gstin?: string | null; state_code?: string | null } | undefined, pos: string) {
  if (!a || !party) return null;
  const pan = (g?: string | null) => g && g.length === 15 ? g.slice(2, 12) : '';
  const third = !!a.gstin && !!party.gstin && pan(a.gstin) !== pan(party.gstin);
  const now = pos || party.state_code || '';
  const want = third ? party.state_code || '' : a.state_code;
  if (!want || want === now) return null;
  return { code: want, third, why: third
    ? `${a.name || a.label} is another business: when goods go to a third person on the buyer's direction, the place of supply is the buyer's state (IGST s.10(1)(b)).`
    : `The goods end their journey at ${a.label} in state ${a.state_code}: for goods sent to the buyer the place of supply is where delivery ends (IGST s.10(1)(a)).` };
}
