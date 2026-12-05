/* Numera reports, analytics and report builder. Built 2026-12-05. */
(function(){
/* Numera sample data. Builds 20 months of books for one Pune trader as plain docs
   (profile, ledger, party, item, sale, purchase, credit_note, receipt, payment, voucher,
   gstr2b, gst_return, audit). The engine derives postings, stock and GST from these docs,
   exactly as it would from the app's own database. Seeded, so every visit sees the same books. */
const DAYMS = 86400000;
const dn = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAYMS);
const iso = n => new Date(n * DAYMS).toISOString().slice(0, 10);
const nd = s => dn(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10));
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;

function genSample() {
  let seed = 20261205;
  const R = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pick = a => a[Math.floor(R() * a.length)];
  const chance = p => R() < p;
  const wpick = (arr, w) => { let s = 0; for (const x of arr) s += w(x); let t = R() * s; for (const x of arr) { t -= w(x); if (t <= 0) return x; } return arr[arr.length - 1]; };
  const pois = l => { let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= R(); } while (p > L); return k - 1; };
  const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pan = (t) => AL[ri(0, 23)] + AL[ri(0, 23)] + AL[ri(0, 23)] + t + AL[ri(0, 23)] + ri(1000, 9999) + AL[ri(0, 23)];
  const gstin = (sc, p) => sc + p + ri(1, 3) + 'Z' + AL[ri(0, 23)];

  const QF = 0.3;
  const START = dn(2025, 4, 1), LAST = dn(2026, 12, 4), RATECUT = dn(2025, 9, 22);
  const docs = [];
  const add = d => (docs.push(d), d);

  add({ kind: 'profile', id: 'profile', name: 'Sahyadri Build Mart Pvt Ltd', short: 'Sahyadri Build Mart', gstin: '27AAKCS4821M1Z6', pan: 'AAKCS4821M', tan: 'PNES18294C', state_code: '27', city: 'Pune', address: 'Survey 112, Hadapsar Industrial Estate, Pune 411013', udyam: 'UDYAM-MH-26-0048213 (Small)', books_from: '2025-04-01', fy_start: '2026-04-01', today: '2026-12-05', tax_rate: 25.168, cc_limit: 15000000 });

  /* Ledgers: group is the Tally-style group, sch3 the Schedule III line, nat the nature */
  const L = (id, name, group, sch3, nat) => add({ kind: 'ledger', id, name, group, sch3, nat });
  L('CAP', 'Share capital', 'Capital account', 'Share capital', 'Q');
  L('RES', 'Profit and loss account (opening)', 'Reserves and surplus', 'Other equity', 'Q');
  L('VL', 'HDFC vehicle loan', 'Secured loans', 'Long-term borrowings', 'L');
  L('CC', 'SBI cash credit', 'Bank OD accounts', 'Short-term borrowings', 'L');
  L('CRED', 'Sundry creditors', 'Sundry creditors', 'Trade payables', 'L');
  L('OCGST', 'Output CGST', 'Duties and taxes', 'Other current liabilities', 'L');
  L('OSGST', 'Output SGST', 'Duties and taxes', 'Other current liabilities', 'L');
  L('OIGST', 'Output IGST', 'Duties and taxes', 'Other current liabilities', 'L');
  L('GSTP', 'GST payable, March 2025', 'Duties and taxes', 'Other current liabilities', 'L');
  L('TDSP', 'TDS payable', 'Duties and taxes', 'Other current liabilities', 'L');
  L('PROV', 'Provision for income tax', 'Provisions', 'Short-term provisions', 'L');
  L('FURN', 'Furniture and fixtures', 'Fixed assets', 'Property, plant and equipment', 'A');
  L('COMP', 'Computers', 'Fixed assets', 'Property, plant and equipment', 'A');
  L('VEH', 'Vehicles', 'Fixed assets', 'Property, plant and equipment', 'A');
  L('PLANT', 'Plant and machinery', 'Fixed assets', 'Property, plant and equipment', 'A');
  L('ACCDEP', 'Accumulated depreciation', 'Fixed assets', 'Property, plant and equipment', 'A');
  L('SDEP', 'Security deposit, godown rent', 'Deposits (asset)', 'Long-term loans and advances', 'A');
  L('DEBT', 'Sundry debtors', 'Sundry debtors', 'Trade receivables', 'A');
  L('CASH', 'Cash in hand', 'Cash-in-hand', 'Cash and cash equivalents', 'A');
  L('HDFC', 'HDFC Bank current account', 'Bank accounts', 'Cash and cash equivalents', 'A');
  L('ICGST', 'Input CGST', 'Duties and taxes', 'Short-term loans and advances', 'A');
  L('ISGST', 'Input SGST', 'Duties and taxes', 'Short-term loans and advances', 'A');
  L('IIGST', 'Input IGST', 'Duties and taxes', 'Short-term loans and advances', 'A');
  L('ADVT', 'Advance tax', 'Loans and advances', 'Short-term loans and advances', 'A');
  L('SALES_L', 'Sales, within Maharashtra', 'Sales accounts', 'Revenue from operations', 'I');
  L('SALES_I', 'Sales, inter-state', 'Sales accounts', 'Revenue from operations', 'I');
  L('SRET', 'Sales returns', 'Sales accounts', 'Revenue from operations', 'I');
  L('DISCR', 'Discount received', 'Indirect incomes', 'Other income', 'I');
  L('PUR', 'Purchases', 'Purchase accounts', 'Purchases of stock-in-trade', 'X');
  L('SAL', 'Salaries and wages', 'Indirect expenses', 'Employee benefits expense', 'X');
  L('WELF', 'Staff welfare', 'Indirect expenses', 'Employee benefits expense', 'X');
  L('INT', 'Interest on cash credit', 'Indirect expenses', 'Finance costs', 'X');
  L('VINT', 'Interest on vehicle loan', 'Indirect expenses', 'Finance costs', 'X');
  L('DEPR', 'Depreciation', 'Indirect expenses', 'Depreciation and amortisation', 'X');
  L('RENT', 'Godown rent', 'Indirect expenses', 'Other expenses', 'X');
  L('POWER', 'Electricity', 'Indirect expenses', 'Other expenses', 'X');
  L('TEL', 'Telephone and internet', 'Indirect expenses', 'Other expenses', 'X');
  L('PROF', 'Professional fees', 'Indirect expenses', 'Other expenses', 'X');
  L('TRANS', 'Transport and loading', 'Direct expenses', 'Other expenses', 'X');
  L('COMM', 'Commission on sales', 'Indirect expenses', 'Other expenses', 'X');
  L('REP', 'Repairs and maintenance', 'Indirect expenses', 'Other expenses', 'X');
  L('OFF', 'Office expenses', 'Indirect expenses', 'Other expenses', 'X');
  L('ADV', 'Advertisement', 'Indirect expenses', 'Other expenses', 'X');
  L('BANKC', 'Bank charges', 'Indirect expenses', 'Other expenses', 'X');
  L('DISCA', 'Discount allowed', 'Indirect expenses', 'Other expenses', 'X');
  L('ROUND', 'Round off', 'Indirect expenses', 'Other expenses', 'X');
  L('TAX', 'Income tax expense', 'Provisions', 'Tax expense', 'X');

  /* Items. old = GST rate before 22 Sep 2025 */
  const CATS = {
    Cement: { hsn: '2523', gst: 18, old: 28, god: 'Wagholi yard' },
    'Steel TMT': { hsn: '7214', gst: 18, god: 'Wagholi yard' },
    Bricks: { hsn: '6901', gst: 5, old: 12, god: 'Wagholi yard' },
    Sand: { hsn: '2505', gst: 5, god: 'Wagholi yard' },
    Tiles: { hsn: '6907', gst: 18, god: 'Hadapsar godown' },
    Sanitaryware: { hsn: '6910', gst: 18, god: 'Hadapsar godown' },
    Paints: { hsn: '3209', gst: 18, god: 'Hadapsar godown' },
    'Pipes and fittings': { hsn: '3917', gst: 18, god: 'Hadapsar godown' },
    'Wires and cables': { hsn: '8544', gst: 18, god: 'Hadapsar godown' },
    'Plywood and boards': { hsn: '4412', gst: 18, god: 'Hadapsar godown' },
    Hardware: { hsn: '7318', gst: 18, god: 'Hadapsar godown' },
  };
  //  [name, category, unit, cost, demand weight, qty range, brand]
  const IT = [
    ['Shakti OPC 53 cement, 50 kg', 'Cement', 'Bag', 296, 10, [40, 260], 'Shakti'],
    ['Shakti PPC cement, 50 kg', 'Cement', 'Bag', 284, 8, [40, 220], 'Shakti'],
    ['Deccan PSC cement, 50 kg', 'Cement', 'Bag', 279, 4, [30, 160], 'Deccan'],
    ['Vajra TMT Fe 550D, 8 mm', 'Steel TMT', 'Kg', 55.5, 5, [300, 2400], 'Vajra'],
    ['Vajra TMT Fe 550D, 12 mm', 'Steel TMT', 'Kg', 54.2, 7, [500, 3600], 'Vajra'],
    ['Vajra TMT Fe 550D, 16 mm', 'Steel TMT', 'Kg', 53.8, 5, [500, 3000], 'Vajra'],
    ['Binding wire, 18 gauge', 'Steel TMT', 'Kg', 72, 3, [20, 120], 'Vajra'],
    ['Red clay bricks, per 1000', 'Bricks', 'Thousand', 6100, 4, [2, 12], 'Local kiln'],
    ['Fly ash bricks, per 1000', 'Bricks', 'Thousand', 4850, 4, [2, 14], 'Eco Bricks'],
    ['AAC blocks, 600x200x150', 'Bricks', 'Nos', 54, 3, [200, 1500], 'Eco Bricks'],
    ['River sand, per brass', 'Sand', 'Brass', 5400, 3, [1, 6], 'Local'],
    ['M-sand, per brass', 'Sand', 'Brass', 3900, 4, [1, 8], 'Local'],
    ['Vitrified tiles 600x600, box', 'Tiles', 'Box', 515, 6, [10, 90], 'Morvi Ceramica'],
    ['Wall tiles 300x450, box', 'Tiles', 'Box', 365, 5, [10, 80], 'Morvi Ceramica'],
    ['Parking tiles 300x300, box', 'Tiles', 'Box', 298, 3, [10, 60], 'Morvi Ceramica'],
    ['Italian marble slab, sq ft', 'Tiles', 'Sq ft', 410, 0.25, [40, 200], 'Imported'],
    ['Wall-hung WC, white', 'Sanitaryware', 'Nos', 5650, 3, [1, 8], 'Aqua Lux'],
    ['Wash basin with pedestal', 'Sanitaryware', 'Nos', 2380, 3, [1, 10], 'Aqua Lux'],
    ['Single-lever basin mixer', 'Sanitaryware', 'Nos', 1890, 3, [1, 12], 'Aqua Lux'],
    ['Whirlpool bathtub, 1.7 m', 'Sanitaryware', 'Nos', 48500, 0.08, [1, 1], 'Aqua Lux'],
    ['Interior emulsion, 20 L', 'Paints', 'Bucket', 3150, 4, [1, 12], 'Rangoli Paints'],
    ['Exterior weatherproof, 20 L', 'Paints', 'Bucket', 4380, 3, [1, 10], 'Rangoli Paints'],
    ['Wall putty, 40 kg', 'Paints', 'Bag', 640, 4, [4, 40], 'Rangoli Paints'],
    ['Waterproofing compound, 20 L', 'Paints', 'Bucket', 2720, 2, [1, 8], 'Rangoli Paints'],
    ['CPVC pipe 1 inch, 3 m', 'Pipes and fittings', 'Nos', 378, 4, [10, 80], 'FlowLine'],
    ['UPVC pipe 4 inch, 3 m', 'Pipes and fittings', 'Nos', 612, 3, [6, 50], 'FlowLine'],
    ['CPVC elbow 1 inch, pack of 25', 'Pipes and fittings', 'Pack', 410, 3, [2, 20], 'FlowLine'],
    ['FR wire 1.5 sq mm, 90 m', 'Wires and cables', 'Coil', 1520, 4, [2, 24], 'Volt Cables'],
    ['FR wire 2.5 sq mm, 90 m', 'Wires and cables', 'Coil', 2390, 3, [2, 20], 'Volt Cables'],
    ['Armoured cable 4 core, per m', 'Wires and cables', 'Metre', 312, 1, [20, 150], 'Volt Cables'],
    ['BWP plywood 18 mm, 8x4', 'Plywood and boards', 'Sheet', 2280, 3, [4, 40], 'Sahyadri Ply'],
    ['MR plywood 12 mm, 8x4', 'Plywood and boards', 'Sheet', 1420, 3, [4, 40], 'Sahyadri Ply'],
    ['Laminate 1 mm, 8x4', 'Plywood and boards', 'Sheet', 860, 2, [4, 30], 'Sahyadri Ply'],
    ['Anchor fasteners, box of 100', 'Hardware', 'Box', 238, 3, [2, 30], 'Grip'],
    ['Door hinges SS, pack of 12', 'Hardware', 'Pack', 520, 2, [2, 20], 'Grip'],
    ['Mortise lock set', 'Hardware', 'Nos', 1180, 2, [2, 16], 'Grip'],
  ];
  const SUPS = [
    ['Shakti Cements Ltd', '27', 'Nagpur', null, 30, 0.97, ['Cement'], 'C'],
    ['Deccan Cement Distributors', '27', 'Pune', 'small', 21, 0.9, [], 'F'],
    ['Vajra Steels Pvt Ltd', '27', 'Jalna', null, 15, 0.98, ['Steel TMT'], 'C'],
    ['Eco Bricks and Blocks', '27', 'Chakan', 'micro', 30, 0.82, [], 'F'],
    ['Ganesh Brick Kiln', '27', 'Daund', 'micro', 15, 0.7, [], 'P'],
    ['Bhima Sand Suppliers', '27', 'Shirur', 'micro', 7, 0.78, ['Sand'], 'F'],
    ['Morvi Ceramica LLP', '24', 'Morbi', 'small', 45, 0.93, ['Tiles'], 'F'],
    ['Aqua Lux Sanitary Pvt Ltd', '24', 'Ahmedabad', null, 30, 0.96, ['Sanitaryware'], 'C'],
    ['Rangoli Paints Ltd', '27', 'Mumbai', null, 30, 0.99, ['Paints'], 'C'],
    ['FlowLine Polymers', '27', 'Nashik', 'small', 30, 0.88, ['Pipes and fittings'], 'F'],
    ['Volt Cables Pvt Ltd', '29', 'Bengaluru', null, 30, 0.95, ['Wires and cables'], 'C'],
    ['Sahyadri Ply Industries', '27', 'Kolhapur', 'micro', 30, 0.85, ['Plywood and boards'], 'F'],
    ['Grip Hardware Traders', '27', 'Pune', 'micro', 21, 0.8, ['Hardware'], 'F'],
  ];
  const parties = {};
  const P = (o) => (parties[o.id] = add(Object.assign({ kind: 'party' }, o)));
  SUPS.forEach((s, i) => {
    const p = pan(s[7]);
    P({ id: 'S' + (i + 1), name: s[0], type: 'supplier', state_code: s[1], city: s[2], msme: s[3], udyam: s[3] ? `UDYAM-${s[1] === '24' ? 'GJ' : 'MH'}-${ri(10, 35)}-00${ri(10000, 99999)}` : null, terms_days: s[4], rel: s[5], pan: p, gstin: gstin(s[1], p), cats: s[6] });
  });
  const supFor = cat => ({ Cement: 'S1', 'Steel TMT': 'S3', Sand: 'S6', Tiles: 'S7', Sanitaryware: 'S8', Paints: 'S9', 'Pipes and fittings': 'S10', 'Wires and cables': 'S11', 'Plywood and boards': 'S12', Hardware: 'S13' })[cat];
  const items = IT.map((t, i) => {
    const c = CATS[t[1]];
    let sup = supFor(t[1]);
    if (t[0].startsWith('Deccan')) sup = 'S2';
    if (t[1] === 'Bricks') sup = t[0].startsWith('Red') ? 'S5' : 'S4';
    const avgDay = t[4] * (t[5][0] + t[5][1]) / 2 * 0.085 * QF;
    const it = add({ kind: 'item', id: 'I' + String(i + 1).padStart(2, '0'), name: t[0], category: t[1], brand: t[6], unit: t[2], hsn: c.hsn, gst_rate: c.gst, old_gst_rate: c.old || c.gst, godown: c.god, supplier_id: sup, cost: t[3], sale_rate: r2(t[3] * (1.16 + R() * 0.1)), w: t[4], qr: t[5], reorder: Math.max(Math.round(t[5][1] * QF), Math.round(avgDay * 16)), max_qty: Math.max(Math.round(t[5][1] * QF * 2), Math.round(avgDay * 44)) });
    it.opening_qty = t[4] < 0.3 ? (t[4] < 0.1 ? 3 : 900) : Math.round(it.max_qty * (0.55 + R() * 0.3));
    it.opening_rate = r2(t[3] * 0.985);
    return it;
  });
  const CUST = [
    ['Deshmukh Infra Projects', '27', 'Pune', 'contractor', 2.2, 45, 'bad', 'Amit'],
    ['Kulkarni Constructions', '27', 'Pune', 'contractor', 2.6, 30, 'avg', 'Amit'],
    ['Patil Builders and Developers', '27', 'Pimpri-Chinchwad', 'builder', 3.6, 45, 'slow', 'Sneha'],
    ['Pawar Realty LLP', '27', 'Kharadi', 'builder', 2.8, 30, 'avg', 'Sneha'],
    ['Gaikwad Civil Works', '27', 'Hadapsar', 'contractor', 1.8, 30, 'prompt', 'Rohit'],
    ['Joshi Interiors', '27', 'Baner', 'interiors', 1.6, 15, 'prompt', 'Priya'],
    ['Shinde Hardware Stores', '27', 'Wagholi', 'retailer', 2.2, 21, 'avg', 'Rohit'],
    ['More and Sons Contractors', '27', 'Talegaon', 'contractor', 1.4, 30, 'slow', 'Amit'],
    ['Jadhav Housing Pvt Ltd', '27', 'Hinjewadi', 'builder', 2.4, 45, 'avg', 'Sneha'],
    ['Bhosale Enterprises', '27', 'Satara', 'retailer', 1.3, 30, 'avg', 'Rohit'],
    ['Kale Homes', '27', 'Wakad', 'builder', 1.5, 30, 'prompt', 'Sneha'],
    ['Apte Design Studio', '27', 'Kothrud', 'interiors', 1.1, 15, 'prompt', 'Priya'],
    ['Wagh Plumbing Solutions', '27', 'Hadapsar', 'retailer', 1.0, 21, 'avg', 'Rohit'],
    ['Nashik Build Depot', '27', 'Nashik', 'retailer', 1.4, 30, 'slow', 'Rohit'],
    ['Ahilya Constructions', '27', 'Ahmednagar', 'contractor', 1.2, 30, 'avg', 'Amit'],
    ['Lokhande Developers', '27', 'Undri', 'builder', 1.7, 45, 'bad', 'Sneha'],
    ['Mane Electricals', '27', 'Pune', 'retailer', 0.9, 21, 'prompt', 'Priya'],
    ['Sai Infra Contractors', '27', 'Chakan', 'contractor', 1.3, 30, 'avg', 'Amit'],
    ['Thorat Interiors', '27', 'Aundh', 'interiors', 0.8, 15, 'avg', 'Priya'],
    ['Pune Metro Site Office, Package 7', '27', 'Pune', 'contractor', 1.0, 60, 'slow', 'Amit'],
    ['Coastal Homes Goa', '30', 'Panaji', 'builder', 1.1, 30, 'avg', 'Sneha'],
    ['Belagavi Build Centre', '29', 'Belagavi', 'retailer', 0.9, 30, 'slow', 'Rohit'],
    ['Surat Tile House', '24', 'Surat', 'interiors', 0.6, 30, 'avg', 'Priya'],
    ['Hyderabad Infra Supply', '36', 'Hyderabad', 'contractor', 0.7, 45, 'avg', 'Amit'],
    ['Rahul Wagh (home build)', '27', 'Kondhwa', 'retail-b2c', 0.35, 7, 'avg', 'Priya'],
    ['Sunita Kamble (renovation)', '27', 'Hadapsar', 'retail-b2c', 0.25, 7, 'prompt', 'Priya'],
    ['Goa villa project, Mr D Souza', '30', 'Mapusa', 'retail-b2c', 0.12, 0, 'prompt', 'Sneha'],
  ];
  const PREF = {
    contractor: ['Cement', 'Steel TMT', 'Bricks', 'Sand', 'Hardware'],
    builder: ['Cement', 'Steel TMT', 'Bricks', 'Sand', 'Tiles', 'Pipes and fittings', 'Wires and cables', 'Sanitaryware'],
    interiors: ['Tiles', 'Sanitaryware', 'Paints', 'Plywood and boards', 'Hardware'],
    retailer: ['Pipes and fittings', 'Wires and cables', 'Hardware', 'Paints', 'Cement'],
    'retail-b2c': ['Tiles', 'Sanitaryware', 'Paints', 'Cement', 'Pipes and fittings'],
    walkin: ['Cement', 'Paints', 'Hardware', 'Pipes and fittings', 'Wires and cables'],
  };
  CUST.forEach((c, i) => {
    const b2c = c[3] === 'retail-b2c';
    const p = pan(c[3] === 'builder' ? 'C' : 'F');
    P({ id: 'C' + String(i + 1).padStart(2, '0'), name: c[0], type: 'customer', state_code: c[1], city: c[2], seg: c[3], size: c[4], terms_days: c[5], beh: c[6], salesperson: c[7], pan: b2c ? null : p, gstin: b2c ? null : gstin(c[1], p), credit_limit: b2c ? 0 : Math.round(c[4] * 9) * 100000 });
  });
  P({ id: 'CASH1', name: 'Cash sales, walk-in', type: 'customer', state_code: '27', city: 'Pune', seg: 'walkin', size: 6, terms_days: 0, beh: 'cash', salesperson: 'Counter', gstin: null });
  const EXP = [
    ['E1', 'Vasant Kale (godown owner)', 'P', 'Pune'], ['E2', 'Apte and Ranade, Chartered Accountants', 'F', 'Pune'],
    ['E3', 'Shree Datta Roadlines', 'F', 'Pune'], ['E4', 'Nilesh Bhalerao (sales agent)', 'P', 'Satara'],
    ['E5', 'MSEDCL, electricity', 'G', 'Pune'], ['E6', 'Telecom and broadband', 'C', 'Mumbai'],
    ['E7', 'Kiran Repairs and Fabrication', 'P', 'Pune'], ['E8', 'Pune Hoardings and Media', 'F', 'Pune'],
    ['E9', 'Mahalaxmi Material Handling', 'F', 'Pune'],
  ];
  EXP.forEach(e => { const p = pan(e[2]); P({ id: e[0], name: e[1], type: 'expense', state_code: '27', city: e[3], pan: p, gstin: ['E1', 'E4', 'E5'].includes(e[0]) ? null : gstin('27', p), terms_days: 15, msme: e[0] === 'E7' ? 'micro' : null }); });
  const CUSTS = Object.values(parties).filter(p => p.type === 'customer');

  /* running state the generator needs (the engine recomputes everything from docs) */
  const stock = {}; items.forEach(i => (stock[i.id] = { q: i.opening_qty, pend: 0 }));
  let cash = 65000, bank = 620000, cc = 5200000, vl = 700000;
  const events = {}; const on = (d, f) => (events[d] = events[d] || []).push(f);
  const seq = {}; const no = (pre, d) => { const fy = fyOf(d); const k = pre + fy; seq[k] = (seq[k] || 0) + 1; return `${pre}/${fy}/${String(seq[k]).padStart(4, '0')}`; };
  function fyOf(d) { const s = iso(d); let y = +s.slice(0, 4); if (+s.slice(5, 7) < 4) y--; return `${String(y).slice(2)}-${String(y + 1).slice(2)}`; }
  const openBills = { R: [], P: [] }; // for allocations: {no, party, amt, paid}
  const priceDrift = d => 1 + (d - START) / 365 * 0.045 + (R() - 0.5) * 0.02;
  const gstRate = (it, d) => d < RATECUT ? it.old_gst_rate : it.gst_rate;

  /* Opening balances (journal on 31 Mar 2025) */
  const opening = { kind: 'voucher', vtype: 'opening', id: 'OB', no: 'Opening', date: '2025-03-31', narration: 'Opening balances as on 1 Apr 2025', entries: [] };
  const oe = (ledger_id, dr, cr, party_id) => opening.entries.push({ ledger_id, dr: r2(dr), cr: r2(cr), party_id: party_id || null });
  oe('CAP', 0, 5000000); oe('CC', 0, cc); oe('VL', 0, 700000);
  oe('FURN', 600000, 0); oe('COMP', 300000, 0); oe('VEH', 2700000, 0); oe('ACCDEP', 0, 900000);
  oe('SDEP', 500000, 0); oe('CASH', cash, 0); oe('HDFC', bank, 0);
  oe('GSTP', 0, 241860); oe('TDSP', 0, 38400);
  // opening receivable and payable bills
  const custB2B = CUSTS.filter(c => c.gstin);
  custB2B.forEach(c => {
    const n = ri(1, 3);
    for (let k = 0; k < n; k++) {
      const amt = Math.round(c.size * ri(60000, 180000)); const bd = START - ri(5, 70); const bno = `SBM/24-25/${ri(2100, 2499)}`;
      oe('DEBT', amt, 0, c.id); add({ kind: 'opening_bill', id: 'OBR' + c.id + k, side: 'R', party_id: c.id, no: bno, date: iso(bd), due_date: iso(bd + c.terms_days), amount: amt });
      openBills.R.push({ no: bno, party: c.id, amt, paid: 0, due: bd + c.terms_days });
      scheduleReceipt(c, bno, bd + c.terms_days);
    }
  });
  Object.values(parties).filter(p => p.type === 'supplier').forEach(s => {
    const amt = Math.round(ri(80000, 420000)); const bd = START - ri(3, 40); const bno = `${s.name.slice(0, 2).toUpperCase()}/${ri(800, 999)}`;
    oe('CRED', 0, amt, s.id); add({ kind: 'opening_bill', id: 'OBP' + s.id, side: 'P', party_id: s.id, no: bno, date: iso(bd), due_date: iso(bd + s.terms_days), amount: amt });
    openBills.P.push({ no: bno, party: s.id, amt, paid: 0, due: bd + s.terms_days, date: bd });
    schedulePayment(s, bno, bd);
  });
  const opInv = items.reduce((s, i) => s + i.opening_qty * i.opening_rate, 0);
  const tot = opening.entries.reduce((s, e) => s + e.dr - e.cr, 0);
  oe('RES', tot > 0 ? 0 : -tot, tot > 0 ? tot : 0); // stock sits outside the books (periodic); it is added to surplus in the balance sheet
  opening.stock_value = r2(opInv);
  add(opening);

  function scheduleReceipt(c, billNo, due) {
    const del = { prompt: ri(-6, 4), avg: ri(-3, 15), slow: ri(6, 38), bad: chance(0.12) ? ri(95, 170) : ri(18, 70) }[c.beh] || 0;
    const d = Math.max(due + del, due - (c.terms_days || 0) + 2);
    on(d, (day) => {
      const b = openBills.R.find(x => x.no === billNo); if (!b) return;
      const due2 = r2(b.amt - b.paid); if (due2 < 1) return;
      const disc = c.beh === 'prompt' && day <= b.due && chance(0.35) ? Math.round(due2 * 0.01) : 0;
      const recd = due2 - disc;
      b.paid += due2; bank += recd;
      const mode = chance(0.25) ? 'Cheque' : pick(['NEFT', 'RTGS', 'UPI', 'NEFT']);
      add({ kind: 'receipt', id: 'R' + docs.length, no: no('RCT', day), date: iso(day), party_id: c.id, account: 'HDFC', amount: r2(recd), discount: disc, mode, cleared_on: iso(day + (mode === 'Cheque' ? ri(1, 3) : 0)), allocations: [{ bill_no: billNo, amount: r2(due2) }] });
    });
  }
  function schedulePayment(s, billNo, billDate) {
    let days = s.terms_days + ri(-3, 6);
    if (s.msme === 'micro' && chance(0.22)) days = ri(47, 68); // the late MSME payments the tracker should catch
    if (s.id === 'S7') days = ri(40, 62);
    on(billDate + days, (day) => {
      const b = openBills.P.find(x => x.no === billNo && x.party === s.id); if (!b) return;
      const due = r2(b.amt - b.paid); if (due < 1) return;
      const disc = s.id === 'S3' && days <= 10 ? Math.round(due * 0.005) : 0;
      b.paid += due; bank -= (due - disc);
      const mode = chance(0.15) ? 'Cheque' : 'NEFT';
      add({ kind: 'payment', id: 'PM' + docs.length, no: no('PMT', day), date: iso(day), party_id: s.id, account: 'HDFC', amount: r2(due - disc), discount: disc, mode, cleared_on: iso(day + (mode === 'Cheque' ? ri(2, 6) : 0)), allocations: [{ bill_no: billNo, amount: due }] });
    });
  }
  // opening GST and TDS dues
  on(dn(2025, 4, 20), d => { bank -= 241860; add({ kind: 'voucher', vtype: 'payment', id: 'V' + docs.length, no: no('JV', d), date: iso(d), narration: 'GST for March 2025 paid, challan CPIN 25032700451877', entries: [{ ledger_id: 'GSTP', dr: 241860, cr: 0 }, { ledger_id: 'HDFC', dr: 0, cr: 241860 }] }); });
  on(dn(2025, 4, 30), d => { bank -= 38400; add({ kind: 'voucher', vtype: 'payment', id: 'V' + docs.length, no: no('JV', d), date: iso(d), narration: 'TDS for March 2025 deposited, challan 0510308 / 30042025 / 00018', entries: [{ ledger_id: 'TDSP', dr: 38400, cr: 0 }, { ledger_id: 'HDFC', dr: 0, cr: 38400 }], tds_month: '2025-03' }); });

  const SEASON = [0, 1.1, 1.12, 1.2, 1.05, 1.1, 0.86, 0.72, 0.74, 0.88, 0.96, 0.92, 1.0]; // by month 1..12
  const monthTds = {}; // 'YYYY-MM' -> amount
  const monthGst = {}; // 'YYYY-MM' -> {o:{c,s,i}, itc:[{d,amt:{c,s,i}, bill}]}
  const gm = d => iso(d).slice(0, 7);
  const G = m => (monthGst[m] = monthGst[m] || { o: { c: 0, s: 0, i: 0 } });
  let ecl = { c: 0, s: 0, i: 0 }; // electronic credit ledger carried forward
  const twoB = []; // {m(2B month), sup, bill, date, tx, c,s,i, booked}

  function sale(d, c) {
    const intra = c.state_code === '27';
    const prefs = PREF[c.seg];
    const nl = c.seg === 'walkin' ? ri(1, 2) : ri(1, 4);
    const pool = items.filter(i => prefs.includes(i.category));
    const chosen = new Set(); const lines = [];
    for (let k = 0; k < nl; k++) {
      const it = wpick(pool, i => chosen.has(i.id) ? 0 : i.w); if (chosen.has(it.id)) continue; chosen.add(it.id);
      let q = ri(it.qr[0], it.qr[1]) * QF * (c.seg === 'walkin' ? 0.3 : Math.min(1.6, 0.5 + c.size / 3));
      q = it.unit === 'Kg' ? Math.round(q / 10) * 10 : Math.max(1, Math.round(q));
      q = Math.min(q, Math.floor(stock[it.id].q)); if (q <= 0) continue;
      stock[it.id].q -= q;
      const gr = gstRate(it, d);
      const rate = r2(it.sale_rate * priceDrift(d) * (1 - (c.seg === 'builder' ? 0.02 : 0)) * (d < RATECUT && it.old_gst_rate > it.gst_rate ? 0.985 : 1));
      const taxable = r2(q * rate);
      const ln = { item_id: it.id, qty: q, rate, taxable, gst_rate: gr };
      if (intra) { ln.cgst = r2(taxable * gr / 200); ln.sgst = ln.cgst; ln.igst = 0; } else { ln.igst = r2(taxable * gr / 100); ln.cgst = ln.sgst = 0; }
      lines.push(ln);
    }
    if (!lines.length) return;
    const sum = k => r2(lines.reduce((s, l) => s + l[k], 0));
    const taxable = sum('taxable'), cg = sum('cgst'), sg = sum('sgst'), ig = sum('igst');
    const raw = taxable + cg + sg + ig, total = Math.round(raw);
    const nm = no('SBM', d);
    const b2b = !!c.gstin;
    const s = add({ kind: 'sale', id: 'S' + docs.length, no: nm, date: iso(d), party_id: c.id, place_of_supply: c.state_code, due_date: iso(d + c.terms_days), lines, taxable, cgst: cg, sgst: sg, igst: ig, round_off: r2(total - raw), total, salesperson: c.salesperson, cash: c.beh === 'cash' });
    if (b2b) { s.irn = hex(64); s.ack_no = '1125' + ri(10000000, 99999999) + ri(1000, 9999); }
    if (total > 50000) { s.ewb = '3' + ri(10000000, 99999999) + ri(100, 999); s.vehicle = pick(['MH12', 'MH14', 'MH42']) + ' ' + AL[ri(0, 23)] + AL[ri(0, 23)] + ' ' + ri(1000, 9999); }
    const g = G(gm(d)).o; g.c += cg; g.s += sg; g.i += ig;
    if (c.beh === 'cash') { cash += total; return; }
    openBills.R.push({ no: nm, party: c.id, amt: total, paid: 0, due: d + c.terms_days });
    if (b2b && chance(0.022)) creditNote(d + ri(3, 15), s, c);
    scheduleReceipt(c, nm, d + c.terms_days);
  }
  function hex(n) { let s = ''; for (let i = 0; i < n; i++) s += '0123456789abcdef'[ri(0, 15)]; return s; }
  function creditNote(d, s, c) {
    on(d, day => {
      const ln = pick(s.lines); const q = Math.max(1, Math.round(ln.qty * (0.2 + R() * 0.4)));
      const taxable = r2(q * ln.rate);
      const l2 = { item_id: ln.item_id, qty: q, rate: ln.rate, taxable, gst_rate: ln.gst_rate, cgst: ln.cgst ? r2(taxable * ln.gst_rate / 200) : 0, sgst: ln.sgst ? r2(taxable * ln.gst_rate / 200) : 0, igst: ln.igst ? r2(taxable * ln.gst_rate / 100) : 0 };
      const raw = taxable + l2.cgst + l2.sgst + l2.igst, total = Math.round(raw);
      stock[ln.item_id].q += q;
      add({ kind: 'credit_note', id: 'CN' + docs.length, no: no('CN', day), date: iso(day), party_id: c.id, against_no: s.no, against_date: s.date, place_of_supply: c.state_code, reason: pick(['Breakage in transit', 'Wrong shade supplied', 'Excess quantity returned', 'Rate difference']), lines: [l2], taxable, cgst: l2.cgst, sgst: l2.sgst, igst: l2.igst, round_off: r2(total - raw), total });
      const g = G(gm(day)).o; g.c -= l2.cgst; g.s -= l2.sgst; g.i -= l2.igst;
      const b = openBills.R.find(x => x.no === s.no); if (b) b.paid += total;
    });
  }
  function purchase(d, sup, its) {
    const intra = sup.state_code === '27';
    const lines = its.map(([it, q]) => {
      const gr = gstRate(it, d);
      const rate = r2(it.cost * priceDrift(d) * (d < RATECUT && it.old_gst_rate > it.gst_rate ? 0.985 : 1));
      const taxable = r2(q * rate);
      const ln = { item_id: it.id, qty: q, rate, taxable, gst_rate: gr };
      if (intra) { ln.cgst = r2(taxable * gr / 200); ln.sgst = ln.cgst; ln.igst = 0; } else { ln.igst = r2(taxable * gr / 100); ln.cgst = ln.sgst = 0; }
      return ln;
    });
    const sum = k => r2(lines.reduce((s, l) => s + l[k], 0));
    const taxable = sum('taxable'), cg = sum('cgst'), sg = sum('sgst'), ig = sum('igst');
    const raw = taxable + cg + sg + ig, total = Math.round(raw);
    const bno = `${sup.name.replace(/[^A-Z]/g, '').slice(0, 3) || 'INV'}/${fyOf(d)}/${ri(100, 9999)}`;
    const p = add({ kind: 'purchase', id: 'P' + docs.length, no: no('PUR', d), supplier_bill_no: bno, date: iso(d), party_id: sup.id, place_of_supply: '27', due_date: iso(d + sup.terms_days), lines, taxable, cgst: cg, sgst: sg, igst: ig, round_off: r2(total - raw), total });
    openBills.P.push({ no: bno, party: sup.id, amt: total, paid: 0, due: d + sup.terms_days, date: d });
    schedulePayment(sup, bno, d);
    to2B(d, sup, bno, taxable, cg, sg, ig);
    return p;
  }
  function to2B(d, sup, bno, taxable, cg, sg, ig) {
    const m0 = gm(d); let lag = 0;
    if (!chance(sup.rel || 0.95)) lag = chance(0.8) ? 1 : 2;
    if (chance(0.012)) lag = 99; // never filed
    const mm = lag === 99 ? null : addMonths(m0, lag);
    let tx = taxable, c = cg, s = sg, i = ig;
    if (chance(0.03)) { const f = 1 + (R() < 0.5 ? -1 : 1) * (0.01 + R() * 0.05); tx = r2(taxable * f); c = r2(cg * f); s = r2(sg * f); i = r2(ig * f); }
    twoB.push({ m: mm, bm: m0, sup: sup.id, bill: bno, date: iso(d), tx, c, s, i, booked: { tx: taxable, c: cg, s: sg, i: ig } });
  }
  function addMonths(m, k) { let y = +m.slice(0, 4), mo = +m.slice(5, 7) + k; while (mo > 12) { mo -= 12; y++; } return `${y}-${String(mo).padStart(2, '0')}`; }
  function expense(d, partyId, ledger, amount, opt = {}) {
    const p = parties[partyId]; const gst = opt.gst || 0;
    const cg = gst ? r2(amount * gst / 200) : 0;
    const tds = opt.tds ? Math.round(amount * opt.tds.rate / 100) : 0;
    const total = r2(amount + 2 * cg);
    const entries = [{ ledger_id: ledger, dr: r2(amount), cr: 0 }];
    if (cg) { entries.push({ ledger_id: 'ICGST', dr: cg, cr: 0 }, { ledger_id: 'ISGST', dr: cg, cr: 0 }); }
    if (tds) entries.push({ ledger_id: 'TDSP', dr: 0, cr: tds });
    entries.push({ ledger_id: 'CRED', dr: 0, cr: r2(total - tds), party_id: partyId });
    const bno = opt.bill || `${partyId}-${iso(d).replace(/-/g, '').slice(2)}`;
    const v = add({ kind: 'voucher', vtype: 'expense', id: 'V' + docs.length, no: no('EXP', d), date: iso(d), party_id: partyId, supplier_bill_no: bno, narration: opt.nar || '', entries, tds: tds ? { section: opt.tds.sec, old_section: opt.tds.old, nature: opt.tds.nature, rate: opt.tds.rate, base: r2(amount), amount: tds } : null, gst: cg ? { taxable: r2(amount), cgst: cg, sgst: cg } : null });
    if (tds) { const m = gm(d); monthTds[m] = (monthTds[m] || 0) + tds; }
    if (cg && p.gstin) to2B(d, p, bno, r2(amount), cg, cg, 0);
    openBills.P.push({ no: bno, party: partyId, amt: r2(total - tds), paid: 0, due: d + (opt.payIn || 0), date: d });
    const payD = d + (opt.payIn || 0);
    on(payD, day => { const b = openBills.P.find(x => x.no === bno && x.party === partyId); if (!b || b.amt - b.paid < 1) return; const due = r2(b.amt - b.paid); b.paid += due; bank -= due; add({ kind: 'payment', id: 'PM' + docs.length, no: no('PMT', day), date: iso(day), party_id: partyId, account: 'HDFC', amount: due, discount: 0, mode: 'NEFT', cleared_on: iso(day), allocations: [{ bill_no: bno, amount: due }] }); });
    return v;
  }
  const jv = (d, vtype, nar, entries, extra) => { const v = add(Object.assign({ kind: 'voucher', vtype, id: 'V' + docs.length, no: no(vtype === 'contra' ? 'CTR' : 'JV', d), date: iso(d), narration: nar, entries: entries.map(e => ({ ledger_id: e[0], dr: r2(e[1]), cr: r2(e[2]), party_id: e[3] || null })) }, extra || {})); return v; };

  // P&L to date for the generator (used for advance tax and the year-end provision)
  function pbtFY(fyStartD, d) {
    let inc = 0, exp = 0;
    const isPL = { SALES_L: 1, SALES_I: 1, SRET: 1, DISCR: 1 };
    for (const x of docs) {
      if (!x.date) continue; const xd = nd(x.date); if (xd < fyStartD || xd > d) continue;
      if (x.kind === 'sale') inc += x.taxable; else if (x.kind === 'credit_note') inc -= x.taxable;
      else if (x.kind === 'purchase') exp += x.taxable;
      else if (x.kind === 'receipt') exp += x.discount || 0; else if (x.kind === 'payment') inc += x.discount || 0;
      else if (x.kind === 'voucher') for (const e of x.entries) { const l = e.ledger_id; if (['PUR', 'SAL', 'WELF', 'INT', 'VINT', 'DEPR', 'RENT', 'POWER', 'TEL', 'PROF', 'TRANS', 'COMM', 'REP', 'OFF', 'ADV', 'BANKC', 'DISCA', 'ROUND'].includes(l)) exp += e.dr - e.cr; else if (isPL[l]) inc += e.cr - e.dr; }
    }
    // stock change at generator's standard cost
    const sv = items.reduce((s, i) => s + stock[i.id].q * i.cost, 0);
    return inc - exp + (sv - opInv);
  }
  let advPaid = { '25-26': 0, '26-27': 0 };
  let fy2526Tax = 0;

  /* ---------- day loop ---------- */
  let monthSalesTaxable = 0;
  for (let d = START; d <= LAST; d++) {
    const dt = new Date(d * DAYMS), mo = dt.getUTCMonth() + 1, dom = dt.getUTCDate(), dow = dt.getUTCDay();
    const eom = new Date((d + 1) * DAYMS).getUTCDate() === 1;
    (events[d] || []).forEach(f => f(d));
    // monthly fixed vouchers
    if (dom === 1) {
      expense(d, 'E1', 'RENT', d >= dn(2026, 4, 1) ? 132000 : 125000, { tds: { sec: '393(1), rent', old: '194I', nature: 'Rent of godown', rate: 10 }, nar: 'Godown rent, Wagholi yard and Hadapsar godown', payIn: 2 });
    }
    if (dom === 3) expense(d, 'E2', 'PROF', 45000, { gst: 18, tds: { sec: '393(1), professional fees', old: '194J', nature: 'Fees for professional services', rate: 10 }, nar: 'Monthly accounting and GST filing retainer', payIn: 12 });
    if (dom === 5) { const i = r2(vl * 0.095 / 12), pr = r2(Math.min(vl, 22400 - i)); vl -= pr; bank -= (i + pr); if (pr > 0) jv(d, 'payment', 'Vehicle loan EMI, HDFC', [['VINT', i, 0], ['VL', pr, 0], ['HDFC', 0, r2(i + pr)]]); }
    if (dom === 10) expense(d, 'E5', 'POWER', ri(36000, 56000) * (mo >= 4 && mo <= 6 ? 1.15 : 1), { nar: 'Electricity, both premises', payIn: 4 });
    if (dom === 12) expense(d, 'E6', 'TEL', 6200, { gst: 18, nar: 'Leased line and mobiles', payIn: 6 });
    if (dom === 15 && [1, 4, 7, 10].includes(mo)) expense(d, 'E8', 'ADV', 60000, { gst: 18, tds: { sec: '393(1), contractor', old: '194C', nature: 'Payment to contractor (advertising)', rate: 2 }, nar: 'Hoardings at Hadapsar and Wagholi', payIn: 20 });
    if ([8, 22].includes(dom) && chance(0.7)) { const a = ri(6000, 42000); expense(d, 'E7', 'REP', a, { gst: 18, tds: a >= 30000 ? { sec: '393(1), contractor', old: '194C', nature: 'Payment to contractor (repairs)', rate: 1 } : null, nar: pick(['Forklift and truck servicing', 'Shed roof repair', 'Racking repair', 'Weighbridge calibration']), payIn: 10 }); }
    if (dow === 6 && chance(0.6)) { const a = ri(1800, 9500); cash -= a; jv(d, 'payment', pick(['Tea, water and pantry', 'Stationery and courier', 'Hamali for unloading', 'Staff lunch, stock count']), [[pick(['OFF', 'WELF']), a, 0], ['CASH', 0, a]]); }
    if (d === dn(2026, 8, 12)) expense(d, 'E9', 'PLANT', 640000, { gst: 18, nar: 'Battery forklift, 2 tonne', payIn: 10, bill: 'MMH/26-27/0412' });
    if (eom) {
      const sal = d >= dn(2026, 4, 1) ? 356000 : 331000; bank -= sal; jv(d, 'payment', `Salaries for ${iso(d).slice(0, 7)}, 13 staff`, [['SAL', sal, 0], ['HDFC', 0, sal]]);
      const ci = r2(cc * 0.1025 / 12); cc += ci; jv(d, 'journal', 'Interest on SBI cash credit at 10.25%', [['INT', ci, 0], ['CC', 0, ci]]);
      const bcg = ri(900, 2800); bank -= bcg; jv(d, 'payment', 'Bank charges, HDFC', [['BANKC', bcg, 0], ['HDFC', 0, bcg]]);
      const dep = r2(600000 * 0.1 / 12 + 300000 * 0.3167 / 12 + 2700000 * 0.15 / 12 + (d > dn(2026, 8, 12) ? 640000 * 0.15 / 12 : 0));
      jv(d, 'journal', 'Depreciation for the month', [['DEPR', dep, 0], ['ACCDEP', 0, dep]]);
      const tr = Math.round(monthSalesTaxable * 0.0085);
      if (tr > 0) expense(d, 'E3', 'TRANS', tr, { tds: { sec: '393(1), contractor', old: '194C', nature: 'Payment to contractor (transport)', rate: 2 }, nar: 'Delivery trips for the month', payIn: 18 });
      const cm = Math.round(monthSalesTaxable * 0.004);
      if (cm > 0) expense(d, 'E4', 'COMM', cm, { tds: { sec: '393(1), commission', old: '194H', nature: 'Commission or brokerage', rate: 2 }, nar: 'Sales commission, Satara and Nashik', payIn: 15 });
      monthSalesTaxable = 0;
    }
    // sales
    if (!(dow === 0 && chance(0.6))) {
      const growth = d >= dn(2026, 4, 1) ? 1.15 : 1;
      const festive = (d >= dn(2025, 10, 20) && d <= dn(2025, 10, 23)) || (d >= dn(2026, 11, 8) && d <= dn(2026, 11, 11)) ? 0.2 : 1;
      const n = pois(6.4 * SEASON[mo] * growth * festive * (dow === 0 ? 0.4 : 1));
      for (let k = 0; k < n; k++) { const c = wpick(CUSTS, x => x.size); const before = docs.length; sale(d, c); if (docs.length > before && docs[docs.length - 1].kind === 'sale') monthSalesTaxable += docs[docs.length - 1].taxable; }
    }
    // reorder
    const orders = {};
    items.forEach(it => { const s = stock[it.id]; if (s.pend || s.q >= it.reorder || it.w < 0.3) return; let q = it.max_qty - s.q; q = it.unit === 'Kg' ? Math.ceil(q / 1000) * 1000 : Math.ceil(q); s.pend = q; (orders[it.supplier_id] = orders[it.supplier_id] || []).push([it, q]); });
    Object.entries(orders).forEach(([sid, its]) => { const sup = parties[sid]; const lead = sup.state_code === '27' ? ri(1, 4) : ri(4, 8); on(d + lead, day => { its.forEach(([it, q]) => { stock[it.id].q += q; stock[it.id].pend = 0; }); purchase(day, sup, its); }); });
    // cash and bank housekeeping
    if (cash > 150000) { const a = Math.round((cash - 40000) / 1000) * 1000; cash -= a; bank += a; jv(d, 'contra', 'Cash deposited in HDFC', [['HDFC', a, 0], ['CASH', 0, a]], { mode: 'Cash deposit', cleared_on: iso(d + 1) }); }
    if (bank < 300000) { const a = Math.round((900000 - bank) / 10000) * 10000; bank += a; cc += a; jv(d, 'contra', 'Transfer from SBI CC to HDFC', [['HDFC', a, 0], ['CC', 0, a]], { mode: 'Transfer', cleared_on: iso(d) }); }
    else if (bank > 2600000 && cc > 0) { const a = Math.min(cc, Math.round((bank - 1300000) / 10000) * 10000); bank -= a; cc -= a; jv(d, 'contra', 'Repaid SBI cash credit', [['CC', a, 0], ['HDFC', 0, a]], { mode: 'Transfer', cleared_on: iso(d) }); }
    // GST: monthly settlement on the 20th for last month (Nov 2026 is still open)
    if (dom === 20) settleGst(d, addMonths(gm(d), -1));
    // TDS deposit on the 7th (March: 30 April)
    if (dom === 7 || (mo === 4 && dom === 30)) {
      const m = addMonths(gm(d), -1); if (!(mo === 4 && dom === 7)) { const mm = mo === 4 && dom === 30 ? addMonths(gm(d), -1) : m; const amt = monthTds[mm]; if (amt) { const late = mm === '2026-01' ? 2 : 0; const pd = d + late; on(pd, day => { bank -= amt; jv(day, 'payment', `TDS for ${mm} deposited`, [['TDSP', amt, 0], ['HDFC', 0, amt]], { tds_month: mm, challan: `0510308/${iso(day).split('-').reverse().join('')}/${ri(10000, 99999)}` }); }); delete monthTds[mm]; } }
    }
    // advance tax
    const fyS = mo >= 4 ? dn(dt.getUTCFullYear(), 4, 1) : dn(dt.getUTCFullYear() - 1, 4, 1);
    const fyk = fyOf(d);
    if (dom === 15 && [6, 9, 12, 3].includes(mo)) {
      const elapsed = (d - fyS) / 365, est = Math.max(0, pbtFY(fyS, d) / Math.max(elapsed, 0.2)) * 0.25168;
      const cum = { 6: 0.15, 9: 0.45, 12: 0.75, 3: 1 }[mo];
      const due = Math.max(0, Math.round((est * cum - advPaid[fyk]) / 100) * 100);
      if (due > 0) { advPaid[fyk] += due; bank -= due; jv(d, 'payment', `Advance tax, ${fyk}, instalment by 15 ${['', '', '', 'Mar', '', '', 'Jun', '', '', 'Sep', '', '', 'Dec'][mo]}`, [['ADVT', due, 0], ['HDFC', 0, due]], { challan: `ITNS 280 / ${ri(10000, 99999)}` }); }
    }
    if (d === dn(2026, 3, 31)) { fy2526Tax = Math.round(Math.max(0, pbtFY(START, d)) * 0.25168); jv(d, 'journal', 'Provision for income tax, FY 2025-26', [['TAX', fy2526Tax, 0], ['PROV', 0, fy2526Tax]]); }
    if (d === dn(2026, 7, 25)) { const bal = fy2526Tax - advPaid['25-26']; const ent = [['PROV', fy2526Tax, 0], ['ADVT', 0, advPaid['25-26']]]; if (bal > 0) { ent.push(['HDFC', 0, bal]); bank -= bal; } else ent.push(['ADVT', -bal, 0]); jv(d, 'journal', 'Self-assessment tax and set-off of advance tax, FY 2025-26', ent); }
  }
  function settleGst(d, m) {
    const g = monthGst[m]; if (!g) return;
    // ITC available this month = 2B lines for m
    const av = { c: 0, s: 0, i: 0 }; twoB.filter(x => x.m === m).forEach(x => { av.c += Math.min(x.c, x.booked.c); av.s += Math.min(x.s, x.booked.s); av.i += Math.min(x.i, x.booked.i); });
    const cr = { c: ecl.c + av.c, s: ecl.s + av.s, i: ecl.i + av.i };
    const out = { c: r2(g.o.c), s: r2(g.o.s), i: r2(g.o.i) };
    const u = { ii: 0, ic: 0, is: 0, cc: 0, ci: 0, ss: 0, si: 0 };
    let o = Object.assign({}, out);
    u.ii = Math.min(cr.i, o.i); o.i -= u.ii; cr.i -= u.ii;
    u.ic = Math.min(cr.i, o.c); o.c -= u.ic; cr.i -= u.ic;
    u.is = Math.min(cr.i, o.s); o.s -= u.is; cr.i -= u.is;
    u.cc = Math.min(cr.c, o.c); o.c -= u.cc; cr.c -= u.cc;
    u.ci = Math.min(cr.c, o.i); o.i -= u.ci; cr.c -= u.ci;
    u.ss = Math.min(cr.s, o.s); o.s -= u.ss; cr.s -= u.ss;
    u.si = Math.min(cr.s, o.i); o.i -= u.si; cr.s -= u.si;
    ecl = { c: r2(cr.c), s: r2(cr.s), i: r2(cr.i) };
    const cashPay = { c: r2(o.c), s: r2(o.s), i: r2(o.i) };
    const late = m === '2025-08' ? 2 : 0;
    const interest = late ? Math.round((cashPay.c + cashPay.s + cashPay.i) * 0.18 * late / 365) : 0;
    const used = { c: r2(u.cc + u.ci), s: r2(u.ss + u.si), i: r2(u.ii + u.ic + u.is) };
    const totCash = r2(cashPay.c + cashPay.s + cashPay.i + interest);
    const pd = d + late;
    bank -= totCash;
    const ent = [['OCGST', out.c, 0], ['OSGST', out.s, 0], ['OIGST', out.i, 0], ['ICGST', 0, used.c], ['ISGST', 0, used.s], ['IIGST', 0, used.i], ['HDFC', 0, totCash]];
    if (interest) ent.push(['INT', interest, 0]);
    jv(pd, 'payment', `GST for ${m}: set-off and cash payment`, ent.filter(e => e[1] || e[2]), { gst_month: m });
    add({ kind: 'gst_return', id: 'GR' + m, period: m, gstr1_filed: iso(d - 20 + 11 - ri(0, 2)), gstr3b_filed: iso(pd), arn1: 'AA27' + m.replace('-', '').slice(2) + ri(1000000, 9999999), arn3b: 'AA27' + m.replace('-', '').slice(2) + ri(1000000, 9999999), outward: out, itc_available: { c: r2(av.c), s: r2(av.s), i: r2(av.i) }, itc_used: used, cash: cashPay, interest, late_fee: late ? 100 : 0, ecl_closing: Object.assign({}, ecl) });
  }
  // supplier invoices that appear in 2B but are not in the books
  [['2026-06', 'S13', 'GHT/26-27/1188', 18400], ['2026-09', 'S4', 'EBB/26-27/0761', 42600], ['2026-10', 'S10', 'FP/26-27/3321', 9800], ['2026-11', 'S12', 'SPI/26-27/2207', 67250], ['2026-11', 'S6', 'BSS/26-27/0457', 21600]].forEach(([m, s, b, tx]) => {
    const sup = parties[s]; const intra = sup.state_code === '27'; const gr = s === 'S4' || s === 'S6' ? 5 : 18;
    twoB.push({ m, bm: null, sup: s, bill: b, date: m + '-' + String(ri(5, 26)).padStart(2, '0'), tx, c: intra ? r2(tx * gr / 200) : 0, s: intra ? r2(tx * gr / 200) : 0, i: intra ? 0 : r2(tx * gr / 100), booked: null });
  });
  twoB.filter(x => x.m && x.m <= '2026-11').forEach((x, i) => add({ kind: 'gstr2b', id: '2B' + i, period: x.m, party_id: x.sup, gstin: parties[x.sup].gstin, bill_no: x.bill, date: x.date, taxable: x.tx, cgst: x.c, sgst: x.s, igst: x.i }));
  // audit trail entries (edits after save)
  const editable = docs.filter(x => ['sale', 'purchase', 'receipt', 'payment', 'voucher'].includes(x.kind) && x.date >= '2025-04-01');
  const USERS = ['Manas (owner)', 'Sneha (accounts)', 'Rohit (billing)', 'Kavita (billing)'];
  for (let k = 0; k < 140; k++) {
    const x = pick(editable); const d0 = nd(x.date) + (chance(0.8) ? 0 : ri(1, 9)); const t = `${String(ri(9, 19)).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}`;
    let what, from, to;
    if (x.kind === 'sale' || x.kind === 'purchase') { const ln = pick(x.lines); const r = pick(['rate', 'qty', 'narration', 'vehicle']); if (r === 'rate') { what = 'Rate, ' + items.find(i => i.id === ln.item_id).name; from = r2(ln.rate * 1.02).toFixed(2); to = ln.rate.toFixed(2); } else if (r === 'qty') { what = 'Quantity, ' + items.find(i => i.id === ln.item_id).name; from = String(ln.qty + ri(1, 5)); to = String(ln.qty); } else if (r === 'vehicle') { what = 'Vehicle number'; from = 'MH12 AB 1234'; to = x.vehicle || 'MH12 KT 4471'; } else { what = 'Narration'; from = '(blank)'; to = 'Delivered to site'; } }
    else { what = pick(['Narration', 'Payment mode', 'Bank date']); from = pick(['NEFT', '(blank)', iso(d0 - 1)]); to = pick(['RTGS', 'As per bank statement', iso(d0)]); }
    add({ kind: 'audit', id: 'AU' + k, at: `${iso(d0)} ${t}`, user: pick(USERS), action: chance(0.04) ? 'Deleted' : 'Altered', doc_kind: x.kind, doc_no: x.no, field: what, from, to, after_filing: x.kind === 'sale' && chance(0.15) });
  }
  return docs;
}
/* Numera report engine. Reads docs (the sample, or the app's own database) and derives
   postings, stock, bills and GST. Accepts both the reports doc shape and the accounting
   module's voucher shape (bills[], bank.bankDate, optional, memo, revUntil, ledger.ob). */
