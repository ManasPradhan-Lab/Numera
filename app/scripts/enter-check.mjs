import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:4310/');
await p.fill('input[type=email]', 'demo@numera.local'); await p.fill('input[type=password]', process.env.DEMO_PASSWORD); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
const code = process.argv[2] || 'SI01';
await p.fill('.q input, input[placeholder*="Search"]', code); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
const desc = () => p.evaluate(() => { const a = document.activeElement; return (a?.tagName || '') + ' ' + (a?.closest('label')?.querySelector('span')?.textContent || a?.getAttribute('aria-label') || a?.getAttribute('placeholder') || a?.textContent?.slice(0,20) || ''); });
const first = await p.$('main .cd input:not([type=hidden])'); await first.focus();
const seq = [await desc()];
for (let i = 0; i < 8; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(150); seq.push(await desc()); }
console.log(code, JSON.stringify(seq)); await b.close();
