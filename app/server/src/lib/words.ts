// Amount in words, Indian system (lakh, crore): 1,25,000.50 → "Rupees One Lakh Twenty Five Thousand and Paise Fifty Only".
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
const three = (n: number) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : '');
export function inWords(n: number) {
  n = Math.round(Math.abs(n) * 100) / 100;
  let r = Math.floor(n); const p = Math.round((n - r) * 100);
  const parts: string[] = [];
  const crore = Math.floor(r / 1e7); r %= 1e7; const lakh = Math.floor(r / 1e5); r %= 1e5; const th = Math.floor(r / 1000); r %= 1000;
  if (crore) parts.push((crore >= 100 ? inWords(crore).replace(/^Rupees |\s*Only$/g, '') : two(crore)) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh'); if (th) parts.push(two(th) + ' Thousand'); if (r) parts.push(three(r));
  const rupees = parts.join(' ') || 'Zero';
  return `Rupees ${rupees}${p ? ` and Paise ${two(p)}` : ''} Only`;
}