const SCH3 = { cap: 'Share capital', res: 'Other equity', loan: 'Long-term borrowings', sec: 'Long-term borrowings', uns: 'Long-term borrowings', bod: 'Short-term borrowings', cl: 'Other current liabilities', dt: 'Other current liabilities', prov: 'Short-term provisions', sc: 'Trade payables', susp: 'Other current liabilities', br: 'Other current liabilities', fa: 'Property, plant and equipment', inv: 'Non-current investments', ca: 'Other current assets', bank: 'Cash and cash equivalents', cash: 'Cash and cash equivalents', dep: 'Long-term loans and advances', la: 'Short-term loans and advances', stock: 'Inventories', sd: 'Trade receivables', misc: 'Other non-current assets', sales: 'Revenue from operations', di: 'Revenue from operations', ii: 'Other income', pur: 'Purchases of stock-in-trade', de: 'Other expenses', ie: 'Other expenses' };
const HEAD_NAT = { 'Share capital': 'Q', 'Other equity': 'Q', 'Long-term borrowings': 'L', 'Short-term borrowings': 'L', 'Trade payables': 'L', 'Other current liabilities': 'L', 'Short-term provisions': 'L', 'Property, plant and equipment': 'A', 'Non-current investments': 'A', 'Long-term loans and advances': 'A', 'Other non-current assets': 'A', Inventories: 'A', 'Trade receivables': 'A', 'Cash and cash equivalents': 'A', 'Short-term loans and advances': 'A', 'Other current assets': 'A', 'Revenue from operations': 'I', 'Other income': 'I', 'Purchases of stock-in-trade': 'X', 'Employee benefits expense': 'X', 'Finance costs': 'X', 'Depreciation and amortisation': 'X', 'Other expenses': 'X', 'Tax expense': 'X' };

function Book(docs) {
  const B = { docs, L: {}, parties: {}, items: {}, P: [], V: [], sales: [], purchases: [], notes: [], bills: [], mv: {}, twoB: [], returns: [], audit: [], byA: {}, errors: [] };
  const prof = docs.find(d => d.kind === 'profile') || { name: 'Your company', state_code: '27', tax_rate: 25.168, books_from: '2025-04-01', today: iso(Math.floor(Date.now() / DAYMS)) };
  B.profile = prof;
  B.START = nd(prof.books_from); B.TODAY = nd(prof.today); B.taxRate = (prof.tax_rate || 25.168) / 100;
  for (const d of docs) {
    if (d.kind === 'ledger') {
      const sch3 = d.sch3 || SCH3[d.group] || 'Other current liabilities';
      B.L[d.id] = { id: d.id, name: d.name, group: d.group, sch3, nat: d.nat || HEAD_NAT[sch3] || 'L' };
      if (d.group === 'sd' || d.group === 'sc') B.parties[d.id] = B.parties[d.id] || { id: d.id, name: d.name, type: d.group === 'sd' ? 'customer' : 'supplier', gstin: d.gstin, state_code: (d.gstin || '').slice(0, 2) || '27', terms_days: d.creditDays || 0 };
    } else if (d.kind === 'party') B.parties[d.id] = d;
    else if (d.kind === 'item') { B.items[d.id] = d; B.mv[d.id] = []; }
  }
  const need = (id, name, sch3) => { if (!B.L[id]) B.L[id] = { id, name, group: '', sch3, nat: HEAD_NAT[sch3] }; };
  need('DEBT', 'Sundry debtors', 'Trade receivables'); need('CRED', 'Sundry creditors', 'Trade payables'); need('ROUND', 'Round off', 'Other expenses');
  ['SALES_L', 'SALES_I', 'SRET', 'PUR', 'OCGST', 'OSGST', 'OIGST', 'ICGST', 'ISGST', 'IIGST', 'HDFC', 'CASH', 'DISCA', 'DISCR'].forEach(k => need(k, k, { SALES_L: 'Revenue from operations', SALES_I: 'Revenue from operations', SRET: 'Revenue from operations', PUR: 'Purchases of stock-in-trade', DISCA: 'Other expenses', DISCR: 'Other income', HDFC: 'Cash and cash equivalents', CASH: 'Cash and cash equivalents' }[k] || (k[0] === 'O' ? 'Other current liabilities' : 'Short-term loans and advances')));

  for (const d of docs) { if (d.kind === 'gst_return') B.returns.push(d); else if (d.kind === 'audit') B.audit.push(d); }
  const sorted = docs.filter(d => d.date || d.kind === 'opening_bill').map((d, i) => [d, i]).sort((a, b) => (a[0].date || '').localeCompare(b[0].date || '') || a[1] - b[1]).map(x => x[0]);
  const intraOf = d => (d.place_of_supply || B.parties[d.party_id]?.state_code || prof.state_code) === prof.state_code;
  const billIdx = {};
  const pool = {};
  const newBill = (side, party, no, date, due, amt, src) => { const b = { side, party, no, d: date, due, amt, allocs: [], src }; B.bills.push(b); billIdx[side + '|' + party + '|' + no] = b; billIdx[side + '|*|' + no] = b; const k = side + '|' + party; if (pool[k] > 0.005) { const x = Math.min(pool[k], amt); b.allocs.push({ d: date, amt: r2(x), kind: 'Advance adjusted' }); pool[k] = r2(pool[k] - x); } return b; };
  const fifo = (side, party, d, amt, kind) => { let left = +amt || 0; for (const b of B.bills) { if (left <= 0.005) break; if (b.side !== side || b.party !== party || b.d > d) continue; const open = b.amt - b.allocs.reduce((t, a) => t + a.amt, 0); if (open <= 0.005) continue; const x = Math.min(open, left); b.allocs.push({ d, amt: r2(x), kind }); left -= x; } const k = side + '|' + party; if (left > 0.005) pool[k] = r2((pool[k] || 0) + left); };
  const alloc = (side, party, no, d, amt, kind) => { const b = billIdx[side + '|' + party + '|' + no] || billIdx[side + '|*|' + no]; if (b) b.allocs.push({ d, amt, kind }); };

  function voucher(doc, d, type, lines, extra) {
    const v = Object.assign({ id: B.V.length, d, type, no: doc.no || doc.id, doc, party: doc.party_id || null, nar: doc.narration || '', lines: [] }, extra || {});
    let s = 0;
    for (const l of lines) {
      if (!l) continue; const amt = r2(l.amt); if (Math.abs(amt) < 0.005) continue;
      if (!B.L[l.a]) need(l.a, l.a, 'Other current liabilities');
      const p = { d, v: v.id, a: l.a, dr: amt > 0 ? amt : 0, cr: amt < 0 ? -amt : 0, pt: l.pt || null, u: v.until || 0, clr: l.clr };
      s += amt; B.P.push(p); v.lines.push(p);
    }
    if (Math.abs(s) > 0.02) B.errors.push(`${type} ${v.no} out by ${s.toFixed(2)}`);
    v.amount = r2(v.lines.reduce((t, p) => t + p.dr, 0));
    B.V.push(v); return v;
  }
  const mvIn = (it, d, q, rate, ref) => { const m = B.mv[it]; if (!m) return; const last = m[m.length - 1] || { bal: 0, avg: rate }; const bal = last.bal + q; const avg = bal > 0 ? (Math.max(last.bal, 0) * last.avg + q * rate) / Math.max(bal, 1e-9) : rate; m.push({ d, q, rate, bal, avg, ref }); };
  const mvOut = (it, d, q, ref) => { const m = B.mv[it]; if (!m) return 0; const last = m[m.length - 1] || { bal: 0, avg: B.items[it].cost || 0 }; m.push({ d, q: -q, rate: last.avg, bal: last.bal - q, avg: last.avg, ref }); return last.avg; };
  for (const it of Object.values(B.items)) if (it.opening_qty) B.mv[it.id].push({ d: B.START - 1, q: it.opening_qty, rate: it.opening_rate, bal: it.opening_qty, avg: it.opening_rate, ref: 'Opening' });
  for (const l of docs.filter(d => d.kind === 'ledger' && d.ob)) voucher({ no: 'Opening', narration: 'Opening balance' }, B.START - 1, 'Opening', [{ a: l.id, amt: l.ob }]);

  for (const doc of sorted) {
    if (doc.optional || doc.vtype === 'memo') continue;
    const d = nd(doc.date);
    const tx = doc.taxable, cg = doc.cgst || 0, sg = doc.sgst || 0, ig = doc.igst || 0, ro = doc.round_off || 0;
    switch (doc.kind) {
      case 'opening_bill': newBill(doc.side, doc.party_id, doc.no, d, nd(doc.due_date), doc.amount, doc); break;
      case 'sale': {
        const intra = intraOf(doc);
        const v = doc.nopost ? { id: null } : voucher(doc, d, 'Sales', [{ a: doc.cash ? 'CASH' : 'DEBT', amt: doc.total, pt: doc.party_id }, { a: intra ? 'SALES_L' : 'SALES_I', amt: -tx }, { a: 'OCGST', amt: -cg }, { a: 'OSGST', amt: -sg }, { a: 'OIGST', amt: -ig }, { a: 'ROUND', amt: -ro }]);
        let cost = 0; const ls = doc.lines.map(l => { const c = mvOut(l.item_id, d, l.qty, doc.no); cost += c * l.qty; return Object.assign({}, l, { cost: r2(c * l.qty) }); });
        const s = { id: doc.id, v: v.id, no: doc.no, d, party: doc.party_id, intra, b2b: !!(B.parties[doc.party_id] || {}).gstin, tx, cg, sg, ig, total: doc.total, cost: r2(cost), lines: ls, due: doc.due_date ? nd(doc.due_date) : d, rep: doc.salesperson || '', irn: doc.irn, ack: doc.ack_no, ewb: doc.ewb, vehicle: doc.vehicle, pos: doc.place_of_supply, cash: !!doc.cash };
        B.sales.push(s);
        if (!doc.cash && !doc.nopost) newBill('R', doc.party_id, doc.no, d, s.due, doc.total, s);
        break;
      }
      case 'purchase': {
        const intra = intraOf(doc);
        const v = doc.nopost ? { id: null } : voucher(doc, d, 'Purchase', [{ a: 'PUR', amt: tx }, { a: 'ICGST', amt: cg }, { a: 'ISGST', amt: sg }, { a: 'IIGST', amt: ig }, { a: 'ROUND', amt: ro }, { a: 'CRED', amt: -doc.total, pt: doc.party_id }]);
        doc.lines.forEach(l => mvIn(l.item_id, d, l.qty, l.rate, doc.no));
        const p = { id: doc.id, v: v.id, no: doc.no, bill: doc.supplier_bill_no, d, party: doc.party_id, intra, tx, cg, sg, ig, total: doc.total, lines: doc.lines, due: doc.due_date ? nd(doc.due_date) : d };
        B.purchases.push(p);
        if (!doc.nopost) newBill('P', doc.party_id, doc.supplier_bill_no || doc.no, d, p.due, doc.total, p);
        break;
      }
      case 'credit_note': case 'debit_note': {
        const cn = doc.kind === 'credit_note';
        const v = doc.nopost ? { id: null } : cn ? voucher(doc, d, 'Credit note', [{ a: 'SRET', amt: tx }, { a: 'OCGST', amt: cg }, { a: 'OSGST', amt: sg }, { a: 'OIGST', amt: ig }, { a: 'ROUND', amt: ro }, { a: 'DEBT', amt: -doc.total, pt: doc.party_id }])
          : voucher(doc, d, 'Debit note', [{ a: 'CRED', amt: doc.total, pt: doc.party_id }, { a: 'PUR', amt: -tx }, { a: 'ICGST', amt: -cg }, { a: 'ISGST', amt: -sg }, { a: 'IIGST', amt: -ig }, { a: 'ROUND', amt: -ro }]);
        doc.lines.forEach(l => cn ? mvIn(l.item_id, d, l.qty, (B.mv[l.item_id] || []).slice(-1)[0]?.avg || l.rate * 0.88, doc.no) : mvOut(l.item_id, d, l.qty, doc.no));
        B.notes.push({ id: doc.id, v: v.id, type: cn ? 'Credit note' : 'Debit note', no: doc.no, d, party: doc.party_id, against: doc.against_no, againstD: doc.against_date, reason: doc.reason, tx, cg, sg, ig, total: doc.total, intra: intraOf(doc), lines: doc.lines });
        if (!doc.nopost) alloc(cn ? 'R' : 'P', doc.party_id, doc.against_no, d, doc.total, doc.kind);
        break;
      }
      case 'receipt': case 'payment': {
        const rc = doc.kind === 'receipt'; const acct = doc.account === 'cash' ? 'CASH' : (doc.account || 'HDFC').replace('bank:', ''); const disc = doc.discount || 0; const clr = doc.cleared_on ? nd(doc.cleared_on) : d;
        rc ? voucher(doc, d, 'Receipt', [{ a: acct, amt: doc.amount, clr }, { a: 'DISCA', amt: disc }, { a: 'DEBT', amt: -(doc.amount + disc), pt: doc.party_id }], { mode: doc.mode })
          : voucher(doc, d, 'Payment', [{ a: 'CRED', amt: doc.amount + disc, pt: doc.party_id }, { a: acct, amt: -doc.amount, clr }, { a: 'DISCR', amt: -disc }], { mode: doc.mode });
        (doc.allocations || []).forEach(a => alloc(rc ? 'R' : 'P', doc.party_id, a.bill_no, d, a.amount, doc.kind));
        break;
      }
      case 'voucher': {
        const type = { journal: 'Journal', contra: 'Contra', payment: 'Payment', receipt: 'Receipt', expense: 'Purchase (expense)', opening: 'Opening', sales: 'Sales', purchase: 'Purchase', creditnote: 'Credit note', debitnote: 'Debit note', revjournal: 'Reversing journal' }[doc.vtype] || doc.vtype;
        const clr = doc.cleared_on ? nd(doc.cleared_on) : doc.bank?.bankDate ? nd(doc.bank.bankDate) : d;
        const v = voucher(doc, d, type, doc.entries.map(e => ({ a: e.ledger_id, amt: (e.dr || 0) - (e.cr || 0), pt: e.party_id || (B.parties[e.ledger_id] ? e.ledger_id : null), clr: ['HDFC', 'CC'].includes(e.ledger_id) || B.L[e.ledger_id]?.group === 'bank' ? clr : undefined })), { until: doc.revUntil ? nd(doc.revUntil) : 0, tds: doc.tds, gstMonth: doc.gst_month, tdsMonth: doc.tds_month, challan: doc.challan, mode: doc.mode || doc.bank?.mode });
        if (doc.vtype === 'expense') { const cr = doc.entries.find(e => e.ledger_id === 'CRED'); if (cr) newBill('P', doc.party_id, doc.supplier_bill_no, d, d + 15, cr.cr, v); }
        doc.entries.forEach(e => { const pt = e.party_id || e.ledger_id; const side = e.ledger_id === 'CRED' || B.L[pt]?.group === 'sc' || (e.ledger_id !== 'DEBT' && B.parties[pt]?.type === 'supplier') ? 'P' : 'R'; const opp = side === 'R' ? (e.cr || 0) > 0 : (e.dr || 0) > 0; (e.bills || []).forEach(b => { if (b.t === 'new') newBill(side, pt, b.ref || v.no, d, b.due ? nd(b.due) : d, b.amt, v); else if (b.t === 'agst' && billIdx[side + '|' + pt + '|' + b.ref]) alloc(side, pt, b.ref, d, b.amt, type); else if (opp) fifo(side, pt, d, b.amt, type); }); });
        break;
      }
      case 'gstr2b': B.twoB.push(doc); break;
      case 'gst_return': B.returns.push(doc); break;
      case 'audit': B.audit.push(doc); break;
    }
  }
  const vByExt = {}; B.V.forEach(v => { const x = v.doc && v.doc.ext; if (x && x.id) vByExt[x.id] = v.id; });
  B.sales.concat(B.purchases, B.notes).forEach(s => { if (s.v == null) s.v = vByExt[s.id] != null ? vByExt[s.id] : null; });
  B.P.forEach(p => (B.byA[p.a] = B.byA[p.a] || []).push(p));
  B.saleBy = {}; B.sales.forEach(s => (B.saleBy[s.no] = s));
  B.openingStock = Object.values(B.items).reduce((s, i) => s + (i.opening_qty || 0) * (i.opening_rate || 0), 0);
  if (B.profile.stock_override) B.openingStock = +B.profile.stock_override.open || 0;
  return Object.assign(B, bookFns(B));
}

