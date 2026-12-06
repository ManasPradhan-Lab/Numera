import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://127.0.0.1:4310/');
await p.fill('input[type=email]', 'demo@numera.local'); await p.fill('input[type=password]', process.env.DEMO_PASSWORD); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
const out = {};
// Employees: open the form, Enter walks the fields, Esc closes
await p.goto('http://127.0.0.1:4310/#/hr/EM01'); await p.waitForTimeout(1000);
await p.click('text=New Employee'); await p.waitForTimeout(300);
await p.focus('.ent .col:last-child .fg input'); await p.keyboard.type('Key Test');
await p.keyboard.press('Enter'); out.afterEnter = await p.evaluate(() => document.activeElement?.closest('label')?.querySelector('span')?.textContent);
await p.keyboard.press('Enter'); out.afterEnter2 = await p.evaluate(() => document.activeElement?.closest('label')?.querySelector('span')?.textContent);
await p.keyboard.press('Shift+Enter'); out.back = await p.evaluate(() => document.activeElement?.closest('label')?.querySelector('span')?.textContent);
await p.keyboard.press('Escape'); await p.waitForTimeout(200); out.closed = await p.evaluate(() => !document.querySelector('.ent .col:nth-child(2)'));
// tabs by Alt+Right
await p.keyboard.press('Alt+ArrowRight'); await p.waitForTimeout(800); out.tab = await p.evaluate(() => location.hash);
// Pay heads: list rows by arrows, Enter opens
await p.goto('http://127.0.0.1:4310/#/payroll/PHD1'); await p.waitForTimeout(1000);
await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
out.row = await p.evaluate(() => document.activeElement?.querySelector('td')?.textContent);
await p.keyboard.press('Enter'); await p.waitForTimeout(300); out.opened = await p.evaluate(() => document.querySelector('.ent .col:nth-child(2) h2')?.textContent);
out.errs = errs; console.log(JSON.stringify(out)); await b.close();
