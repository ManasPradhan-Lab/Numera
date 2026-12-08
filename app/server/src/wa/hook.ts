// WA-05/06/09 Inbound: the webhook every WhatsApp number posts to. Delivery and read reports update the message log
// (and Marketing's campaign rows); STOP/START change consent; customer messages land in the inbox, where the bot answers
// self-service keywords from the books (balance, statement, last invoice, orders, price list), takes chat orders,
// lets approvers APPROVE / REJECT by reply, opens helpdesk tickets or CRM leads, and assigns the chat to the team.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, h } from '../routes/common.ts';
import { moduleOn } from '../lib/console.ts';
import { isStop, normPhone, setConsent, settingOf } from '../mkt/common.ts';
import { applyMktHook } from '../mkt/providers.ts';
import { parseInbound, type Inbound } from './adapters.ts';
import { contactFor, convFor, waSend } from './service.ts';
import { type WaSetting, inr, isStart, officeOpen, parseOrder, ruleHit, waSetting, r2 } from './common.ts';
import { addLead, balanceOf, catalogueItems, invoicesOf, openOrdersOf, statementText } from './erp.ts';

export const WA_HOOK_OPEN = ['/api/wa-pub/hook/:token'];
const MENU_BUTTONS = [{ id: 'act:balance', title: 'My balance' }, { id: 'act:last_invoice', title: 'Last invoice' }, { id: 'act:human', title: 'Talk to a person' }];