function bookFns(B) {
  const fyStart = d => { const s = iso(d); let y = +s.slice(0, 4); if (+s.slice(5, 7) < 4) y--; return dn(y, 4, 1); };
  const bal = (a, from, to, pt) => { let s = 0; for (const p of B.byA[a] || []) { if (p.d < from) continue; if (p.d > to) break; if (p.u && to > p.u) continue; if (pt && p.pt !== pt) continue; s += p.dr - p.cr; } return s; };
  const turn = (a, from, to) => { let dr = 0, cr = 0; for (const p of B.byA[a] || []) { if (p.d < from) continue; if (p.d > to) break; if (p.u && to > p.u) continue; dr += p.dr; cr += p.cr; } return [dr, cr]; };
  const itemAt = (id, d) => { const m = B.mv[id] || []; let lo = 0, hi = m.length - 1, r = null; while (lo <= hi) { const mid = (lo + hi) >> 1; if (m[mid].d <= d) { r = m[mid]; lo = mid + 1; } else hi = mid - 1; } return r ? { q: r.bal, avg: r.avg, v: Math.max(0, r.bal) * r.avg } : { q: 0, avg: 0, v: 0 }; };
  const OV = B.profile.stock_override; const stockVal = d => OV ? (d < nd(OV.fy) ? +OV.open || 0 : +OV.close || 0) : d < B.START ? B.openingStock : Object.keys(B.items).reduce((s, id) => s + itemAt(id, d).v, 0);
  const svCache = {}; const SV = d => (svCache[d] ??= stockVal(d));
  const ledgersBy = head => Object.values(B.L).filter(l => l.sch3 === head).map(l => l.id);
  const PL_HEADS = ['Revenue from operations', 'Other income', 'Purchases of stock-in-trade', 'Employee benefits expense', 'Finance costs', 'Depreciation and amortisation', 'Other expenses', 'Tax expense'];
  const isPL = id => PL_HEADS.includes(B.L[id]?.sch3);
  // P&L before tax for a range, with stock change
  const pbtRaw = (from, to) => { let s = 0; for (const id in B.L) if (isPL(id) && B.L[id].sch3 !== 'Tax expense') s -= bal(id, from, to); return s + SV(to) - SV(from - 1); };
  const closings = [...new Set(B.P.filter(p => B.L[p.a]?.sch3 === 'Tax expense' && p.dr > 0).map(p => p.d))];
  const pvCache = {};
  const prov = d => { if (d < B.START || B.profile.no_prov) return 0; if (pvCache[d] != null) return pvCache[d]; const f = fyStart(d); return (pvCache[d] = closings.some(c => c >= f && c <= d) ? 0 : Math.max(0, pbtRaw(f, d)) * B.taxRate); };
  function pnl(from, to) {
    const h = {}; const det = {};
    for (const id in B.L) { if (!isPL(id)) continue; const l = B.L[id]; const v = B.L[id].nat === 'I' ? -bal(id, from, to) : bal(id, from, to); h[l.sch3] = (h[l.sch3] || 0) + v; (det[l.sch3] = det[l.sch3] || []).push([id, v]); }
    const rev = h['Revenue from operations'] || 0, oi = h['Other income'] || 0, pur = h['Purchases of stock-in-trade'] || 0;
    const chg = SV(from - 1) - SV(to);
    const emp = h['Employee benefits expense'] || 0, fin = h['Finance costs'] || 0, dep = h['Depreciation and amortisation'] || 0, oth = h['Other expenses'] || 0;
    const exp = pur + chg + emp + fin + dep + oth; const pbt = rev + oi - exp;
    const tax = (h['Tax expense'] || 0) + prov(to) - prov(from - 1);
    return { rev, oi, inc: rev + oi, pur, chg, emp, fin, dep, oth, exp, pbt, tax, pat: pbt - tax, det, openStock: SV(from - 1), closeStock: SV(to), gp: rev - pur - chg };
  }
  function bs(d) {
    const h = {}; const det = {};
    for (const id in B.L) { const l = B.L[id]; if (isPL(id)) continue; let v = bal(id, B.START - 1, d); if (l.nat !== 'A') v = -v; let head = l.sch3; if (head === 'Trade payables') continue; h[head] = (h[head] || 0) + v; (det[head] = det[head] || []).push([id, v]); }
    { const GO = ['OCGST', 'OSGST', 'OIGST'], GI = ['ICGST', 'ISGST', 'IIGST']; let net = 0; const ls = [];
      GO.forEach(id => { if (!B.L[id]) return; const v = -bal(id, B.START - 1, d); net += v; ls.push([id, v]); h['Other current liabilities'] = (h['Other current liabilities'] || 0) - v; });
      GI.forEach(id => { if (!B.L[id]) return; const v = bal(id, B.START - 1, d); net -= v; ls.push([id, -v]); h['Short-term loans and advances'] = (h['Short-term loans and advances'] || 0) - v; });
      const all = new Set(GO.concat(GI)); ['Other current liabilities', 'Short-term loans and advances'].forEach(k => det[k] && (det[k] = det[k].filter(x => !all.has(x[0]))));
      const head = net >= 0 ? 'Other current liabilities' : 'Short-term loans and advances'; const sg = net >= 0 ? 1 : -1;
      h[head] = (h[head] || 0) + sg * net; (det[head] = det[head] || []).push(...ls.map(([id, v]) => [id, sg * v])); }
    let msme = 0, oth = 0; for (const p of B.byA.CRED || []) { if (p.d > d) break; const pr = B.parties[p.pt]; if (pr?.msme && pr.type !== 'expense' || pr?.msme === 'micro') msme += p.cr - p.dr; else oth += p.cr - p.dr; }
    for (const id in B.L) if (B.L[id].sch3 === 'Trade payables' && id !== 'CRED') oth -= bal(id, B.START - 1, d);
    h['Trade payables, MSME'] = msme; h['Trade payables, others'] = oth;
    let pl = 0; for (const id in B.L) if (isPL(id)) pl -= bal(id, B.START - 1, d);
    const pv = prov(d);
    h['Other equity'] = (h['Other equity'] || 0) + pl + SV(d) - pv;
    h['Short-term provisions'] = (h['Short-term provisions'] || 0) + pv;
    h.Inventories = SV(d);
    const ppeGross = ['FURN', 'COMP', 'VEH', 'PLANT'].reduce((s, a) => s + bal(a, B.START - 1, d), 0) + Object.values(B.L).filter(l => l.group === 'fa').reduce((s, l) => s + bal(l.id, B.START - 1, d), 0);
    const eq = (h['Share capital'] || 0) + h['Other equity'];
    const ncl = h['Long-term borrowings'] || 0;
    const cl = (h['Short-term borrowings'] || 0) + msme + oth + (h['Other current liabilities'] || 0) + h['Short-term provisions'];
    const nca = (h['Property, plant and equipment'] || 0) + (h['Long-term loans and advances'] || 0) + (h['Non-current investments'] || 0) + (h['Other non-current assets'] || 0);
    const ca = h.Inventories + (h['Trade receivables'] || 0) + (h['Cash and cash equivalents'] || 0) + (h['Short-term loans and advances'] || 0) + (h['Other current assets'] || 0);
    return { h, det, eq, ncl, cl, nca, ca, tl: eq + ncl + cl, ta: nca + ca, ppeGross, plSurplus: pl + SV(d) - pv };
  }
  const openBillsAt = (side, d, party) => B.bills.filter(b => b.side === side && b.d <= d && (!party || b.party === party)).map(b => { const paid = b.allocs.reduce((s, a) => s + (a.d <= d ? a.amt : 0), 0); return Object.assign({}, b, { out: r2(b.amt - paid), paid }); }).filter(b => b.out > 0.99);
  const partyBal = (pt, d, ctl) => { let s = 0; for (const p of B.byA[ctl] || []) { if (p.d > d) break; if (p.pt === pt) s += p.dr - p.cr; } return s; };
  const lname = id => B.L[id]?.name || B.parties[id]?.name || id;
  const pname = id => B.parties[id]?.name || B.L[id]?.name || id || '';
  return { fyStart, bal, turn, itemAt, SV, pnl, bs, prov, pbtRaw, openBillsAt, partyBal, lname, pname, ledgersBy, isPL };
}
/* ---------- Reports module: core helpers, state, charts, export, page frame ---------- */
const N = window.Numera || null;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fA = (n, dp = 2) => { if (n == null || n === '' || !isFinite(n)) return ''; const v = Math.abs(n) < 0.005 ? 0 : n; return (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
const fQ = n => n == null || n === '' ? '' : (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fC = n => { if (n == null || !isFinite(n)) return '–'; const a = Math.abs(n), s = n < 0 ? '−' : ''; if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(2) + ' Cr'; if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(1) + ' L'; if (a >= 1e3) return s + '₹' + (a / 1e3).toFixed(1) + ' K'; return s + '₹' + a.toFixed(0); };
const fCs = n => fC(n).replace('₹', '');
const fP = (n, dp = 1) => n == null || !isFinite(n) ? '–' : (n < 0 ? '−' : '') + Math.abs(n).toFixed(dp) + '%';
const fD = n => { if (n == null || n === '') return ''; if (typeof n === 'string') { if (!/^\d{4}-\d\d-\d\d/.test(n)) return n; n = nd(n); } if (!isFinite(n)) return ''; const s = iso(n); return +s.slice(8) + ' ' + MON[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4); };
const fDs = n => { const s = iso(n); return +s.slice(8) + ' ' + MON[+s.slice(5, 7) - 1]; };
const mL = m => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const mS = m => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(2, 4);
const mk = n => iso(n).slice(0, 7);
const mStart = m => dn(+m.slice(0, 4), +m.slice(5, 7), 1);
const mEnd = m => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) + 1; if (mo > 12) { mo = 1; y++; } return dn(y, mo, 1) - 1; };
const addM = (m, k) => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) + k; while (mo > 12) { mo -= 12; y++; } while (mo < 1) { mo += 12; y--; } return `${y}-${String(mo).padStart(2, '0')}`; };
const pct = (a, b) => b ? (a - b) / Math.abs(b) * 100 : null;
const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
const groupBy = (a, f) => { const m = new Map(); for (const x of a) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const fyLabel = d => { const s = iso(d); let y = +s.slice(0, 4); if (+s.slice(5, 7) < 4) y--; return `FY ${y}-${String(y + 1).slice(2)}`; };
const pill = (t, k) => ({ b: t, k: k || '' });
const $q = (el, s) => el.querySelector(s);

/* ---------- state (kept in this browser) ---------- */
const LS = { get(k, d) { try { const v = localStorage.getItem('numera-rep-' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('numera-rep-' + k, JSON.stringify(v)); } catch (e) { } } };
const ST = Object.assign({ preset: 'fytd', from: null, to: null, month: null, q: null, acct: 'HDFC', party: null, item: null, godown: '', cmp: true, detail: true, g1tab: 'sum', side: 'R', src: 'auto', atab: 'overview', all: false }, LS.get('state', {}));
const saveST = () => { const { all, ...rest } = ST; LS.set('state', rest); };

/* ---------- which books ---------- */
let BK = null, SAMPLE = null, BKsrc = null;
function myDocs() {
  if (!N) return [];
  const L = k => { try { return N.list(k) || []; } catch (e) { return []; } };
  if (window.NumeraAcc && NumeraAcc.current) { try { return accDocs(L, NumeraAcc.current()); } catch (e) { console.warn('Reports: accounting books not readable, using shell docs', e); } }
  return adaptShell(L);
}
/* My books through the accounting module, so every ledger figure is the accounting module's own.
   Postings come from its vouchers; the shell's sale and purchase docs give line detail only (no postings). */
const XMAP = { x_cash: 'CASH', x_bank: 'HDFC', x_sales: 'SALES_L', x_pur: 'PUR', x_cgo: 'OCGST', x_sgo: 'OSGST', x_igo: 'OIGST', x_cgi: 'ICGST', x_sgi: 'ISGST', x_igi: 'IIGST', x_round: 'ROUND', x_disa: 'DISCA', x_disr: 'DISCR', x_tdsp: 'TDSP', x_ostock: 'RES' };
function accDocs(L, b) {
  const base = adaptShell(L), out = [];
  const CORE = new Set(['CAP', 'RES', 'DEBT', 'CRED', 'CASH', 'HDFC', 'OCGST', 'OSGST', 'OIGST', 'ICGST', 'ISGST', 'IIGST', 'SALES_L', 'SALES_I', 'SRET', 'PUR', 'ROUND', 'DISCA', 'DISCR']);
  const partyIds = new Set();
  base.forEach(d => {
    if (['sale', 'purchase', 'credit_note', 'debit_note'].includes(d.kind)) out.push(Object.assign(d, { nopost: true }));
    else if (d.kind === 'party') { partyIds.add(d.id); out.push(d); }
    else if (d.kind === 'ledger' && CORE.has(d.id)) out.push(d);
    else if (['profile', 'item', 'gstr2b', 'gst_return'].includes(d.kind)) out.push(d);
  });
  out.push({ kind: 'ledger', id: 'TDSP', name: 'TDS payable', group: 'dt' });
  const fixedOf = gid => { let g = b.gById[gid]; while (g && !g.fixed) g = b.gById[g.parent]; return g ? g.id : 'cl'; };
  const isParty = l => { const g = fixedOf(l.group); return g === 'sd' || g === 'sc'; };
  const lmap = {}, ledOf = {};
  b.ledgers.forEach(l => {
    ledOf[l.id] = l;
    if (isParty(l)) {
      lmap[l.id] = fixedOf(l.group) === 'sc' ? 'CRED' : 'DEBT';
      if (!partyIds.has(l.id)) { partyIds.add(l.id); out.push({ kind: 'party', id: l.id, name: l.name, type: lmap[l.id] === 'CRED' ? 'supplier' : 'customer', gstin: l.gstin || '', state_code: (l.gstin || '').slice(0, 2) || '27', terms_days: +l.creditDays || 0 }); }
      return;
    }
    const id = fixedOf(l.group) === 'stock' ? 'RES' : XMAP[l.id] || l.id; lmap[l.id] = id;
    const known = out.find(x => x.kind === 'ledger' && x.id === id);
    if (known) { if (id !== 'RES' && l.name) known.name = l.name; }
    else out.push({ kind: 'ledger', id, name: l.name, group: fixedOf(l.group), gstin: l.gstin });
  });
  const ent = e => { const l = ledOf[e.ledger_id]; const id = lmap[e.ledger_id] || XMAP[e.ledger_id] || e.ledger_id; const pt = l && isParty(l) ? l.id : e.party_id; return Object.assign({}, e, { ledger_id: id, party_id: pt || undefined, dr: +e.dr || 0, cr: +e.cr || 0 }); };
  const dates = b.vouchers.map(v => v.date).filter(Boolean).sort();
  const prof = out.find(d => d.kind === 'profile');
  const fy = b.settings.fyStart && (!dates[0] || b.settings.fyStart <= dates[0]) ? b.settings.fyStart : (dates[0] ? NumeraAcc.fyOf(dates[0]).from : prof.books_from);
  prof.books_from = fy; prof.no_prov = true;
  const hasStockItems = out.some(d => d.kind === 'item' && (d.opening_qty || 0) > 0) || out.some(d => d.kind === 'purchase');
  const st = b.settings || {};
  if ((st.closingStock != null && st.closingStock !== '' && !b.closingStockAuto) || !hasStockItems) {
    const os = b.ledgers.filter(l => fixedOf(l.group) === 'stock').reduce((t, l) => t + (+l.ob || 0), 0);
    prof.stock_override = { fy, open: os, close: +st.closingStock || 0 };
  }
  const obDate = iso(nd(fy) - 1);
  const ob = { kind: 'voucher', vtype: 'opening', id: 'OB', no: 'Opening', date: obDate, narration: 'Opening balances (from the accounting module)', entries: [] };
  b.ledgers.forEach(l => { const o = +l.ob || 0; if (Math.abs(o) < 0.005) return; ob.entries.push(ent({ ledger_id: l.id, dr: o > 0 ? o : 0, cr: o < 0 ? -o : 0 }));
    if (isParty(l)) out.push({ kind: 'opening_bill', id: 'OBX' + l.id, side: lmap[l.id] === 'CRED' ? 'P' : 'R', party_id: l.id, no: 'Opening', date: obDate, due_date: obDate, amount: Math.abs(o) }); });
  if (ob.entries.length) out.push(ob);
  b.vouchers.forEach(v => { if (v.optional || v.vtype === 'memo' || !v.date) return; const es = (v.entries || []).map(ent); const pe = es.find(e => e.party_id); out.push(Object.assign({}, v, { kind: 'voucher', no: b.vno ? b.vno(v) : v.no, party_id: pe ? pe.party_id : undefined, entries: es, cleared_on: undefined })); });
  const act = { alter: 'Altered', create: 'Created', delete: 'Deleted', cancel: 'Cancelled' };
  (b.audit || []).forEach(a => { const at = String(a.at || '').replace('T', ' ').slice(0, 16); if (!at) return; const v = a.vid && b.vById[a.vid]; out.push({ kind: 'audit', id: a.id, at, user: a.by || '', action: act[a.action] || a.action || '', doc_kind: v ? v.vtype : (a.kind2 || 'voucher'), doc_no: a.no || (v ? b.vno(v) : ''), field: a.note || '', from: a.before && typeof a.before !== 'object' ? a.before : '', to: a.after && typeof a.after !== 'object' ? a.after : '', after_filing: !!a.afterFiling }); });
  return out;
}
function mySalesCount() { if (!N) return 0; try { return (N.list('sale') || []).length; } catch (e) { return 0; } }
function useSample() { return ST.src === 'sample' || (ST.src === 'auto' && mySalesCount() < 25); }
function book() {
  const s = useSample() ? 'sample' : 'mine';
  if (BK && BKsrc === s) return BK;
  BKsrc = s;
  if (s === 'sample') { SAMPLE = SAMPLE || Book(genSample()); BK = SAMPLE; }
  else BK = Book(myDocs());
  return BK;
}
if (N && N.onChange) N.onChange(() => { if (BKsrc === 'mine') BK = null; });

/* Adapter: the shell's own doc shapes -> engine shapes */
function adaptShell(L) {
  const p = (L('profile')[0]) || (N.profile && N.profile()) || {};
  const sales = L('sale'), purs = L('purchase');
  const allDates = sales.concat(purs).map(d => d.date).filter(Boolean).sort();
  const first = allDates[0] || iso(Math.floor(Date.now() / DAYMS));
  const fy = (() => { let y = +first.slice(0, 4); if (+first.slice(5, 7) < 4) y--; return `${y}-04-01`; })();
  const today = iso(Math.floor(Date.now() / DAYMS));
  const out = [{ kind: 'profile', id: 'profile', name: p.company || 'Your company', short: p.company || 'Your company', gstin: p.gstin, state_code: p.state || '27', books_from: fy, today, tax_rate: 25.168 }];
  const core = [['CAP', 'Capital', 'Capital account', 'Share capital'], ['RES', 'Profit and loss account (opening)', 'Reserves and surplus', 'Other equity'], ['DEBT', 'Sundry debtors', 'Sundry debtors', 'Trade receivables'], ['CRED', 'Sundry creditors', 'Sundry creditors', 'Trade payables'], ['CASH', 'Cash in hand', 'Cash-in-hand', 'Cash and cash equivalents'], ['HDFC', 'Bank account', 'Bank accounts', 'Cash and cash equivalents'], ['OCGST', 'Output CGST', 'Duties and taxes', 'Other current liabilities'], ['OSGST', 'Output SGST', 'Duties and taxes', 'Other current liabilities'], ['OIGST', 'Output IGST', 'Duties and taxes', 'Other current liabilities'], ['ICGST', 'Input CGST', 'Duties and taxes', 'Short-term loans and advances'], ['ISGST', 'Input SGST', 'Duties and taxes', 'Short-term loans and advances'], ['IIGST', 'Input IGST', 'Duties and taxes', 'Short-term loans and advances'], ['SALES_L', 'Sales, within state', 'Sales accounts', 'Revenue from operations'], ['SALES_I', 'Sales, inter-state', 'Sales accounts', 'Revenue from operations'], ['SRET', 'Sales returns', 'Sales accounts', 'Revenue from operations'], ['PUR', 'Purchases', 'Purchase accounts', 'Purchases of stock-in-trade'], ['ROUND', 'Round off', 'Indirect expenses', 'Other expenses'], ['DISCA', 'Discount allowed', 'Indirect expenses', 'Other expenses'], ['DISCR', 'Discount received', 'Indirect incomes', 'Other income']];
  core.forEach(([id, name, group, sch3]) => out.push({ kind: 'ledger', id, name, group, sch3, nat: HEAD_NAT[sch3] }));
  L('ledger').forEach(l => out.push(Object.assign({ kind: 'ledger' }, l)));
  L('group').forEach(g => out.push(g));
  const ob = { kind: 'voucher', vtype: 'opening', id: 'OB', no: 'Opening', date: iso(nd(fy) - 1), narration: 'Opening balances', entries: [] };
  const parties = L('party');
  parties.forEach(x => {
    out.push({ kind: 'party', id: x.id, name: x.name, type: x.type, gstin: x.gstin, state_code: x.state || p.state || '27', city: x.city || '', terms_days: +x.creditDays || 0, msme: x.msme || null, pan: x.pan || (x.gstin ? x.gstin.slice(2, 12) : null), salesperson: x.salesperson || '' });
    const o = +x.ob || 0; if (!o) return;
    if (x.type === 'supplier') { ob.entries.push({ ledger_id: 'CRED', dr: 0, cr: o, party_id: x.id }); out.push({ kind: 'opening_bill', id: 'OBP' + x.id, side: 'P', party_id: x.id, no: 'Opening', date: ob.date, due_date: ob.date, amount: o }); }
    else { ob.entries.push({ ledger_id: 'DEBT', dr: o, cr: 0, party_id: x.id }); out.push({ kind: 'opening_bill', id: 'OBR' + x.id, side: 'R', party_id: x.id, no: 'Opening', date: ob.date, due_date: ob.date, amount: o }); }
  });
  if (+p.cashOb) ob.entries.push({ ledger_id: 'CASH', dr: +p.cashOb, cr: 0 });
  if (+p.bankOb) ob.entries.push({ ledger_id: 'HDFC', dr: +p.bankOb, cr: 0 });
  const t = ob.entries.reduce((s, e) => s + e.dr - e.cr, 0); if (Math.abs(t) > 0.005) ob.entries.push({ ledger_id: 'CAP', dr: t < 0 ? -t : 0, cr: t > 0 ? t : 0 });
  if (ob.entries.length) out.push(ob);
  L('item').forEach(i => { if (i.svc) return; out.push({ kind: 'item', id: i.id, name: i.name, category: i.category || i.group || 'General', brand: i.brand || '', unit: i.unit || 'Nos', hsn: i.hsn || '', gst_rate: +i.gst || 0, sale_rate: +i.rate || 0, cost: +i.cost || 0, opening_qty: +i.ob || 0, opening_rate: +i.cost || 0, reorder: +i.reorder || 0, godown: i.godown || 'Main godown', supplier_id: i.supplier || null }); });
  const pmap = {}; parties.forEach(x => (pmap[x.id] = x));
  const conv = (d, kind) => {
    const inter = !!d.inter; const lines = (d.lines || []).filter(l => l.item).map(l => { const rate = r2((+l.rate || 0) * (1 - (+l.disc || 0) / 100)); const tx = r2(rate * (+l.qty || 0)); const g = +l.gst || 0; return { item_id: l.item, qty: +l.qty || 0, rate, taxable: tx, gst_rate: g, cgst: inter ? 0 : r2(tx * g / 200), sgst: inter ? 0 : r2(tx * g / 200), igst: inter ? r2(tx * g / 100) : 0 }; });
    const party = pmap[d.party] || {};
    return { kind, id: d.id, no: d.no, date: d.date, party_id: d.party, place_of_supply: inter ? (party.state && party.state !== (p.state || '27') ? party.state : '99') : (p.state || '27'), due_date: iso(nd(d.date) + (+party.creditDays || 0)), lines, taxable: +d.taxable || 0, cgst: +d.cgst || 0, sgst: +d.sgst || 0, igst: +d.igst || 0, round_off: +d.round || 0, total: +d.total || 0, supplier_bill_no: d.billNo || d.no, salesperson: party.salesperson || '' };
  };
  sales.forEach(d => out.push(conv(d, 'sale')));
  purs.forEach(d => out.push(conv(d, 'purchase')));
  L('credit_note').forEach(d => out.push(Object.assign(conv(d, 'credit_note'), { against_no: d.against || d.against_no })));
  L('debit_note').forEach(d => out.push(Object.assign(conv(d, 'debit_note'), { against_no: d.against || d.against_no })));
  L('receipt').forEach(d => out.push({ kind: 'receipt', id: d.id, no: d.no, date: d.date, party_id: d.party, account: d.mode === 'cash' ? 'cash' : 'HDFC', amount: +d.amount || 0, mode: d.mode, allocations: d.allocations }));
  L('payment').forEach(d => out.push({ kind: 'payment', id: d.id, no: d.no, date: d.date, party_id: d.party, account: d.mode === 'cash' ? 'cash' : 'HDFC', amount: +d.amount || 0, mode: d.mode, allocations: d.allocations }));
  L('voucher').forEach(v => { if (['sales', 'purchase', 'creditnote', 'debitnote'].includes(v.vtype) && v.from_shell) return; out.push(v); });
  return out;
}

/* ---------- period ---------- */
function period(B) {
  const T = B.TODAY - 1, fs = B.fyStart(T), m = mk(T);
  const qs = d => { const s = iso(d); const mo = +s.slice(5, 7); const q0 = mo >= 4 ? Math.floor((mo - 4) / 3) * 3 + 4 : mo >= 1 && mo <= 3 ? 1 : 1; return dn(+s.slice(0, 4), q0, 1); };
  const P = {
    tm: ['This month', mStart(m), T], lm: ['Last month', mStart(addM(m, -1)), mEnd(addM(m, -1))],
    tq: ['This quarter', qs(T), T], lq: ['Last quarter', qs(qs(T) - 1), qs(T) - 1],
    fytd: [fyLabel(T) + ' to date', fs, T], lfy: [fyLabel(fs - 1), B.fyStart(fs - 1), fs - 1], l12: ['Last 12 months', mStart(addM(m, -11)), T],
    all: ['All dates', B.START, T],
  };
  let from, to, label;
  if (ST.preset === 'custom' && ST.from && ST.to) { from = nd(ST.from); to = nd(ST.to); label = fD(from) + ' to ' + fD(to); }
  else { const x = P[ST.preset] || P.fytd; from = Math.max(x[1], B.START); to = x[2]; label = x[0]; }
  if (from > to) from = to;
  const months = []; for (let mm = mk(B.START); mm <= mk(T); mm = addM(mm, 1)) months.push(mm);
  const month = ST.month && months.includes(ST.month) ? ST.month : (B.returns.length ? addM(m, -1) : m);
  return { from, to, label, presets: P, T, months, month, ly: [from - 365 - (isLeapSpan(from) ? 1 : 0), to - 365 - (isLeapSpan(to) ? 1 : 0)] };
}
function isLeapSpan(d) { const s = iso(d); const y = +s.slice(0, 4); const ly = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return ly && +s.slice(5, 7) > 2; }

/* ---------- charts (SVG, drawn at real size) ---------- */
const CH = {};
let chId = 0;
function pal() { const ink = document.body.classList.contains('ink'); return ink ? ['#111111', '#0E7A5A', '#B45309', '#1D4ED8', '#9F1239', '#78716C', '#7C3AED', '#0891B2', '#A16207', '#4D7C0F'] : ['#0F766E', '#F59E0B', '#6366F1', '#0EA5E9', '#EC4899', '#84CC16', '#A855F7', '#64748B', '#EF4444', '#14B8A6']; }
function fig(spec, h) { const id = 'ch' + (++chId); CH[id] = spec; return `<div class="rp-fig" data-ch="${id}" style="height:${h || 260}px" role="img" aria-label="${esc(spec.alt || spec.title || 'Chart')}"></div>`; }
function drawAll(root) { root.querySelectorAll('.rp-fig').forEach(drawFig); }
function drawFig(el) {
  const s = CH[el.dataset.ch]; if (!s) return; const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  try { el.innerHTML = ({ bar: barSVG, line: lineSVG, donut: donutSVG, heat: heatSVG, hbar: hbarHTML })[s.type](s, W, H); } catch (e) { el.innerHTML = '<div class="rp-empty">Chart could not be drawn.</div>'; }
}
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(es => es.forEach(e => drawFig(e.target))) : null;
function observe(root) { root.querySelectorAll('.rp-fig').forEach(f => { drawFig(f); ro && ro.observe(f); }); }
function niceMax(v) { if (v <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(v))); const m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e; }
function axisFmt(v, unit) { return unit === '%' ? v.toFixed(0) + '%' : unit === 'n' ? fQ(v) : fCs(v); }
function legend(series, cols) { return series.length > 1 ? `<div class="rp-leg">${series.map((s, i) => `<span><i style="background:${s.color || cols[i % cols.length]}${s.dash ? ';height:2px' : ''}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''; }
function barSVG(s, W, H) {
  const cols = pal(), narrow = W < 520; const lg = s.series.length > 1 ? 26 : 0;
  const padL = narrow ? 40 : 56, padB = 28, padT = 10 + lg, padR = 8; const iw = W - padL - padR, ih = H - padT - padB;
  const n = s.labels.length; const stacked = s.stacked;
  const tot = i => stacked ? s.series.reduce((t, se) => t + Math.max(0, se.values[i] || 0), 0) : Math.max(...s.series.map(se => se.values[i] || 0));
  const minV = stacked ? 0 : Math.min(0, ...s.series.flatMap(se => se.values.map(v => v || 0)));
  const max = niceMax(Math.max(...s.labels.map((_, i) => tot(i)), 0) || 1); const min = minV < 0 ? -niceMax(-minV) : 0;
  const y = v => padT + ih - (v - min) / (max - min) * ih;
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = min + (max - min) * k / 4; g += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${axisFmt(v, s.unit)}</text>`; }
  const bw = iw / n; const ns = stacked ? 1 : s.series.length; const inner = Math.min(bw * 0.72, 46 * ns); const each = inner / ns;
  const every = Math.ceil(n / Math.max(1, Math.floor(iw / (narrow ? 44 : 58))));
  s.labels.forEach((l, i) => {
    const x0 = padL + i * bw + (bw - inner) / 2; let acc = 0;
    s.series.forEach((se, j) => {
      const v = se.values[i] || 0; const c = se.color || cols[j % cols.length];
      if (se.line) return;
      let x, top, h;
      if (stacked) { x = x0; top = y(acc + Math.max(v, 0)); h = y(acc) - top; acc += Math.max(v, 0); }
      else { x = x0 + j * each; top = v >= 0 ? y(v) : y(0); h = Math.abs(y(v) - y(0)); }
      g += `<rect x="${x + 1}" y="${top}" width="${Math.max(1, each - 2)}" height="${Math.max(0, h)}" rx="2" fill="${c}" ${s.go ? `data-go="${esc(s.go[i] || '')}" class="clk"` : ''}><title>${esc(l)}: ${esc(se.name)} ${s.unit === '%' ? fP(v) : s.unit === 'n' ? fQ(v) : fC(v)}</title></rect>`;
    });
    if (i % every === 0) g += `<text x="${padL + i * bw + bw / 2}" y="${H - 9}" text-anchor="middle" class="ax">${esc(narrow && l.length > 7 ? l.slice(0, 6) + '…' : l)}</text>`;
  });
  s.series.filter(se => se.line).forEach((se, j) => { const c = se.color || cols[(s.series.indexOf(se)) % cols.length]; const pts = se.values.map((v, i) => `${padL + i * bw + bw / 2},${y(v || 0)}`).join(' '); g += `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2" ${se.dash ? 'stroke-dasharray="5 4"' : ''}/>`; });
  if (min < 0) g += `<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".4"/>`;
  return legend(s.series, cols) + `<svg width="${W}" height="${H - lg}" viewBox="0 ${lg} ${W} ${H - lg}">${g}</svg>`;
}
function lineSVG(s, W, H) {
  const cols = pal(), narrow = W < 520; const lg = s.series.length > 1 ? 26 : 0;
  const padL = narrow ? 40 : 56, padB = 28, padT = 10 + lg, padR = 12; const iw = W - padL - padR, ih = H - padT - padB;
  const all = s.series.flatMap(se => se.values.filter(v => v != null));
  const max = niceMax(Math.max(...all, 0) || 1), min = Math.min(...all, 0) < 0 ? -niceMax(-Math.min(...all)) : 0;
  const n = s.labels.length; const x = i => padL + (n === 1 ? iw / 2 : i * iw / (n - 1)); const y = v => padT + ih - (v - min) / (max - min) * ih;
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = min + (max - min) * k / 4; g += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${axisFmt(v, s.unit)}</text>`; }
  const every = Math.ceil(n / Math.max(1, Math.floor(iw / (narrow ? 48 : 64))));
  s.labels.forEach((l, i) => { if (i % every === 0) g += `<text x="${x(i)}" y="${H - 9}" text-anchor="middle" class="ax">${esc(l)}</text>`; });
  s.series.forEach((se, j) => {
    const c = se.color || cols[j % cols.length]; const pts = se.values.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
    if (s.area && j === 0 && pts.length) g += `<path d="M${pts[0][0]},${y(Math.max(min, 0))} L${pts.map(p => p.join(',')).join(' L')} L${pts[pts.length - 1][0]},${y(Math.max(min, 0))} Z" fill="${c}" opacity=".12"/>`;
    g += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="2.2" ${se.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round"/>`;
    if (n <= 24) pts.forEach((p, i) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${c}"><title>${esc(s.labels[i])}: ${s.unit === '%' ? fP(se.values[i]) : s.unit === 'n' ? fQ(se.values[i]) : fC(se.values[i])}</title></circle>`; });
  });
  if (min < 0) g += `<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".4"/>`;
  return legend(s.series, cols) + `<svg width="${W}" height="${H - lg}" viewBox="0 ${lg} ${W} ${H - lg}">${g}</svg>`;
}
function donutSVG(s, W, H) {
  const cols = pal(); const tot = sum(s.values) || 1; const side = W < 460;
  const R = Math.min(side ? W / 2 - 10 : H / 2 - 8, 120), cx = side ? W / 2 : R + 12, cy = side ? R + 6 : H / 2, r0 = R * 0.62;
  let a = -Math.PI / 2, g = '';
  s.values.forEach((v, i) => { const da = v / tot * Math.PI * 2; if (da <= 0) return; const a2 = a + da; const big = da > Math.PI ? 1 : 0; const p = (r, t) => `${cx + r * Math.cos(t)},${cy + r * Math.sin(t)}`; g += `<path d="M${p(R, a)} A${R},${R} 0 ${big} 1 ${p(R, a2 - 0.0001)} L${p(r0, a2 - 0.0001)} A${r0},${r0} 0 ${big} 0 ${p(r0, a)} Z" fill="${cols[i % cols.length]}" ${s.go ? `data-go="${esc(s.go[i] || '')}" class="clk"` : ''}><title>${esc(s.labels[i])}: ${fC(v)} (${fP(v / tot * 100)})</title></path>`; a = a2; });
  g += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="dn1">${esc(s.center || fC(tot))}</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" class="ax">${esc(s.centerSub || 'total')}</text>`;
  const leg = s.labels.map((l, i) => `<div class="rp-dl"><i style="background:${cols[i % cols.length]}"></i><span>${esc(l)}</span><b>${s.unit === 'n' ? fQ(s.values[i]) : fC(s.values[i])}</b><em>${fP(s.values[i] / tot * 100, 0)}</em></div>`).join('');
  return `<div class="rp-donut ${side ? 'col' : ''}"><svg width="${side ? W : R * 2 + 24}" height="${side ? R * 2 + 12 : H}">${g}</svg><div class="rp-dlist">${leg}</div></div>`;
}
function heatSVG(s, W, H) {
  // s.days: [{d, v}] consecutive days; weeks as columns
  const cols = pal(); const days = s.days; if (!days.length) return '';
  const first = days[0].d; const off = (first + 4) % 7; // weekday of first (0=Sun)
  const weeks = Math.ceil((days.length + off) / 7); const padL = 30, padT = 18; const cell = Math.max(6, Math.min(18, Math.floor((W - padL - 4) / weeks) - 2), 6); const gap = 2;
  const max = Math.max(...days.map(x => x.v)) || 1; let g = '';
  ['Mon', 'Wed', 'Fri'].forEach((l, k) => { g += `<text x="0" y="${padT + (1 + k * 2) * (cell + gap) + cell - 2}" class="ax">${l}</text>`; });
  let lastM = '';
  days.forEach((x, i) => { const k = i + off, w = Math.floor(k / 7), dw = k % 7; const op = x.v ? 0.15 + 0.85 * x.v / max : 0.06; const m = iso(x.d).slice(0, 7); if (m !== lastM && dw === 0) { lastM = m; g += `<text x="${padL + w * (cell + gap)}" y="11" class="ax">${MON[+m.slice(5) - 1]}</text>`; } g += `<rect x="${padL + w * (cell + gap)}" y="${padT + dw * (cell + gap)}" width="${cell}" height="${cell}" rx="2" fill="${cols[0]}" fill-opacity="${op.toFixed(2)}"><title>${fD(x.d)}: ${fC(x.v)}</title></rect>`; });
  return `<svg width="${W}" height="${padT + 7 * (cell + gap) + 4}">${g}</svg>`;
}
function hbarHTML(s, W) {
  const cols = pal(); const max = Math.max(...s.values.map(Math.abs), 1);
  return `<div class="rp-hb">${s.labels.map((l, i) => `<div class="rp-hr ${s.go && s.go[i] ? 'clk' : ''}" ${s.go && s.go[i] ? `data-go="${esc(s.go[i])}"` : ''}><span class="l" title="${esc(l)}">${esc(l)}</span><span class="t"><i style="width:${Math.abs(s.values[i]) / max * 100}%;background:${(s.colors && s.colors[i]) || cols[0]}"></i></span><b>${s.unit === '%' ? fP(s.values[i]) : s.unit === 'n' ? fQ(s.values[i]) : fC(s.values[i])}</b>${s.extra ? `<em>${esc(s.extra[i] || '')}</em>` : ''}</div>`).join('')}</div>`;
}

/* ---------- tables ---------- */
const NUMT = { amt: 1, num: 1, qty: 1, pct: 1, days: 1, drcr: 1, x: 1 };
function cellHTML(v, t) {
  if (v && typeof v === 'object' && 'b' in v) return `<span class="pill ${v.k === 'r' ? 'r' : v.k === 'a' ? 'a' : v.k === 'g' ? 'g' : ''}">${esc(v.b)}</span>`;
  if (v == null || v === '') return '';
  switch (t) { case 'amt': return fA(v); case 'num': return fQ(v); case 'qty': return fQ(v); case 'pct': return fP(v); case 'days': return fQ(Math.round(v)); case 'date': return esc(fD(v)); case 'cr': return fC(v); case 'drcr': return Math.abs(v) < 0.005 ? '' : fA(Math.abs(v)) + (v > 0 ? ' Dr' : ' Cr'); case 'x': return typeof v === 'number' && isFinite(v) ? v.toFixed(2) : esc(v); default: return esc(v); }
}
function cellText(v, t) {
  if (v && typeof v === 'object' && 'b' in v) return v.b;
  if (v == null) return '';
  if (t === 'date') return typeof v === 'number' ? fD(v) : v;
  if (t === 'pct') return isFinite(v) ? +v.toFixed(2) : '';
  return v;
}
function tableHTML(sec, limit) {
  const rows = sec.rows; const lim = limit && rows.length > limit && !ST.all ? limit : rows.length;
  const head = `<thead><tr>${sec.cols.map(c => `<th class="${NUMT[c.t] ? 'n' : ''}">${esc(c.l)}</th>`).join('')}</tr></thead>`;
  let body = '';
  for (let i = 0; i < lim; i++) {
    const r = rows[i]; const c = r.c || r;
    body += `<tr class="${r.cls ? 'rp-' + r.cls : ''} ${r.go ? 'cl' : ''}" ${r.go ? `data-go="${esc(r.go)}"` : ''}>${c.map((v, j) => `<td class="${NUMT[sec.cols[j]?.t] ? 'n' : ''}" ${j === 0 && r.ind ? `style="padding-left:${10 + r.ind * 18}px"` : ''}>${cellHTML(v, sec.cols[j]?.t)}</td>`).join('')}</tr>`;
  }
  const more = lim < rows.length ? `<div class="rp-more"><button class="btn s sm" data-act="all">Show all ${rows.length.toLocaleString('en-IN')} rows</button><span class="mute">Showing ${lim} of ${rows.length.toLocaleString('en-IN')}. Exports include every row.</span></div>` : '';
  return `<div class="tw rp-tw"><table class="rp-t">${head}<tbody>${body}</tbody></table></div>${more}`;
}

/* ---------- export ---------- */
let DLNS;
async function dlns() { if (DLNS === undefined) { try { DLNS = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { DLNS = null; } } return DLNS; }
function toast(m) { if (N && N.toast) N.toast(m); else { let t = document.getElementById('rp-toast'); if (!t) { t = document.createElement('div'); t.id = 'rp-toast'; t.className = 'rp-toast'; document.body.appendChild(t); } t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = 'none'), 2600); } }
async function saveFile(name, data) {
  try { const b = new Blob([data]); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Downloaded ' + name); return; } catch (e) {}
  const d = await dlns(); if (!d) { toast('Downloads are not available in this view. Open the app in claude.ai to download.'); return; }
  try { await d.save({ filename: name, data }); toast('Saved ' + name); } catch (e) { toast(e && e.code === 'declined' ? 'Download cancelled' : 'Could not download (' + ((e && e.code) || 'error') + ')'); }
}
const coName = () => book().profile.short || book().profile.name || 'Numera';
function flat(res) { // sections -> [{title, heads, rows}]
  return (res.sections || []).filter(s => s.cols && s.rows).map(s => ({ title: s.h || res.title, heads: s.cols.map(c => c.l), types: s.cols.map(c => c.t), rows: s.rows.map(r => (r.c || r).map((v, j) => cellText(v, s.cols[j]?.t))) }));
}
async function exportX(res) {
  if (!window.XLSX) return toast('Excel tool did not load');
  const wb = XLSX.utils.book_new(); const used = {};
  flat(res).forEach((s, i) => {
    const aoa = [[book().profile.name], [res.title], [res.sub || ''], [], s.heads].concat(s.rows);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = s.heads.map((h, j) => ({ wch: Math.min(48, Math.max(10, h.length + 2, ...s.rows.slice(0, 200).map(r => String(r[j] ?? '').length + 2))) }));
    for (let r = 5; r < aoa.length; r++) s.types.forEach((t, c) => { const a = XLSX.utils.encode_cell({ r, c }); if (ws[a] && typeof ws[a].v === 'number') ws[a].z = t === 'amt' ? '#,##0.00' : t === 'pct' ? '0.0' : '#,##0.##'; });
    let nm = (s.title || 'Sheet').replace(/[\\/?*\[\]:]/g, '').slice(0, 28) || 'Sheet'; while (used[nm]) nm = nm.slice(0, 25) + ' ' + (i + 1); used[nm] = 1;
    XLSX.utils.book_append_sheet(wb, ws, nm);
  });
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  await saveFile(`${coName()} ${res.title}.xlsx`, new Uint8Array(out));
}
async function exportCsv(res) {
  const s = flat(res)[0]; if (!s) return;
  const q = v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  await saveFile(`${coName()} ${res.title}.csv`, [s.heads].concat(s.rows).map(r => r.map(q).join(',')).join('\n'));
}
async function exportP(res) {
  if (!window.jspdf) return toast('PDF tool did not load');
  const secs = flat(res); const wide = Math.max(...secs.map(s => s.heads.length), 0) > 7;
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: wide ? 'landscape' : 'portrait' });
  const pr = book().profile; const ink = document.body.classList.contains('ink'); const col = ink ? [17, 17, 17] : [15, 118, 110];
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(pr.name || 'Numera', 40, 44);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90); doc.text([pr.gstin ? 'GSTIN ' + pr.gstin : '', pr.address || ''].filter(Boolean).join('   '), 40, 58);
  doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(res.title, 40, 80);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text((res.sub || '') + '   Amounts in INR', 40, 94);
  let y = 106;
  secs.forEach((s, i) => {
    if (secs.length > 1) { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(s.title, 40, y + 12); y += 18; }
    doc.autoTable({ head: [s.heads], body: s.rows.map(r => r.map((c, j) => typeof c === 'number' ? (s.types[j] === 'amt' ? fA(c).replace('−', '-') : String(c)) : String(c ?? ''))), startY: y + 4, styles: { fontSize: wide ? 7.5 : 8.5, cellPadding: 3 }, headStyles: { fillColor: col }, columnStyles: Object.fromEntries(s.types.map((t, j) => [j, NUMT[t] ? { halign: 'right' } : {}])), margin: { left: 40, right: 40 } });
    y = doc.lastAutoTable.finalY + 16;
  });
  const pages = doc.internal.getNumberOfPages(); for (let p = 1; p <= pages; p++) { doc.setPage(p); doc.setFontSize(8); doc.setTextColor(120); doc.text(`Prepared in Numera on ${fD(book().TODAY)}   Page ${p} of ${pages}`, 40, doc.internal.pageSize.getHeight() - 20); }
  await saveFile(`${coName()} ${res.title}.pdf`, doc.output('arraybuffer'));
}
function emailRes(res) {
  const s = flat(res)[0]; const lines = s ? [s.heads.join(' | ')].concat(s.rows.slice(0, 25).map(r => r.map((c, j) => typeof c === 'number' && s.types[j] === 'amt' ? fA(c) : c).join(' | '))) : [];
  const body = `Hello,\n\nPlease find the ${res.title.toLowerCase()} of ${book().profile.name} (${res.sub || ''}).\n\n${lines.join('\n')}${s && s.rows.length > 25 ? `\n...and ${s.rows.length - 25} more rows in the attached file.` : ''}\n\nRegards,\n${book().profile.name}`;
  if (N && N.emailBox) return N.emailBox(`${res.title}, ${book().profile.short || ''}`, body, '');
  modal(`<h3>Send by email</h3><p class="mute">Numera prepares the message; you send it from your own mail. Nothing is sent automatically.</p><label class="f">Subject<input class="i" id="rp-es" value="${esc(res.title)}"></label><label class="f">Message<textarea class="i" rows="10" id="rp-eb">${esc(body)}</textarea></label><div class="bar"><button class="btn" id="rp-ec">Copy message</button><button class="btn s" data-close>Close</button></div>`);
  document.getElementById('rp-ec').onclick = async () => { try { await navigator.clipboard.writeText(document.getElementById('rp-eb').value); toast('Copied'); } catch (e) { toast('Select the text and copy it'); } };
}
function modal(h) { if (N && N.openModal) return N.openModal(h); let m = document.getElementById('rp-modal'); if (!m) { m = document.createElement('div'); m.id = 'rp-modal'; m.className = 'rp-modal'; m.innerHTML = '<div class="rp-mbox"></div>'; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.style.display = 'none'; }); } m.firstChild.innerHTML = h; m.style.display = 'flex'; }
function closeModal() { if (N && N.closeModal) return N.closeModal(); const m = document.getElementById('rp-modal'); if (m) m.style.display = 'none'; }
const expBar = () => `<div class="rp-exp" role="group" aria-label="Export"><button class="btn s sm" data-act="x" title="Download Excel">Excel</button><button class="btn s sm" data-act="p" title="Download PDF">PDF</button><button class="btn s sm" data-act="csv" title="Download CSV">CSV</button><button class="btn s sm" data-act="mail" title="Email">Email</button></div>`;
const badge = (ph, ai) => (ai ? '<span class="rp-b ai">AI</span>' : '') + (ph ? `<span class="rp-b p${ph}">Phase ${ph}</span>` : '');
/* ---------- Report library ---------- */
const C = (l, t) => ({ l, t: t || 'txt' });
const GROUPS = [['fs', 'Financial statements'], ['books', 'Books and registers'], ['gst', 'GST'], ['out', 'Receivables and payables'], ['sp', 'Sales and purchase analysis'], ['inv', 'Inventory'], ['tds', 'TDS'], ['mis', 'Management and exceptions']];
const REPS = [];
const R_ = (id, g, t, p, d, run, o) => REPS.push(Object.assign({ id, g, t, p, d, run }, o || {}));
const TG = { cap: 'Capital account', res: 'Reserves and surplus', loan: 'Loans (liability)', sec: 'Secured loans', uns: 'Unsecured loans', bod: 'Bank OD accounts', cl: 'Current liabilities', dt: 'Duties and taxes', prov: 'Provisions', sc: 'Sundry creditors', susp: 'Suspense account', br: 'Branch / divisions', fa: 'Fixed assets', inv: 'Investments', ca: 'Current assets', bank: 'Bank accounts', cash: 'Cash-in-hand', dep: 'Deposits (asset)', la: 'Loans and advances (asset)', stock: 'Stock-in-hand', sd: 'Sundry debtors', misc: 'Misc. expenses (asset)', sales: 'Sales accounts', di: 'Direct incomes', ii: 'Indirect incomes', pur: 'Purchase accounts', de: 'Direct expenses', ie: 'Indirect expenses' };
const gname = g => TG[g] || g || 'Ungrouped';
const tot = (label, vals, cls) => ({ c: [label, ...vals], cls: cls || 'tot' });
const sumCol = (rows, j) => rows.reduce((s, r) => s + (typeof (r.c || r)[j] === 'number' ? (r.c || r)[j] : 0), 0);
const partyCol = (B, id) => B.pname(id);
const stName = sc => ({ '27': 'Maharashtra', '30': 'Goa', '29': 'Karnataka', '24': 'Gujarat', '36': 'Telangana', '99': 'Other state' })[sc] || ('State ' + (sc || ''));

