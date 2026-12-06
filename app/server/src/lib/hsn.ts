// AI-10 HSN and GST rate finder: a curated list of common goods and services with their HSN/SAC and the GST rate
// in force from 22 September 2025 (GST rate rationalisation, Notification No. 9/2025-Central Tax (Rate) and the
// matching IGST and state notifications; nil-rated goods under No. 10/2025-CT(Rate)). Only entries whose rate does
// not depend on price, size or use are listed; the finder suggests, a person confirms.
// Sources checked 6 Dec 2026: PIB note on the 56th GST Council rate changes; published old-vs-new rate tables.
export type HsnEntry = { hsn: string; desc: string; rate: number; words: string[]; service?: boolean; note?: string; not?: string[] };
export const RATE_FROM = '2025-09-22';
export const NOTIFICATION = (rate: number) => rate === 0 ? 'No. 10/2025-CT(Rate) (nil)' : `No. 9/2025-CT(Rate), Schedule ${({ 5: 'I', 18: 'II', 40: 'III', 3: 'IV', 0.25: 'V', 1.5: 'VI', 28: 'VII' } as Record<number, string>)[rate] ?? '—'}`;

const E = (hsn: string, desc: string, rate: number, words: string, note?: string): HsnEntry => ({ hsn, desc, rate, words: words.split(/\s*,\s*/), note, service: hsn.startsWith('99') });
export const CATALOG: HsnEntry[] = [
  // Building materials
  E('2523', 'Portland cement, cement clinker (OPC, PPC, PSC)', 18, 'cement, opc, ppc, psc, portland, clinker, white cement', 'Was 28% until 21-09-2025'),
  E('6907', 'Ceramic flags and paving, floor and wall tiles, vitrified tiles', 18, 'tile, tiles, vitrified, ceramic tile, floor tile, wall tile, porcelain tile, gvt, pgvt'),
  E('6910', 'Ceramic sanitary ware: wash basins, WC pans, sinks, urinals', 18, 'sanitary, sanitaryware, wash basin, basin, wc, toilet, commode, urinal, closet'),
  E('3214', 'Tile adhesive, wall putty, sealants, glazier putty', 18, 'tile adhesive, adhesive, putty, wall putty, grout, sealant'),
  E('3209', 'Paints and varnishes (water based), emulsions', 18, 'paint, emulsion, distemper, varnish, primer'),
  E('3208', 'Paints and varnishes (solvent based), enamels', 18, 'enamel, paint, varnish, lacquer'),
  E('7214', 'Bars and rods of iron or non-alloy steel (TMT bars)', 18, 'tmt, steel bar, rebar, saria, rod, bars'),
  E('7308', 'Structures and parts of iron or steel (frames, gates, shutters)', 18, 'structure, steel structure, shutter, gate, grill'),
  E('7306', 'Tubes and pipes of iron or steel', 18, 'gi pipe, ms pipe, steel pipe, tube'),
  E('3917', 'Tubes, pipes and fittings of plastics (PVC, CPVC, HDPE)', 18, 'pvc pipe, cpvc, upvc, hdpe pipe, plastic pipe, pipe fitting, elbow, tee'),
  E('2515', 'Marble and travertine, as blocks or crude', 5, 'marble block, travertine', 'Blocks only; cut and polished slabs (6802) stay at 18%'),
  E('2516', 'Granite, as blocks or crude', 5, 'granite block', 'Blocks only; cut and polished slabs (6802) stay at 18%'),
  E('6802', 'Worked marble, granite and stone (slabs, tiles, polished)', 18, 'granite slab, marble slab, polished granite, kota stone, stone slab'),
  E('8544', 'Insulated wire and cable', 18, 'wire, cable, electrical wire, copper wire'),
  E('8536', 'Switches, sockets, plugs, MCBs (up to 1000 V)', 18, 'switch, socket, mcb, plug, switchgear'),
  E('9403', 'Furniture (other than seats): tables, cupboards, beds', 18, 'furniture, table, cupboard, wardrobe, almirah, bed, desk'),
  // Appliances and electronics
  E('8415', 'Air conditioners', 18, 'ac, air conditioner, split ac, window ac', 'Was 28% until 21-09-2025'),
  E('8528', 'Monitors, projectors and television sets', 18, 'tv, television, led tv, monitor, projector', 'Was 28% until 21-09-2025'),
  E('8422', 'Dish washing machines', 18, 'dishwasher, dish washer', 'Was 28% until 21-09-2025'),
  E('8418', 'Refrigerators and freezers', 18, 'fridge, refrigerator, freezer'),
  E('8450', 'Washing machines (household)', 18, 'washing machine'),
  E('8471', 'Computers, laptops and their units', 18, 'computer, laptop, desktop, pc, notebook computer, cpu'),
  E('8443', 'Printers, copiers and their parts', 18, 'printer, copier, photocopier, cartridge'),
  E('8517', 'Mobile phones, telephones and network equipment', 18, 'mobile, phone, smartphone, router, modem'),
  // Vehicles and farm machinery
  E('8711', 'Motorcycles and scooters up to 350 cc', 18, 'motorcycle, bike, scooter, two wheeler, moped', 'Above 350 cc: 40%'),
  E('8701', 'Tractors (other than road tractors for semi-trailers)', 5, 'tractor', 'Was 12% until 21-09-2025'),
  E('8712', 'Bicycles and other cycles, not motorised', 5, 'bicycle, cycle'),
  E('8424', 'Sprinklers and drip irrigation systems', 5, 'sprinkler, drip irrigation, drip'),
  // Daily-use goods and food
  E('3401', 'Soap (toilet soap bars), washing preparations in bars', 5, 'soap, bathing bar, toilet soap', 'Was 18% until 21-09-2025'),
  E('3305', 'Hair preparations: shampoo, hair oil', 5, 'shampoo, hair oil, conditioner'),
  E('3306', 'Oral hygiene: toothpaste, tooth powder', 5, 'toothpaste, tooth powder, dental cream'),
  E('9603', 'Brushes including toothbrushes', 5, 'toothbrush, brush'),
  E('0405', 'Butter, ghee and other milk fats', 5, 'butter, ghee, desi ghee'),
  E('0406', 'Cheese', 5, 'cheese'),
  E('0402', 'Milk, concentrated or sweetened (condensed milk)', 5, 'condensed milk, milk powder'),
  E('0401', 'Milk and cream, not concentrated (including UHT milk)', 0, 'milk, fresh milk, uht milk, toned milk, cream'),
  E('1905', 'Biscuits, cakes, pastry, wafers, rusk', 5, 'biscuit, cookies, cake, pastry, wafer, rusk'),
  E('1806', 'Chocolate and cocoa preparations', 5, 'chocolate, cocoa'),
  E('2106', 'Namkeen, bhujia, mixtures and other food preparations', 5, 'namkeen, bhujia, mixture, snacks, chivda'),
  E('1902', 'Pasta, noodles, vermicelli', 5, 'pasta, noodles, vermicelli, macaroni'),
  E('2103', 'Sauces, ketchup, mixed condiments and seasonings', 5, 'sauce, ketchup, seasoning, masala mix'),
  E('2007', 'Jams, jellies, marmalades', 5, 'jam, jelly, marmalade'),
  { ...E('2201', 'Waters, including mineral water, not sweetened (packaged drinking water)', 5, 'water, mineral water, drinking water, packaged water, bisleri, water jar'), not: ['pump', 'purifier', 'filter', 'heater', 'tank', 'pipe', 'proofing', 'meter', 'cooler', 'dispenser'] },
  E('2202', 'Aerated, flavoured or sweetened waters and caffeinated drinks', 40, 'soft drink, cold drink, aerated, cola, soda, energy drink, carbonated', 'Was 28% (plus cess) until 21-09-2025'),
  E('3004', 'Medicaments in measured doses (medicines)', 5, 'medicine, tablet, capsule, syrup, drug, ayurvedic medicine', 'Specified life-saving drugs are nil'),
  E('9004', 'Spectacles and corrective goggles', 5, 'spectacles, glasses, specs, goggles'),
  E('9025', 'Thermometers', 5, 'thermometer'),
  E('4820', 'Exercise books, note books, registers', 0, 'notebook, exercise book, register, copy'),
  E('9609', 'Pencils, crayons, pastels, chalks', 0, 'pencil, crayon, chalk, pastel'),
  E('9608', 'Ball-point pens, felt pens, markers', 5, 'pen, ball pen, marker, highlighter'),
  E('4202', 'Handbags, wallets, purses, cases', 5, 'handbag, wallet, purse, bag case'),
  E('6601', 'Umbrellas', 5, 'umbrella'),
  E('7113', 'Articles of jewellery of precious metal', 3, 'jewellery, jewelry, gold ornament, silver ornament'),
  E('2701', 'Coal, briquettes and solid fuels from coal', 18, 'coal, briquette', 'Was 5% until 21-09-2025'),
  // Services (SAC)
  E('998313', 'IT consulting and support services', 18, 'it support, it consulting, software support, amc software, computer support'),
  E('998314', 'IT design and development services (software)', 18, 'software development, website, app development, web design'),
  E('998221', 'Accounting, bookkeeping and auditing services', 18, 'accounting, bookkeeping, audit, ca fees'),
  E('998719', 'Maintenance and repair of other goods (AMC)', 18, 'amc, annual maintenance, maintenance, repair service, servicing'),
  E('995474', 'Floor and wall tiling services', 18, 'tile laying, tiling, tile fixing, flooring work, floor laying'),
  E('995472', 'Plastering services', 18, 'plastering, plaster work'),
  E('995473', 'Painting services', 18, 'painting work, painting service, paint job'),
  E('997212', 'Renting of non-residential property (shops, offices)', 18, 'rent, office rent, shop rent, commercial rent'),
  E('996311', 'Room or unit accommodation (hotel), up to ₹7,500 a night', 5, 'hotel, room, lodging, accommodation', 'Above ₹7,500 a night: 18%'),
  E('996331', 'Restaurant and food serving services', 5, 'restaurant, food service, meals, catering, canteen', 'Without input credit'),
];

