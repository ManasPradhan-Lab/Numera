// AI-11 Blocked-credit checker: purchases whose input tax credit is blocked under section 17(5) of the CGST Act,
// found from item and ledger names and HSN/SAC. Each rule says the clause, why, and what to do. The exceptions in
// 17(5) (for example a car dealer buying cars to sell, a caterer buying catering) are named so a person can judge.
export type BlockRule = { code: string; sec: string; title: string; words: string[]; hsn?: string[]; except: string; fix: string };

const W = (s: string) => s.split(/\s*,\s*/);
export const RULES: BlockRule[] = [
  { code: 'motor_vehicle', sec: '17(5)(a), (ab)', title: 'Motor vehicles for carrying up to 13 people, and their repair, servicing and insurance',
    words: W('car, cars, motor car, suv, sedan, hatchback, car repair, car service, car servicing, vehicle insurance, car insurance, motor insurance, vehicle repair, vehicle servicing'),
    hsn: ['8703'], except: 'Allowed if the business sells such vehicles, carries passengers for hire, or trains drivers; and for vehicles carrying goods.',
    fix: 'Mark the item as blocked credit (tax goes to cost), or reverse the credit in GSTR-3B table 4(B)(1).' },
  { code: 'food', sec: '17(5)(b)(i)', title: 'Food and beverages, outdoor catering',
    words: W('food, foods, meal, meals, lunch, dinner, breakfast, snacks, refreshment, refreshments, canteen, catering, caterer, restaurant, tea and coffee, sweets, mithai, pantry'),
    hsn: ['996331', '996332', '996333', '996334', '996335', '996336', '996337', '996339'], except: 'Allowed if the business itself supplies food or catering, or if the law requires the employer to provide it to employees.',
    fix: 'Mark as blocked credit (tax goes to the expense), or reverse in GSTR-3B 4(B)(1).' },
  { code: 'beauty_health', sec: '17(5)(b)(i)', title: 'Beauty treatment, health services, cosmetic and plastic surgery',
    words: W('beauty, salon, spa, parlour, parlor, health checkup, medical checkup, cosmetic surgery, plastic surgery, hospital'),
    hsn: ['9993', '999721', '999722', '999723', '999729'], except: 'Allowed if the business supplies the same service, or the law requires it for employees.',
    fix: 'Mark as blocked credit, or reverse in GSTR-3B 4(B)(1).' },
  { code: 'vehicle_hire', sec: '17(5)(b)(i)', title: 'Renting or leasing of passenger vehicles (rent-a-cab)',
    words: W('cab, taxi, rent a cab, car hire, car rental, ola, uber, vehicle hire'),
    except: 'Allowed if the business provides the same service, or the law requires it for employees.',
    fix: 'Mark as blocked credit, or reverse in GSTR-3B 4(B)(1).' },
  { code: 'club', sec: '17(5)(b)(ii)', title: 'Membership of a club, health or fitness centre',
    words: W('club, club membership, gym, fitness, health club, membership fee'),
    except: 'No exception for membership.', fix: 'Mark as blocked credit, or reverse in GSTR-3B 4(B)(1).' },
  { code: 'insurance', sec: '17(5)(b)(i)', title: 'Life and health insurance',
    words: W('life insurance, health insurance, mediclaim, medical insurance, group insurance'),
    except: 'Allowed if the law requires the employer to provide it. Individual life and health insurance is now exempt, so usually there is no tax to claim.',
    fix: 'Mark as blocked credit, or reverse in GSTR-3B 4(B)(1).' },
  { code: 'travel', sec: '17(5)(b)(iii)', title: 'Travel benefits to employees on vacation (leave or home travel)',
    words: W('ltc, leave travel, holiday, holiday package, vacation, tour package, home travel'),
    except: 'Business travel is not blocked; only travel given to employees as a holiday benefit.',
    fix: 'Mark as blocked credit, or reverse in GSTR-3B 4(B)(1).' },
  { code: 'construction', sec: '17(5)(c), (d)', title: 'Works contract and goods or services for building immovable property on your own account',
    words: W('construction, civil work, civil works, building work, renovation, interior work, interiors, flooring work, roofing, boundary wall, compound wall, false ceiling'),
    except: 'Allowed for plant and machinery, and where the cost is not capitalised (repairs charged to expense) or the business itself sells such works.',
    fix: 'If the cost is capitalised to the building, mark as blocked credit; the tax becomes part of the building cost.' },
  { code: 'gifts', sec: '17(5)(h)', title: 'Gifts and free samples',
    words: W('gift, gifts, diwali gift, festival gift, free sample, free samples, giveaway, hamper'),
    except: 'Gifts to an employee up to ₹50,000 a year are not a supply but their credit is still blocked.',
    fix: 'Mark as blocked credit, or reverse the credit when the goods are given away.' },
  { code: 'csr', sec: '17(5)(fa)', title: 'Spending on corporate social responsibility (CSR)',
    words: W('csr, corporate social responsibility, donation'),
    except: 'No exception.', fix: 'Mark as blocked credit, or reverse in GSTR-3B 4(B)(1).' },
  { code: 'personal', sec: '17(5)(g)', title: 'Goods or services for personal use',
    words: W('personal use, home use, personal expenses, for residence'),
    except: 'Credit is only for business use.', fix: 'Mark as blocked credit, or reverse the personal share.' },
];

const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

/** The 17(5) rule a name or HSN/SAC falls under, if any. */
export function blockedRule(name: string | null | undefined, hsn?: string | null): BlockRule | undefined {
  const n = norm(name || '');
  return RULES.find(r => (hsn && r.hsn?.some(h => hsn.startsWith(h))) || r.words.some(w => n.includes(' ' + w + ' ')));
}