/* ===== Financial statements ===== */
R_('bs', 'fs', 'Balance sheet', 'asof', 'Schedule III, Division I format with previous year-end comparison.', X => {
  const { B, to } = X; const fy0 = B.fyStart(to) - 1; const prevD = Math.max(fy0, B.START - 1);
  const a = B.bs(to), b = B.bs(prevD); const H = (o, k) => o.h[k] || 0;
  const rows = []; const line = (l, k, go, ind) => { rows.push({ c: [l, typeof k === 'function' ? k(a) : H(a, k), typeof k === 'function' ? k(b) : H(b, k)], ind: ind || 2, go }); if (ST.detail && typeof k === 'string' && a.det[k] && a.det[k].length > 1) a.det[k].forEach(([id, v]) => { const pv = (b.det[k] || []).find(x => x[0] === id); if (Math.abs(v) < 0.5 && (!pv || Math.abs(pv[1]) < 0.5)) return; rows.push({ c: [B.lname(id), v, pv ? pv[1] : 0], ind: 4, cls: 'det', go: 'L:' + id }); }); };
  const hd = l => rows.push({ c: [l, null, null], cls: 'hd' }); const gp = l => rows.push({ c: [l, null, null], cls: 'grp', ind: 1 });
  hd('I. Equity and liabilities');
  gp("1. Shareholders' funds"); line('(a) Share capital', 'Share capital', 'L:CAP'); line('(b) Reserves and surplus', 'Other equity', 'R:pl');
  gp('2. Non-current liabilities'); line('(a) Long-term borrowings', 'Long-term borrowings');
  gp('3. Current liabilities'); line('(a) Short-term borrowings', 'Short-term borrowings');
  rows.push({ c: ['(b) Trade payables', null, null], ind: 2 });
  line('Total outstanding dues of micro and small enterprises', 'Trade payables, MSME', 'R:msme', 3); line('Total outstanding dues of others', 'Trade payables, others', 'R:payage', 3);
  line('(c) Other current liabilities', 'Other current liabilities'); line('(d) Short-term provisions', 'Short-term provisions');
  rows.push(tot('Total equity and liabilities', [a.tl, b.tl]));
  hd('II. Assets');
  gp('1. Non-current assets'); line('(a) Property, plant and equipment', 'Property, plant and equipment');
  if (H(a, 'Non-current investments') || H(b, 'Non-current investments')) line('(b) Non-current investments', 'Non-current investments');
  line('(c) Long-term loans and advances', 'Long-term loans and advances');
  gp('2. Current assets'); line('(a) Inventories', 'Inventories', 'R:stock'); line('(b) Trade receivables', 'Trade receivables', 'R:recage'); line('(c) Cash and cash equivalents', 'Cash and cash equivalents'); line('(d) Short-term loans and advances', 'Short-term loans and advances');
  if (H(a, 'Other current assets') || H(b, 'Other current assets')) line('(e) Other current assets', 'Other current assets');
  rows.push(tot('Total assets', [a.ta, b.ta]));
  const diff = a.tl - a.ta;
  return { sub: `As at ${fD(to)}, compared with ${fD(prevD)}`, kpis: [['Net worth', fC(a.eq), 'Share capital plus reserves'], ['Total borrowings', fC(H(a, 'Long-term borrowings') + H(a, 'Short-term borrowings')), `Debt to equity ${((H(a, 'Long-term borrowings') + H(a, 'Short-term borrowings')) / a.eq).toFixed(2)}`], ['Working capital', fC(a.ca - a.cl), `Current ratio ${(a.ca / a.cl).toFixed(2)}`], ['Balance check', Math.abs(diff) < 1 ? 'Balanced' : fA(diff), 'Assets equal liabilities']],
    sections: [{ cols: [C('Particulars'), C('As at ' + fD(to), 'amt'), C('As at ' + fD(prevD), 'amt')], rows }], toggles: [['detail', 'Show ledgers under each line']],
    note: (B.profile.stock_override ? 'Closing stock is the figure entered in the accounting settings. ' : 'Stock is valued at weighted average cost from the stock register. ') + (B.profile.no_prov ? 'No tax provision is made until it is booked in the accounts. ' : 'Tax for the open year is provided at the rate in company settings until the year is closed. ') + 'GST output and input credit are shown net, as they are set off in the returns. Click a line to open its ledger or report.' };
});
R_('pl', 'fs', 'Profit and loss', 'range', 'Statement of profit and loss, Schedule III, with the same period last year.', X => {
  const { B, from, to, P } = X; const a = B.pnl(from, to); const hasLY = P.ly[0] >= B.START; const b = hasLY ? B.pnl(P.ly[0], P.ly[1]) : null;
  const rows = []; const add = (l, k, ind, cls, go) => { const va = typeof k === 'function' ? k(a) : a[k], vb = b ? (typeof k === 'function' ? k(b) : b[k]) : null; rows.push({ c: [l, va, vb, b ? pct(va, vb) : null], ind, cls, go }); };
  const det = (head) => { if (!ST.detail) return; (a.det[head] || []).forEach(([id, v]) => { if (Math.abs(v) < 0.5) return; const pv = b ? ((b.det[head] || []).find(x => x[0] === id) || [0, 0])[1] : null; rows.push({ c: [B.lname(id), v, pv, b ? pct(v, pv) : null], ind: 3, cls: 'det', go: 'L:' + id }); }); };
  add('I. Revenue from operations', 'rev', 0, 'grp'); det('Revenue from operations');
  add('II. Other income', 'oi', 0, 'grp'); det('Other income');
  add('III. Total income (I + II)', 'inc', 0, 'tot');
  rows.push({ c: ['IV. Expenses', null, null, null], cls: 'hd' });
  add('Purchases of stock-in-trade', 'pur', 2, '', 'L:PUR');
  add('Changes in inventories of stock-in-trade', 'chg', 2, '', 'R:stock');
  add('Employee benefits expense', 'emp', 2); det('Employee benefits expense');
  add('Finance costs', 'fin', 2); det('Finance costs');
  add('Depreciation and amortisation expense', 'dep', 2);
  add('Other expenses', 'oth', 2); det('Other expenses');
  add('Total expenses (IV)', 'exp', 0, 'tot');
  add('V. Profit before tax (III − IV)', 'pbt', 0, 'tot');
  add('VI. Tax expense, current tax', 'tax', 2);
  add('VII. Profit for the period (V − VI)', 'pat', 0, 'tot');
  add('Earnings per share, basic and diluted (₹, 5,00,000 shares of ₹10)', x => x.pat / 500000, 2);
  const gm = a.gp / a.rev * 100, gmb = b ? b.gp / b.rev * 100 : null;
  return { sub: `${P.label}: ${fD(from)} to ${fD(to)}${b ? `, against ${fD(P.ly[0])} to ${fD(P.ly[1])}` : ''}`,
    kpis: [['Revenue', fC(a.rev), b ? `${fP(pct(a.rev, b.rev))} on last year` : ''], ['Gross margin', fP(gm), b ? `${(gm - gmb >= 0 ? '+' : '−') + Math.abs(gm - gmb).toFixed(1)} pts on last year` : ''], ['Profit before tax', fC(a.pbt), `${fP(a.pbt / a.rev * 100)} of revenue`], ['Profit after tax', fC(a.pat), b ? `${fP(pct(a.pat, b.pat))} on last year` : '']],
    sections: [{ cols: [C('Particulars'), C(fD(from) + ' to ' + fD(to), 'amt'), C(b ? 'Same period last year' : 'Last year', 'amt'), C('Change', 'pct')], rows }], toggles: [['detail', 'Show ledgers']],
    note: `Opening stock ${fC(a.openStock)}, closing stock ${fC(a.closeStock)}. Tax for an open year is provisional at ${(B.taxRate * 100).toFixed(2)}%.` };
});
function cashFlow(B, from, to) {
  const b0 = B.bs(from - 1), b1 = B.bs(to), p = B.pnl(from, to); const D = k => (b1.h[k] || 0) - (b0.h[k] || 0);
  const adv = id => (b1.det['Short-term loans and advances'] || []).filter(x => x[0] === id).reduce((s, x) => s + x[1], 0) - (b0.det['Short-term loans and advances'] || []).filter(x => x[0] === id).reduce((s, x) => s + x[1], 0);
  const dAdv = adv('ADVT'); const dSTLA = D('Short-term loans and advances') - dAdv;
  const tp = D('Trade payables, MSME') + D('Trade payables, others');
  const opBefore = p.pbt + p.dep + p.fin;
  const wc = [['(Increase) / decrease in trade receivables', -D('Trade receivables')], ['(Increase) / decrease in inventories', -D('Inventories')], ['(Increase) / decrease in loans, advances and GST input', -dSTLA - D('Other current assets')], ['Increase / (decrease) in trade payables', tp], ['Increase / (decrease) in other current liabilities', D('Other current liabilities')]];
  const cashGen = opBefore + sum(wc, x => x[1]);
  const taxPaid = p.tax - D('Short-term provisions') + dAdv;
  const cfo = cashGen - taxPaid;
  const capex = b1.ppeGross - b0.ppeGross; const cfi = -capex - D('Long-term loans and advances') - D('Non-current investments') - D('Other non-current assets');
  const cff = D('Long-term borrowings') + D('Short-term borrowings') + D('Share capital') - p.fin;
  return { p, opBefore, wc, cashGen, taxPaid, cfo, capex, cfi, cff, net: cfo + cfi + cff, open: b0.h['Cash and cash equivalents'] || 0, close: b1.h['Cash and cash equivalents'] || 0, dLTB: D('Long-term borrowings'), dSTB: D('Short-term borrowings'), dDep: D('Long-term loans and advances') };
}
R_('cf', 'fs', 'Cash flow statement', 'range', 'Indirect method (AS 3): operating, investing and financing cash flows.', X => {
  const { B, from, to, P } = X; const c = cashFlow(B, from, to); const rows = [];
  const r = (l, v, ind, cls) => rows.push({ c: [l, v], ind, cls });
  r('A. Cash flow from operating activities', null, 0, 'hd'); r('Profit before tax', c.p.pbt, 1); r('Add: depreciation', c.p.dep, 1); r('Add: finance costs', c.p.fin, 1); r('Operating profit before working capital changes', c.opBefore, 0, 'sub');
  c.wc.forEach(([l, v]) => r(l, v, 1)); r('Cash generated from operations', c.cashGen, 0, 'sub'); r('Less: income tax paid (net)', -c.taxPaid, 1); r('Net cash from operating activities (A)', c.cfo, 0, 'tot');
  r('B. Cash flow from investing activities', null, 0, 'hd'); r('Purchase of property, plant and equipment', -c.capex, 1); r('Deposits given (net)', -c.dDep, 1); r('Net cash used in investing activities (B)', c.cfi, 0, 'tot');
  r('C. Cash flow from financing activities', null, 0, 'hd'); r('Long-term borrowings, net', c.dLTB, 1); r('Cash credit, net drawn / (repaid)', c.dSTB, 1); r('Finance costs', -c.p.fin, 1); r('Net cash from financing activities (C)', c.cff, 0, 'tot');
  r('Net increase / (decrease) in cash (A + B + C)', c.net, 0, 'tot'); r('Cash and cash equivalents at the beginning', c.open, 1); r('Cash and cash equivalents at the end', c.close, 1);
  const chk = c.open + c.net - c.close;
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['From operations', fC(c.cfo), 'Cash the business itself produced'], ['Investing', fC(c.cfi), 'Equipment and deposits'], ['Financing', fC(c.cff), 'Loans and cash credit'], ['Reconciles with cash book', Math.abs(chk) < 1 ? 'Yes' : fA(chk), `${fC(c.open)} to ${fC(c.close)}`]],
    charts: [fig({ type: 'bar', labels: ['Operations', 'Investing', 'Financing', 'Net change'], series: [{ name: 'Cash flow', values: [c.cfo, c.cfi, c.cff, c.net] }], alt: 'Cash flow by activity' }, 220)],
    sections: [{ cols: [C('Particulars'), C(fD(from) + ' to ' + fD(to), 'amt')], rows }] };
});
R_('tb', 'fs', 'Trial balance', 'range', 'Group-wise ledger balances with opening, debits, credits and closing.', X => {
  const { B, from, to } = X; const fs = B.fyStart(from); const rows = []; const groups = {};
  for (const id in B.L) {
    const l = B.L[id]; const pl = B.isPL(id);
    const op = pl ? B.bal(id, fs, from - 1) : B.bal(id, B.START - 1, from - 1); const [dr, cr] = B.turn(id, from, to); const cl = op + dr - cr;
    if (Math.abs(op) < 0.005 && dr < 0.005 && cr < 0.005) continue;
    (groups[gname(l.group)] = groups[gname(l.group)] || []).push([id, op, dr, cr, cl]);
  }
  let pre = 0; for (const id in B.L) if (B.isPL(id)) pre -= B.bal(id, B.START - 1, fs - 1);
  const T = [0, 0, 0, 0];
  Object.entries(groups).sort().forEach(([g, ls]) => {
    const s = [1, 2, 3, 4].map(j => sum(ls, x => x[j])); rows.push({ c: [g, ...s], cls: 'grp' }); s.forEach((v, j) => (T[j] += v));
    if (ST.detail) ls.forEach(x => rows.push({ c: [B.lname(x[0]), x[1], x[2], x[3], x[4]], ind: 2, cls: 'det', go: 'L:' + x[0] }));
  });
  if (Math.abs(pre) > 0.5) { rows.push({ c: ['Profit and loss account, earlier years', -pre, 0, 0, -pre], cls: 'grp' }); T[0] -= pre; T[3] -= pre; }
  rows.push(tot('Total', T));
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Debits', fC(T[1]), 'Total debit turnover'], ['Credits', fC(T[2]), 'Total credit turnover'], ['Difference', Math.abs(T[1] - T[2]) < 1 ? 'Nil' : fA(T[1] - T[2]), 'Debits less credits'], ['Closing stock (memo)', fC(B.SV(to)), 'Valued from the stock register']],
    sections: [{ cols: [C('Particulars'), C('Opening', 'drcr'), C('Debit', 'amt'), C('Credit', 'amt'), C('Closing', 'drcr')], rows }], toggles: [['detail', 'Show ledgers']],
    note: 'Income and expense ledgers open at nil on the first day of the year; earlier profits sit in the profit and loss account line.' };
});
R_('ratios', 'fs', 'Ratio analysis', 'range', 'The eleven Schedule III ratios plus working-capital days, against last year.', X => {
  const { B, from, to, P } = X; const hasLY = P.ly[0] >= B.START;
  const calc = (f, t) => {
    const p = B.pnl(f, t), b1 = B.bs(t), b0 = B.bs(f - 1); const days = t - f + 1; const H = (b, k) => b.h[k] || 0;
    const debt = b => H(b, 'Long-term borrowings') + H(b, 'Short-term borrowings'); const avg = k => (H(b1, k) + H(b0, k)) / 2;
    const tp = b => H(b, 'Trade payables, MSME') + H(b, 'Trade payables, others');
    const principal = B.turn('VL', f, t)[0];
    const cogs = p.pur + p.chg;
    return { cr: b1.ca / b1.cl, de: debt(b1) / b1.eq, dscr: principal ? (p.pat + p.dep + p.fin) / (p.fin + principal) : null, roe: p.pat / ((b1.eq + b0.eq) / 2) * 100 * 365 / days,
      inv: cogs / avg('Inventories') * 365 / days, rec: p.rev / avg('Trade receivables') * 365 / days, pay: p.pur / ((tp(b1) + tp(b0)) / 2) * 365 / days, ncap: p.rev / (b1.ca - b1.cl) * 365 / days,
      npr: p.pat / p.rev * 100, roce: (p.pbt + p.fin) / (b1.eq + debt(b1)) * 100 * 365 / days, gm: p.gp / p.rev * 100,
      invd: avg('Inventories') / cogs * days, dso: avg('Trade receivables') / (p.rev * 1.15) * days, dpo: (tp(b1) + tp(b0)) / 2 / (p.pur * 1.15) * days };
  };
  const a = calc(from, to), b = hasLY ? calc(P.ly[0], P.ly[1]) : {};
  const defs = [['Current ratio', 'cr', 'x', 'Current assets / current liabilities'], ['Debt-equity ratio', 'de', 'x', 'Total borrowings / shareholders\' funds'], ['Debt service coverage ratio', 'dscr', 'x', 'Earnings for debt service / interest and principal'], ['Return on equity', 'roe', 'pct', 'Profit after tax / average equity, annualised'], ['Inventory turnover', 'inv', 'x', 'Cost of goods sold / average inventory, annualised'], ['Trade receivables turnover', 'rec', 'x', 'Revenue / average receivables, annualised'], ['Trade payables turnover', 'pay', 'x', 'Purchases / average payables, annualised'], ['Net capital turnover', 'ncap', 'x', 'Revenue / working capital, annualised'], ['Net profit ratio', 'npr', 'pct', 'Profit after tax / revenue'], ['Return on capital employed', 'roce', 'pct', 'EBIT / (equity + debt), annualised'], ['Return on investment', null, 'txt', 'No investments held']];
  const rows = defs.map(([l, k, t, f]) => { if (!k) return { c: [l, 'Not applicable', '', '', f, ''] }; const v = a[k], w = b[k]; const ch = w != null && v != null ? pct(v, w) : null; return { c: [l, v == null ? '–' : t === 'pct' ? fP(v) : v.toFixed(2), w == null ? '–' : t === 'pct' ? fP(w) : w.toFixed(2), ch, f, ch != null && Math.abs(ch) > 25 ? pill('Explain in notes', 'a') : ''] }; });
  const wc = [['Gross margin', fP(a.gm), b.gm != null ? fP(b.gm) : '–'], ['Inventory days', Math.round(a.invd), b.invd ? Math.round(b.invd) : '–'], ['Days sales outstanding', Math.round(a.dso), b.dso ? Math.round(b.dso) : '–'], ['Days payables outstanding', Math.round(a.dpo), b.dpo ? Math.round(b.dpo) : '–'], ['Cash conversion cycle (days)', Math.round(a.invd + a.dso - a.dpo), b.invd ? Math.round(b.invd + b.dso - b.dpo) : '–']];
  return { sub: `${fD(from)} to ${fD(to)}${hasLY ? ', against the same period last year' : ''}`, kpis: [['Current ratio', a.cr.toFixed(2), 'Above 1.33 is what banks look for'], ['Debt-equity', a.de.toFixed(2), 'Lower is safer'], ['Return on equity', fP(a.roe), 'Annualised'], ['Cash cycle', Math.round(a.invd + a.dso - a.dpo) + ' days', 'Stock days + collection days − payment days']],
    sections: [{ h: 'Schedule III ratios', cols: [C('Ratio'), C('This period', 'x'), C('Last year', 'x'), C('Change', 'pct'), C('Formula'), C('Note')], rows }, { h: 'Working capital', cols: [C('Measure'), C('This period', 'x'), C('Last year', 'x')], rows: wc.map(c => ({ c })) }],
    note: 'Schedule III asks for the reason behind any ratio that moves more than 25% from last year. Numera flags those lines.' };
});
const AGE_BKT = [['Not due', -1e9, 0], ['1–30 days', 1, 30], ['31–60 days', 31, 60], ['61–90 days', 61, 90], ['91–180 days', 91, 180], ['Over 180 days', 181, 1e9]];
const bucketOf = (od, bk) => bk.findIndex(([, a, b]) => od >= a && od <= b);
R_('sch3age', 'fs', 'Schedule III ageing notes', 'asof', 'Receivables and payables ageing schedules in the format Schedule III prescribes.', X => {
  const { B, to } = X; const bk = [['Not due', -1e9, 0], ['Less than 6 months', 1, 182], ['6 months to 1 year', 183, 365], ['1 to 2 years', 366, 730], ['2 to 3 years', 731, 1095], ['More than 3 years', 1096, 1e9]];
  const R = B.openBillsAt('R', to), Pb = B.openBillsAt('P', to);
  const row = (l, bills) => { const v = bk.map(() => 0); bills.forEach(b => (v[bucketOf(to - b.due, bk)] += b.out)); return { c: [l, ...v, sum(v)] }; };
  const doubt = b => to - b.due > 365;
  const rr = [row('(i) Undisputed, considered good', R.filter(b => !doubt(b))), row('(ii) Undisputed, considered doubtful', R.filter(doubt)), row('(iii) Disputed, considered good', []), row('(iv) Disputed, considered doubtful', [])];
  const ms = b => { const p = B.parties[b.party]; return p && p.msme && (p.msme === 'micro' || p.msme === 'small'); };
  const pb = [['Not due', -1e9, 0], ['Less than 1 year', 1, 365], ['1 to 2 years', 366, 730], ['2 to 3 years', 731, 1095], ['More than 3 years', 1096, 1e9]];
  const prow = (l, bills) => { const v = pb.map(() => 0); bills.forEach(b => (v[bucketOf(to - b.due, pb)] += b.out)); return { c: [l, ...v, sum(v)] }; };
  const pr = [prow('(i) MSME', Pb.filter(ms)), prow('(ii) Others', Pb.filter(b => !ms(b))), prow('(iii) Disputed dues, MSME', []), prow('(iv) Disputed dues, others', [])];
  rr.push(tot('Total', [0, 1, 2, 3, 4, 5, 6].map(j => sumCol(rr, j + 1)))); pr.push(tot('Total', [0, 1, 2, 3, 4, 5].map(j => sumCol(pr, j + 1))));
  return { sub: `As at ${fD(to)}, ageing from the due date of payment`, sections: [{ h: 'Trade receivables ageing schedule', cols: [C('Particulars'), ...bk.map(x => C(x[0], 'amt')), C('Total', 'amt')], rows: rr }, { h: 'Trade payables ageing schedule', cols: [C('Particulars'), ...pb.map(x => C(x[0], 'amt')), C('Total', 'amt')], rows: pr }], note: 'Receivables overdue for more than a year are shown as doubtful by default. Mark disputes on the bill to move them to the disputed rows.' };
});

/* ===== Books and registers ===== */
function particulars(B, v, a) {
  const others = v.lines.filter(x => x.a !== a); if (!others.length) return v.nar || '';
  if (v.party && !['DEBT', 'CRED'].includes(a) && B.parties[v.party]) return B.pname(v.party);
  const big = others.reduce((m, x) => (x.dr + x.cr > m.dr + m.cr ? x : m), others[0]);
  return big.pt && ['DEBT', 'CRED'].includes(big.a) ? B.pname(big.pt) : B.lname(big.a);
}
function ledgerRep(X, a, pt) {
  const { B, from, to } = X; const pl = B.isPL(a); const st = pl ? B.fyStart(from) : B.START - 1;
  let bal = 0; for (const p of B.byA[a] || []) { if (p.d >= from) break; if (p.d < st) continue; if (pt && p.pt !== pt) continue; bal += p.dr - p.cr; }
  const op = bal; const rows = [{ c: [null, '', '', 'Opening balance', null, null, op], cls: 'sub' }]; let dr = 0, cr = 0;
  for (const p of B.byA[a] || []) { if (p.d < from) continue; if (p.d > to) break; if (pt && p.pt !== pt) continue; if (p.u && to > p.u) continue; const v = B.V[p.v]; bal += p.dr - p.cr; dr += p.dr; cr += p.cr; rows.push({ c: [p.d, v.type, v.no, particulars(B, v, a), p.dr || null, p.cr || null, bal], go: 'V:' + v.id }); }
  rows.push({ c: [null, '', '', 'Closing balance', dr, cr, bal], cls: 'tot' });
  return { op, dr, cr, bal, rows, cols: [C('Date', 'date'), C('Type'), C('No.'), C('Particulars'), C('Debit', 'amt'), C('Credit', 'amt'), C('Balance', 'drcr')] };
}
R_('ledger', 'books', 'Ledger', 'range', 'Any ledger account, with running balance and drill-down to vouchers.', X => {
  const { B } = X; const a = B.L[ST.acct] ? ST.acct : 'HDFC'; const r = ledgerRep(X, a);
  return { title: 'Ledger: ' + B.lname(a), sub: `${fD(X.from)} to ${fD(X.to)}`, kpis: [['Opening', fA(Math.abs(r.op)) + (r.op >= 0 ? ' Dr' : ' Cr'), ''], ['Debits', fC(r.dr), ''], ['Credits', fC(r.cr), ''], ['Closing', fA(Math.abs(r.bal)) + (r.bal >= 0 ? ' Dr' : ' Cr'), B.L[a].sch3]], sections: [{ cols: r.cols, rows: r.rows }] };
}, { extra: ['acct'] });
R_('party-ledger', 'books', 'Party ledger', 'range', 'Customer or supplier account with open bills.', X => {
  const { B, to } = X; const parties = Object.values(B.parties).filter(p => p.type !== 'expense' || true);
  const pid = B.parties[ST.party] ? ST.party : (parties.find(p => p.type === 'customer') || {}).id; ST.party = pid; const p = B.parties[pid] || {};
  const a = p.type === 'customer' ? 'DEBT' : 'CRED'; const r = B.byA[pid] ? ledgerRep(X, pid) : ledgerRep(X, a, pid);
  const ob = B.openBillsAt(p.type === 'customer' ? 'R' : 'P', to, pid).map(b => ({ c: [b.no, b.d, b.due, b.amt, b.out, Math.max(0, to - b.due), to - b.due > 0 ? pill('Overdue', to - b.due > 60 ? 'r' : 'a') : pill('Not due', 'g')] }));
  return { title: (p.name || 'Party') + ', ledger', sub: `${fD(X.from)} to ${fD(X.to)}${p.gstin ? ' · GSTIN ' + p.gstin : ''}${p.msme ? ' · MSME (' + p.msme + ')' : ''}`, kpis: [['Balance', fA(Math.abs(r.bal)) + (r.bal >= 0 ? ' Dr' : ' Cr'), p.type === 'customer' ? 'They owe you' : 'You owe them'], ['Open bills', String(ob.length), fC(sumCol(ob, 4))], ['Credit days', String(p.terms_days ?? '–'), p.credit_limit ? 'Limit ' + fC(p.credit_limit) : ''], ['City', p.city || '–', stName(p.state_code)]],
    sections: [{ h: 'Ledger', cols: r.cols, rows: r.rows }, { h: 'Open bills', cols: [C('Bill'), C('Date', 'date'), C('Due', 'date'), C('Amount', 'amt'), C('Pending', 'amt'), C('Overdue days', 'days'), C('Status')], rows: ob }] };
}, { extra: ['party'] });
R_('cashbook', 'books', 'Cash book', 'range', 'Cash in hand with every receipt and payment.', X => { const r = ledgerRep(X, 'CASH'); return { sub: `${fD(X.from)} to ${fD(X.to)}`, kpis: [['Opening', fC(r.op), ''], ['Cash in', fC(r.dr), ''], ['Cash out', fC(r.cr), ''], ['Closing', fC(r.bal), '']], sections: [{ cols: r.cols, rows: r.rows }] }; });
R_('bankbook', 'books', 'Bank book', 'range', 'Bank and cash credit accounts.', X => { const { B } = X; const banks = Object.values(B.L).filter(l => l.sch3 === 'Cash and cash equivalents' && l.id !== 'CASH' || l.sch3 === 'Short-term borrowings'); const a = banks.some(l => l.id === ST.acct) ? ST.acct : (banks[0] || {}).id || 'HDFC'; const r = ledgerRep(X, a); return { title: 'Bank book: ' + B.lname(a), sub: `${fD(X.from)} to ${fD(X.to)}`, kpis: [['Opening', fA(Math.abs(r.op)) + (r.op >= 0 ? ' Dr' : ' Cr'), ''], ['Deposits', fC(r.dr), ''], ['Withdrawals', fC(r.cr), ''], ['Closing', fA(Math.abs(r.bal)) + (r.bal >= 0 ? ' Dr' : ' Cr'), '']], sections: [{ cols: r.cols, rows: r.rows }] }; }, { extra: ['bank'] });
R_('brs', 'books', 'Bank reconciliation', 'asof', 'Book balance against the bank statement, with items not yet cleared.', X => {
  const { B, to } = X; const a = 'HDFC'; const book = B.bal(a, B.START - 1, to); const dep = [], iss = [];
  for (const p of B.byA[a] || []) { if (p.d > to) break; if (p.clr != null && p.clr > to) { const v = B.V[p.v]; (p.dr ? dep : iss).push({ c: [p.d, v.type, v.no, particulars(B, v, a), v.mode || '', p.dr || p.cr, p.clr], go: 'V:' + v.id }); } }
  const sd = sumCol(dep, 5), si = sumCol(iss, 5); const bank = book - sd + si;
  const cols = [C('Date', 'date'), C('Type'), C('No.'), C('Party'), C('Mode'), C('Amount', 'amt'), C('Cleared on', 'date')];
  return { sub: `HDFC Bank current account, as at ${fD(to)}`, kpis: [['Balance as per books', fC(book), ''], ['Deposited, not yet credited', fC(sd), dep.length + ' items'], ['Issued, not yet presented', fC(si), iss.length + ' items'], ['Balance as per bank', fC(bank), 'Matches the statement']],
    sections: [{ h: 'Summary', cols: [C('Particulars'), C('Amount', 'amt')], rows: [{ c: ['Balance as per books', book] }, { c: ['Less: cheques deposited but not credited', -sd] }, { c: ['Add: cheques issued but not presented', si] }, tot('Balance as per bank statement', [bank])] }, { h: 'Deposited, not yet credited', cols, rows: dep }, { h: 'Issued, not yet presented', cols, rows: iss }],
    note: 'Clearing dates come from the bank statement import. Auto-matching of statement lines is planned for Phase 2.' };
});
R_('daybook', 'books', 'Day book', 'range', 'Every voucher in date order.', X => {
  const { B, from, to } = X; const vs = B.V.filter(v => v.d >= from && v.d <= to && v.type !== 'Opening').sort((a, b) => b.d - a.d || b.id - a.id);
  const by = groupBy(vs, v => v.type);
  return { sub: `${fD(from)} to ${fD(to)}, ${vs.length.toLocaleString('en-IN')} vouchers`, kpis: [...[...by.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([t, l]) => [t, l.length.toLocaleString('en-IN'), fC(sum(l, v => v.amount))])],
    sections: [{ cols: [C('Date', 'date'), C('Type'), C('No.'), C('Particulars'), C('Amount', 'amt'), C('Narration')], rows: vs.map(v => ({ c: [v.d, v.type, v.no, v.party ? B.pname(v.party) : particulars(B, v, v.lines[0]?.a), v.amount, v.nar], go: 'V:' + v.id })) }] };
});
R_('salesreg', 'books', 'Sales register', 'range', 'Every sales invoice with GST split.', X => {
  const { B, from, to } = X; const s = B.sales.filter(x => x.d >= from && x.d <= to);
  const rows = s.map(x => ({ c: [x.d, x.no, B.pname(x.party), (B.parties[x.party] || {}).gstin || 'Unregistered', stName(x.pos), x.tx, x.cg, x.sg, x.ig, x.total], go: 'V:' + x.v }));
  rows.push(tot('Total', ['', '', '', '', sumCol(rows, 5), sumCol(rows, 6), sumCol(rows, 7), sumCol(rows, 8), sumCol(rows, 9)]));
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Invoices', s.length.toLocaleString('en-IN'), ''], ['Taxable value', fC(sum(s, x => x.tx)), ''], ['GST charged', fC(sum(s, x => x.cg + x.sg + x.ig)), ''], ['Average invoice', fC(sum(s, x => x.total) / (s.length || 1)), '']], sections: [{ cols: [C('Date', 'date'), C('Invoice'), C('Customer'), C('GSTIN'), C('Place of supply'), C('Taxable', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('IGST', 'amt'), C('Total', 'amt')], rows }], src: 'sales' };
});
R_('purreg', 'books', 'Purchase register', 'range', 'Every purchase bill with GST split.', X => {
  const { B, from, to } = X; const s = B.purchases.filter(x => x.d >= from && x.d <= to);
  const rows = s.map(x => ({ c: [x.d, x.no, x.bill, B.pname(x.party), (B.parties[x.party] || {}).gstin || '', x.tx, x.cg, x.sg, x.ig, x.total], go: 'V:' + x.v }));
  rows.push(tot('Total', ['', '', '', '', sumCol(rows, 5), sumCol(rows, 6), sumCol(rows, 7), sumCol(rows, 8), sumCol(rows, 9)]));
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Bills', s.length.toLocaleString('en-IN'), ''], ['Taxable value', fC(sum(s, x => x.tx)), ''], ['GST input', fC(sum(s, x => x.cg + x.sg + x.ig)), ''], ['Suppliers', String(new Set(s.map(x => x.party)).size), '']], sections: [{ cols: [C('Date', 'date'), C('Our no.'), C('Supplier bill'), C('Supplier'), C('GSTIN'), C('Taxable', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('IGST', 'amt'), C('Total', 'amt')], rows }], src: 'purchases' };
});
R_('notesreg', 'books', 'Credit and debit notes', 'range', 'Returns and rate differences, with the invoice each one adjusts.', X => {
  const { B, from, to } = X; const s = B.notes.filter(x => x.d >= from && x.d <= to);
  const rows = s.map(x => ({ c: [x.d, x.type, x.no, B.pname(x.party), x.against || '', x.reason || '', x.tx, x.cg + x.sg + x.ig, x.total], go: 'V:' + x.v }));
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Notes', String(s.length), ''], ['Value', fC(sum(s, x => x.total)), ''], ['Return rate', fP(sum(s, x => x.tx) / (sum(B.sales.filter(x => x.d >= from && x.d <= to), x => x.tx) || 1) * 100, 2), 'Of sales'], ['Top reason', [...groupBy(s, x => x.reason).entries()].sort((a, b) => b[1].length - a[1].length)[0]?.[0] || '–', '']], sections: [{ cols: [C('Date', 'date'), C('Type'), C('No.'), C('Party'), C('Against invoice'), C('Reason'), C('Taxable', 'amt'), C('GST', 'amt'), C('Total', 'amt')], rows }] };
});
R_('journalreg', 'books', 'Journal and expense register', 'range', 'Journals, contra entries and expense bills.', X => {
  const { B, from, to } = X; const vs = B.V.filter(v => v.d >= from && v.d <= to && v.doc && v.doc.kind === 'voucher');
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [...groupBy(vs, v => v.type)].slice(0, 4).map(([t, l]) => [t, String(l.length), fC(sum(l, v => v.amount))]), sections: [{ cols: [C('Date', 'date'), C('Type'), C('No.'), C('Particulars'), C('Narration'), C('Amount', 'amt')], rows: vs.map(v => ({ c: [v.d, v.type, v.no, v.party ? B.pname(v.party) : B.lname(v.lines[0]?.a), v.nar, v.amount], go: 'V:' + v.id })) }] };
});
R_('audit', 'books', 'Audit trail (edit log)', 'range', 'Who changed which voucher, when, and what changed.', X => {
  const { B, from, to } = X; const a = B.audit.filter(x => { const d = nd(x.at.slice(0, 10)); return d >= from && d <= to; }).sort((p, q) => q.at.localeCompare(p.at));
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Edits', String(a.length), ''], ['Deletions', String(a.filter(x => x.action === 'Deleted').length), ''], ['After GST filing', String(a.filter(x => x.after_filing).length), 'Need a reason'], ['People', String(new Set(a.map(x => x.user)).size), '']],
    sections: [{ cols: [C('When'), C('User'), C('Action'), C('Document'), C('Number'), C('Field'), C('From'), C('To'), C('Flag')], rows: a.map(x => ({ c: [x.at.slice(8, 10) + ' ' + MON[+x.at.slice(5, 7) - 1] + ' ' + x.at.slice(0, 4) + ', ' + x.at.slice(11), x.user, x.action, x.doc_kind, x.doc_no, x.field, x.from, x.to, x.after_filing ? pill('After GST filing', 'r') : x.action === 'Deleted' ? pill('Deleted', 'a') : ''] })) }],
    note: 'The edit log cannot be switched off or changed, as the Companies (Accounts) Rules require since 1 April 2023.' };
});