const STOP = new Set(['of', 'and', 'the', 'for', 'with', 'a', 'in', 'kg', 'gm', 'ltr', 'nos', 'pcs', 'mm', 'grade', 'size', 'type', 'new']);
const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w) && !/^\d+$/.test(w));

/** Best matches for an item name (or an HSN/SAC typed in), with a confidence. */
export function suggestHsn(q: string, limit = 5) {
  const text = q.trim(); if (!text) return [];
  if (/^\d{2,8}$/.test(text)) return CATALOG.filter(e => e.hsn.startsWith(text) || text.startsWith(e.hsn)).slice(0, limit).map(e => ({ ...e, score: 1, confidence: 'high' as const }));
  const tk = tokens(text).filter(t => !/\d/.test(t)); const joined = ' ' + tk.join(' ') + ' ';
  const out = CATALOG.filter(e => !e.not?.some(n => tk.includes(n))).map(e => {
    let best = 0; const used = new Set<string>();
    for (const w of e.words) {
      const wt = tokens(w); if (!wt.length) continue;
      if (joined.includes(' ' + wt.join(' ') + ' ')) { best = Math.max(best, 0.6 + 0.2 * Math.min(wt.length, 2)); wt.forEach(x => used.add(x)); }   // whole phrase
      else { const hit = tk.filter(t => wt.some(x => t === x || (t.length > 3 && x.length > 3 && (t.startsWith(x) || x.startsWith(t))))); if (hit.length) { best = Math.max(best, 0.45 * hit.length / wt.length); hit.forEach(x => used.add(x)); } }
    }
    // A name with words the entry does not explain (water *pump*) is a weaker match.
    const cover = tk.length ? tk.filter(t => used.has(t) || [...used].some(u => u.startsWith(t) || t.startsWith(u))).length / tk.length : 0;
    return { ...e, score: Math.round(best * (0.5 + 0.5 * cover) * 100) / 100 };
  }).filter(e => e.score > 0).sort((a, b) => b.score - a.score || a.hsn.localeCompare(b.hsn));
  return out.slice(0, limit).map((e, i) => ({ ...e, confidence: (e.score >= 0.75 && i === 0 ? 'high' : e.score >= 0.5 ? 'medium' : 'low') as 'high' | 'medium' | 'low' }));
}

/** The catalog entry an HSN falls under (longest code that it starts with). */
export const entryFor = (hsn: string | null | undefined) => !hsn ? undefined : CATALOG.filter(e => hsn.startsWith(e.hsn)).sort((a, b) => b.hsn.length - a.hsn.length)[0];