export function registerWaHook(app: FastifyInstance, db: pg.Pool) {
  const say = (c: string, conv: any, text: string, extra: any = {}) => waSend(db, { company: c, to: conv.phone, purpose: 'bot', text, bot: true, ...extra }).catch(() => null);

  /** Next person in the round-robin list. */
  const nextAgent = async (c: string, s: WaSetting) => {
    const list = s.assign_users.filter(Boolean); if (s.assign_mode !== 'round_robin' || !list.length) return null;
    const i = s.last_assigned ? list.indexOf(s.last_assigned) : -1; const who = list[(i + 1) % list.length];
    await db.query(`update wa_setting set last_assigned = $2 where company_id = $1`, [c, who]); return who;
  };

  /** Runs a self-service action and answers. Returns true when answered. */
  const act = async (c: string, conv: any, action: string, reply: string | null, text: string): Promise<boolean> => {
    const L = conv.ledger_id;
    const notKnown = () => say(c, conv, 'We could not find an account with this mobile number. Please write your firm name and our team will help.');
    switch (action) {
      case 'reply': if (reply) await say(c, conv, reply); return !!reply;
      case 'menu': {
        const lines = [reply || 'How can we help? Tap a button, or type:', 'BALANCE · STATEMENT · INVOICE · ORDERS · PRICE', 'To order, type ORDER and the item code with quantity, e.g. ORDER A12 5, B7 2'];
        await say(c, conv, lines.join('\n'), { buttons: MENU_BUTTONS }); return true; }
      case 'balance': { if (!L) { await notKnown(); return true; } const b = await balanceOf(db, L);
        await say(c, conv, b > 0.004 ? `Your balance with us is ₹${inr(b)} due.` : b < -0.004 ? `You have an advance of ₹${inr(-b)} with us.` : 'Your account is settled. Nothing is due.'); return true; }
      case 'statement': { if (!L) { await notKnown(); return true; } const st = await statementText(db, L);
        await say(c, conv, ['Your recent entries:', ...(st.lines.length ? st.lines : ['No entries yet.']), `Balance: ${st.text}`].join('\n')); return true; }
      case 'last_invoice': { if (!L) { await notKnown(); return true; } const iv = (await invoicesOf(db, c, L, 3));
        await say(c, conv, iv.length ? ['Your recent invoices:', ...iv.map((x: any) => `${x.number} dated ${x.date.split('-').reverse().join('-')}: ₹${inr(x.total)}${x.due > 0.004 ? ` (₹${inr(x.due)} due)` : ' (paid)'}`)].join('\n') : 'We have no invoices for you yet.'); return true; }
      case 'order_status': { if (!L) { await notKnown(); return true; } const os = await openOrdersOf(db, c, L);
        const chat = (await db.query(`select number, total::float total, status from wa_order where conversation_id = $1 and status = 'new' order by created_at desc limit 3`, [conv.id])).rows;
        const lines = [...os.map((o: any) => `${o.number} dated ${o.date}: ₹${inr(o.total)}, ${o.approval === 'pending' ? 'waiting for approval' : 'being processed'}`), ...chat.map((o: any) => `${o.number}: ₹${inr(o.total)}, received on WhatsApp, being checked`)];
        await say(c, conv, lines.length ? ['Your open orders:', ...lines].join('\n') : 'You have no open orders.'); return true; }
      case 'catalogue': { const items = (await catalogueItems(db, c)).filter((x: any) => x.active);
        await say(c, conv, items.length ? ['Our price list (code: item, rate):', ...items.slice(0, 40).map((x: any) => `${x.code}: ${x.name}, ₹${inr(x.rate)}${x.uqc ? '/' + x.uqc : ''}`), '', 'To order: ORDER code qty, e.g. ORDER ' + items[0].code + ' 2'].join('\n') : 'Please write what you need and our team will reply with prices.'); return true; }
      case 'ticket': await ticket(c, conv, text, true); return true;
      case 'lead': if (!conv.lead_id && !conv.ledger_id && await moduleOn(db, c, 'crm')) { const id = await addLead(db, c, conv.name || '+' + conv.phone, conv.phone, text); await db.query(`update wa_conversation set lead_id = $2 where id = $1`, [conv.id, id]); }
        if (reply) await say(c, conv, reply); return true;
      case 'human': await db.query(`update wa_conversation set labels = array(select distinct unnest(labels || '{needs reply}'::text[])), status = 'open' where id = $1`, [conv.id]);
        await say(c, conv, reply || 'Thank you. A person from our team will reply here shortly.'); return true;
    }
    return false;
  };

  /** A helpdesk ticket from this chat (or the message added to its open ticket). */
  const ticket = async (c: string, conv: any, text: string, tell: boolean) => {
    if (!(await moduleOn(db, c, 'helpdesk')) || !(app as any).hdCreateTicket) return null;
    if (conv.ticket_id) { const t = (await db.query(`select * from hd_ticket where id = $1 and status not in ('closed','merged')`, [conv.ticket_id])).rows[0];
      if (t) { await (app as any).hdCustomerSays(c, t, text, conv.name || '+' + conv.phone); return t.number; } }
    const r = await (app as any).hdCreateTicket({ headers: {} }, c, { subject: text.split('\n')[0].slice(0, 120) || 'WhatsApp message', description: text, channel: 'whatsapp', contact_name: conv.name || null,
      contact_phone: conv.phone.slice(-10), customer_id: conv.ledger_id ?? undefined }, { id: null, name: 'WhatsApp' });
    await db.query(`update wa_conversation set ticket_id = $2 where id = $1`, [conv.id, r.id]); conv.ticket_id = r.id;
    if (tell) await say(c, conv, `Thank you. We have noted your request as ticket ${r.number}. Our team will reply here.`);
    return r.number;
  };

  /** APPROVE 1A2B3C4D / REJECT 1A2B3C4D reason, from an approver's own mobile: decided as that user, under the same rules as the screen. */
  const decide = async (c: string, conv: any, m: RegExpMatchArray) => {
    if (!conv.user_id) { await say(c, conv, 'This mobile is not linked to a user of the company, so approvals cannot be given from it.'); return; }
    const code = m[2].toLowerCase(); const decision = m[1].toUpperCase() === 'REJECT' ? 'reject' : 'approve'; const note = (m[3] || '').trim();
    const q = (await db.query(`select id, number from approval_request where company_id = $1 and status = 'pending' and replace(id::text, '-', '') like $2 || '%' limit 2`, [c, code])).rows;
    if (q.length !== 1) { await say(c, conv, `No pending approval with code ${m[2].toUpperCase()}.`); return; }
    if (decision === 'reject' && !note) { await say(c, conv, `Please give the reason: REJECT ${m[2].toUpperCase()} and the reason.`); return; }
    // a one-minute session for this user, used once, so every approval rule (levels, own entries, delegation) applies
    const tok = randomBytes(32).toString('base64url'); const hash = createHash('sha256').update(tok).digest('hex');
    await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 minute')`, [hash, conv.user_id, c]);
    try {
      const x = await app.inject({ method: 'POST', url: `/api/approvals/${q[0].id}/decide`, payload: { decision, note: note || 'Approved on WhatsApp' }, headers: { cookie: 'nm_sid=' + tok } });
      const b = JSON.parse(x.body || '{}');
      await say(c, conv, x.statusCode === 200 ? `${q[0].number ?? 'The entry'} is ${b.status === 'pending' ? `approved by you; ${b.needed - b.approvals} more approval(s) needed` : b.status}.` : `Could not record it: ${b.error || 'refused'}.`);
    } finally { await db.query(`delete from app_session where token_hash = $1`, [hash]); }
  };

  /** ORDER A12 5, B7 2 (or a catalogue order from WhatsApp's cart) becomes a chat order for the team to confirm. */
  const takeOrder = async (c: string, conv: any, lines: { code: string; qty: number; rate?: number }[]) => {
    const cat = await catalogueItems(db, c); const by = new Map(cat.filter((x: any) => x.active).map((x: any) => [x.code.toUpperCase(), x]));
    const ok: any[] = [], bad: string[] = [];
    for (const l of lines) { const it: any = by.get(l.code.toUpperCase()); if (!it) { bad.push(l.code); continue; } ok.push({ item_id: it.item_id, code: it.code, name: it.name, qty: l.qty, rate: it.rate, amount: r2(it.rate * l.qty) }); }
    if (!ok.length) { await say(c, conv, `We could not find ${bad.join(', ') || 'those items'} in our price list. Type PRICE to see the codes.`); return; }
    const total = r2(ok.reduce((a, x) => a + x.amount, 0));
    const n = (await db.query(`select count(*)::int n from wa_order where company_id = $1`, [c])).rows[0].n + 1;
    const number = 'WO/' + String(n).padStart(4, '0');
    await db.query(`insert into wa_order (company_id, conversation_id, ledger_id, number, lines, total) values ($1,$2,$3,$4,$5,$6)`, [c, conv.id, conv.ledger_id, number, JSON.stringify(ok), total]);
    await db.query(`update wa_conversation set labels = array(select distinct unnest(labels || '{order}'::text[])), status = 'open' where id = $1`, [conv.id]);
    await say(c, conv, [`Thank you! Order ${number}:`, ...ok.map(x => `${x.code} ${x.name}: ${x.qty} × ₹${inr(x.rate)} = ₹${inr(x.amount)}`), `Total ₹${inr(total)} (before tax).`,
      bad.length ? `Not found: ${bad.join(', ')}.` : '', 'Our team will confirm it shortly.'].filter(Boolean).join('\n'));
  };

  /** One inbound customer message. */
  const takeMessage = async (p: any, s: WaSetting, x: Inbound) => {
    const c = p.company_id; const phone = normPhone('+' + x.from.replace(/^\+/, '')); if (!phone) return;
    const fresh = !(await db.query(`select 1 from wa_conversation where company_id = $1 and phone = $2`, [c, phone])).rows[0];
    let conv = await convFor(db, c, phone, { name: x.name, provider_id: p.id });
    const ins = await db.query(`insert into wa_message (company_id, conversation_id, dir, kind, body, media, provider_id, provider_ref, status, purpose) values ($1,$2,'in',$3,$4,$5,$6,$7,'received','chat')
      on conflict do nothing returning id`, [c, conv.id, x.kind, x.text.slice(0, 4096), x.media ?? (x.payload ? { payload: x.payload } : null), p.id, x.ref]);
    if (!ins.rowCount) return;   // the same message posted twice
    conv = (await db.query(`update wa_conversation set last_in_at = now(), last_msg_at = now(), last_text = $2, unread = unread + 1, status = 'open', name = coalesce(name, $3) where id = $1 returning *`,
      [conv.id, x.text.slice(0, 200) || `[${x.kind}]`, x.name])).rows[0];
    if (!conv.contact_id) { const k = await contactFor(db, c, phone, x.name); await db.query(`update wa_conversation set contact_id = $2 where id = $1`, [conv.id, k.id]); conv.contact_id = k.id; }
    if (!conv.assigned_to) { const who = await nextAgent(c, s); if (who) await db.query(`update wa_conversation set assigned_to = $2 where id = $1`, [conv.id, who]); }
    const text = x.text.trim();
    // consent by reply
    const mk = await settingOf(db, c);
    if (isStop(text, mk.stop_words)) { const k = (await db.query(`select * from mkt_contact where id = $1`, [conv.contact_id])).rows[0];
      if (k && await setConsent(db, c, k, 'whatsapp', 'no', 'stop reply', text.slice(0, 100), null)) await say(c, conv, 'You will not get offers from us on WhatsApp any more. Reply START to join again.');
      return; }
    if (isStart(text)) { const k = (await db.query(`select * from mkt_contact where id = $1`, [conv.contact_id])).rows[0];
      if (k && await setConsent(db, c, k, 'whatsapp', 'yes', 'whatsapp reply', text.slice(0, 100), null)) await say(c, conv, `Thank you${conv.name ? ' ' + conv.name.split(' ')[0] : ''}! You will now get our updates and offers on WhatsApp. Reply STOP any time to stop them.`);
      return; }
    // approvals by the approver
    const apv = x.payload?.match(/^apv:([0-9a-f]{8}):(approve|reject)$/i); const m = apv ? [text, apv[2].toUpperCase(), apv[1], ''] as unknown as RegExpMatchArray : text.match(/^(APPROVE|REJECT)\s+([0-9A-F]{8})\b\s*(.*)$/is);
    if (m) { await decide(c, conv, m); return; }
    // chat orders
    if (x.kind === 'order' && x.media?.items?.length) { await takeOrder(c, conv, x.media.items); return; }
    if (/^(order|ऑर्डर)\b/i.test(text)) { const lines = parseOrder(text); if (lines.length) { await takeOrder(c, conv, lines); return; } }
    // a person is already handling an open ticket: the message joins it
    if (conv.ticket_id && await moduleOn(db, c, 'helpdesk')) { const t = (await db.query(`select * from hd_ticket where id = $1 and status in ('new','open','pending','on_hold','resolved')`, [conv.ticket_id])).rows[0];
      if (t) { await (app as any).hdCustomerSays?.(c, t, text || `[${x.kind}]`, conv.name || '+' + conv.phone); return; } }
    // buttons and keyword rules
    const btn = x.payload?.match(/^act:(\w+)$/)?.[1];
    if (btn) { await act(c, conv, btn, null, text); return; }
    const rules = (await db.query(`select * from wa_auto_rule where company_id = $1 and active order by sort, created_at`, [c])).rows;
    const hit = rules.find((r: any) => (s.menu_on || r.action !== 'menu') && ruleHit(text, r.keywords, r.match));
    if (hit) { await db.query(`update wa_auto_rule set hits = hits + 1 where id = $1`, [hit.id]); if (await act(c, conv, hit.action, hit.reply, text)) return; }
    // routing: complaint words open a ticket; unknown numbers go where the company chose
    if (text && ruleHit(text, s.ticket_words, 'contains') && await ticket(c, conv, text, true)) return;
    const known = conv.ledger_id || conv.employee_id || conv.user_id;
    if (!known && fresh && s.route_unknown === 'ticket') { if (await ticket(c, conv, text || `[${x.kind}]`, true)) return; }
    if (!known && !conv.lead_id && s.route_unknown === 'lead' && await moduleOn(db, c, 'crm')) { const id = await addLead(db, c, conv.name || '+' + phone, phone, text); await db.query(`update wa_conversation set lead_id = $2 where id = $1`, [conv.id, id]); }
    // welcome on the first message; away message outside office hours (once in 12 hours)
    if (fresh && s.welcome_on) { await say(c, conv, s.welcome_text, s.menu_on ? { buttons: MENU_BUTTONS } : {}); return; }
    if (s.away_on && !officeOpen(s.hours, s.holidays)) {
      const recent = (await db.query(`select 1 from wa_message where conversation_id = $1 and by_bot and purpose = 'away' and created_at > now() - interval '12 hours'`, [conv.id])).rows[0];
      if (!recent) await waSend(db, { company: c, to: conv.phone, purpose: 'away', text: s.away_text, bot: true }).catch(() => null);
    }
  };

  /** Everything WhatsApp in one webhook post. Also called by Marketing's webhook for WhatsApp numbers when this module is on. */
  const waInbound = async (p: any, body: any) => {
    const { messages, statuses, templates } = parseInbound(p.kind, body); let updated = 0;
    for (const st of statuses.slice(0, 1000)) {
      const col = st.status === 'delivered' ? ', delivered_at = coalesce(delivered_at, now())' : st.status === 'read' ? ', delivered_at = coalesce(delivered_at, now()), read_at = coalesce(read_at, now())' : '';
      const r = await db.query(`update wa_message set status = $3 ${col}, error = coalesce($4, error), cost_inr = case when $3 = 'failed' then 0 else cost_inr end where provider_id = $1 and provider_ref = $2 and dir = 'out'
        and not (status = 'read' and $3 in ('sent','delivered')) and not (status = 'delivered' and $3 = 'sent')`, [p.id, st.ref, st.status, st.status === 'failed' ? st.error : null]);
      updated += r.rowCount ?? 0;
    }
    for (const t of templates) await db.query(`update mkt_template set wa_status = $3, wa_reject_reason = $4, wa_synced_at = now() where company_id = $1 and channel = 'whatsapp' and wa_name = $2`, [p.company_id, t.name, t.status, t.reason]);
    const s = await waSetting(db, p.company_id);
    for (const x of messages.slice(0, 200)) await takeMessage(p, s, x);
    return { updated, received: messages.length, templates: templates.length };
  };
  (app as any).waInbound = async (p: any, body: any) => (await moduleOn(db, p.company_id, 'whatsapp')) ? waInbound(p, body) : null;

  const hookProv = async (token: string) => { const p = /^[0-9a-f]{32}$/.test(token) ? (await db.query(`select * from mkt_provider where hook_token = $1 and channel = 'whatsapp'`, [token])).rows[0] : null;
    if (!p) throw new Bad('Not found', 404); if (!(await moduleOn(db, p.company_id, 'whatsapp'))) throw new Bad('WhatsApp is not switched on', 403); return p; };
  app.get('/api/wa-pub/hook/:token', h(async (req, reply) => { const p = await hookProv(req.params.token); const q: any = req.query || {};
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === req.params.token) return reply.type('text/plain').send(String(q['hub.challenge'] ?? ''));   // Meta's check
    return { ok: true, number: p.name }; }));
  app.post('/api/wa-pub/hook/:token', h(async (req) => { const p = await hookProv(req.params.token);
    const r = await waInbound(p, req.body);
    const m = await applyMktHook(db, p, req.body);   // campaign messages' reports (STOP is already handled above)
    return { ok: true, ...r, campaign_updated: m.updated }; }));
}