/* ===== GST ===== */
function monthSales(B, m) { const a = mStart(m), b = mEnd(m); return { s: B.sales.filter(x => x.d >= a && x.d <= b), n: B.notes.filter(x => x.d >= a && x.d <= b && x.type === 'Credit note') }; }
function hsnRows(B, s, n) {
  const map = new Map(); const add = (l, sign, b2b) => { const it = B.items[l.item_id] || {}; const k = (it.hsn || '') + '|' + l.gst_rate + '|' + (b2b ? 'B2B' : 'B2C'); const r = map.get(k) || { hsn: it.hsn, desc: it.category || it.name, uqc: { Bag: 'BAG', Kg: 'KGS', Box: 'BOX', Nos: 'NOS', Thousand: 'THD', Brass: 'OTH', Bucket: 'BKT', Pack: 'PAC', Coil: 'ROL', Sheet: 'NOS', Metre: 'MTR', 'Sq ft': 'SQF' }[it.unit] || 'OTH', rate: l.gst_rate, b2b, q: 0, tx: 0, ig: 0, cg: 0, sg: 0 }; r.q += sign * l.qty; r.tx += sign * l.taxable; r.ig += sign * (l.igst || 0); r.cg += sign * (l.cgst || 0); r.sg += sign * (l.sgst || 0); map.set(k, r); };
  s.forEach(x => x.lines.forEach(l => add(l, 1, x.b2b))); n.forEach(x => x.lines.forEach(l => add(l, -1, !!(B.parties[x.party] || {}).gstin)));
  return [...map.values()].sort((a, b) => (a.b2b === b.b2b ? 0 : a.b2b ? -1 : 1) || a.hsn.localeCompare(b.hsn) || a.rate - b.rate);
}
const due = (m, day) => dn(+addM(m, 1).slice(0, 4), +addM(m, 1).slice(5, 7), day);
R_('gstr1', 'gst', 'GSTR-1', 'month', 'Outward supplies by table: B2B, B2CL, B2CS, credit notes, HSN and documents.', X => {
  const { B, P } = X; const m = P.month; const { s, n } = monthSales(B, m); const ret = B.returns.find(r => r.period === m);
  const b2b = s.filter(x => x.b2b), b2cl = s.filter(x => !x.b2b && !x.intra && x.total > 100000), b2cs = s.filter(x => !x.b2b && !(b2cl.includes(x)));
  const cdnr = n.filter(x => (B.parties[x.party] || {}).gstin), cdnur = n.filter(x => !(B.parties[x.party] || {}).gstin);
  const T = a => [a.length, sum(a, x => x.tx), sum(a, x => x.ig), sum(a, x => x.cg), sum(a, x => x.sg), sum(a, x => x.ig + x.cg + x.sg)];
  const summ = [['4A', 'B2B, taxable supplies to registered persons', b2b], ['5', 'B2CL, inter-state to unregistered over ₹1 lakh', b2cl], ['7', 'B2CS, other supplies to unregistered persons', b2cs], ['9B', 'Credit notes, registered (CDNR)', cdnr], ['9B', 'Credit notes, unregistered (CDNUR)', cdnur]].map(([t, d, a]) => ({ c: [t, d, ...T(a)] }));
  const net = T(s).map((v, i) => i === 0 ? v : v - T(n)[i]);
  summ.push(tot('Net', ['', '', ...net.slice(1)]));
  const b2cMap = new Map(); b2cs.forEach(x => x.lines.forEach(l => { const k = x.pos + '|' + l.gst_rate; const r = b2cMap.get(k) || [stName(x.pos), l.gst_rate, 0, 0, 0, 0]; r[2] += l.taxable; r[3] += l.igst; r[4] += l.cgst; r[5] += l.sgst; b2cMap.set(k, r); }));
  const hsn = hsnRows(B, s, n);
  const inv = s.map(x => x.no).sort(); const cns = n.map(x => x.no).sort();
  const status = ret ? pill('Filed ' + fD(ret.gstr1_filed), nd(ret.gstr1_filed) > due(m, 11) ? 'a' : '') : pill('Due ' + fD(due(m, 11)), B.TODAY > due(m, 11) ? 'r' : 'a');
  const cols = [C('Date', 'date'), C('Invoice'), C('Customer'), C('GSTIN'), C('Place of supply'), C('Rate'), C('Taxable', 'amt'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('Invoice value', 'amt')];
  const invRow = x => ({ c: [x.d, x.no, B.pname(x.party), (B.parties[x.party] || {}).gstin || '', stName(x.pos), [...new Set(x.lines.map(l => l.gst_rate + '%'))].join(', '), x.tx, x.ig, x.cg, x.sg, x.total], go: 'V:' + x.v });
  return { sub: `Return period ${mL(m)}${ret ? ' · ARN ' + ret.arn1 : ''}`, status,
    kpis: [['Taxable value', fC(net[1]), `${s.length} invoices, ${n.length} credit notes`], ['Tax', fC(net[5]), `IGST ${fC(net[2])} · CGST ${fC(net[3])} · SGST ${fC(net[4])}`], ['B2B invoices', String(b2b.length), 'All with IRN from the e-invoice portal'], ['Status', ret ? 'Filed' : 'Ready to file', ret ? fD(ret.gstr1_filed) : 'Due ' + fD(due(m, 11))]],
    sections: [
      { tab: 'Summary', h: 'Summary by table', cols: [C('Table'), C('Description'), C('Count', 'num'), C('Taxable', 'amt'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('Total tax', 'amt')], rows: summ },
      { tab: 'B2B (4A)', h: 'B2B invoices', cols, rows: b2b.map(invRow) },
      { tab: 'B2CL (5)', h: 'B2C large invoices', cols, rows: b2cl.map(invRow) },
      { tab: 'B2CS (7)', h: 'B2C small, by state and rate', cols: [C('Place of supply'), C('Rate', 'pct'), C('Taxable', 'amt'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt')], rows: [...b2cMap.values()].map(c => ({ c })) },
      { tab: 'Notes (9B)', h: 'Credit notes', cols: [C('Date', 'date'), C('Note'), C('Party'), C('GSTIN'), C('Against'), C('Taxable', 'amt'), C('Tax', 'amt'), C('Value', 'amt')], rows: n.map(x => ({ c: [x.d, x.no, B.pname(x.party), (B.parties[x.party] || {}).gstin || 'Unregistered', x.against, x.tx, x.cg + x.sg + x.ig, x.total], go: 'V:' + x.v })) },
      { tab: 'HSN (12)', h: 'HSN summary, B2B and B2C shown separately', cols: [C('Type'), C('HSN'), C('Description'), C('UQC'), C('Quantity', 'qty'), C('Rate', 'pct'), C('Taxable', 'amt'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt')], rows: hsn.map(r => ({ c: [r.b2b ? 'B2B' : 'B2C', r.hsn, r.desc, r.uqc, r.q, r.rate, r.tx, r.ig, r.cg, r.sg] })) },
      { tab: 'Documents (13)', h: 'Documents issued', cols: [C('Document type'), C('From'), C('To'), C('Total', 'num'), C('Cancelled', 'num'), C('Net issued', 'num')], rows: [{ c: ['Invoices for outward supply', inv[0] || '', inv[inv.length - 1] || '', inv.length, 0, inv.length] }, { c: ['Credit notes', cns[0] || '', cns[cns.length - 1] || '', cns.length, 0, cns.length] }] },
    ], note: 'Numera prepares the return file. Filing through a GST Suvidha Provider is planned; nothing is sent to the portal from the prototype.' };
});
function setoff(out, cr) {
  const o = Object.assign({}, out), c = Object.assign({}, cr), u = {};
  const use = (k, from, to) => { const v = Math.min(c[from], o[to]); c[from] -= v; o[to] -= v; u[k] = v; };
  use('ii', 'i', 'i'); use('ic', 'i', 'c'); use('is', 'i', 's'); use('cc', 'c', 'c'); use('ci', 'c', 'i'); use('ss', 's', 's'); use('si', 's', 'i');
  return { u, cash: o, left: c };
}
function itcBooks(B, a, b) {
  const L = []; B.purchases.filter(x => x.d >= a && x.d <= b).forEach(x => L.push({ party: x.party, bill: x.bill, d: x.d, tx: x.tx, c: x.cg, s: x.sg, i: x.ig, v: x.v }));
  B.V.filter(v => v.d >= a && v.d <= b && v.doc && v.doc.gst && v.party).forEach(v => L.push({ party: v.party, bill: v.doc.supplier_bill_no, d: v.d, tx: v.doc.gst.taxable, c: v.doc.gst.cgst, s: v.doc.gst.sgst, i: 0, v: v.id }));
  return L;
}
R_('gstr3b', 'gst', 'GSTR-3B', 'month', 'Summary return: outward tax, ITC from GSTR-2B, set-off and cash payment.', X => {
  const { B, P } = X; const m = P.month; const { s, n } = monthSales(B, m); const ret = B.returns.find(r => r.period === m);
  const tx = sum(s, x => x.tx) - sum(n, x => x.tx); const out = ret ? ret.outward : { c: sum(s, x => x.cg) - sum(n, x => x.cg), s: sum(s, x => x.sg) - sum(n, x => x.sg), i: sum(s, x => x.ig) - sum(n, x => x.ig) };
  const tb = B.twoB.filter(x => x.period === m); const avail = ret ? ret.itc_available : { c: sum(tb, x => x.cgst), s: sum(tb, x => x.sgst), i: sum(tb, x => x.igst) };
  const prevRet = B.returns.find(r => r.period === addM(m, -1)); const ecl = prevRet ? prevRet.ecl_closing : { c: 0, s: 0, i: 0 };
  const so = setoff(out, { c: avail.c + ecl.c, s: avail.s + ecl.s, i: avail.i + ecl.i });
  const cash = ret ? ret.cash : so.cash; const used = ret ? ret.itc_used : { c: so.u.cc + so.u.ci, s: so.u.ss + so.u.si, i: so.u.ii + so.u.ic + so.u.is };
  const inter = groupBy(s.filter(x => !x.b2b && !x.intra), x => x.pos);
  const bk = itcBooks(B, mStart(m), mEnd(m)); const bkT = sum(bk, x => x.c + x.s + x.i);
  const row = (t, d, v) => ({ c: [t, d, ...v] });
  return { sub: `Return period ${mL(m)}${ret ? ' · ARN ' + ret.arn3b : ''}`, status: ret ? pill('Filed ' + fD(ret.gstr3b_filed), nd(ret.gstr3b_filed) > due(m, 20) ? 'a' : '') : pill('Due ' + fD(due(m, 20)), 'a'),
    kpis: [['Output tax', fC(out.c + out.s + out.i), 'Table 3.1(a)'], ['ITC claimed', fC(avail.c + avail.s + avail.i), 'From GSTR-2B'], ['Paid in cash', fC(cash.c + cash.s + cash.i), ret && ret.interest ? `plus interest ${fC(ret.interest)}` : 'Table 6.1'], ['ITC in books, not in 2B', fC(Math.max(0, bkT - (avail.c + avail.s + avail.i))), 'Carried to later months']],
    sections: [
      { h: '3.1 Outward supplies', cols: [C('Table'), C('Nature of supplies'), C('Taxable', 'amt'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('Cess', 'amt')], rows: [row('3.1(a)', 'Outward taxable supplies (other than zero rated, nil and exempted)', [tx, out.i, out.c, out.s, 0]), row('3.1(b)', 'Outward taxable supplies, zero rated', [0, 0, 0, 0, 0]), row('3.1(c)', 'Other outward supplies, nil rated and exempted', [0, 0, 0, 0, 0]), row('3.1(d)', 'Inward supplies liable to reverse charge', [0, 0, 0, 0, 0]), row('3.1(e)', 'Non-GST outward supplies', [0, 0, 0, 0, 0])] },
      { h: '3.2 Inter-state supplies to unregistered persons', cols: [C('Place of supply'), C('Taxable', 'amt'), C('IGST', 'amt')], rows: [...inter].map(([pos, a]) => ({ c: [stName(pos), sum(a, x => x.tx), sum(a, x => x.ig)] })) },
      { h: '4 Eligible ITC', cols: [C('Table'), C('Details'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('Cess', 'amt')], rows: [row('4(A)(5)', 'All other ITC (as per GSTR-2B)', [avail.i, avail.c, avail.s, 0]), row('4(B)(2)', 'ITC reversed, others', [0, 0, 0, 0]), tot('4(C)', ['Net ITC available', avail.i, avail.c, avail.s, 0])] },
      { h: '6.1 Payment of tax', cols: [C('Tax'), C('Payable', 'amt'), C('Paid through IGST credit', 'amt'), C('Paid through CGST credit', 'amt'), C('Paid through SGST credit', 'amt'), C('Paid in cash', 'amt')], rows: [{ c: ['IGST', out.i, ret ? null : so.u.ii, ret ? null : so.u.ci, ret ? null : so.u.si, cash.i] }, { c: ['CGST', out.c, ret ? null : so.u.ic, ret ? null : so.u.cc, 0, cash.c] }, { c: ['SGST', out.s, ret ? null : so.u.is, 0, ret ? null : so.u.ss, cash.s] }, tot('Total', [out.i + out.c + out.s, null, null, null, cash.i + cash.c + cash.s])] },
    ], note: ret ? `Filed. Credit carried forward in the electronic credit ledger: IGST ${fC(ret.ecl_closing.i)}, CGST ${fC(ret.ecl_closing.c)}, SGST ${fC(ret.ecl_closing.s)}.` : 'Draft from your books and the GSTR-2B for the month. Check the set-off before filing.' };
});
R_('gstr2b', 'gst', 'GSTR-2B reconciliation', 'month', 'Purchase bills in books matched to the GSTR-2B your suppliers filed.', X => {
  const { B, P } = X; const m = P.month; const key = (g, b) => (g || '') + '|' + String(b || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const all2b = new Map(); B.twoB.forEach(x => all2b.set(key(x.gstin, x.bill_no), x));
  const bkAll = itcBooks(B, B.START, B.TODAY); const bkMap = new Map(); bkAll.forEach(x => bkMap.set(key((B.parties[x.party] || {}).gstin, x.bill), x));
  const rows = []; const st = { m: 0, v: 0, l: 0, n: 0, x: 0, e: 0 }; const amt = { m: 0, v: 0, l: 0, n: 0, x: 0, e: 0 };
  itcBooks(B, mStart(m), mEnd(m)).forEach(x => {
    const g = (B.parties[x.party] || {}).gstin; if (!g) return; const t = all2b.get(key(g, x.bill)); const tb = x.c + x.s + x.i;
    let s, k;
    if (!t) { s = pill('Not in any 2B yet', 'r'); k = 'n'; }
    else if (t.period > m) { s = pill('Supplier filed late, in ' + mS(t.period), 'a'); k = 'l'; }
    else if (Math.abs(t.taxable - x.tx) > 1) { s = pill('Value mismatch', 'a'); k = 'v'; }
    else { s = pill('Matched'); k = 'm'; }
    st[k]++; amt[k] += tb;
    rows.push({ c: [B.pname(x.party), g, x.bill, x.d, x.tx, tb, t ? t.taxable : null, t ? t.cgst + t.sgst + t.igst : null, t ? r2(tb - (t.cgst + t.sgst + t.igst)) : tb, s, k === 'n' ? 'Follow up with supplier' : k === 'v' ? 'Ask for a corrected invoice or credit note' : k === 'l' ? 'Claim in ' + mS(t.period) : ''], go: 'V:' + x.v });
  });
  B.twoB.filter(x => x.period === m).forEach(t => {
    const b = bkMap.get(key(t.gstin, t.bill_no)); const tt = t.cgst + t.sgst + t.igst;
    if (!b) { st.x++; amt.x += tt; rows.push({ c: [B.pname(t.party_id), t.gstin, t.bill_no, t.date, null, null, t.taxable, tt, -tt, pill('In 2B, not in books', 'r'), 'Book the bill or ask the supplier'] }); }
    else if (mk(b.d) < m) { st.e++; amt.e += tt; rows.push({ c: [B.pname(b.party), t.gstin, t.bill_no, b.d, b.tx, b.c + b.s + b.i, t.taxable, tt, 0, pill('Booked in ' + mS(mk(b.d)) + ', credit now available', 'g'), 'Claim this month'], go: 'V:' + b.v }); }
  });
  const ord = { 'In 2B, not in books': 0, 'Not in any 2B yet': 1, 'Value mismatch': 2 };
  rows.sort((a, b) => (ord[a.c[9].b] ?? 3) - (ord[b.c[9].b] ?? 3));
  return { sub: `GSTR-2B for ${mL(m)}, generated on 14 ${MON[+addM(m, 1).slice(5) - 1]}`, kpis: [['Matched', String(st.m), fC(amt.m) + ' ITC'], ['Value mismatch', String(st.v), fC(amt.v) + ' ITC'], ['Not in 2B', String(st.n + st.l), fC(amt.n + amt.l) + ' ITC on hold'], ['In 2B, not in books', String(st.x), fC(amt.x) + ' ITC unclaimed']],
    charts: [fig({ type: 'hbar', labels: ['Matched', 'Credit from earlier bills', 'Supplier filed late', 'Value mismatch', 'Not in any 2B', 'In 2B, not in books'], values: [amt.m, amt.e, amt.l, amt.v, amt.n, amt.x], colors: [pal()[0], pal()[7], pal()[1], pal()[1], pal()[8], pal()[8]] }, 190)],
    sections: [{ cols: [C('Supplier'), C('GSTIN'), C('Bill'), C('Date', 'date'), C('Books taxable', 'amt'), C('Books GST', 'amt'), C('2B taxable', 'amt'), C('2B GST', 'amt'), C('Difference', 'amt'), C('Status'), C('Action')], rows }],
    note: 'Matching uses supplier GSTIN and bill number, ignoring spaces and punctuation. ITC is claimed only when the bill appears in GSTR-2B.' };
});
R_('supscore', 'gst', 'Supplier compliance score', 'range', 'How reliably each supplier files GSTR-1, so your ITC is safe.', X => {
  const { B, from, to } = X; const key = (g, b) => (g || '') + '|' + String(b || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m2 = new Map(); B.twoB.forEach(x => m2.set(key(x.gstin, x.bill_no), x));
  const bills = itcBooks(B, from, to); const by = groupBy(bills, x => x.party); const rows = [];
  by.forEach((l, pid) => { const p = B.parties[pid] || {}; if (!p.gstin) return; let on = 0, late = 0, nf = 0, mm = 0, risk = 0; l.forEach(x => { const t = m2.get(key(p.gstin, x.bill)); if (!t) { nf++; risk += x.c + x.s + x.i; } else if (t.period > mk(x.d)) late++; else { on++; if (Math.abs(t.taxable - x.tx) > 1) mm++; } }); const n = l.length; const sc = Math.max(0, Math.round(100 - late / n * 60 - nf / n * 200 - mm / n * 80)); rows.push({ c: [p.name, p.gstin, n, on / n * 100, late, nf, mm, risk, sc, sc >= 90 ? pill('Reliable') : sc >= 75 ? pill('Watch', 'a') : pill('Risky', 'r')], go: 'PT:' + pid }); });
  rows.sort((a, b) => a.c[8] - b.c[8]);
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Suppliers scored', String(rows.length), ''], ['Risky', String(rows.filter(r => r.c[8] < 75).length), 'Score below 75'], ['ITC on hold', fC(sumCol(rows, 7)), 'Bills not in any 2B'], ['Average score', String(Math.round(sumCol(rows, 8) / (rows.length || 1))), 'Out of 100']],
    sections: [{ cols: [C('Supplier'), C('GSTIN'), C('Bills', 'num'), C('Filed on time', 'pct'), C('Filed late', 'num'), C('Not filed', 'num'), C('Mismatches', 'num'), C('ITC at risk', 'amt'), C('Score', 'num'), C('Rating')], rows }], note: 'Score = 100, less 60 × share filed late, 200 × share not filed and 80 × share mismatched. Numera suggests holding payment to risky suppliers until they file; you decide.' };
}, { ph: 2, ai: true });
R_('einv', 'gst', 'E-invoice and e-way bills', 'month', 'IRN, acknowledgement and e-way bill for each invoice.', X => {
  const { B, P } = X; const m = P.month; const { s } = monthSales(B, m); const rows = s.filter(x => x.b2b || x.ewb).map(x => ({ c: [x.d, x.no, B.pname(x.party), x.total, x.irn ? x.irn.slice(0, 10) + '…' + x.irn.slice(-6) : '', x.ack || '', x.ewb || (x.total > 50000 ? '' : 'Not needed'), x.vehicle || '', x.irn ? pill('IRN generated') : x.b2b ? pill('IRN missing', 'r') : pill('B2C, no IRN', 'g')], go: 'V:' + x.v }));
  return { sub: mL(m), kpis: [['Invoices with IRN', String(s.filter(x => x.irn).length), 'Turnover above ₹5 crore'], ['E-way bills', String(s.filter(x => x.ewb).length), 'Consignments over ₹50,000'], ['Missing IRN', String(s.filter(x => x.b2b && !x.irn).length), ''], ['Cancelled', '0', 'Within 24 hours only']],
    sections: [{ cols: [C('Date', 'date'), C('Invoice'), C('Customer'), C('Value', 'amt'), C('IRN'), C('Ack no.'), C('E-way bill'), C('Vehicle'), C('Status')], rows }], note: 'IRN and e-way bill numbers come back from the IRP and the e-way bill portal through the GSP connection.' };
});
R_('gststatus', 'gst', 'GST payments and filing status', 'none', 'Every month: tax, ITC used, cash paid and when each return was filed.', X => {
  const { B, P } = X; const rows = B.returns.slice().sort((a, b) => b.period.localeCompare(a.period)).map(r => { const l1 = nd(r.gstr1_filed) > due(r.period, 11), l3 = nd(r.gstr3b_filed) > due(r.period, 20); return { c: [mL(r.period), r.outward.c + r.outward.s + r.outward.i, r.itc_used.c + r.itc_used.s + r.itc_used.i, r.cash.c + r.cash.s + r.cash.i, r.interest, r.late_fee, nd(r.gstr1_filed), nd(r.gstr3b_filed), l1 || l3 ? pill('Filed late', 'a') : pill('On time')] }; });
  const cur = P.months.filter(m => !B.returns.some(r => r.period === m) && m < mk(B.TODAY)).map(m => { const { s, n } = monthSales(B, m); return { c: [mL(m), sum(s, x => x.cg + x.sg + x.ig) - sum(n, x => x.cg + x.sg + x.ig), null, null, null, null, null, null, pill(`GSTR-1 due ${fDs(due(m, 11))}, 3B due ${fDs(due(m, 20))}`, 'a')], cls: 'sub', go: 'R:gstr3b' }; });
  const all = cur.concat(rows);
  return { sub: 'All return periods in the books', kpis: [['Returns filed', String(rows.length * 2), 'GSTR-1 and 3B'], ['Filed late', String(rows.filter(r => r.c[8].k === 'a').length), 'months'], ['Cash paid', fC(sumCol(rows, 3)), 'All months'], ['Interest and late fee', fC(sumCol(rows, 4) + sumCol(rows, 5)), '']],
    charts: [fig({ type: 'bar', labels: rows.slice().reverse().map(r => r.c[0].slice(0, 3) + ' ' + r.c[0].slice(-2)), series: [{ name: 'Paid with ITC', values: rows.slice().reverse().map(r => r.c[2]) }, { name: 'Paid in cash', values: rows.slice().reverse().map(r => r.c[3]) }], stacked: true, alt: 'GST paid by month' }, 240)],
    sections: [{ cols: [C('Month'), C('Output tax', 'amt'), C('ITC used', 'amt'), C('Cash paid', 'amt'), C('Interest', 'amt'), C('Late fee', 'amt'), C('GSTR-1 filed', 'date'), C('GSTR-3B filed', 'date'), C('Status')], rows: all }] };
});
R_('hsn', 'gst', 'HSN-wise summary', 'range', 'Quantity, taxable value and tax by HSN code and rate.', X => {
  const { B, from, to } = X; const s = B.sales.filter(x => x.d >= from && x.d <= to), n = B.notes.filter(x => x.d >= from && x.d <= to && x.type === 'Credit note');
  const map = new Map(); hsnRows(B, s, n).forEach(r => { const k = r.hsn + '|' + r.rate; const o = map.get(k) || Object.assign({}, r, { q: 0, tx: 0, ig: 0, cg: 0, sg: 0 }); ['q', 'tx', 'ig', 'cg', 'sg'].forEach(f => (o[f] += r[f])); map.set(k, o); });
  const rows = [...map.values()].map(r => ({ c: [r.hsn, r.desc, r.uqc, r.q, r.rate, r.tx, r.ig, r.cg, r.sg, r.ig + r.cg + r.sg] }));
  rows.push(tot('Total', ['', '', '', '', sumCol(rows, 5), sumCol(rows, 6), sumCol(rows, 7), sumCol(rows, 8), sumCol(rows, 9)]));
  return { sub: `${fD(from)} to ${fD(to)}`, sections: [{ cols: [C('HSN'), C('Description'), C('UQC'), C('Quantity', 'qty'), C('Rate', 'pct'), C('Taxable', 'amt'), C('IGST', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('Total tax', 'amt')], rows }], note: 'Rates changed on 22 September 2025 (cement 28% to 18%, bricks 12% to 5%), so some HSN codes show two rates in a period that spans that date.' };
});
R_('gstr9', 'gst', 'GSTR-9 annual return', 'none', 'Annual summary for the last closed year, built from the monthly returns.', X => {
  const { B, P } = X; const fs = B.fyStart(B.TODAY) - 1; const f0 = B.fyStart(fs); const ms = []; for (let m = mk(f0); m <= mk(fs); m = addM(m, 1)) ms.push(m);
  const rets = B.returns.filter(r => ms.includes(r.period)); const s = B.sales.filter(x => x.d >= f0 && x.d <= fs), n = B.notes.filter(x => x.d >= f0 && x.d <= fs && x.type === 'Credit note');
  const b2b = s.filter(x => x.b2b), b2c = s.filter(x => !x.b2b); const T = a => [sum(a, x => x.tx), sum(a, x => x.cg), sum(a, x => x.sg), sum(a, x => x.ig)];
  const r = (t, d, v) => ({ c: [t, d, ...v] });
  const out3b = [sum(rets, x => x.outward.c), sum(rets, x => x.outward.s), sum(rets, x => x.outward.i)];
  const books = T(s).map((v, i) => v - T(n)[i]);
  return { sub: `${fyLabel(fs)} · due 31 December ${iso(fs).slice(0, 4)}`, kpis: [['Turnover in books', fC(books[0]), ''], ['Tax as per books', fC(books[1] + books[2] + books[3]), ''], ['Tax as per GSTR-3B', fC(sum(out3b)), ''], ['Difference', fA(books[1] + books[2] + books[3] - sum(out3b)), 'Should be nil']],
    sections: [{ cols: [C('Table'), C('Details'), C('Taxable', 'amt'), C('CGST', 'amt'), C('SGST', 'amt'), C('IGST', 'amt')], rows: [r('4A', 'Supplies to unregistered persons (B2C)', T(b2c)), r('4B', 'Supplies to registered persons (B2B)', T(b2b)), r('4I', 'Credit notes', T(n).map(v => -v)), tot('4N', ['Supplies on which tax is payable', ...books]), r('6A', 'ITC availed as per GSTR-3B', [null, sum(rets, x => x.itc_available.c), sum(rets, x => x.itc_available.s), sum(rets, x => x.itc_available.i)]), r('9', 'Tax paid in cash', [null, sum(rets, x => x.cash.c), sum(rets, x => x.cash.s), sum(rets, x => x.cash.i)]), r('9', 'Tax paid through ITC', [null, sum(rets, x => x.itc_used.c), sum(rets, x => x.itc_used.s), sum(rets, x => x.itc_used.i)])] }] };
}, { ph: 2 });

/* ===== Receivables and payables ===== */
function ageRep(X, side) {
  const { B, to } = X; const bills = B.openBillsAt(side, to); const by = groupBy(bills, b => b.party); const rows = []; const T = AGE_BKT.map(() => 0);
  by.forEach((l, pid) => { const v = AGE_BKT.map(() => 0); l.forEach(b => (v[bucketOf(to - b.due, AGE_BKT)] += b.out)); v.forEach((x, i) => (T[i] += x)); const p = B.parties[pid] || {}; rows.push({ c: [p.name || pid, side === 'R' ? p.salesperson || '' : p.msme ? 'MSME, ' + p.msme : '', sum(v), ...v], go: 'PT:' + pid }); });
  rows.sort((a, b) => b.c[2] - a.c[2]); const total = sum(T); rows.push(tot('Total', ['', total, ...T]));
  const overdue = total - T[0];
  return { total, T, overdue, rows, count: by.size, kpis: [[side === 'R' ? 'To receive' : 'To pay', fC(total), `${by.size} parties, ${bills.length} bills`], ['Overdue', fC(overdue), fP(overdue / (total || 1) * 100, 0) + ' of total'], ['Over 90 days', fC(T[4] + T[5]), side === 'R' ? 'Consider a reminder or a stop on credit' : 'Check for disputes'], ['Largest', rows[0] ? rows[0].c[0] : '–', rows[0] ? fC(rows[0].c[2]) : '']],
    charts: [fig({ type: 'hbar', labels: AGE_BKT.map(x => x[0]), values: T, colors: ['#94A3B8', '#F59E0B', '#F97316', '#EA580C', '#DC2626', '#991B1B'].map((c, i) => i === 0 ? pal()[0] : c) }, 220)],
    sections: [{ cols: [C(side === 'R' ? 'Customer' : 'Supplier'), C(side === 'R' ? 'Salesperson' : 'Category'), C('Total', 'amt'), ...AGE_BKT.map(x => C(x[0], 'amt'))], rows }] };
}
R_('recage', 'out', 'Receivables ageing', 'asof', 'What customers owe, by how long it is overdue.', X => Object.assign(ageRep(X, 'R'), { sub: `As at ${fD(X.to)}, ageing from the due date` }));
R_('payage', 'out', 'Payables ageing', 'asof', 'What you owe suppliers, by how long it is overdue.', X => Object.assign(ageRep(X, 'P'), { sub: `As at ${fD(X.to)}, ageing from the due date` }));
function billsRep(X, side) {
  const { B, to } = X; const bills = B.openBillsAt(side, to).sort((a, b) => a.due - b.due);
  const rows = bills.map(b => { const p = B.parties[b.party] || {}; const od = to - b.due; return { c: [p.name, b.no, b.d, b.due, b.amt, b.out, Math.max(0, od), side === 'R' ? p.salesperson || '' : p.msme || '', od > 0 ? pill(od > 90 ? 'Over 90 days' : 'Overdue', od > 60 ? 'r' : 'a') : pill('Not due', 'g')], go: 'PT:' + b.party }; });
  return { sub: `As at ${fD(to)}`, kpis: [['Open bills', String(bills.length), ''], ['Pending', fC(sum(bills, b => b.out)), ''], ['Overdue bills', String(bills.filter(b => to > b.due).length), fC(sum(bills.filter(b => to > b.due), b => b.out))], ['Oldest', bills[0] ? Math.max(0, to - bills[0].due) + ' days' : '–', bills[0] ? B.pname(bills[0].party) : '']],
    sections: [{ cols: [C(side === 'R' ? 'Customer' : 'Supplier'), C('Bill'), C('Bill date', 'date'), C('Due date', 'date'), C('Amount', 'amt'), C('Pending', 'amt'), C('Days overdue', 'days'), C(side === 'R' ? 'Salesperson' : 'MSME'), C('Status')], rows }] };
}
R_('recbills', 'out', 'Outstanding receivables, bill-wise', 'asof', 'Each unpaid customer invoice.', X => billsRep(X, 'R'));
R_('paybills', 'out', 'Outstanding payables, bill-wise', 'asof', 'Each unpaid supplier bill.', X => billsRep(X, 'P'));
const paidOn = b => { let s = 0; for (const a of b.allocs.slice().sort((x, y) => x.d - y.d)) { s += a.amt; if (s >= b.amt - 1) return a.d; } return null; };
R_('msme', 'out', 'MSME 45-day tracker', 'range', 'Bills from micro and small suppliers and whether each was paid within 45 days.', X => {
  const { B, from, to } = X; const rate = 0.0575 * 3; const bills = B.bills.filter(b => b.side === 'P' && b.d >= from && b.d <= to && ['micro', 'small'].includes((B.parties[b.party] || {}).msme));
  let late = 0, intr = 0, risk = 0; const rows = bills.map(b => { const p = B.parties[b.party]; const term = Math.min(45, p.terms_days || 45); const dueBy = b.d + term; const pd = paidOn(b); const days = (pd ?? to) - b.d; let s; if (pd != null) { s = pd <= dueBy ? pill('Paid in time') : pill('Paid late', 'r'); if (pd > dueBy) { late++; intr += b.amt * rate * (pd - dueBy) / 365; } } else if (to > dueBy) { s = pill('Overdue, unpaid', 'r'); risk += b.amt; intr += b.amt * rate * (to - dueBy) / 365; } else s = pill(`${dueBy - to} days left`, 'a'); return { c: [p.name, p.msme, p.udyam || '', b.no, b.d, b.amt, term, dueBy, pd, days, s], go: 'PT:' + b.party }; }).sort((a, b) => b.c[4] - a.c[4]);
  return { sub: `Bills dated ${fD(from)} to ${fD(to)}`, kpis: [['MSME bills', String(bills.length), fC(sum(bills, b => b.amt))], ['Paid late', String(late), 'After 45 days or the agreed term'], ['Unpaid past due', fC(risk), 'Expense at risk of disallowance'], ['Interest exposure', fC(intr), 'At 3× the bank rate, simple estimate']],
    sections: [{ cols: [C('Supplier'), C('Category'), C('Udyam no.'), C('Bill'), C('Bill date', 'date'), C('Amount', 'amt'), C('Term (days)', 'num'), C('Pay by', 'date'), C('Paid on', 'date'), C('Days taken', 'days'), C('Status')], rows }],
    note: 'Payments to micro and small enterprises later than 45 days (or the agreed term, if shorter) are allowed as an expense only in the year they are paid (old section 43B(h)); confirm the matching provision under the Income-tax Act, 2025 with your CA. Interest under section 16 of the MSMED Act is three times the RBI bank rate, compounded monthly; the bank rate is a setting (5.75% here).' };
});
R_('interest', 'out', 'Interest on overdue bills', 'asof', 'Interest you could charge customers on overdue invoices.', X => {
  const { B, to } = X; const r = 0.18; const bills = B.openBillsAt('R', to).filter(b => to > b.due);
  const rows = bills.map(b => ({ c: [B.pname(b.party), b.no, b.due, b.out, to - b.due, b.out * r * (to - b.due) / 365], go: 'PT:' + b.party })).sort((a, b) => b.c[5] - a.c[5]);
  return { sub: `As at ${fD(to)}, at 18% a year from the due date`, kpis: [['Overdue bills', String(rows.length), ''], ['Interest due', fC(sumCol(rows, 5)), 'If charged on every overdue bill'], ['Largest', rows[0] ? rows[0].c[0] : '–', rows[0] ? fC(rows[0].c[5]) : ''], ['Rate', '18% a year', 'Per invoice terms']], sections: [{ cols: [C('Customer'), C('Bill'), C('Due date', 'date'), C('Pending', 'amt'), C('Days overdue', 'days'), C('Interest', 'amt')], rows }], note: 'Raise an interest debit note from here in Phase 2.' };
}, { ph: 2 });
R_('forecast', 'out', 'Collection forecast', 'asof', 'When open invoices are likely to be paid, from each customer\'s payment habits.', X => {
  const { B, to } = X; const hist = {}; B.bills.filter(b => b.side === 'R' && b.src && b.src.no).forEach(b => { const pd = paidOn(b); if (pd != null && pd <= to) (hist[b.party] = hist[b.party] || []).push(pd - b.due); });
  const avg = pid => { const h = hist[pid] || []; return h.length ? h.reduce((s, x) => s + x, 0) / h.length : 15; };
  const open = B.openBillsAt('R', to); const wk = Array.from({ length: 9 }, () => 0); const rows = open.map(b => { const a = avg(b.party); const exp = Math.max(to + 1, Math.round(b.due + a)); const w = Math.min(8, Math.floor((exp - to - 1) / 7)); wk[w] += b.out; return { c: [B.pname(b.party), b.no, b.due, b.out, Math.round(a), exp, a > 45 ? pill('Slow payer', 'r') : a > 15 ? pill('Pays late', 'a') : pill('Reliable')], go: 'PT:' + b.party }; }).sort((a, b) => a.c[5] - b.c[5]);
  const labels = wk.map((_, i) => i < 8 ? 'Wk ' + (i + 1) : 'Later');
  return { sub: `From ${fD(to + 1)}, next 8 weeks`, kpis: [['Next 2 weeks', fC(wk[0] + wk[1]), 'Expected in the bank'], ['Next 4 weeks', fC(wk[0] + wk[1] + wk[2] + wk[3]), ''], ['After 8 weeks', fC(wk[8]), 'Needs follow-up'], ['Open invoices', String(open.length), fC(sum(open, b => b.out))]], charts: [fig({ type: 'bar', labels, series: [{ name: 'Expected receipts', values: wk }], alt: 'Expected receipts by week' }, 220)],
    sections: [{ cols: [C('Customer'), C('Bill'), C('Due date', 'date'), C('Pending', 'amt'), C('Usual delay (days)', 'num'), C('Expected on', 'date'), C('Habit')], rows }], note: 'Numera learns each customer\'s average delay from paid invoices. A WhatsApp reminder draft in the customer\'s language is planned for Phase 2.' };
}, { ph: 2, ai: true });

/* ===== Sales and purchase analysis ===== */
const DIMS = { customer: ['Customer', (B, s) => B.pname(s.party), s => 'PT:' + s.party], item: ['Item', (B, s, l) => (B.items[l.item_id] || {}).name, (s, l) => 'I:' + l.item_id], category: ['Category', (B, s, l) => (B.items[l.item_id] || {}).category || 'General'], brand: ['Brand', (B, s, l) => (B.items[l.item_id] || {}).brand || '–'], state: ['State', (B, s) => stName(s.pos)], city: ['City', (B, s) => (B.parties[s.party] || {}).city || '–'], salesperson: ['Salesperson', (B, s) => s.rep || '–'], month: ['Month', (B, s) => mk(s.d)], supplier: ['Supplier', (B, s) => B.pname(s.party), s => 'PT:' + s.party] };
function salesBy(X, dim, purchases) {
  const { B, from, to, P } = X; const [lab, kf, gof] = DIMS[dim]; const lineLevel = ['item', 'category', 'brand'].includes(dim);
  const src = purchases ? B.purchases : B.sales;
  const agg = (a, b) => { const m = new Map(); src.forEach(s => { if (s.d < a || s.d > b) return; s.lines.forEach(l => { const k = kf(B, s, l); const o = m.get(k) || { k, n: new Set(), q: 0, tx: 0, cost: 0, go: gof ? gof(s, l) : null, unit: lineLevel && dim === 'item' ? (B.items[l.item_id] || {}).unit : '' }; o.n.add(s.no); o.q += l.qty; o.tx += l.taxable; o.cost += l.cost || 0; m.set(k, o); }); }); return m; };
  const cur = agg(from, to); const hasLY = P.ly[0] >= B.START && ST.cmp; const ly = hasLY ? agg(P.ly[0], P.ly[1]) : new Map();
  const T = sum([...cur.values()], o => o.tx);
  const list = [...cur.values()].sort((a, b) => dim === 'month' ? a.k.localeCompare(b.k) : b.tx - a.tx);
  const rows = list.map(o => { const l = ly.get(o.k); const gp = o.tx - o.cost; const c = [dim === 'month' ? mL(o.k) : o.k, o.n.size]; if (dim === 'item') c.push(o.q, o.unit); c.push(o.tx, o.tx / T * 100); if (!purchases) c.push(gp, gp / o.tx * 100); if (hasLY) c.push(l ? l.tx : null, l ? pct(o.tx, l.tx) : null); return { c, go: o.go }; });
  const cols = [C(lab), C(purchases ? 'Bills' : 'Invoices', 'num')]; if (dim === 'item') cols.push(C('Quantity', 'qty'), C('Unit')); cols.push(C('Taxable value', 'amt'), C('Share', 'pct')); if (!purchases) cols.push(C('Gross profit', 'amt'), C('Margin', 'pct')); if (hasLY) cols.push(C('Last year', 'amt'), C('Growth', 'pct'));
  const top = list.slice(0, 12);
  const gpT = sum(list, o => o.tx - o.cost);
  return { sub: `${fD(from)} to ${fD(to)}${hasLY ? ', with the same period last year' : ''}`, kpis: [[purchases ? 'Purchases' : 'Sales', fC(T), hasLY ? fP(pct(T, sum([...ly.values()], o => o.tx))) + ' on last year' : ''], [lab + 's', String(list.length), ''], purchases ? ['Top supplier share', fP((list[0]?.tx || 0) / (T || 1) * 100), list[0]?.k || ''] : ['Gross margin', fP(gpT / (T || 1) * 100), fC(gpT)], ['Top ' + lab.toLowerCase(), dim === 'month' ? '' : list[0]?.k || '–', list[0] ? fC(list[0].tx) : '']],
    charts: [dim === 'month' ? fig({ type: 'bar', labels: list.map(o => mS(o.k)), series: [{ name: 'This period', values: list.map(o => o.tx) }].concat(hasLY ? [{ name: 'Last year', values: list.map(o => (ly.get(o.k) || {}).tx || 0) }] : []), alt: 'By month' }, 240) : fig({ type: 'hbar', labels: top.map(o => o.k), values: top.map(o => o.tx), extra: purchases ? null : top.map(o => fP((o.tx - o.cost) / o.tx * 100) + ' margin'), go: top.map(o => o.go) }, Math.max(140, top.length * 30))],
    toggles: P.ly[0] >= B.START ? [['cmp', 'Compare with last year']] : [], sections: [{ cols, rows }], src: purchases ? 'purchases' : 'sales' };
}
R_('s-cust', 'sp', 'Sales by customer', 'range', 'Value, margin and growth for each customer.', X => salesBy(X, 'customer'));
R_('s-item', 'sp', 'Sales by item', 'range', 'Quantity, value and gross profit by item.', X => salesBy(X, 'item'));
R_('s-cat', 'sp', 'Sales by category', 'range', 'Category mix and margins.', X => salesBy(X, 'category'));
R_('s-brand', 'sp', 'Sales by brand', 'range', 'Brand-wise sales and margins.', X => salesBy(X, 'brand'));
R_('s-state', 'sp', 'Sales by state', 'range', 'Where your sales go, by place of supply.', X => salesBy(X, 'state'));
R_('s-city', 'sp', 'Sales by city', 'range', 'Customer city-wise sales.', X => salesBy(X, 'city'));
R_('s-rep', 'sp', 'Sales by salesperson', 'range', 'Value and margin each salesperson brings in.', X => salesBy(X, 'salesperson'));
R_('s-month', 'sp', 'Sales by month', 'range', 'Month-on-month sales with last year alongside.', X => salesBy(X, 'month'));
R_('p-sup', 'sp', 'Purchases by supplier', 'range', 'Spend and growth for each supplier.', X => salesBy(X, 'supplier', true));
R_('p-item', 'sp', 'Purchases by item', 'range', 'Quantity and value bought, by item.', X => salesBy(X, 'item', true));
R_('gp-inv', 'sp', 'Gross profit by invoice', 'range', 'Margin on every bill, lowest first (Tally bill profit).', X => {
  const { B, from, to } = X; const s = B.sales.filter(x => x.d >= from && x.d <= to);
  const rows = s.map(x => { const gp = x.tx - x.cost; const m = gp / x.tx * 100; return { c: [x.d, x.no, B.pname(x.party), x.rep, x.tx, x.cost, gp, m, m < 8 ? pill('Low margin', 'r') : m < 12 ? pill('Below target', 'a') : ''], go: 'V:' + x.v }; }).sort((a, b) => a.c[7] - b.c[7]);
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Invoices', String(s.length), ''], ['Gross profit', fC(sum(s, x => x.tx - x.cost)), fP(sum(s, x => x.tx - x.cost) / (sum(s, x => x.tx) || 1) * 100) + ' margin'], ['Below 8% margin', String(rows.filter(r => r.c[7] < 8).length), 'Check discounts'], ['Best', rows.length ? fP(rows[rows.length - 1].c[7]) : '–', rows.length ? rows[rows.length - 1].c[2] : '']], sections: [{ cols: [C('Date', 'date'), C('Invoice'), C('Customer'), C('Salesperson'), C('Taxable', 'amt'), C('Cost', 'amt'), C('Gross profit', 'amt'), C('Margin', 'pct'), C('Flag')], rows }], note: 'Cost is the weighted average cost of each item on the invoice date.' };
});

/* ===== Inventory ===== */
const godowns = B => [...new Set(Object.values(B.items).map(i => i.godown))].sort();
R_('stock', 'inv', 'Stock summary', 'asof', 'Quantity and value of every item, by category and godown.', X => {
  const { B, to } = X; const its = Object.values(B.items).filter(i => !ST.godown || i.godown === ST.godown);
  const by = groupBy(its, i => i.category); const rows = []; let tv = 0, below = 0;
  [...by.entries()].sort().forEach(([cat, l]) => { const vs = l.map(i => ({ i, s: B.itemAt(i.id, to) })); const v = sum(vs, x => x.s.v); tv += v; rows.push({ c: [cat, '', null, '', null, v], cls: 'grp' }); vs.forEach(({ i, s }) => { if (s.q < (i.reorder || 0)) below++; rows.push({ c: [i.name, i.godown, s.q, i.unit, s.avg, s.v], ind: 2, go: 'I:' + i.id }); }); });
  rows.push(tot('Total', ['', null, '', null, tv]));
  return { sub: `As at ${fD(to)}${ST.godown ? ', ' + ST.godown : ', all godowns'}`, kpis: [['Stock value', fC(tv), 'At weighted average cost'], ['Items', String(its.length), ''], ['Below reorder level', String(below), 'See reorder report'], ['Categories', String(by.size), '']],
    charts: [fig({ type: 'donut', labels: [...by.keys()], values: [...by.values()].map(l => sum(l, i => B.itemAt(i.id, to).v)), center: fC(tv), centerSub: 'stock value' }, 250)],
    sections: [{ cols: [C('Item'), C('Godown'), C('Quantity', 'qty'), C('Unit'), C('Average cost', 'amt'), C('Value', 'amt')], rows }] };
}, { extra: ['godown'] });
R_('stockledger', 'inv', 'Stock item ledger', 'range', 'Every movement of one item with running balance.', X => {
  const { B, from, to } = X; const id = B.items[ST.item] ? ST.item : Object.keys(B.items)[0]; ST.item = id; const it = B.items[id] || {}; const m = B.mv[id] || [];
  const op = B.itemAt(id, from - 1); const rows = [{ c: [null, 'Opening balance', '', null, null, op.avg, op.q, op.v], cls: 'sub' }]; let qi = 0, qo = 0;
  m.filter(x => x.d >= from && x.d <= to).forEach(x => { if (x.q > 0) qi += x.q; else qo -= x.q; const v = B.V.find(v => v.no === x.ref); rows.push({ c: [x.d, x.ref, x.q > 0 ? 'Inward' : 'Outward', x.q > 0 ? x.q : null, x.q < 0 ? -x.q : null, x.rate, x.bal, Math.max(0, x.bal) * x.avg], go: v ? 'V:' + v.id : null }); });
  const cl = B.itemAt(id, to); rows.push({ c: [null, 'Closing balance', '', qi, qo, cl.avg, cl.q, cl.v], cls: 'tot' });
  return { title: 'Stock ledger: ' + (it.name || ''), sub: `${fD(from)} to ${fD(to)} · ${it.godown || ''} · HSN ${it.hsn || ''}`, kpis: [['Inward', fQ(qi) + ' ' + (it.unit || ''), ''], ['Outward', fQ(qo) + ' ' + (it.unit || ''), ''], ['Closing', fQ(cl.q) + ' ' + (it.unit || ''), fC(cl.v)], ['Average cost', '₹' + fA(cl.avg), 'Sale rate ₹' + fA(it.sale_rate)]],
    sections: [{ cols: [C('Date', 'date'), C('Voucher'), C('Type'), C('In', 'qty'), C('Out', 'qty'), C('Rate', 'amt'), C('Balance', 'qty'), C('Value', 'amt')], rows }] };
}, { extra: ['item'] });
function fifoLayers(B, id, d) { const layers = []; for (const x of B.mv[id] || []) { if (x.d > d) break; if (x.q > 0) layers.push({ d: x.d, q: x.q }); else { let o = -x.q; while (o > 0 && layers.length) { const l = layers[0]; const t = Math.min(o, l.q); l.q -= t; o -= t; if (l.q <= 1e-9) layers.shift(); } } } return layers; }
R_('stockage', 'inv', 'Stock ageing', 'asof', 'How long stock has been sitting, using first-in first-out layers.', X => {
  const { B, to } = X; const bk = [['0–30 days', 0, 30], ['31–60 days', 31, 60], ['61–90 days', 61, 90], ['91–180 days', 91, 180], ['Over 180 days', 181, 1e9]]; const T = bk.map(() => 0);
  const rows = Object.values(B.items).map(i => { const s = B.itemAt(i.id, to); const v = bk.map(() => 0); fifoLayers(B, i.id, to).forEach(l => (v[bucketOf(to - l.d, bk)] += l.q * s.avg)); v.forEach((x, j) => (T[j] += x)); return { c: [i.name, i.category, s.v, ...v], go: 'I:' + i.id }; }).filter(r => r.c[2] > 0).sort((a, b) => (b.c[6] + b.c[7]) - (a.c[6] + a.c[7]) || b.c[2] - a.c[2]);
  rows.push(tot('Total', ['', sum(T), ...T]));
  return { sub: `As at ${fD(to)}`, kpis: [['Stock value', fC(sum(T)), ''], ['Under 30 days', fP(T[0] / (sum(T) || 1) * 100, 0), 'Fresh stock'], ['Over 90 days', fC(T[3] + T[4]), 'Slow stock'], ['Over 180 days', fC(T[4]), 'Consider a clearance offer']], charts: [fig({ type: 'hbar', labels: bk.map(x => x[0]), values: T }, 180)], sections: [{ cols: [C('Item'), C('Category'), C('Value', 'amt'), ...bk.map(x => C(x[0], 'amt'))], rows }] };
});
function demand(B, id, to, days) { let q = 0; for (const x of B.mv[id] || []) { if (x.d > to) break; if (x.d > to - days && x.q < 0 && x.ref && !String(x.ref).startsWith('CN')) q -= x.q; } return q / days; }
R_('reorder', 'inv', 'Reorder status', 'asof', 'Items below their reorder level, with days of cover and a suggested order.', X => {
  const { B, to } = X; const rows = Object.values(B.items).map(i => { const s = B.itemAt(i.id, to); const dd = demand(B, i.id, to, 60); const cover = dd ? s.q / dd : Infinity; const sug = Math.max(0, (i.max_qty || i.reorder * 2) - s.q); return { i, s, dd, cover, sug }; }).filter(x => x.s.q < (x.i.reorder || 0) || x.cover < 10).sort((a, b) => a.cover - b.cover)
    .map(x => ({ c: [x.i.name, B.pname(x.i.supplier_id), x.s.q, x.i.reorder, x.dd, isFinite(x.cover) ? x.cover : null, x.sug, x.sug * (x.i.cost || x.s.avg), x.cover < 3 ? pill('Order today', 'r') : pill('Order this week', 'a')], go: 'I:' + x.i.id }));
  return { sub: `As at ${fD(to)}, demand from the last 60 days`, kpis: [['Items to order', String(rows.length), ''], ['Urgent', String(rows.filter(r => r.c[8].k === 'r').length), 'Under 3 days of cover'], ['Suggested order value', fC(sumCol(rows, 7)), 'At latest cost'], ['Suppliers', String(new Set(rows.map(r => r.c[1])).size), '']],
    sections: [{ cols: [C('Item'), C('Supplier'), C('In stock', 'qty'), C('Reorder level', 'qty'), C('Daily sale', 'qty'), C('Days of cover', 'days'), C('Suggested qty', 'qty'), C('Value', 'amt'), C('Urgency')], rows }], note: 'Raising purchase orders from this list is planned for Phase 2.' };
});
R_('nonmoving', 'inv', 'Slow and non-moving stock', 'asof', 'Items with no sales for a long time or far more stock than demand.', X => {
  const { B, to } = X; const rows = Object.values(B.items).map(i => { const s = B.itemAt(i.id, to); let last = null; for (const x of B.mv[i.id] || []) { if (x.d > to) break; if (x.q < 0) last = x.d; } const dd = demand(B, i.id, to, 90); const cover = dd ? s.q / dd : null; const since = last == null ? null : to - last; const st = s.q <= 0 ? null : since == null || since > 90 ? pill('Non-moving', 'r') : cover > 120 ? pill('Slow', 'a') : null; return st ? { c: [i.name, i.category, last, since, s.q, i.unit, s.v, cover, st], go: 'I:' + i.id } : null; }).filter(Boolean).sort((a, b) => b.c[6] - a.c[6]);
  return { sub: `As at ${fD(to)}`, kpis: [['Items flagged', String(rows.length), ''], ['Value tied up', fC(sumCol(rows, 6)), ''], ['Non-moving', String(rows.filter(r => r.c[8].k === 'r').length), 'No sale in 90 days'], ['Slow', String(rows.filter(r => r.c[8].k === 'a').length), 'Over 120 days of cover']],
    sections: [{ cols: [C('Item'), C('Category'), C('Last sold', 'date'), C('Days since', 'days'), C('Quantity', 'qty'), C('Unit'), C('Value', 'amt'), C('Days of cover', 'days'), C('Status')], rows }] };
});
R_('godown', 'inv', 'Godown summary', 'asof', 'Stock value in each godown by category.', X => {
  const { B, to } = X; const gs = godowns(B); const cats = [...new Set(Object.values(B.items).map(i => i.category))].sort();
  const rows = cats.map(c => { const v = gs.map(g => sum(Object.values(B.items).filter(i => i.category === c && i.godown === g), i => B.itemAt(i.id, to).v)); return { c: [c, ...v, sum(v)] }; }).filter(r => r.c[r.c.length - 1] > 0);
  rows.push(tot('Total', [...gs.map((_, j) => sumCol(rows, j + 1)), sumCol(rows, gs.length + 1)]));
  return { sub: `As at ${fD(to)}`, kpis: gs.slice(0, 4).map((g, j) => [g, fC(sumCol(rows.slice(0, -1), j + 1)), '']), sections: [{ cols: [C('Category'), ...gs.map(g => C(g, 'amt')), C('Total', 'amt')], rows }] };
});
R_('movement', 'inv', 'Stock movement analysis', 'range', 'Inward, outward and turnover for each item over the period.', X => {
  const { B, from, to } = X; const rows = Object.values(B.items).map(i => { const o = B.itemAt(i.id, from - 1), c = B.itemAt(i.id, to); let qi = 0, qo = 0, vi = 0, vo = 0; (B.mv[i.id] || []).forEach(x => { if (x.d < from || x.d > to) return; if (x.q > 0) { qi += x.q; vi += x.q * x.rate; } else { qo -= x.q; vo -= x.q * x.rate; } }); const avgInv = (o.v + c.v) / 2; return { c: [i.name, i.unit, o.q, qi, qo, c.q, vi, vo, avgInv ? vo / avgInv : null], go: 'I:' + i.id }; }).sort((a, b) => b.c[7] - a.c[7]);
  return { sub: `${fD(from)} to ${fD(to)}`, sections: [{ cols: [C('Item'), C('Unit'), C('Opening', 'qty'), C('Inward', 'qty'), C('Outward', 'qty'), C('Closing', 'qty'), C('Inward value', 'amt'), C('Outward at cost', 'amt'), C('Turns', 'x')], rows }] };
});

/* ===== TDS ===== */
const tdsVouchers = (B, a, b) => B.V.filter(v => v.tds && v.d >= a && v.d <= b);
const tdsDeposit = (B, m) => B.V.find(v => v.tdsMonth === m);
const tdsDue = m => +m.slice(5) === 3 ? dn(+m.slice(0, 4), 4, 30) : dn(+addM(m, 1).slice(0, 4), +addM(m, 1).slice(5), 7);
R_('tdsreg', 'tds', 'TDS deducted', 'range', 'Every deduction with section, rate and deposit details.', X => {
  const { B, from, to } = X; const vs = tdsVouchers(B, from, to);
  const rows = vs.map(v => { const p = B.parties[v.party] || {}; const dep = tdsDeposit(B, mk(v.d)); const newAct = v.d >= dn(2026, 4, 1); return { c: [v.d, v.no, p.name, p.pan || '', newAct ? 'Sec ' + v.tds.section : 'Sec ' + v.tds.old_section, v.tds.old_section, v.tds.nature, v.tds.base, v.tds.rate, v.tds.amount, dep ? dep.d : null, dep ? dep.challan : '', dep ? (dep.d > tdsDue(mk(v.d)) ? pill('Deposited late', 'r') : pill('Deposited')) : pill('Due ' + fDs(tdsDue(mk(v.d))), 'a')], go: 'V:' + v.id }; });
  const bySec = groupBy(vs, v => v.tds.old_section);
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['TDS deducted', fC(sum(vs, v => v.tds.amount)), `${vs.length} deductions`], ...[...bySec].slice(0, 3).map(([s, l]) => [`Old ${s}`, fC(sum(l, v => v.tds.amount)), l[0].tds.nature])],
    sections: [{ cols: [C('Date', 'date'), C('Voucher'), C('Deductee'), C('PAN'), C('Section'), C('Old section'), C('Nature'), C('Amount paid', 'amt'), C('Rate', 'pct'), C('TDS', 'amt'), C('Deposited on', 'date'), C('Challan'), C('Status')], rows }],
    note: 'From 1 April 2026 the Income-tax Act, 2025 applies: non-salary TDS sits in section 393 and the quarterly statement is Form 140 (was 26Q). Earlier deductions keep their old section numbers.' };
});
R_('tdspay', 'tds', 'TDS payable and deposits', 'range', 'Month by month: deducted, due date, deposited and interest for delay.', X => {
  const { B, from, to } = X; const ms = []; for (let m = mk(from); m <= mk(to); m = addM(m, 1)) ms.push(m);
  const rows = ms.map(m => { const vs = tdsVouchers(B, mStart(m), mEnd(m)); const amt = sum(vs, v => v.tds.amount); if (!amt) return null; const dep = tdsDeposit(B, m); const dd = tdsDue(m); const late = dep ? Math.max(0, Math.ceil((dep.d - dd) / 30)) : 0; return { c: [mL(m), amt, dd, dep ? dep.d : null, dep ? dep.challan : '', late ? amt * 0.015 * Math.max(1, late) : 0, dep ? (dep.d > dd ? pill('Late', 'r') : pill('On time')) : pill(B.TODAY > dd ? 'Overdue' : 'Due ' + fDs(dd), B.TODAY > dd ? 'r' : 'a')] }; }).filter(Boolean).reverse();
  return { sub: `${fD(from)} to ${fD(to)}`, kpis: [['Deducted', fC(sumCol(rows, 1)), ''], ['Pending deposit', fC(sum(rows.filter(r => !r.c[3]), r => r.c[1])), ''], ['Late months', String(rows.filter(r => r.c[6].k === 'r').length), ''], ['Interest for delay', fC(sumCol(rows, 5)), '1.5% a month or part']], sections: [{ cols: [C('Month'), C('TDS deducted', 'amt'), C('Due date', 'date'), C('Deposited on', 'date'), C('Challan (BSR / date / serial)'), C('Interest', 'amt'), C('Status')], rows }] };
});
R_('form140', 'tds', 'Quarterly TDS statement', 'quarter', 'Deductee-wise detail for the quarterly return (Form 140, earlier 26Q).', X => {
  const { B, q } = X; const vs = tdsVouchers(B, q.a, q.b); const by = groupBy(vs, v => v.party + '|' + v.tds.old_section);
  const rows = [...by].map(([k, l]) => { const p = B.parties[l[0].party] || {}; return { c: [p.name, p.pan || '', l[0].d >= dn(2026, 4, 1) ? l[0].tds.section : l[0].tds.old_section, l.length, sum(l, v => v.tds.base), sum(l, v => v.tds.amount)], go: 'PT:' + l[0].party }; });
  const form = q.a >= dn(2026, 4, 1) ? 'Form 140' : 'Form 26Q'; const filed = q.due < B.TODAY;
  return { title: `${form}, ${q.label}`, sub: `Due ${fD(q.due)}`, status: filed ? pill('Filed ' + fD(q.due - 6)) : pill('Due ' + fD(q.due), 'a'), kpis: [['Deductees', String(new Set(vs.map(v => v.party)).size), ''], ['Amount paid', fC(sum(vs, v => v.tds.base)), ''], ['TDS', fC(sum(vs, v => v.tds.amount)), ''], ['Challans', String(new Set(vs.map(v => mk(v.d))).size), 'One per month']], sections: [{ cols: [C('Deductee'), C('PAN'), C('Section'), C('Entries', 'num'), C('Amount paid', 'amt'), C('TDS', 'amt')], rows }], note: 'Numera prepares the statement file for the return preparation utility. Direct filing is planned for Phase 2.' };
});
R_('form131', 'tds', 'TDS certificates', 'quarter', 'Certificates for each deductee (Form 131, earlier Form 16A).', X => {
  const { B, q } = X; const vs = tdsVouchers(B, q.a, q.b); const by = groupBy(vs, v => v.party);
  const rows = [...by].map(([pid, l]) => { const p = B.parties[pid] || {}; return { c: [p.name, p.pan || '', q.label, sum(l, v => v.tds.base), sum(l, v => v.tds.amount), q.due < B.TODAY ? pill('Ready to download') : pill('After the return is filed', 'g')] }; });
  return { sub: q.label, sections: [{ cols: [C('Deductee'), C('PAN'), C('Quarter'), C('Amount paid', 'amt'), C('TDS', 'amt'), C('Certificate')], rows }] };
}, { ph: 2 });

/* ===== Management and exceptions ===== */
R_('exceptions', 'mis', 'Exception report', 'asof', 'Everything that needs attention today, in one place.', X => {
  const { B, to } = X; const S = [];
  const over = Object.values(B.parties).filter(p => p.credit_limit && B.partyBal(p.id, to, 'DEBT') > p.credit_limit).map(p => ({ c: [p.name, B.partyBal(p.id, to, 'DEBT'), p.credit_limit, B.partyBal(p.id, to, 'DEBT') - p.credit_limit], go: 'PT:' + p.id }));
  S.push({ h: 'Customers over their credit limit', cols: [C('Customer'), C('Balance', 'amt'), C('Limit', 'amt'), C('Over by', 'amt')], rows: over });
  const old = B.openBillsAt('R', to).filter(b => to - b.due > 90).map(b => ({ c: [B.pname(b.party), b.no, b.due, b.out, to - b.due], go: 'PT:' + b.party })).sort((a, b) => b.c[4] - a.c[4]);
  S.push({ h: 'Customer bills overdue more than 90 days', cols: [C('Customer'), C('Bill'), C('Due', 'date'), C('Pending', 'amt'), C('Days', 'days')], rows: old });
  const key = (g, b) => (g || '') + '|' + String(b || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); const k2 = new Set(B.twoB.map(x => key(x.gstin, x.bill_no)));
  const no2b = itcBooks(B, B.START, to - 60).filter(x => (B.parties[x.party] || {}).gstin && !k2.has(key(B.parties[x.party].gstin, x.bill))).map(x => ({ c: [B.pname(x.party), x.bill, x.d, x.c + x.s + x.i], go: 'V:' + x.v }));
  S.push({ h: 'Purchase bills older than 60 days, still not in GSTR-2B', cols: [C('Supplier'), C('Bill'), C('Date', 'date'), C('ITC on hold', 'amt')], rows: no2b });
  const ms = B.openBillsAt('P', to).filter(b => ['micro', 'small'].includes((B.parties[b.party] || {}).msme) && to - b.d > 45).map(b => ({ c: [B.pname(b.party), b.no, b.d, b.out, to - b.d], go: 'PT:' + b.party }));
  S.push({ h: 'MSME bills unpaid after 45 days', cols: [C('Supplier'), C('Bill'), C('Date', 'date'), C('Pending', 'amt'), C('Days', 'days')], rows: ms });
  const af = B.audit.filter(a => a.after_filing && nd(a.at.slice(0, 10)) <= to).map(a => ({ c: [a.at.slice(0, 10), a.user, a.doc_no, a.field, a.from + ' → ' + a.to] }));
  S.push({ h: 'Sales invoices edited after the GST return was filed', cols: [C('When'), C('User'), C('Invoice'), C('Field'), C('Change')], rows: af });
  const neg = Object.values(B.items).filter(i => B.itemAt(i.id, to).q < 0).map(i => ({ c: [i.name, B.itemAt(i.id, to).q], go: 'I:' + i.id }));
  S.push({ h: 'Items with negative stock', cols: [C('Item'), C('Quantity', 'qty')], rows: neg });
  return { sub: `As at ${fD(to)}`, kpis: S.slice(0, 4).map(s => [s.h.replace(/^Customer bills |^Purchase bills /, ''), String(s.rows.length), '']), sections: S.map(s => Object.assign(s, { empty: 'Nothing to report.' })) };
});
R_('stats', 'mis', 'Voucher statistics', 'range', 'How many vouchers of each type were entered each month.', X => {
  const { B, from, to } = X; const ms = []; for (let m = mk(from); m <= mk(to); m = addM(m, 1)) ms.push(m);
  const by = groupBy(B.V.filter(v => v.d >= from && v.d <= to), v => v.type);
  const rows = [...by].map(([t, l]) => { const c = ms.map(m => l.filter(v => mk(v.d) === m).length); return { c: [t, ...c, sum(c)] }; }).sort((a, b) => b.c[b.c.length - 1] - a.c[a.c.length - 1]);
  rows.push(tot('Total', [...ms.map((_, j) => sumCol(rows, j + 1)), sumCol(rows, ms.length + 1)]));
  return { sub: `${fD(from)} to ${fD(to)}`, sections: [{ cols: [C('Voucher type'), ...ms.map(m => C(mS(m), 'num')), C('Total', 'num')], rows }] };
});
R_('budget', 'mis', 'Budget against actual', 'range', 'Each profit and loss line against the year\'s budget.', X => {
  const { B, from, to, P } = X; const hasLY = P.ly[0] >= B.START; if (!hasLY) return { sub: 'Needs a year of history', sections: [] };
  const a = B.pnl(from, to), b = B.pnl(P.ly[0], P.ly[1]); const g = { rev: 1.15, pur: 1.14, emp: 1.08, fin: 0.9, dep: 1.1, oth: 1.07 };
  const L = [['Revenue from operations', 'rev'], ['Purchases', 'pur'], ['Employee benefits', 'emp'], ['Finance costs', 'fin'], ['Depreciation', 'dep'], ['Other expenses', 'oth']];
  const rows = L.map(([l, k]) => { const bud = b[k] * g[k]; const v = a[k] - bud; const good = k === 'rev' ? v >= 0 : v <= 0; return { c: [l, bud, a[k], v, pct(a[k], bud), good ? pill('On track') : pill(k === 'rev' ? 'Behind' : 'Over budget', 'a')] }; });
  const bp = b.pbt * 1.2; rows.push({ c: ['Profit before tax', bp, a.pbt, a.pbt - bp, pct(a.pbt, bp), a.pbt >= bp ? pill('On track') : pill('Behind', 'a')], cls: 'tot' });
  return { sub: `${fD(from)} to ${fD(to)}, budget set as last year plus planned growth`, charts: [fig({ type: 'bar', labels: L.map(x => x[0].split(' ')[0]), series: [{ name: 'Budget', values: L.map(([, k]) => b[k] * g[k]) }, { name: 'Actual', values: L.map(([, k]) => a[k]) }], alt: 'Budget against actual' }, 240)], sections: [{ cols: [C('Line'), C('Budget', 'amt'), C('Actual', 'amt'), C('Variance', 'amt'), C('Against budget', 'pct'), C('Status')], rows }] };
}, { ph: 3 });
R_('costcentre', 'mis', 'Godown profitability', 'range', 'Profit by godown as a cost centre, with shared costs allocated.', X => {
  const { B, from, to } = X; const gs = godowns(B); const p = B.pnl(from, to); const share = { 'Wagholi yard': 0.6, 'Hadapsar godown': 0.4 };
  const rows = gs.map(g => { let tx = 0, cost = 0; B.sales.forEach(s => { if (s.d < from || s.d > to) return; s.lines.forEach(l => { if ((B.items[l.item_id] || {}).godown === g) { tx += l.taxable; cost += l.cost; } }); }); const sh = share[g] ?? 1 / gs.length; const oh = (p.emp + p.oth) * sh; return { c: [g, tx, cost, tx - cost, (tx - cost) / (tx || 1) * 100, oh, tx - cost - oh] }; });
  return { sub: `${fD(from)} to ${fD(to)}`, sections: [{ cols: [C('Godown'), C('Sales', 'amt'), C('Cost of sales', 'amt'), C('Gross profit', 'amt'), C('Margin', 'pct'), C('Allocated overheads', 'amt'), C('Contribution', 'amt')], rows }], note: 'Overheads are split by floor area (Wagholi 60%, Hadapsar 40%). Cost-centre tagging on each voucher comes in Phase 2.' };
}, { ph: 2 });
R_('loanpack', 'mis', 'Loan-ready pack', 'none', 'Statements, ratios, GST turnover and bank summary in one file for your bank.', X => {
  const { B } = X; const T = B.TODAY - 1; const fs = B.fyStart(T); const lf = [B.fyStart(fs - 1), fs - 1]; const a = B.pnl(fs, T), b = B.pnl(lf[0], lf[1]); const s1 = B.bs(T), s0 = B.bs(fs - 1);
  const gstT = sum(B.returns.filter(r => r.period >= mk(lf[0]) && r.period <= mk(lf[1])), r => 0) || sum(B.sales.filter(x => x.d >= lf[0] && x.d <= lf[1]), x => x.tx);
  const cc = []; for (let d = lf[0]; d <= T; d += 7) cc.push(-B.bal('CC', B.START - 1, d));
  const rows = [['Revenue', b.rev, a.rev], ['Gross profit', b.gp, a.gp], ['Profit before tax', b.pbt, a.pbt], ['Net worth', s0.eq, s1.eq], ['Total borrowings', (s0.h['Long-term borrowings'] || 0) + (s0.h['Short-term borrowings'] || 0), (s1.h['Long-term borrowings'] || 0) + (s1.h['Short-term borrowings'] || 0)], ['Trade receivables', s0.h['Trade receivables'], s1.h['Trade receivables']], ['Inventories', s0.h.Inventories, s1.h.Inventories], ['GST turnover (GSTR-3B)', gstT, null]].map(c => ({ c }));
  const lim = B.profile.cc_limit || 0;
  return { sub: `${fyLabel(lf[0])} and ${fyLabel(T)} to ${fD(T)}`, kpis: [['Revenue last year', fC(b.rev), ''], ['Net worth', fC(s1.eq), ''], ['Average cash credit used', fC(sum(cc) / cc.length), lim ? fP(sum(cc) / cc.length / lim * 100, 0) + ' of ' + fC(lim) + ' limit' : ''], ['Current ratio', (s1.ca / s1.cl).toFixed(2), '']],
    charts: [fig({ type: 'line', labels: cc.map((_, i) => i % 4 === 0 ? fDs(lf[0] + i * 7) : ''), series: [{ name: 'Cash credit used', values: cc }], area: true, alt: 'Cash credit used each week' }, 200)],
    sections: [{ h: 'Key figures', cols: [C('Measure'), C(fyLabel(lf[0]), 'amt'), C(fyLabel(T) + ' to date', 'amt')], rows }], note: 'Export as PDF to get the pack. Attaching the full statements, GST returns and bank statements automatically is planned for Phase 3.' };
}, { ph: 3, ai: true });
/* ---------- Pages: library, report, voucher, analytics ---------- */
const go = r => { if (N && N.go) N.go(r); else location.hash = '#' + r; };
const REP = id => REPS.find(r => r.id === id);
let favs = LS.get('favs', ['pl', 'bs', 'gstr3b', 'recage', 'stock']);

function srcBanner(B) {
  const mine = BKsrc === 'mine'; const n = mySalesCount();
  if (mine) return `<div class="rp-src"><span>Showing <b>your books</b>${B.sales.length ? `: ${B.sales.length} sales from ${fD(B.START)}` : ''}.</span><button class="btn s sm" data-act="src:sample">Show sample books</button></div>`;
  return `<div class="rp-src"><span>Showing <b>sample books</b> for ${esc(B.profile.name)}, a Pune building-materials trader, April 2025 to December 2026. Sample data, made up for this prototype.</span>${N ? `<button class="btn s sm" data-act="src:mine">${n ? `Use my books (${n} sales)` : 'Use my books'}</button>` : ''}</div>`;
}

/* ----- library ----- */
function libraryHTML(B) {
  const q = (ST.lq || '').toLowerCase();
  const hit = r => !q || (r.t + ' ' + r.d + ' ' + r.g).toLowerCase().includes(q);
  const card = r => `<a class="rp-card" href="#rep-r-${r.id}" data-nav="rep-r-${r.id}"><b>${esc(r.t)}${badge(r.ph, r.ai)}</b><span>${esc(r.d)}</span></a>`;
  const pinned = favs.map(REP).filter(Boolean).filter(hit);
  return `<div class="rp">${srcBanner(B)}
  <div class="rp-hero"><div><h2>Reports</h2><p class="mute">${REPS.length} ready-made reports from the same books, plus analytics and a builder for anything else. Every number opens the entries behind it.</p></div>
  <div class="rp-heroact"><a class="btn" href="#rep-analytics" data-nav="rep-analytics">Open analytics</a><a class="btn s" href="#rep-builder" data-nav="rep-builder">Build a report</a></div></div>
  <label class="rp-search"><span class="sr">Search reports</span><input class="i" id="rp-lq" type="search" placeholder="Search reports, for example GSTR, ageing, stock" value="${esc(ST.lq || '')}"></label>
  ${pinned.length ? `<h3 class="rp-gh">Pinned</h3><div class="rp-grid">${pinned.map(card).join('')}</div>` : ''}
  ${GROUPS.map(([g, l]) => { const rs = REPS.filter(r => r.g === g && hit(r)); return rs.length ? `<h3 class="rp-gh">${esc(l)} <small>${rs.length}</small></h3><div class="rp-grid">${rs.map(card).join('')}</div>` : ''; }).join('')}
  ${REPS.some(hit) ? '' : '<div class="empty">No report matches. Try the report builder.</div>'}
  </div>`;
}

/* ----- one report ----- */
function quarters(B) { const out = []; const T = B.TODAY - 1; for (let fy = +iso(B.START).slice(0, 4); fy <= +iso(T).slice(0, 4); fy++) [[4, 6, 'Q1', [7, 31], 0], [7, 9, 'Q2', [10, 31], 0], [10, 12, 'Q3', [1, 31], 1], [1, 3, 'Q4', [5, 31], 1]].forEach(([a, b, n, dd, nx]) => { const y = a <= 3 ? fy + 1 : fy; const s = dn(y, a, 1); if (s > T || s < B.START) return; out.push({ k: fy + '-' + n, label: `${n} ${fy}-${String(fy + 1).slice(2)} (${MON[a - 1]} to ${MON[b - 1]} ${y})`, a: s, b: Math.min(mEnd(`${y}-${String(b).padStart(2, '0')}`), T), due: dn(nx ? fy + 1 : fy, dd[0], dd[1]) }); }); return out; }
function asofDate(B, P) { const T = P.T; const o = { today: T, lme: mStart(mk(T)) - 1, lye: B.fyStart(T) - 1 }; if (ST.asofP === 'custom' && ST.asof) return Math.min(nd(ST.asof), T); return o[ST.asofP] ?? T; }
function controls(B, rep, P, X) {
  let h = '';
  if (rep.p === 'range') { h += `<label class="f">Period<select class="i" data-st="preset">${Object.entries(P.presets).map(([k, v]) => `<option value="${k}" ${ST.preset === k ? 'selected' : ''}>${esc(v[0])}</option>`).join('')}<option value="custom" ${ST.preset === 'custom' ? 'selected' : ''}>Custom dates</option></select></label>`; if (ST.preset === 'custom') h += `<label class="f">From<input class="i" type="date" data-st="from" value="${iso(X.from)}" min="${iso(B.START)}" max="${iso(P.T)}"></label><label class="f">To<input class="i" type="date" data-st="to" value="${iso(X.to)}" min="${iso(B.START)}" max="${iso(P.T)}"></label>`; }
  if (rep.p === 'asof') { h += `<label class="f">As at<select class="i" data-st="asofP">${[['today', 'Today'], ['lme', 'End of last month'], ['lye', 'Last year-end'], ['custom', 'Pick a date']].map(([k, l]) => `<option value="${k}" ${(ST.asofP || 'today') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`; if (ST.asofP === 'custom') h += `<label class="f">Date<input class="i" type="date" data-st="asof" value="${iso(X.to)}" min="${iso(B.START)}" max="${iso(P.T)}"></label>`; }
  if (rep.p === 'month') h += `<label class="f">Return period<select class="i" data-st="month">${P.months.slice().reverse().map(m => `<option value="${m}" ${P.month === m ? 'selected' : ''}>${mL(m)}</option>`).join('')}</select></label>`;
  if (rep.p === 'quarter') h += `<label class="f">Quarter<select class="i" data-st="q">${quarters(B).reverse().map(q => `<option value="${q.k}" ${X.q && X.q.k === q.k ? 'selected' : ''}>${esc(q.label)}</option>`).join('')}</select></label>`;
  (rep.extra || []).forEach(e => {
    if (e === 'acct') { const by = groupBy(Object.values(B.L).filter(l => (B.byA[l.id] || []).length), l => l.sch3); h += `<label class="f">Ledger<select class="i" data-st="acct">${[...by].map(([g, ls]) => `<optgroup label="${esc(g)}">${ls.map(l => `<option value="${esc(l.id)}" ${ST.acct === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`; }
    if (e === 'bank') { const ls = Object.values(B.L).filter(l => (l.sch3 === 'Cash and cash equivalents' && l.id !== 'CASH') || l.sch3 === 'Short-term borrowings'); h += `<label class="f">Account<select class="i" data-st="acct">${ls.map(l => `<option value="${esc(l.id)}" ${ST.acct === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>`; }
    if (e === 'party') { const by = groupBy(Object.values(B.parties), p => p.type); h += `<label class="f">Party<select class="i" data-st="party">${[...by].map(([t, ps]) => `<optgroup label="${esc({ customer: 'Customers', supplier: 'Suppliers', expense: 'Expense parties' }[t] || t)}">${ps.sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option value="${esc(p.id)}" ${ST.party === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`; }
    if (e === 'item') { const by = groupBy(Object.values(B.items), i => i.category); h += `<label class="f">Item<select class="i" data-st="item">${[...by].map(([c, is]) => `<optgroup label="${esc(c)}">${is.map(i => `<option value="${esc(i.id)}" ${ST.item === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`; }
    if (e === 'godown') h += `<label class="f">Godown<select class="i" data-st="godown"><option value="">All godowns</option>${godowns(B).map(g => `<option ${ST.godown === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>`;
  });
  return h;
}
let LAST = null; // last rendered result, for export
function reportHTML(B, id) {
  const rep = REP(id); if (!rep) return `<div class="empty">That report was not found. <a href="#rep-home" data-nav="rep-home">All reports</a></div>`;
  const P = period(B); const X = { B, P, from: P.from, to: P.to };
  if (rep.p === 'asof') X.to = asofDate(B, P);
  if (rep.p === 'quarter') { const qs = quarters(B); X.q = qs.find(q => q.k === ST.q) || qs.filter(q => q.due < B.TODAY + 60).slice(-1)[0] || qs[qs.length - 1]; }
  let res; try { res = rep.run(X); } catch (e) { console.error(e); res = { sub: '', sections: [], note: 'This report hit an error: ' + e.message }; }
  res.title = res.title || rep.t; LAST = res;
  const tabs = (res.sections || []).filter(s => s.tab);
  const showSecs = tabs.length ? [tabs.find(s => s.tab === ST.g1tab) || tabs[0]] : res.sections || [];
  const nav = GROUPS.map(([g, l]) => `<div class="rp-ng">${esc(l)}</div>${REPS.filter(r => r.g === g).map(r => `<a href="#rep-r-${r.id}" data-nav="rep-r-${r.id}" class="${r.id === id ? 'on' : ''}">${esc(r.t)}${r.ph ? `<span class="rp-dot p${r.ph}" title="Phase ${r.ph}"></span>` : ''}</a>`).join('')}`).join('');
  const isFav = favs.includes(id);
  return `<div class="rp">${srcBanner(B)}<div class="rp-layout"><nav class="rp-nav" aria-label="Reports">${nav}</nav><section class="rp-main">
  <div class="rp-crumb"><a href="#rep-home" data-nav="rep-home">Reports</a> / ${esc((GROUPS.find(g => g[0] === rep.g) || [])[1])}
   <label class="rp-jump"><span class="sr">Jump to report</span><select class="i" data-jump>${GROUPS.map(([g, l]) => `<optgroup label="${esc(l)}">${REPS.filter(r => r.g === g).map(r => `<option value="${r.id}" ${r.id === id ? 'selected' : ''}>${esc(r.t)}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
  <div class="rp-head"><div><h2>${esc(res.title)} ${badge(rep.ph, rep.ai)} ${res.status ? cellHTML(res.status) : ''}</h2><p class="mute">${esc(res.sub || '')}</p></div>
   <div class="rp-headact"><button class="btn s sm" data-act="fav" aria-pressed="${isFav}">${isFav ? '★ Pinned' : '☆ Pin'}</button>${res.src ? `<button class="btn s sm" data-act="tobuilder:${res.src}">Open in builder</button>` : ''}${expBar()}</div></div>
  <div class="rp-ctl">${controls(B, rep, P, X)}${(res.toggles || []).map(([k, l]) => `<label class="rp-tg"><input type="checkbox" data-tg="${k}" ${ST[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
  ${res.kpis && res.kpis.length ? `<div class="rp-kpis">${res.kpis.map(k => `<div class="kpi"><span>${esc(k[0])}</span><b>${esc(k[1])}</b><small>${esc(k[2] || '')}</small></div>`).join('')}</div>` : ''}
  ${res.charts && res.charts.length ? `<div class="card rp-chartcard">${res.charts.join('')}</div>` : ''}
  ${tabs.length ? `<div class="rp-tabs" role="tablist">${tabs.map(s => `<button role="tab" class="chip ${s === showSecs[0] ? 'on' : ''}" data-tab="${esc(s.tab)}" aria-selected="${s === showSecs[0]}">${esc(s.tab)} <small>${s.rows.length}</small></button>`).join('')}</div>` : ''}
  ${showSecs.map(s => `<div class="card rp-sec">${s.h && (res.sections.length > 1) ? `<h3>${esc(s.h)} <small class="mute">${s.rows.length ? s.rows.length + ' rows' : ''}</small></h3>` : ''}${s.rows.length ? tableHTML(s, 400) : `<div class="empty">${esc(s.empty || 'No entries for this period.')}</div>`}</div>`).join('')}
  ${res.note ? `<p class="rp-note">${esc(res.note)}</p>` : ''}
  </section></div></div>`;
}

/* ----- voucher view ----- */
function voucherModal(B, vid) {
  const v = B.V[+vid]; if (!v) return;
  const s = B.sales.find(x => x.v === v.id) || B.purchases.find(x => x.v === v.id) || B.notes.find(x => x.v === v.id);
  const party = v.party ? B.parties[v.party] : null;
  const lines = s && s.lines ? `<table class="rp-t"><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Taxable</th><th class="n">GST</th><th class="n">Tax</th></tr></thead><tbody>${s.lines.map(l => { const it = B.items[l.item_id] || {}; return `<tr><td>${esc(it.name || l.item_id)}<div class="mute">HSN ${esc(it.hsn || '')}</div></td><td class="n">${fQ(l.qty)} ${esc(it.unit || '')}</td><td class="n">${fA(l.rate)}</td><td class="n">${fA(l.taxable)}</td><td class="n">${l.gst_rate}%</td><td class="n">${fA((l.cgst || 0) + (l.sgst || 0) + (l.igst || 0))}</td></tr>`; }).join('')}</tbody></table>` : '';
  const post = `<table class="rp-t"><thead><tr><th>Ledger</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>${v.lines.map(p => `<tr><td>${esc(B.lname(p.a))}${p.pt ? `<div class="mute">${esc(B.pname(p.pt))}</div>` : ''}</td><td class="n">${p.dr ? fA(p.dr) : ''}</td><td class="n">${p.cr ? fA(p.cr) : ''}</td></tr>`).join('')}<tr class="rp-tot"><td>Total</td><td class="n">${fA(sum(v.lines, p => p.dr))}</td><td class="n">${fA(sum(v.lines, p => p.cr))}</td></tr></tbody></table>`;
  const aud = B.audit.filter(a => a.doc_no === v.no);
  const extra = [s && s.irn ? `IRN ${s.irn.slice(0, 16)}…, ack ${s.ack}` : '', s && s.ewb ? `E-way bill ${s.ewb}${s.vehicle ? ', vehicle ' + s.vehicle : ''}` : '', v.tds ? `TDS ${v.tds.rate}% under ${v.d >= dn(2026, 4, 1) ? 'section ' + v.tds.section : 'section ' + v.tds.old_section}: ₹${fA(v.tds.amount)}` : '', v.challan ? 'Challan ' + v.challan : '', v.mode ? 'Mode: ' + v.mode : ''].filter(Boolean);
  modal(`<div class="rp-vch"><div class="rp-vh"><div><small class="mute">${esc(v.type)}</small><h3>${esc(v.no)}</h3></div><div class="n"><b>${fD(v.d)}</b><div class="mute">₹${fA(v.amount)}</div></div></div>
  ${party ? `<p><b>${esc(party.name)}</b>${party.gstin ? ` · GSTIN ${esc(party.gstin)}` : ''}${party.city ? ` · ${esc(party.city)}` : ''}</p>` : ''}
  ${v.nar ? `<p class="mute">${esc(v.nar)}</p>` : ''}${lines}<h4>Accounting entries</h4>${post}
  ${extra.length ? `<ul class="rp-ul">${extra.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  ${aud.length ? `<h4>Edit log</h4><ul class="rp-ul">${aud.map(a => `<li>${esc(a.at)} · ${esc(a.user)} · ${esc(a.action)} ${esc(a.field)}: ${esc(a.from)} → ${esc(a.to)}</li>`).join('')}</ul>` : ''}
  <div class="bar" style="margin-top:14px">${party ? `<button class="btn s" data-close data-go2="PT:${esc(v.party)}">Open party ledger</button>` : ''}<button class="btn" data-close>Close</button></div></div>`);
  setTimeout(() => { const b = document.querySelector('[data-go2]'); if (b) b.addEventListener('click', () => drill(b.dataset.go2)); }, 0);
}

/* ----- drill-down ----- */
function drill(g) {
  if (!g) return; const [k, ...r] = g.split(':'); const v = r.join(':'); const B = book();
  if (k === 'V') return voucherModal(B, v);
  if (k === 'L') { if (v === 'DEBT') return go('rep-r-recage'); if (v === 'CRED') return go('rep-r-payage'); ST.acct = v; saveST(); return go('rep-r-ledger'); }
  if (k === 'PT') { ST.party = v; saveST(); return go('rep-r-party-ledger'); }
  if (k === 'I') { ST.item = v; saveST(); return go('rep-r-stockledger'); }
  if (k === 'R') return go('rep-r-' + v);
  if (k === 'G') return go(v);
}

/* ----- analytics ----- */
const ATABS = [['overview', 'Overview'], ['sales', 'Sales'], ['money', 'Money'], ['stock', 'Stock'], ['tax', 'Tax and compliance'], ['mine', 'My charts']];
function chartCard(title, sub, inner, wide, go2) { return `<div class="card rp-cc ${wide ? 'wide' : ''}"><h3>${esc(title)}</h3>${sub ? `<p class="mute">${esc(sub)}</p>` : ''}${inner}${go2 ? `<a class="rp-cl" href="#${go2}" data-nav="${go2}">Open report</a>` : ''}</div>`; }
function monthsOfFY(B, d) { const f = B.fyStart(d); const a = []; for (let m = mk(f); a.length < 12; m = addM(m, 1)) a.push(m); return a; }
function analyticsHTML(B, tab) {
  const P = period(B); const from = P.from, to = P.to; const hasLY = P.ly[0] >= B.START;
  const p = B.pnl(from, to), q = hasLY ? B.pnl(P.ly[0], P.ly[1]) : null; const s1 = B.bs(to);
  const S = B.sales.filter(x => x.d >= from && x.d <= to);
  let body = '';
  const kpi = (l, v, sub, cls, go2) => `<a class="kpi rp-k ${cls || ''}" ${go2 ? `href="#${go2}" data-nav="${go2}"` : ''}><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(sub || '')}</small></a>`;
  const ms = []; for (let m = mk(from); m <= mk(to); m = addM(m, 1)) ms.push(m);
  if (tab === 'overview') {
    const gm = p.gp / p.rev * 100, gmq = q ? q.gp / q.rev * 100 : null;
    const ar = s1.h['Trade receivables'] || 0, inv = s1.h.Inventories, cash = s1.h['Cash and cash equivalents'] || 0, cc = s1.h['Short-term borrowings'] || 0;
    const days = to - from + 1; const dso = ar / (p.rev * 1.15 / days); const invd = inv / ((p.pur + p.chg) / days);
    const lm = addM(mk(P.T), -1); const r3 = B.returns.find(r => r.period === lm);
    body += `<div class="rp-kpis k8">${kpi('Revenue', fC(p.rev), q ? `${fP(pct(p.rev, q.rev))} on last year` : '', q && p.rev >= q.rev ? 'up' : 'dn', 'rep-r-pl')}${kpi('Gross margin', fP(gm), q ? `${gm - gmq >= 0 ? '+' : '−'}${Math.abs(gm - gmq).toFixed(1)} pts on last year` : '', '', 'rep-r-gp-inv')}${kpi('Profit before tax', fC(p.pbt), fP(p.pbt / p.rev * 100) + ' of revenue', '', 'rep-r-pl')}${kpi('Cash and bank', fC(cash), `Cash credit used ${fC(cc)}`, '', 'rep-r-bankbook')}
    ${kpi('Customers owe', fC(ar), `${Math.round(dso)} days of sales`, dso > 60 ? 'dn' : '', 'rep-r-recage')}${kpi('You owe suppliers', fC((s1.h['Trade payables, MSME'] || 0) + (s1.h['Trade payables, others'] || 0)), `MSME ${fC(s1.h['Trade payables, MSME'] || 0)}`, '', 'rep-r-payage')}${kpi('Stock', fC(inv), `${Math.round(invd)} days of sales`, '', 'rep-r-stock')}${kpi('GST for ' + mS(lm), r3 ? 'Filed' : 'Due ' + fDs(due(lm, 20)), r3 ? `Cash paid ${fC(r3.cash.c + r3.cash.s + r3.cash.i)}` : 'GSTR-1 by ' + fDs(due(lm, 11)), r3 ? '' : 'warn', 'rep-r-gstr3b')}</div>`;
    const fm = monthsOfFY(B, to); const cur = fm.map(m => sum(B.sales.filter(x => mk(x.d) === m), x => x.tx)); const prev = fm.map(m => sum(B.sales.filter(x => mk(x.d) === addM(m, -12)), x => x.tx));
    const ytd = sum(cur), ytdL = sum(prev.slice(0, fm.indexOf(mk(P.T)) + 1));
    const mgm = ms.map(m => { const a = B.sales.filter(x => mk(x.d) === m); return a.length ? (sum(a, x => x.tx) - sum(a, x => x.cost)) / sum(a, x => x.tx) * 100 : null; });
    const wk = []; for (let d = Math.max(from, P.T - 364); d <= to; d += 7) wk.push([d, B.bal('HDFC', B.START - 1, d) + B.bal('CASH', B.START - 1, d), -B.bal('CC', B.START - 1, d)]);
    body += `<div class="rp-cgrid">${chartCard(ytdL ? `Sales ${ytd >= ytdL ? 'up' : 'down'} ${fP(Math.abs(pct(ytd, ytdL)), 0)} on last year` : 'Sales by month', `${fyLabel(to)}, taxable value by month, against the same month last year`, fig({ type: 'bar', labels: fm.map(mS), series: [{ name: fyLabel(to), values: cur }, { name: 'Last year', values: prev, line: true, dash: true, color: '#94A3B8' }], alt: 'Monthly sales against last year' }, 270), true, 'rep-r-s-month')}
    ${chartCard('Gross margin by month', 'Gross profit as a share of sales', fig({ type: 'line', labels: ms.map(mS), series: [{ name: 'Margin', values: mgm }], unit: '%', area: true }, 230), false, 'rep-r-gp-inv')}
    ${chartCard('Cash in hand and bank against cash credit used', 'Weekly balances', fig({ type: 'line', labels: wk.map(w => fDs(w[0])), series: [{ name: 'Cash and bank', values: wk.map(w => w[1]) }, { name: 'Cash credit used', values: wk.map(w => w[2]), dash: true }] }, 230), false, 'rep-r-cf')}
    ${chartCard('Where the money is tied up', 'Working capital on ' + fD(to), fig({ type: 'donut', labels: ['Customers owe', 'Stock', 'Cash and bank', 'GST input and advances'], values: [ar, inv, cash, s1.h['Short-term loans and advances'] || 0], go: ['G:rep-r-recage', 'G:rep-r-stock', 'G:rep-r-bankbook', 'G:rep-r-gstr2b'] }, 230))}
    ${insights(B, P, p, q, s1)}</div>`;
  }
  if (tab === 'sales') {
    const cat = groupBy(S.flatMap(s => s.lines), l => (B.items[l.item_id] || {}).category || 'General'); const ce = [...cat].map(([k, l]) => [k, sum(l, x => x.taxable), sum(l, x => x.taxable - x.cost)]).sort((a, b) => b[1] - a[1]);
    const cu = [...groupBy(S, s => s.party)].map(([k, l]) => [k, sum(l, x => x.tx)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const rp = [...groupBy(S, s => s.rep || '–')].map(([k, l]) => [k, sum(l, x => x.tx), sum(l, x => x.tx - x.cost)]).sort((a, b) => b[1] - a[1]);
    const stt = [...groupBy(S, s => stName(s.pos))].map(([k, l]) => [k, sum(l, x => x.tx)]).sort((a, b) => b[1] - a[1]);
    const days = []; const dmap = groupBy(B.sales.filter(x => x.d > P.T - 182), x => x.d); for (let d = P.T - 181; d <= P.T; d++) days.push({ d, v: sum(dmap.get(d) || [], x => x.tx) });
    const b2b = sum(S.filter(x => x.b2b), x => x.tx), tt = sum(S, x => x.tx);
    body += `<div class="rp-kpis">${kpi('Sales', fC(tt), `${S.length} invoices`)}${kpi('Average invoice', fC(tt / (S.length || 1)), '')}${kpi('Customers billed', String(new Set(S.map(s => s.party)).size), '')}${kpi('B2B share', fP(b2b / (tt || 1) * 100, 0), 'Sales to GST-registered buyers')}</div>
    <div class="rp-cgrid">${chartCard(`${ce[0] ? ce[0][0] : ''} is the biggest category`, 'Share of sales by category', fig({ type: 'donut', labels: ce.map(x => x[0]), values: ce.map(x => x[1]) }, 260), false, 'rep-r-s-cat')}
    ${chartCard('Margin by category', 'Gross profit as a share of sales', fig({ type: 'hbar', labels: ce.map(x => x[0]), values: ce.map(x => x[2] / x[1] * 100), unit: '%' }, Math.max(160, ce.length * 30)), false, 'rep-r-s-cat')}
    ${chartCard('Top 10 customers', 'Click a customer to open their ledger', fig({ type: 'hbar', labels: cu.map(x => B.pname(x[0])), values: cu.map(x => x[1]), go: cu.map(x => 'PT:' + x[0]) }, 320), false, 'rep-r-s-cust')}
    ${chartCard('Sales by salesperson', 'Taxable value and gross profit', fig({ type: 'bar', labels: rp.map(x => x[0]), series: [{ name: 'Sales', values: rp.map(x => x[1]) }, { name: 'Gross profit', values: rp.map(x => x[2]) }] }, 260), false, 'rep-r-s-rep')}
    ${chartCard('Daily sales, last 26 weeks', 'Darker days sold more; Sundays are mostly quiet', fig({ type: 'heat', days }, 170), true)}
    ${chartCard('Sales by state', 'Place of supply', fig({ type: 'hbar', labels: stt.map(x => x[0]), values: stt.map(x => x[1]) }, Math.max(120, stt.length * 32)), false, 'rep-r-s-state')}</div>`;
  }
  if (tab === 'money') {
    const ar = B.openBillsAt('R', to); const T = AGE_BKT.map(() => 0); ar.forEach(b => (T[bucketOf(to - b.due, AGE_BKT)] += b.out));
    const ap = B.openBillsAt('P', to); const TP = AGE_BKT.map(() => 0); ap.forEach(b => (TP[bucketOf(to - b.due, AGE_BKT)] += b.out));
    const rec = ms.map(m => sum(B.V.filter(v => v.type === 'Receipt' && mk(v.d) === m), v => v.amount)); const sal = ms.map(m => sum(B.sales.filter(x => mk(x.d) === m), x => x.total));
    const dsoT = ms.map(m => { const e = Math.min(mEnd(m), to); const r = B.bs(e).h['Trade receivables'] || 0; const s3 = sum(B.sales.filter(x => x.d > e - 90 && x.d <= e), x => x.total); return s3 ? r / s3 * 90 : null; });
    const net = ms.map(m => { const a = mStart(m), b = Math.min(mEnd(m), to); return B.bal('HDFC', a, b) + B.bal('CASH', a, b); });
    const fc = REP('forecast').run({ B, P, to });
    body += `<div class="rp-kpis">${kpi('Customers owe', fC(sum(T)), fP((sum(T) - T[0]) / (sum(T) || 1) * 100, 0) + ' overdue', '', 'rep-r-recage')}${kpi('Over 90 days', fC(T[4] + T[5]), 'Chase or stop credit', T[4] + T[5] > 0 ? 'dn' : '', 'rep-r-recbills')}${kpi('You owe suppliers', fC(sum(TP)), fC(sum(TP) - TP[0]) + ' overdue', '', 'rep-r-payage')}${kpi('Expected in 2 weeks', fc.kpis[0][1], 'From customer habits', '', 'rep-r-forecast')}</div>
    <div class="rp-cgrid">${chartCard('Receivables by age', 'From the due date, on ' + fD(to), fig({ type: 'hbar', labels: AGE_BKT.map(x => x[0]), values: T, colors: [pal()[0], '#F59E0B', '#F97316', '#EA580C', '#DC2626', '#991B1B'], go: AGE_BKT.map(() => 'G:rep-r-recbills') }, 220), false, 'rep-r-recage')}
    ${chartCard('Collection days by month', 'Receivables at month end against the last 90 days of sales', fig({ type: 'line', labels: ms.map(mS), series: [{ name: 'Days', values: dsoT }], unit: 'n' }, 220))}
    ${chartCard('Billed against collected', 'Invoice value (with GST) and receipts each month', fig({ type: 'bar', labels: ms.map(mS), series: [{ name: 'Billed', values: sal }, { name: 'Collected', values: rec }] }, 250), true)}
    ${chartCard('Net cash movement by month', 'Cash and bank in less out', fig({ type: 'bar', labels: ms.map(mS), series: [{ name: 'Net cash', values: net }] }, 220), false, 'rep-r-cf')}
    ${chartCard('Expected collections', 'By week, from each customer\'s usual delay', fc.charts[0], false, 'rep-r-forecast')}
    ${chartCard('Payables by age', 'From the due date', fig({ type: 'hbar', labels: AGE_BKT.map(x => x[0]), values: TP }, 220), false, 'rep-r-payage')}</div>`;
  }
  if (tab === 'stock') {
    const sv = ms.map(m => B.SV(Math.min(mEnd(m), to)));
    const cats = [...groupBy(Object.values(B.items), i => i.category)].map(([c, is]) => { const v = sum(is, i => B.itemAt(i.id, to).v); const cogs = sum(B.sales.filter(x => x.d > to - 90 && x.d <= to).flatMap(s => s.lines).filter(l => (B.items[l.item_id] || {}).category === c), l => l.cost); return [c, v, cogs ? v / (cogs / 90) : null]; }).sort((a, b) => b[1] - a[1]);
    const ag = REP('stockage').run({ B, P, to }); const ro = REP('reorder').run({ B, P, to }); const nm = REP('nonmoving').run({ B, P, to });
    const ti = [...groupBy(S.flatMap(s => s.lines), l => l.item_id)].map(([k, l]) => [k, sum(l, x => x.taxable)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    body += `<div class="rp-kpis">${kpi('Stock value', fC(B.SV(to)), 'At average cost', '', 'rep-r-stock')}${kpi('Items to reorder', ro.kpis[0][1], ro.kpis[1][1] + ' urgent', +ro.kpis[1][1] ? 'dn' : '', 'rep-r-reorder')}${kpi('Slow and non-moving', nm.kpis[1][1], nm.kpis[0][1] + ' items', '', 'rep-r-nonmoving')}${kpi('Over 90 days old', ag.kpis[2][1], 'First-in first-out', '', 'rep-r-stockage')}</div>
    <div class="rp-cgrid">${chartCard('Stock value at each month end', '', fig({ type: 'line', labels: ms.map(mS), series: [{ name: 'Stock', values: sv }], area: true }, 230), false, 'rep-r-stock')}
    ${chartCard('Days of stock by category', 'Stock on hand against the last 90 days of sales', fig({ type: 'hbar', labels: cats.map(c => c[0]), values: cats.map(c => c[2] || 0), unit: 'n', extra: cats.map(c => fC(c[1])) }, Math.max(160, cats.length * 30)), false, 'rep-r-movement')}
    ${chartCard('Stock by age', '', ag.charts[0], false, 'rep-r-stockage')}
    ${chartCard('Fastest-selling items', 'Taxable value in the period', fig({ type: 'hbar', labels: ti.map(x => (B.items[x[0]] || {}).name), values: ti.map(x => x[1]), go: ti.map(x => 'I:' + x[0]) }, 320), false, 'rep-r-s-item')}</div>`;
  }
  if (tab === 'tax') {
    const rets = B.returns.filter(r => r.period >= mk(from) && r.period <= mk(to)).sort((a, b) => a.period.localeCompare(b.period));
    const ki = sum(rets, r => r.itc_used.c + r.itc_used.s + r.itc_used.i), kc = sum(rets, r => r.cash.c + r.cash.s + r.cash.i);
    const tds = tdsVouchers(B, from, to); const ts = [...groupBy(tds, v => v.tds.old_section)].map(([k, l]) => [k + ' · ' + l[0].tds.nature.split('(')[0].trim(), sum(l, v => v.tds.amount)]);
    const sc = REP('supscore').run({ B, P, from, to }); const risky = sc.sections[0].rows.filter(r => r.c[7] > 0).slice(0, 8);
    const T = P.T; const lm = addM(mk(T), -1); const cal = [[tdsDue(lm), `TDS for ${mL(lm)}`, 'rep-r-tdspay'], [due(lm, 11), `GSTR-1 for ${mL(lm)}`, 'rep-r-gstr1'], [due(lm, 20), `GSTR-3B for ${mL(lm)}`, 'rep-r-gstr3b'], [dn(+iso(T).slice(0, 4), 12, 15), 'Advance tax, third instalment (75%)', 'rep-r-pl'], [dn(+iso(T).slice(0, 4), 12, 31), `GSTR-9 for ${fyLabel(B.fyStart(T) - 1)}`, 'rep-r-gstr9'], [dn(+iso(T).slice(0, 4) + 1, 1, 31), 'TDS statement Form 140, Q3', 'rep-r-form140']].filter(x => x[0] >= T - 3).sort((a, b) => a[0] - b[0]);
    body += `<div class="rp-kpis">${kpi('GST paid with ITC', fC(ki), `${rets.length} returns`, '', 'rep-r-gststatus')}${kpi('GST paid in cash', fC(kc), '', '', 'rep-r-gststatus')}${kpi('ITC on hold', sc.kpis[2][1], 'Bills not in any 2B', '', 'rep-r-gstr2b')}${kpi('TDS deducted', fC(sum(tds, v => v.tds.amount)), `${tds.length} deductions`, '', 'rep-r-tdsreg')}</div>
    <div class="rp-cgrid">${chartCard('Coming up', 'Due dates in the next few weeks', `<ul class="rp-cal">${cal.map(([d, l, r]) => `<li><a href="#${r}" data-nav="${r}"><b>${fDs(d)}</b><span>${esc(l)}</span><em class="pill ${d - T <= 7 ? 'a' : 'g'}">${d - T <= 0 ? 'Today' : 'in ' + (d - T) + ' days'}</em></a></li>`).join('')}</ul>`)}
    ${chartCard('GST paid each month', 'Through input credit and in cash', fig({ type: 'bar', labels: rets.map(r => mS(r.period)), series: [{ name: 'Through ITC', values: rets.map(r => r.itc_used.c + r.itc_used.s + r.itc_used.i) }, { name: 'In cash', values: rets.map(r => r.cash.c + r.cash.s + r.cash.i) }], stacked: true }, 250), false, 'rep-r-gststatus')}
    ${chartCard('Suppliers holding up your ITC', 'Bills missing from GSTR-2B, by supplier', risky.length ? fig({ type: 'hbar', labels: risky.map(r => r.c[0]), values: risky.map(r => r.c[7]), go: risky.map(r => r.go) }, Math.max(120, risky.length * 32)) : '<div class="empty">Every bill is in GSTR-2B.</div>', false, 'rep-r-supscore')}
    ${chartCard('TDS by section', '', fig({ type: 'donut', labels: ts.map(x => x[0]), values: ts.map(x => x[1]) }, 230), false, 'rep-r-tdsreg')}</div>`;
  }
  if (tab === 'mine') {
    const pins = savedList().filter(s => s.pinned);
    body += pins.length ? `<div class="rp-cgrid">${pins.map(s => { try { const r = runQuery(B, s.q); return chartCard(s.name, describeQ(B, s.q), r.chart || tableHTML({ cols: r.cols, rows: r.rows.slice(0, 12) }), false, 'rep-builder-' + s.id); } catch (e) { return chartCard(s.name, 'Could not run', ''); } }).join('')}</div>` : `<div class="card empty">Pin a chart from the <a href="#rep-builder" data-nav="rep-builder">report builder</a> and it shows here.</div>`;
  }
  return `<div class="rp">${srcBanner(B)}<div class="rp-head"><div><h2>Analytics</h2><p class="mute">${esc(P.label)}: ${fD(from)} to ${fD(to)}</p></div><div class="rp-ctl"><label class="f">Period<select class="i" data-st="preset">${Object.entries(P.presets).map(([k, v]) => `<option value="${k}" ${ST.preset === k ? 'selected' : ''}>${esc(v[0])}</option>`).join('')}</select></label></div></div>
  <div class="rp-tabs" role="tablist">${ATABS.map(([k, l]) => `<a role="tab" class="chip ${tab === k ? 'on' : ''}" href="#rep-analytics-${k}" data-nav="rep-analytics-${k}" aria-selected="${tab === k}">${esc(l)}</a>`).join('')}</div>${body}</div>`;
}
function insights(B, P, p, q, s1) {
  const out = []; const to = P.to;
  const cm = B.sales.filter(x => x.d >= P.from && x.d <= to); const cats = groupBy(cm.flatMap(s => s.lines), l => (B.items[l.item_id] || {}).category);
  const lyS = q ? B.sales.filter(x => x.d >= P.ly[0] && x.d <= P.ly[1]) : []; const lyc = groupBy(lyS.flatMap(s => s.lines), l => (B.items[l.item_id] || {}).category);
  let worst = null; cats.forEach((l, c) => { const a = lyc.get(c); if (!a) return; const m1 = sum(l, x => x.taxable - x.cost) / sum(l, x => x.taxable) * 100, m0 = sum(a, x => x.taxable - x.cost) / sum(a, x => x.taxable) * 100; if (!worst || m1 - m0 < worst[1]) worst = [c, m1 - m0, m1]; });
  if (worst && worst[1] < -0.3) out.push(`${worst[0]} margin is ${Math.abs(worst[1]).toFixed(1)} points lower than last year, at ${fP(worst[2])}. Check purchase rates and discounts.`);
  const ar = B.openBillsAt('R', to); const slow = [...groupBy(ar.filter(b => to - b.due > 60), b => b.party)].map(([k, l]) => [k, sum(l, b => b.out)]).sort((a, b) => b[1] - a[1])[0];
  if (slow) out.push(`${B.pname(slow[0])} has ${fC(slow[1])} overdue by more than 60 days. A reminder in Marathi on WhatsApp has worked before.`);
  const sc = REP('supscore').run({ B, P, from: P.from, to }); const r = sc.sections[0].rows[0]; if (r && r.c[7] > 0) out.push(`${r.c[0]} has not filed ${r.c[5]} of your bills in GSTR-1, holding ${fC(r.c[7])} of ITC. Consider holding their next payment.`);
  const ro = REP('reorder').run({ B, P, to }); if (ro.sections[0].rows.length) out.push(`${ro.sections[0].rows.length} items are below reorder level; ${ro.sections[0].rows[0].c[0]} has ${Math.round(ro.sections[0].rows[0].c[5] || 0)} days of stock left.`);
  return `<div class="card rp-cc rp-ai"><h3><span class="rp-b ai">AI</span> What to look at this week <span class="rp-b p2">Phase 2</span></h3><ul>${out.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="mute">Numera points things out; you decide what to do.</p></div>`;
}
/* ---------- Report builder ---------- */
const F = (k, l, t) => ({ k, l, t: t || 'txt' });
function SOURCES(B) {
  const qtr = d => { const s = iso(d); const m = +s.slice(5, 7); const fy = m >= 4 ? +s.slice(0, 4) : +s.slice(0, 4) - 1; return `Q${m >= 4 ? Math.floor((m - 4) / 3) + 1 : 4} ${fy}-${String(fy + 1).slice(2)}`; };
  const P = id => B.parties[id] || {};
  return {
    sales_lines: { l: 'Sales, line by line', fields: [F('date', 'Date', 'date'), F('invoice', 'Invoice'), F('customer', 'Customer'), F('ctype', 'Customer type'), F('state', 'State'), F('city', 'City'), F('salesperson', 'Salesperson'), F('item', 'Item'), F('category', 'Category'), F('brand', 'Brand'), F('hsn', 'HSN'), F('gst_rate', 'GST rate', 'num'), F('qty', 'Quantity', 'num'), F('unit', 'Unit'), F('taxable', 'Taxable value', 'amt'), F('tax', 'GST', 'amt'), F('cost', 'Cost', 'amt'), F('gp', 'Gross profit', 'amt')],
      rows: () => B.sales.flatMap(s => s.lines.map(l => { const it = B.items[l.item_id] || {}; const p = P(s.party); return { date: s.d, invoice: s.no, customer: p.name, ctype: s.b2b ? 'B2B' : 'B2C', state: stName(s.pos), city: p.city || '', salesperson: s.rep || '', item: it.name, category: it.category, brand: it.brand || '', hsn: it.hsn, gst_rate: l.gst_rate, qty: l.qty, unit: it.unit, taxable: l.taxable, tax: (l.cgst || 0) + (l.sgst || 0) + (l.igst || 0), cost: l.cost || 0, gp: l.taxable - (l.cost || 0), _go: 'V:' + s.v }; })) },
    sales_inv: { l: 'Sales invoices', fields: [F('date', 'Date', 'date'), F('invoice', 'Invoice'), F('customer', 'Customer'), F('ctype', 'Customer type'), F('state', 'State'), F('salesperson', 'Salesperson'), F('taxable', 'Taxable value', 'amt'), F('tax', 'GST', 'amt'), F('total', 'Invoice value', 'amt'), F('gp', 'Gross profit', 'amt'), F('due', 'Due date', 'date'), F('paid', 'Paid on', 'date'), F('days', 'Days to pay', 'num'), F('status', 'Status')],
      rows: () => { const bm = {}; B.bills.forEach(b => { if (b.side === 'R') bm[b.no] = b; }); return B.sales.map(s => { const b = bm[s.no]; const pd = b ? paidOn(b) : s.d; return { date: s.d, invoice: s.no, customer: B.pname(s.party), ctype: s.b2b ? 'B2B' : 'B2C', state: stName(s.pos), salesperson: s.rep || '', taxable: s.tx, tax: s.cg + s.sg + s.ig, total: s.total, gp: s.tx - s.cost, due: s.due, paid: pd, days: pd != null ? pd - s.d : null, status: s.cash ? 'Cash sale' : pd != null ? (pd <= s.due ? 'Paid on time' : 'Paid late') : (B.TODAY > s.due ? 'Overdue' : 'Not due'), _go: 'V:' + s.v }; }); } },
    purchase_lines: { l: 'Purchases, line by line', fields: [F('date', 'Date', 'date'), F('bill', 'Supplier bill'), F('supplier', 'Supplier'), F('msme', 'MSME'), F('state', 'Supplier state'), F('item', 'Item'), F('category', 'Category'), F('qty', 'Quantity', 'num'), F('rate', 'Rate', 'amt'), F('taxable', 'Taxable value', 'amt'), F('tax', 'GST', 'amt')],
      rows: () => B.purchases.flatMap(s => s.lines.map(l => { const it = B.items[l.item_id] || {}; const p = P(s.party); return { date: s.d, bill: s.bill, supplier: p.name, msme: p.msme || 'No', state: stName(p.state_code), item: it.name, category: it.category, qty: l.qty, rate: l.rate, taxable: l.taxable, tax: (l.cgst || 0) + (l.sgst || 0) + (l.igst || 0), _go: 'V:' + s.v }; })) },
    money: { l: 'Receipts and payments', fields: [F('date', 'Date', 'date'), F('type', 'Type'), F('no', 'Number'), F('party', 'Party'), F('mode', 'Mode'), F('amount', 'Amount', 'amt')],
      rows: () => B.V.filter(v => v.type === 'Receipt' || v.type === 'Payment').map(v => ({ date: v.d, type: v.type, no: v.no, party: v.party ? B.pname(v.party) : particulars(B, v, v.lines[0]?.a), mode: v.mode || '', amount: v.amount, _go: 'V:' + v.id })) },
    entries: { l: 'Ledger entries (all postings)', fields: [F('date', 'Date', 'date'), F('vtype', 'Voucher type'), F('vno', 'Voucher no.'), F('ledger', 'Ledger'), F('group', 'Group'), F('head', 'Schedule III line'), F('party', 'Party'), F('debit', 'Debit', 'amt'), F('credit', 'Credit', 'amt'), F('net', 'Debit less credit', 'amt')],
      rows: () => B.P.filter(p => p.d >= B.START).map(p => { const v = B.V[p.v]; const l = B.L[p.a] || {}; return { date: p.d, vtype: v.type, vno: v.no, ledger: l.name, group: gname(l.group), head: l.sch3, party: p.pt ? B.pname(p.pt) : '', debit: p.dr, credit: p.cr, net: p.dr - p.cr, _go: 'V:' + v.id }; }) },
    stock: { l: 'Stock items (today)', fields: [F('item', 'Item'), F('category', 'Category'), F('brand', 'Brand'), F('godown', 'Godown'), F('hsn', 'HSN'), F('qty', 'Quantity', 'num'), F('avg', 'Average cost', 'amt'), F('value', 'Value', 'amt'), F('reorder', 'Reorder level', 'num'), F('last', 'Last sold', 'date'), F('since', 'Days since sale', 'num')],
      rows: () => Object.values(B.items).map(i => { const s = B.itemAt(i.id, B.TODAY); let last = null; for (const x of B.mv[i.id] || []) if (x.q < 0) last = x.d; return { item: i.name, category: i.category, brand: i.brand || '', godown: i.godown, hsn: i.hsn, qty: s.q, avg: s.avg, value: s.v, reorder: i.reorder || 0, last, since: last != null ? B.TODAY - last : null, _go: 'I:' + i.id }; }) },
    bills: { l: 'Open bills (receivable and payable)', fields: [F('side', 'Side'), F('party', 'Party'), F('bill', 'Bill'), F('date', 'Bill date', 'date'), F('due', 'Due date', 'date'), F('overdue', 'Days overdue', 'num'), F('bucket', 'Age bucket'), F('amount', 'Bill amount', 'amt'), F('pending', 'Pending', 'amt'), F('salesperson', 'Salesperson')],
      rows: () => ['R', 'P'].flatMap(sd => B.openBillsAt(sd, B.TODAY).map(b => { const od = B.TODAY - b.due; return { side: sd === 'R' ? 'Receivable' : 'Payable', party: B.pname(b.party), bill: b.no, date: b.d, due: b.due, overdue: Math.max(0, od), bucket: AGE_BKT[bucketOf(od, AGE_BKT)][0], amount: b.amt, pending: b.out, salesperson: (P(b.party).salesperson) || '', _go: 'PT:' + b.party }; })) },
    tds: { l: 'TDS deductions', fields: [F('date', 'Date', 'date'), F('deductee', 'Deductee'), F('pan', 'PAN'), F('section', 'Old section'), F('nature', 'Nature'), F('base', 'Amount paid', 'amt'), F('rate', 'Rate', 'num'), F('tds', 'TDS', 'amt')],
      rows: () => B.V.filter(v => v.tds).map(v => ({ date: v.d, deductee: B.pname(v.party), pan: P(v.party).pan || '', section: v.tds.old_section, nature: v.tds.nature, base: v.tds.base, rate: v.tds.rate, tds: v.tds.amount, _go: 'V:' + v.id })) },
  };
}
const BUCKETS = { day: d => iso(d), week: d => iso(d - (d + 3) % 7), month: d => mk(d), quarter: d => { const s = iso(d); const m = +s.slice(5, 7); const fy = m >= 4 ? +s.slice(0, 4) : +s.slice(0, 4) - 1; return `${fy}-${String(fy + 1).slice(2)} Q${m >= 4 ? Math.floor((m - 4) / 3) + 1 : 4}`; }, fy: d => fyLabel(d) };
const bucketLabel = (b, k) => b === 'month' ? mS(k) : b === 'day' || b === 'week' ? fD(nd(k)) : k;
const OPS = { txt: [['is', 'is'], ['not', 'is not'], ['has', 'contains']], num: [['eq', '='], ['gt', 'more than'], ['lt', 'less than'], ['btw', 'between']], date: [['per', 'in the report period'], ['ge', 'on or after'], ['le', 'on or before'], ['btw', 'between']] };
const opsFor = t => OPS[t === 'amt' ? 'num' : t] || OPS.txt;
const FNS = [['count', 'Count of rows'], ['sum', 'Sum of'], ['avg', 'Average of'], ['min', 'Minimum of'], ['max', 'Maximum of'], ['distinct', 'Number of different']];
const TEMPLATES = [
  ['Monthly sales by category', { src: 'sales_lines', filters: [{ f: 'date', op: 'per' }], metrics: [{ fn: 'sum', f: 'taxable' }], groups: [{ f: 'date', b: 'month' }, { f: 'category' }], viz: 'bar' }],
  ['Top 15 customers by gross profit', { src: 'sales_lines', filters: [{ f: 'date', op: 'per' }], metrics: [{ fn: 'sum', f: 'gp' }, { fn: 'sum', f: 'taxable' }], groups: [{ f: 'customer' }], sort: { k: 1, dir: 'desc' }, limit: 15, viz: 'hbar' }],
  ['Late-paying customers', { src: 'sales_inv', filters: [{ f: 'status', op: 'is', v: 'Paid late' }, { f: 'date', op: 'per' }], metrics: [{ fn: 'count' }, { fn: 'avg', f: 'days' }], groups: [{ f: 'customer' }], sort: { k: 1, dir: 'desc' }, viz: 'table' }],
  ['Overdue bills by salesperson', { src: 'bills', filters: [{ f: 'side', op: 'is', v: 'Receivable' }, { f: 'overdue', op: 'gt', v: 0 }], metrics: [{ fn: 'sum', f: 'pending' }], groups: [{ f: 'salesperson' }, { f: 'bucket' }], viz: 'pivot' }],
  ['Cement margin by month', { src: 'sales_lines', filters: [{ f: 'category', op: 'is', v: 'Cement' }], metrics: [{ fn: 'sum', f: 'gp' }, { fn: 'sum', f: 'taxable' }], groups: [{ f: 'date', b: 'month' }], viz: 'line' }],
  ['Purchases from MSME suppliers', { src: 'purchase_lines', filters: [{ f: 'msme', op: 'not', v: 'No' }, { f: 'date', op: 'per' }], metrics: [{ fn: 'sum', f: 'taxable' }], groups: [{ f: 'supplier' }], viz: 'pie' }],
  ['Expenses by ledger', { src: 'entries', filters: [{ f: 'head', op: 'is', v: 'Other expenses' }, { f: 'date', op: 'per' }], metrics: [{ fn: 'sum', f: 'net' }], groups: [{ f: 'ledger' }], viz: 'hbar' }],
  ['Stock value by godown and category', { src: 'stock', filters: [], metrics: [{ fn: 'sum', f: 'value' }], groups: [{ f: 'category' }, { f: 'godown' }], viz: 'bar' }],
];
let BQ = LS.get('bq', null) || JSON.parse(JSON.stringify(TEMPLATES[0][1]));
let BQid = null, BQname = '';
const saveBQ = () => LS.set('bq', BQ);

function runQuery(B, q) {
  const src = SOURCES(B)[q.src]; if (!src) throw new Error('Unknown data source');
  const fm = {}; src.fields.forEach(f => (fm[f.k] = f));
  const P = period(B);
  let rows = src.rows();
  (q.filters || []).forEach(f => {
    const t = (fm[f.f] || {}).t; if (!t) return;
    const val = v => t === 'date' ? (v ? nd(v) : null) : t === 'txt' ? String(v ?? '').toLowerCase() : +v;
    const a = val(f.v), b = val(f.v2);
    rows = rows.filter(r => { const x = r[f.f]; const xs = t === 'txt' ? String(x ?? '').toLowerCase() : x;
      switch (f.op) { case 'is': return !f.v || xs === a; case 'not': return !f.v || xs !== a; case 'has': return xs.includes(a); case 'eq': return f.v === '' || f.v == null || xs === a; case 'gt': return f.v === '' || f.v == null || xs > a; case 'lt': return f.v === '' || f.v == null || xs < a; case 'btw': return (a == null || isNaN(a) || xs >= a) && (b == null || isNaN(b) || xs <= b); case 'ge': return a == null || xs >= a; case 'le': return a == null || xs <= a; case 'per': return x >= P.from && x <= P.to; default: return true; } });
  });
  const metrics = q.metrics || [], groups = (q.groups || []).filter(g => fm[g.f]);
  let cols, out;
  if (metrics.length || groups.length) {
    const ms = metrics.length ? metrics : [{ fn: 'count' }];
    const key = r => groups.map(g => fm[g.f].t === 'date' ? (r[g.f] == null ? '' : BUCKETS[g.b || 'month'](r[g.f])) : (r[g.f] ?? '')).join('\u0001');
    const m = new Map(); rows.forEach(r => { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
    cols = groups.map(g => C(fm[g.f].l + (fm[g.f].t === 'date' ? ` (${g.b || 'month'})` : ''), fm[g.f].t === 'num' ? 'num' : 'txt')).concat(ms.map(x => C(x.fn === 'count' ? 'Count' : `${FNS.find(f => f[0] === x.fn)[1].replace(' of', '')} ${(fm[x.f] || {}).l || ''}`.trim(), x.fn === 'count' || x.fn === 'distinct' ? 'num' : (fm[x.f] || {}).t === 'amt' ? 'amt' : 'num')));
    out = [...m].map(([k, rs]) => { const ks = k.split('\u0001'); const c = groups.map((g, i) => fm[g.f].t === 'date' ? bucketLabel(g.b || 'month', ks[i]) : ks[i]); c._k = ks; ms.forEach(x => { const vs = rs.map(r => r[x.f]).filter(v => v != null && v !== ''); c.push(x.fn === 'count' ? rs.length : x.fn === 'sum' ? sum(vs) : x.fn === 'avg' ? (vs.length ? sum(vs) / vs.length : null) : x.fn === 'min' ? Math.min(...vs) : x.fn === 'max' ? Math.max(...vs) : new Set(vs).size); }); return { c, k: ks }; });
    const dateFirst = groups[0] && fm[groups[0].f].t === 'date';
    const sk = q.sort && q.sort.k != null ? q.sort.k : (dateFirst ? -1 : groups.length);
    if (sk === -1) out.sort((a, b) => a.k.join().localeCompare(b.k.join()));
    else out.sort((a, b) => { const x = a.c[sk], y = b.c[sk]; const r = typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); return (q.sort && q.sort.dir === 'asc') ? r : -r; });
  } else {
    const ck = (q.cols && q.cols.length ? q.cols : src.fields.slice(0, 8).map(f => f.k)).filter(k => fm[k]);
    cols = ck.map(k => C(fm[k].l, fm[k].t === 'num' ? 'num' : fm[k].t)); out = rows.map(r => ({ c: ck.map(k => r[k]), go: r._go }));
    if (q.sort && q.sort.k != null && ck[q.sort.k]) { const j = q.sort.k; out.sort((a, b) => { const x = a.c[j], y = b.c[j]; const r = typeof x === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? '')); return q.sort.dir === 'asc' ? r : -r; }); }
    else if (ck.includes('date')) { const j = ck.indexOf('date'); out.sort((a, b) => b.c[j] - a.c[j]); }
  }
  const total = out.length;
  if (q.limit) out = out.slice(0, +q.limit);
  // chart
  let chart = null; const viz = q.viz || 'table'; const ng = groups.length, nm = Math.max(1, metrics.length);
  const h = 300;
  if (viz === 'number') chart = `<div class="rp-big"><b>${cols[ng] && cols[ng].t === 'amt' ? fC(out[0] ? out[0].c[ng] : 0) : fQ(out[0] ? out[0].c[ng] : 0)}</b><span>${esc(cols[ng] ? cols[ng].l : '')}${ng ? ' for ' + esc(out[0] ? out[0].c[0] : '') : ''}</span></div>`;
  else if (ng && viz !== 'table' && viz !== 'pivot') {
    const unit = cols[ng].t === 'amt' ? '' : 'n';
    if (ng === 2 && ['bar', 'line', 'area'].includes(viz)) { const xs = [...new Set(out.map(r => r.c[0]))]; const ss = [...groupBy(out, r => r.c[1])].map(([k, l]) => [k, sum(l, r => r.c[2])]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]); const ord = (dateOrder => dateOrder)(xs); chart = fig({ type: viz === 'bar' ? 'bar' : 'line', area: viz === 'area', stacked: viz === 'bar', labels: ord, series: ss.map(s => ({ name: String(s), values: ord.map(x => sum(out.filter(r => r.c[0] === x && r.c[1] === s), r => r.c[2])) })), unit }, h); }
    else if (viz === 'pie') chart = fig({ type: 'donut', labels: out.slice(0, 10).map(r => String(r.c[0])), values: out.slice(0, 10).map(r => Math.max(0, r.c[ng])).concat(out.length > 10 ? [] : []), unit }, h);
    else if (viz === 'hbar') { const o = out.slice(0, 20); chart = fig({ type: 'hbar', labels: o.map(r => String(r.c[0])), values: o.map(r => r.c[ng]), unit }, Math.max(140, o.length * 30)); }
    else chart = fig({ type: viz === 'bar' ? 'bar' : 'line', area: viz === 'area', labels: out.map(r => String(r.c[0])), series: Array.from({ length: Math.min(nm, 3) }, (_, j) => ({ name: cols[ng + j].l, values: out.map(r => r.c[ng + j]) })), unit }, h);
  }
  let pivot = null;
  if (viz === 'pivot' && ng === 2) { const xs = [...new Set(out.map(r => r.c[1]))].sort(); const ys = [...new Set(out.map(r => r.c[0]))]; pivot = { cols: [C(cols[0].l), ...xs.map(x => C(String(x), cols[2].t)), C('Total', cols[2].t)], rows: ys.map(y => { const v = xs.map(x => sum(out.filter(r => r.c[0] === y && r.c[1] === x), r => r.c[2])); return { c: [y, ...v, sum(v)] }; }) }; pivot.rows.push(tot('Total', [...xs.map((_, j) => sumCol(pivot.rows, j + 1)), sumCol(pivot.rows, xs.length + 1)])); }
  return { cols: pivot ? pivot.cols : cols, rows: pivot ? pivot.rows : out, chart, total, src };
}
function describeQ(B, q) {
  const src = SOURCES(B)[q.src]; if (!src) return ''; const fm = {}; src.fields.forEach(f => (fm[f.k] = f));
  const ms = (q.metrics || []).map(x => x.fn === 'count' ? 'number of rows' : `${FNS.find(f => f[0] === x.fn)[1].toLowerCase()} ${(fm[x.f] || {}).l || ''}`.toLowerCase());
  const gs = (q.groups || []).filter(g => fm[g.f]).map(g => fm[g.f].t === 'date' ? `${g.b || 'month'}` : fm[g.f].l.toLowerCase());
  const fs = (q.filters || []).filter(f => fm[f.f]).map(f => f.op === 'per' ? `${fm[f.f].l.toLowerCase()} in ${period(B).label}` : `${fm[f.f].l.toLowerCase()} ${opsFor(fm[f.f].t).find(o => o[0] === f.op)?.[1] || f.op} ${f.v ?? ''}${f.op === 'btw' ? ' and ' + (f.v2 ?? '') : ''}`.trim());
  return `${ms.length ? ms.join(' and ') : gs.length ? 'number of rows' : 'rows'}${gs.length ? ' by ' + gs.join(' and ') : ''}, from ${src.l.toLowerCase()}${fs.length ? ', where ' + fs.join(' and ') : ''}${q.limit ? `, top ${q.limit}` : ''}.`.replace(/^./, c => c.toUpperCase());
}
function aiParse(B, text) { // simple matching preview of plain-language questions
  const t = text.toLowerCase(); const S = SOURCES(B);
  const src = /purchase|supplier|bought/.test(t) ? 'purchase_lines' : /overdue|outstanding|owe|pending/.test(t) ? 'bills' : /stock|inventory|godown/.test(t) ? 'stock' : /tds/.test(t) ? 'tds' : /expense|ledger|rent|salary/.test(t) ? 'entries' : /receipt|payment|collect/.test(t) ? 'money' : /late|invoice/.test(t) ? 'sales_inv' : 'sales_lines';
  const fields = S[src].fields; const q = { src, filters: [], metrics: [], groups: [], viz: 'bar' };
  const byM = t.match(/by ([a-z ]+?)(?: and ([a-z ]+?))?(?: in | for | this | last |$|,|\?)/);
  const find = w => w && fields.find(f => f.l.toLowerCase().startsWith(w.trim().replace(/s$/, '')) || f.k === w.trim());
  if (byM) { [byM[1], byM[2]].forEach(w => { if (!w) return; if (/month|week|quarter|day|year/.test(w)) q.groups.push({ f: 'date', b: w.match(/month|week|quarter|day/)?.[0] || 'fy' }); else { const f = find(w); if (f) q.groups.push({ f: f.k }); } }); }
  const metric = fields.find(f => (f.t === 'amt' || f.t === 'num') && t.includes(f.l.toLowerCase())) || fields.find(f => ['taxable', 'pending', 'value', 'amount', 'tds', 'net'].includes(f.k));
  q.metrics.push(/how many|count|number of/.test(t) ? { fn: 'count' } : { fn: /average/.test(t) ? 'avg' : 'sum', f: /profit|margin/.test(t) && fields.some(f => f.k === 'gp') ? 'gp' : metric ? metric.k : undefined });
  const top = t.match(/top (\d+)/); if (top) { q.limit = +top[1]; q.viz = 'hbar'; q.sort = { k: q.groups.length, dir: 'desc' }; }
  if (fields.some(f => f.k === 'date') && src !== 'bills') q.filters.push({ f: 'date', op: 'per' });
  ['customer', 'category', 'state', 'supplier', 'item', 'salesperson'].forEach(k => { const f = fields.find(x => x.k === k); if (!f) return; const vals = [...new Set(S[src].rows().map(r => r[k]).filter(Boolean))]; const hit = vals.find(v => t.includes(String(v).toLowerCase())); if (hit && !q.groups.some(g => g.f === k)) q.filters.push({ f: k, op: 'is', v: hit }); });
  if (/this month|last month|quarter|this year|last year|12 months/.test(t)) { ST.preset = /last month/.test(t) ? 'lm' : /this month/.test(t) ? 'tm' : /last quarter/.test(t) ? 'lq' : /quarter/.test(t) ? 'tq' : /last year/.test(t) ? 'lfy' : /12 months/.test(t) ? 'l12' : 'fytd'; saveST(); }
  if (!q.groups.length) q.groups.push({ f: 'date', b: 'month' }), (q.viz = 'line');
  return q;
}

/* saved reports: in the app's database when inside the app, else in this browser */
let SAVED_LOCAL = LS.get('saved', []);
function savedList() { if (N && N.list) { try { return (N.list('saved_report') || []).map(d => Object.assign({}, d)).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')); } catch (e) { } } return SAVED_LOCAL; }
async function saveReport(obj, id) {
  if (N && N.put) { try { return await N.put('saved_report', obj, id || undefined); } catch (e) { toast('Could not save: ' + (e.message || e.code || 'error')); return null; } }
  id = id || 'saved_report_' + Math.random().toString(36).slice(2, 9); const i = SAVED_LOCAL.findIndex(s => s.id === id); const doc = Object.assign({ id, kind: 'saved_report', updatedAt: new Date().toISOString() }, obj); if (i >= 0) SAVED_LOCAL[i] = doc; else SAVED_LOCAL.unshift(doc); LS.set('saved', SAVED_LOCAL); return id;
}
async function delReport(id) { if (N && N.del) { try { await N.del(id); } catch (e) { toast('Could not delete'); } return; } SAVED_LOCAL = SAVED_LOCAL.filter(s => s.id !== id); LS.set('saved', SAVED_LOCAL); }

function builderHTML(B, savedId) {
  if (savedId && savedId !== BQid) { const s = savedList().find(x => x.id === savedId); if (s) { BQ = JSON.parse(JSON.stringify(s.q)); BQid = s.id; BQname = s.name; } }
  const S = SOURCES(B); if (!S[BQ.src]) BQ.src = 'sales_lines'; const src = S[BQ.src]; const fm = {}; src.fields.forEach(f => (fm[f.k] = f));
  let res, err = ''; try { res = runQuery(B, BQ); } catch (e) { err = e.message; res = { cols: [], rows: [], total: 0 }; }
  LAST = { title: BQname || 'Custom report', sub: describeQ(B, BQ), sections: [{ cols: res.cols, rows: res.rows }] };
  const fsel = (attr, val, filter, blank) => `<select class="i" ${attr}>${blank ? `<option value="">${blank}</option>` : ''}${src.fields.filter(filter || (() => true)).map(f => `<option value="${f.k}" ${val === f.k ? 'selected' : ''}>${esc(f.l)}</option>`).join('')}</select>`;
  const numF = f => f.t === 'amt' || f.t === 'num';
  const distinct = k => [...new Set(src.rows().map(r => r[k]).filter(v => v != null && v !== ''))].slice(0, 300);
  const filters = (BQ.filters || []).map((f, i) => { const t = (fm[f.f] || {}).t || 'txt'; const ops = opsFor(t); const inp = (n, v) => t === 'date' ? `<input class="i" type="date" data-bq="filters.${i}.${n}" value="${v ? esc(v) : ''}">` : t === 'txt' ? `<input class="i" data-bq="filters.${i}.${n}" value="${esc(v ?? '')}" list="dl-${esc(f.f)}" placeholder="Value"><datalist id="dl-${esc(f.f)}">${distinct(f.f).map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : `<input class="i" type="number" data-bq="filters.${i}.${n}" value="${esc(v ?? '')}" placeholder="Value">`; return `<div class="rp-brow">${fsel(`data-bq="filters.${i}.f" aria-label="Field"`, f.f)}<select class="i" data-bq="filters.${i}.op" aria-label="Condition">${ops.map(([k, l]) => `<option value="${k}" ${f.op === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${f.op === 'per' ? `<span class="mute">${esc(period(B).label)}</span>` : inp('v', f.v)}${f.op === 'btw' ? inp('v2', f.v2) : ''}<button class="btn s sm ic" data-bact="rmf:${i}" aria-label="Remove filter">×</button></div>`; }).join('');
  const metrics = (BQ.metrics || []).map((m, i) => `<div class="rp-brow"><select class="i" data-bq="metrics.${i}.fn" aria-label="Calculation">${FNS.map(([k, l]) => `<option value="${k}" ${m.fn === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${m.fn === 'count' ? '' : fsel(`data-bq="metrics.${i}.f" aria-label="Field"`, m.f, m.fn === 'distinct' ? null : numF)}<button class="btn s sm ic" data-bact="rmm:${i}" aria-label="Remove">×</button></div>`).join('');
  const groups = (BQ.groups || []).map((g, i) => `<div class="rp-brow">${fsel(`data-bq="groups.${i}.f" aria-label="Group by"`, g.f, f => !numF(f) || f.k === 'gst_rate')}${(fm[g.f] || {}).t === 'date' ? `<select class="i" data-bq="groups.${i}.b" aria-label="Date bucket">${['day', 'week', 'month', 'quarter', 'fy'].map(b => `<option value="${b}" ${(g.b || 'month') === b ? 'selected' : ''}>${b === 'fy' ? 'Financial year' : b[0].toUpperCase() + b.slice(1)}</option>`).join('')}</select>` : ''}<button class="btn s sm ic" data-bact="rmg:${i}" aria-label="Remove">×</button></div>`).join('');
  const summarised = (BQ.metrics || []).length || (BQ.groups || []).length;
  const colsPick = summarised ? '' : `<div class="rp-bstep"><h4>4. Columns</h4><div class="rp-cols">${src.fields.map(f => `<label class="rp-tg"><input type="checkbox" data-bcol="${f.k}" ${(BQ.cols && BQ.cols.length ? BQ.cols : src.fields.slice(0, 8).map(x => x.k)).includes(f.k) ? 'checked' : ''}> ${esc(f.l)}</label>`).join('')}</div></div>`;
  const vizs = [['table', 'Table'], ['bar', 'Bar'], ['hbar', 'Ranked bars'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['number', 'Number'], ['pivot', 'Pivot']];
  const saved = savedList(); const cur = saved.find(s => s.id === BQid);
  return `<div class="rp">${srcBanner(B)}<div class="rp-head"><div><h2>Report builder</h2><p class="mute">Pick the data, filter it, summarise it, chart it. Save it and it stays in your account.</p></div><div class="rp-headact"><a class="btn s sm" href="#rep-saved" data-nav="rep-saved">Saved reports (${saved.length})</a></div></div>
  <div class="card rp-ask"><label for="rp-ai"><span class="rp-b ai">AI</span> Ask in plain words <span class="rp-b p2">Phase 2</span></label><div class="rp-brow"><input class="i" id="rp-ai" placeholder="For example: top 10 customers by gross profit this year" value="${esc(ST.ai || '')}"><button class="btn" data-bact="ai">Build it</button></div><p class="mute">This preview matches words to fields. The full version will understand any question about your books.</p></div>
  <div class="rp-tpl"><span class="mute">Start from:</span>${TEMPLATES.map(([l], i) => `<button class="chip" data-bact="tpl:${i}">${esc(l)}</button>`).join('')}</div>
  <div class="rp-bld"><div class="rp-bpanel card">
   <div class="rp-bstep"><h4>1. Data</h4><select class="i" data-bq="src" aria-label="Data source">${Object.entries(S).map(([k, s]) => `<option value="${k}" ${BQ.src === k ? 'selected' : ''}>${esc(s.l)}</option>`).join('')}</select></div>
   <div class="rp-bstep"><h4>2. Filter</h4>${filters || '<p class="mute">All rows.</p>'}<button class="btn s sm" data-bact="addf">+ Add filter</button></div>
   <div class="rp-bstep"><h4>3. Summarise</h4>${metrics}<button class="btn s sm" data-bact="addm">+ Add a calculation</button><h5>Group by</h5>${groups}${(BQ.groups || []).length < 2 ? '<button class="btn s sm" data-bact="addg">+ Add a grouping</button>' : ''}</div>
   ${colsPick}
   <div class="rp-bstep"><h4>${summarised ? 4 : 5}. Sort and limit</h4><div class="rp-brow"><select class="i" data-bq="sort.k" aria-label="Sort by"><option value="">Default order</option>${res.cols.map((c, j) => `<option value="${j}" ${BQ.sort && +BQ.sort.k === j && BQ.sort.k !== '' && BQ.sort.k != null ? 'selected' : ''}>${esc(c.l)}</option>`).join('')}</select><select class="i" data-bq="sort.dir" aria-label="Direction"><option value="desc" ${!BQ.sort || BQ.sort.dir !== 'asc' ? 'selected' : ''}>High to low</option><option value="asc" ${BQ.sort && BQ.sort.dir === 'asc' ? 'selected' : ''}>Low to high</option></select><input class="i" type="number" min="1" placeholder="All rows" data-bq="limit" value="${esc(BQ.limit || '')}" aria-label="Limit rows"></div></div>
   <div class="rp-bstep"><h4>Period for date filters</h4><select class="i" data-st="preset">${Object.entries(period(B).presets).map(([k, v]) => `<option value="${k}" ${ST.preset === k ? 'selected' : ''}>${esc(v[0])}</option>`).join('')}</select></div>
  </div><div class="rp-bres">
   <div class="card"><div class="rp-bbar"><input class="i rp-name" data-bname value="${esc(BQname)}" placeholder="Name this report" aria-label="Report name"><button class="btn" data-bact="save">${BQid ? 'Save changes' : 'Save report'}</button>${BQid ? '<button class="btn s" data-bact="saveas">Save as new</button>' : ''}<label class="rp-tg"><input type="checkbox" data-bact="pin" ${cur && cur.pinned ? 'checked' : ''} ${BQid ? '' : 'disabled'}> Show on Analytics</label><button class="btn s sm" data-bact="new">New</button></div>
   <p class="rp-q">${esc(describeQ(B, BQ))}</p>
   <div class="rp-tabs">${vizs.map(([k, l]) => `<button class="chip ${(BQ.viz || 'table') === k ? 'on' : ''}" data-bact="viz:${k}" ${k === 'pivot' && (BQ.groups || []).length !== 2 ? 'disabled title="Needs two groupings"' : ''}>${l}</button>`).join('')}<span class="sp"></span>${expBar()}</div>
   ${err ? `<div class="note w">${esc(err)}</div>` : ''}${res.chart || ''}</div>
   <div class="card rp-sec"><h3>${res.total.toLocaleString('en-IN')} rows${BQ.limit && res.total > BQ.limit ? `, showing top ${BQ.limit}` : ''}</h3>${res.rows.length ? tableHTML({ cols: res.cols, rows: res.rows }, 300) : '<div class="empty">No rows match. Loosen a filter.</div>'}</div>
  </div></div></div>`;
}
function savedHTML(B) {
  const L = savedList();
  return `<div class="rp">${srcBanner(B)}<div class="rp-head"><div><h2>Saved reports</h2><p class="mute">${N ? 'Saved in your Numera account, so they open on any device.' : 'Saved in this browser.'}</p></div><div class="rp-headact"><a class="btn" href="#rep-builder" data-nav="rep-builder" data-bact="new">New report</a></div></div>
  ${L.length ? `<div class="rp-grid">${L.map(s => { let d = ''; try { d = describeQ(B, s.q); } catch (e) { } return `<div class="card rp-saved"><b>${esc(s.name)}</b>${s.pinned ? '<span class="pill">On Analytics</span>' : ''}<p class="mute">${esc(d)}</p><div class="bar"><a class="btn sm" href="#rep-builder-${esc(s.id)}" data-nav="rep-builder-${esc(s.id)}">Open</a><button class="btn s sm" data-sact="dup:${esc(s.id)}">Duplicate</button><button class="btn s sm" data-sact="pin:${esc(s.id)}">${s.pinned ? 'Remove from Analytics' : 'Show on Analytics'}</button><button class="btn d sm" data-sact="del:${esc(s.id)}">Delete</button></div><label class="f rp-sched">Email it to me <span class="rp-b p2">Phase 2</span><select class="i" data-sact="sched:${esc(s.id)}">${['Never', 'Every Monday', 'First of the month', 'After GST filing'].map(o => `<option ${s.schedule === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label></div>`; }).join('')}</div>` : `<div class="card empty">No saved reports yet. <a href="#rep-builder" data-nav="rep-builder">Build one</a> or start from a template.</div>`}</div>`;
}
/* ---------- Mount into the Numera app ---------- */
function setPath(o, path, v) { const ks = path.split('.'); let x = o; ks.slice(0, -1).forEach((k, i) => { if (x[k] == null) x[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; x = x[k]; }); x[ks[ks.length - 1]] = v; }
let ROOT = null, ROUTE = 'rep-home';
function view(route) {
  ROUTE = route || 'rep-home'; const B = book();
  if (ROUTE === 'rep-home') return libraryHTML(B);
  if (ROUTE.startsWith('rep-r-')) return reportHTML(B, ROUTE.slice(6));
  if (ROUTE.startsWith('rep-analytics')) { const t = ROUTE.slice(14) || ST.atab || 'overview'; ST.atab = ATABS.some(a => a[0] === t) ? t : 'overview'; saveST(); return analyticsHTML(B, ST.atab); }
  if (ROUTE.startsWith('rep-builder')) return builderHTML(B, ROUTE.slice(12) || null);
  if (ROUTE === 'rep-saved') return savedHTML(B);
  return libraryHTML(B);
}
function paint(keepScroll) {
  if (!ROOT) return; const y = window.scrollY; const fy = document.activeElement && document.activeElement.id;
  Object.keys(CH).forEach(k => delete CH[k]);
  ROOT.innerHTML = view(ROUTE); observe(ROOT);
  if (keepScroll) window.scrollTo(0, y);
  if (fy) { const e = document.getElementById(fy); if (e) { e.focus(); if (e.setSelectionRange && e.value) e.setSelectionRange(e.value.length, e.value.length); } }
}
function bind(el) {
  if (el._rpBound) return; el._rpBound = true;
  el.addEventListener('click', async e => {
    const nav = e.target.closest('[data-nav]'); if (nav) { e.preventDefault(); if (nav.dataset.bact === 'new') newQuery(); go(nav.dataset.nav); return; }
    const g = e.target.closest('[data-go]'); if (g && g.dataset.go) { e.preventDefault(); drill(g.dataset.go); return; }
    const a = e.target.closest('[data-act]');
    if (a) {
      const act = a.dataset.act;
      if (act === 'x') return exportX(LAST); if (act === 'p') return exportP(LAST); if (act === 'csv') return exportCsv(LAST); if (act === 'mail') return emailRes(LAST);
      if (act === 'all') { ST.all = true; paint(true); ST.all = false; return; }
      if (act === 'fav') { const id = ROUTE.slice(6); favs = favs.includes(id) ? favs.filter(x => x !== id) : favs.concat(id); LS.set('favs', favs); return paint(true); }
      if (act.startsWith('src:')) { ST.src = act.slice(4); saveST(); BK = null; return paint(); }
      if (act.startsWith('tobuilder:')) { const r = REP(ROUTE.slice(6)); BQ = { src: act.slice(10) === 'purchases' ? 'purchase_lines' : 'sales_inv', filters: r && r.p === 'range' ? [{ f: 'date', op: 'per' }] : [], metrics: [], groups: [], viz: 'table' }; BQid = null; BQname = ''; saveBQ(); return go('rep-builder'); }
    }
    const tab = e.target.closest('[data-tab]'); if (tab) { ST.g1tab = tab.dataset.tab; saveST(); return paint(true); }
    const b = e.target.closest('[data-bact]'); if (b && b.tagName !== 'INPUT') return builderAct(b.dataset.bact);
    const s = e.target.closest('[data-sact]'); if (s && s.tagName !== 'SELECT') return savedAct(s.dataset.sact);
  });
  el.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.st) { ST[t.dataset.st] = t.value; if (t.dataset.st === 'preset' && t.value === 'custom' && !ST.from) { const P = period(book()); ST.from = iso(P.from); ST.to = iso(P.to); } saveST(); return paint(true); }
    if (t.dataset.tg) { ST[t.dataset.tg] = t.checked; saveST(); return paint(true); }
    if (t.hasAttribute('data-jump')) return go('rep-r-' + t.value);
    if (t.dataset.bq) { let v = t.value; const p = t.dataset.bq; if (p === 'limit') v = v ? Math.max(1, +v) : null; if (p === 'sort.k') v = v === '' ? null : +v; if (p === 'src') { BQ = { src: v, filters: SOURCES(book())[v].fields.some(f => f.k === 'date') ? [{ f: 'date', op: 'per' }] : [], metrics: [], groups: [], viz: 'table' }; } else { setPath(BQ, p, v); if (/^filters\.\d+\.f$/.test(p)) { const i = +p.split('.')[1]; const f = SOURCES(book())[BQ.src].fields.find(x => x.k === v); BQ.filters[i] = { f: v, op: opsFor(f.t)[0][0] }; } if (/^groups\.\d+\.f$/.test(p)) { const i = +p.split('.')[1]; BQ.groups[i] = { f: v, b: 'month' }; } } saveBQ(); return paint(true); }
    if (t.dataset.bcol) { const src = SOURCES(book())[BQ.src]; const cur = BQ.cols && BQ.cols.length ? BQ.cols.slice() : src.fields.slice(0, 8).map(f => f.k); BQ.cols = t.checked ? src.fields.map(f => f.k).filter(k => cur.includes(k) || k === t.dataset.bcol) : cur.filter(k => k !== t.dataset.bcol); saveBQ(); return paint(true); }
    if (t.hasAttribute('data-bname')) { BQname = t.value; return; }
    if (t.dataset.bact === 'pin') { if (!BQid) return; const s = savedList().find(x => x.id === BQid); if (s) { await saveReport({ name: s.name, q: s.q, pinned: t.checked, schedule: s.schedule || 'Never' }, BQid); toast(t.checked ? 'Shown on Analytics, My charts' : 'Removed from Analytics'); } return; }
    if (t.dataset.sact && t.dataset.sact.startsWith('sched:')) { const id = t.dataset.sact.slice(6); const s = savedList().find(x => x.id === id); if (s) { await saveReport({ name: s.name, q: s.q, pinned: !!s.pinned, schedule: t.value }, id); toast('Schedule noted. Sending starts in Phase 2.'); } }
  });
  el.addEventListener('input', e => { if (e.target.id === 'rp-lq') { ST.lq = e.target.value; clearTimeout(el._lq); el._lq = setTimeout(() => paint(true), 180); } if (e.target.hasAttribute('data-bname')) BQname = e.target.value; if (e.target.id === 'rp-ai') ST.ai = e.target.value; });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'rp-ai') builderAct('ai'); });
}
function newQuery() { BQ = JSON.parse(JSON.stringify({ src: 'sales_lines', filters: [{ f: 'date', op: 'per' }], metrics: [{ fn: 'sum', f: 'taxable' }], groups: [{ f: 'date', b: 'month' }], viz: 'bar' })); BQid = null; BQname = ''; saveBQ(); }
async function builderAct(a) {
  const B = book(); const src = SOURCES(B)[BQ.src];
  if (a === 'addf') (BQ.filters = BQ.filters || []).push({ f: src.fields[0].k, op: opsFor(src.fields[0].t)[0][0] });
  else if (a === 'addm') (BQ.metrics = BQ.metrics || []).push({ fn: 'sum', f: (src.fields.find(f => f.t === 'amt') || src.fields.find(f => f.t === 'num') || {}).k });
  else if (a === 'addg') (BQ.groups = BQ.groups || []).push({ f: (src.fields.find(f => f.t === 'txt') || src.fields[0]).k });
  else if (a.startsWith('rmf:')) BQ.filters.splice(+a.slice(4), 1);
  else if (a.startsWith('rmm:')) BQ.metrics.splice(+a.slice(4), 1);
  else if (a.startsWith('rmg:')) { BQ.groups.splice(+a.slice(4), 1); if (BQ.viz === 'pivot') BQ.viz = 'table'; }
  else if (a.startsWith('viz:')) BQ.viz = a.slice(4);
  else if (a.startsWith('tpl:')) { const t = TEMPLATES[+a.slice(4)]; BQ = JSON.parse(JSON.stringify(t[1])); BQid = null; BQname = t[0]; }
  else if (a === 'new') { newQuery(); if (ROUTE !== 'rep-builder') return go('rep-builder'); }
  else if (a === 'ai') { const t = (document.getElementById('rp-ai') || {}).value || ''; if (!t.trim()) return toast('Type a question first'); BQ = aiParse(B, t); BQid = null; BQname = t.trim().slice(0, 60); }
  else if (a === 'save' || a === 'saveas') {
    const name = (BQname || '').trim() || 'Custom report ' + new Date().toLocaleDateString('en-IN');
    const prev = savedList().find(x => x.id === BQid);
    const id = await saveReport({ name, q: JSON.parse(JSON.stringify(BQ)), pinned: a === 'save' && prev ? !!prev.pinned : false, schedule: (prev && prev.schedule) || 'Never' }, a === 'save' ? BQid : null);
    if (id) { BQid = id; BQname = name; toast('Saved “' + name + '”'); if (ROUTE !== 'rep-builder-' + id) { saveBQ(); return go('rep-builder-' + id); } }
  }
  saveBQ(); paint(true);
}
async function savedAct(a) {
  const [k, id] = [a.slice(0, a.indexOf(':')), a.slice(a.indexOf(':') + 1)]; const s = savedList().find(x => x.id === id); if (!s) return;
  if (k === 'dup') { await saveReport({ name: s.name + ' (copy)', q: s.q, pinned: false, schedule: 'Never' }); toast('Duplicated'); }
  if (k === 'pin') await saveReport({ name: s.name, q: s.q, pinned: !s.pinned, schedule: s.schedule || 'Never' }, id);
  if (k === 'del') { const doDel = async () => { await delReport(id); if (BQid === id) { BQid = null; } toast('Deleted'); paint(true); }; if (N && N.ask) return N.ask(`Delete “${s.name}”?`, 'Delete', doDel); return doDel(); }
  paint(true);
}
const MOD = {
  id: 'rep', label: 'Reports',
  menu: [{ route: 'rep-home', label: 'All reports' }, { route: 'rep-analytics', label: 'Analytics' }, { route: 'rep-builder', label: 'Report builder' }, { route: 'rep-saved', label: 'Saved reports' }],
  owns: r => r.startsWith('rep-'),
  title: r => r.startsWith('rep-r-') ? ((REP(r.slice(6)) || {}).t || 'Reports') : r.startsWith('rep-analytics') ? 'Analytics' : r.startsWith('rep-builder') ? 'Report builder' : r === 'rep-saved' ? 'Saved reports' : 'Reports',
  mount(el, ctx) { ROOT = el; el.classList.add('rp-root'); bind(el); ROUTE = ctx.route; ST.all = false; paint(); window.scrollTo(0, 0); },
  refresh(el, ctx) { ROOT = el; if (BKsrc === 'mine') BK = null; if (ROUTE.startsWith('rep-saved') || ROUTE.startsWith('rep-builder') || ROUTE.startsWith('rep-analytics') || BKsrc === 'mine') paint(true); },
};
window.NumeraReports = { MOD, book, Book, genSample, REPS, runQuery, setSource: s => { ST.src = s; saveST(); BK = null; } };
if (N && N.register) N.register(MOD);
if (!N) { // standalone preview, outside the app shell
  const start = () => { const el = document.getElementById('rp-app') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'rp-app' })); const r = () => { const h = (location.hash || '#rep-home').slice(1); MOD.mount(el, { route: h.startsWith('rep-') ? h : 'rep-home' }); const t = document.getElementById('rp-title'); if (t) t.textContent = MOD.title(ROUTE); document.querySelectorAll('[data-side]').forEach(a => a.classList.toggle('on', ROUTE.startsWith(a.dataset.side))); }; window.addEventListener('hashchange', r); r(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}
})();
