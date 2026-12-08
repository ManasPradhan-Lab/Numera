// ECM-01 channels and connectors, ECM-02 listings (channel SKU -> item, packs and combos), ECM-10 sync log and hourly auto-sync.
// Connectors run in test mode (a built-in sample channel) or upload mode (the channel's own reports); live API calls need the
// channel's developer app approved and Manas's go-ahead, so "live" only checks that the keys are filled in for now.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import type { Engine } from './engine.ts';
import { KINDS, r2 } from './core.ts';

/** Keys each live connector needs. */
export const SECRETS: Record<string, string[]> = {
  amazon: ['lwa_client_id', 'lwa_client_secret', 'refresh_token'], flipkart: ['app_id', 'app_secret'], meesho: [],
  shopify: ['admin_api_token'], woocommerce: ['consumer_key', 'consumer_secret'], other: [] };

export function registerEcomChannels(app: FastifyInstance, db: pg.Pool, B: Books, E: Engine, opts: { scheduler?: boolean } = {}) {
  const show = (ch: any) => { const { secrets, ...rest } = ch; return { ...rest, kind_name: KINDS[ch.kind]?.name ?? ch.kind, marketplace: KINDS[ch.kind]?.marketplace ?? true,
    keys: Object.fromEntries((SECRETS[ch.kind] ?? []).map(k => [k, secrets?.[k] ? 'set' : ''])) }; };

  app.get('/api/ecom/lists', h(async (req) => { const c = companyOf(req); const L = await B.lists(c);
    const channels = (await db.query(`select id, name, kind from ecom_channel where company_id = $1 order by name`, [c])).rows;
    return { ...L, channels, kinds: Object.entries(KINDS).map(([k, v]) => ({ id: k, name: v.name, marketplace: v.marketplace, api: v.api, keys: SECRETS[k] })) }; }));

  app.get('/api/ecom/channels', h(async (req) => { const c = companyOf(req);
    const rows = (await db.query(`select ch.*, ch.buffer_pct::float buffer_pct, ch.buffer_qty::float buffer_qty, ch.commission_pct::float commission_pct, ch.fixed_fee::float fixed_fee, l.name ledger, b.name bank, g.name godown,
        (select count(*) from ecom_listing li where li.channel_id = ch.id)::int skus, (select count(*) from ecom_listing li where li.channel_id = ch.id and li.item_id is null and li.combo is null)::int unmapped,
        (select count(*) from ecom_order o where o.channel_id = ch.id and o.order_date >= current_date - 30)::int orders_30
      from ecom_channel ch left join ledger l on l.id = ch.ledger_id left join ledger b on b.id = ch.bank_ledger_id left join godown g on g.id = ch.godown_id where ch.company_id = $1 order by ch.name`, [c])).rows;
    return rows.map(show); }));

  const body = async (c: string, b: any, old?: any) => {
    const kind = old?.kind ?? (KINDS[b.kind] ? b.kind : null); if (!kind) throw new Bad('Choose the channel');
    const name = str(b.name, 60) || KINDS[kind].name; const mode = ['test', 'upload', 'live'].includes(b.mode) ? b.mode : 'test';
    const gstin = str(b.operator_gstin, 15).toUpperCase() || null; if (gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin)) throw new Bad("The operator's GSTIN should be 15 characters, like 27AAICA3918J1CT");
    const tan = str(b.operator_tan, 10).toUpperCase() || null; if (tan && !/^[A-Z]{4}[0-9]{5}[A-Z]$/.test(tan)) throw new Bad("The operator's TAN should be like MUMA12345B");
    const own = async (id: unknown, sql: string, what: string) => { if (!id) return null; if (!(await db.query(sql, [id, c])).rowCount) throw new Bad(`Choose the ${what} from this company`); return id; };
    const ledger = await own(b.ledger_id, `select 1 from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code = 'sd'`, 'receivable ledger (Sundry Debtors)');
    const bank = await own(b.bank_ledger_id, `select 1 from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code in ('bank','bod','cash')`, 'bank account');
    const godown = await own(b.godown_id, `select 1 from godown where id = $1 and company_id = $2`, 'godown');
    const n = (v: any, lo: number, hi: number, what: string) => { if (v === '' || v == null) return null; const x = Number(v); if (!(x >= lo && x <= hi)) throw new Bad(`${what} should be between ${lo} and ${hi}`); return x; };
    const secrets = { ...(old?.secrets ?? {}) }; for (const k of SECRETS[kind] ?? []) if (typeof b.keys?.[k] === 'string' && b.keys[k] && b.keys[k] !== 'set') secrets[k] = str(b.keys[k], 500);
    if (mode === 'live') { const miss = (SECRETS[kind] ?? []).filter(k => !secrets[k]); if (!(SECRETS[kind] ?? []).length) throw new Bad(`${KINDS[kind].name} has no API for sellers: use upload mode`); if (miss.length) throw new Bad(`For live mode give ${miss.join(', ')}`); }
    return { kind, name, mode, seller_id: str(b.seller_id, 60) || null, store_url: str(b.store_url, 200) || null, secrets, operator_gstin: gstin, operator_tan: tan, ledger_id: ledger, bank_ledger_id: bank, godown_id: godown,
      buffer_pct: n(b.buffer_pct, 0, 90, 'Buffer %') ?? 0, buffer_qty: n(b.buffer_qty, 0, 1e6, 'Buffer units') ?? 0, commission_pct: n(b.commission_pct, 0, 60, 'Commission %'), fixed_fee: n(b.fixed_fee, 0, 1e5, 'Fixed fee'),
      settle_days: n(b.settle_days, 1, 120, 'Payout days') ?? 15, auto_sync: !!b.auto_sync, auto_post: !!b.auto_post, active: b.active !== false };
  };
  const COLS = ['kind', 'name', 'mode', 'seller_id', 'store_url', 'secrets', 'operator_gstin', 'operator_tan', 'ledger_id', 'bank_ledger_id', 'godown_id', 'buffer_pct', 'buffer_qty', 'commission_pct', 'fixed_fee', 'settle_days', 'auto_sync', 'auto_post', 'active'];
  app.post('/api/ecom/channels', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const v: any = await body(c, req.body || {});
    if ((await db.query(`select 1 from ecom_channel where company_id = $1 and lower(name) = lower($2)`, [c, v.name])).rowCount) throw new Bad(`There is already a channel named ${v.name}`, 409);
    const r = (await db.query(`insert into ecom_channel (company_id, ${COLS.join(', ')}) values ($1, ${COLS.map((_, i) => '$' + (i + 2)).join(', ')}) returning *`, [c, ...COLS.map(k => k === 'secrets' ? JSON.stringify(v[k]) : v[k])])).rows[0];
    r.ledger_id = await B.receivable(c, r); await E.log(c, r.id, 'connect', true, 0, `${v.name} added in ${v.mode} mode`);
    await audit(db, req, 'ecom_channel', r.id, 'insert', null, { ...v, secrets: undefined }); return show(r); }));
  app.put('/api/ecom/channels/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const old = await E.channel(c, req.params.id); const v: any = await body(c, req.body || {}, old);
    const r = (await db.query(`update ecom_channel set ${COLS.slice(1).map((k, i) => `${k} = $${i + 3}`).join(', ')} where id = $1 and company_id = $2 returning *`, [old.id, c, ...COLS.slice(1).map(k => k === 'secrets' ? JSON.stringify(v[k]) : v[k])])).rows[0];
    await audit(db, req, 'ecom_channel', old.id, 'update', { ...old, secrets: undefined }, { ...v, secrets: undefined }); return show(r); }));

  /** Checks the connection: test mode always answers; live mode checks the keys are there (calls start once the app is approved). */
  app.post('/api/ecom/channels/:id/check', h(async (req) => { const c = companyOf(req); const ch = await E.channel(c, req.params.id);
    let ok = true, message: string;
    if (ch.mode === 'test') message = `Test mode: ${ch.name} answers with sample orders, returns and payouts made from your mapped SKUs. Nothing reaches the real ${KINDS[ch.kind].name}.`;
    else if (ch.mode === 'upload') message = `Upload mode: download the order, return and payment reports from ${KINDS[ch.kind].name} and upload them on Orders (EOR1) and Settlements (ESE1).`;
    else { const miss = (SECRETS[ch.kind] ?? []).filter(k => !ch.secrets?.[k]); ok = !miss.length;
      message = ok ? `Keys are saved for ${KINDS[ch.kind].api}. Live calls start once the developer app is approved by ${KINDS[ch.kind].name}; until then use test or upload mode.` : `Missing keys: ${miss.join(', ')}`; }
    await E.log(c, ch.id, 'connect', ok, 0, message); return { ok, message }; }));

  app.post('/api/ecom/channels/:id/sync', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const ch = await E.channel(c, req.params.id);
    if (!ch.active) throw new Bad(`${ch.name} is switched off`);
    if (ch.mode === 'upload') throw new Bad(`${ch.name} is in upload mode: upload its reports on Orders (EOR1) and Settlements (ESE1)`);
    if (ch.mode === 'live') { await E.log(c, ch.id, 'orders', false, 0, 'Live sync waits for the channel API approval'); throw new Bad(`Live sync with ${ch.name} starts once its API app is approved; switch to test or upload mode meanwhile`); }
    try { return await E.syncTest(req, c, ch); } catch (e: any) { await E.log(c, ch.id, 'orders', false, 0, e.message); throw e; } }));

  app.get('/api/ecom/log', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select l.id, l.at, l.what, l.ok, l.count, l.message, ch.name channel from ecom_sync_log l left join ecom_channel ch on ch.id = l.channel_id
      where l.company_id = $1 and ($2::uuid is null or l.channel_id = $2) order by l.at desc limit 100`, [c, q.channel_id || null])).rows; }));

  // ---------- ECM-02 listings ----------
  app.get('/api/ecom/listings', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    return (await db.query(`select li.id, li.channel_id, ch.name channel, li.sku, li.title, li.item_id, i.name item, i.code item_code, li.pack_qty::float pack_qty, li.combo, li.price::float price, li.active,
        (select count(*) from ecom_order_line ol where ol.listing_id = li.id)::int sold_lines
      from ecom_listing li join ecom_channel ch on ch.id = li.channel_id left join item i on i.id = li.item_id where li.company_id = $1 and ($2::uuid is null or li.channel_id = $2)
        and ($3::text is null or ($3 = 'unmapped' and li.item_id is null and li.combo is null) or ($3 = 'mapped' and (li.item_id is not null or li.combo is not null)))
      order by (li.item_id is null and li.combo is null) desc, ch.name, li.sku`, [c, q.channel_id || null, q.show || null])).rows; }));
  const listingBody = async (c: string, b: any) => {
    const item = b.item_id ? (await db.query(`select id from item where id = $1 and company_id = $2`, [b.item_id, c])).rows[0]?.id : null; if (b.item_id && !item) throw new Bad('Choose an item of this company');
    let combo: any[] | null = null;
    if (!item && Array.isArray(b.combo) && b.combo.length) {
      combo = []; for (const x of b.combo) { if (!x?.item_id) continue; if (!(await db.query(`select 1 from item where id = $1 and company_id = $2`, [x.item_id, c])).rowCount) throw new Bad('Choose the combo items from this company');
        const q = Number(x.qty) || 1; if (!(q > 0)) throw new Bad('Combo quantities must be above 0'); combo.push({ item_id: x.item_id, qty: q }); }
      if (combo.length < 2) throw new Bad('A combo needs two or more items; for one item use the pack size');
    }
    const pack = Number(b.pack_qty || 1); if (!(pack > 0)) throw new Bad('Pack size must be above 0');
    const price = b.price === '' || b.price == null ? null : Number(b.price); if (price != null && !(price >= 0)) throw new Bad('Price cannot be below 0');
    return { item, combo, pack, price };
  };
  app.post('/api/ecom/listings', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const ch = await E.channel(c, b.channel_id);
    const sku = str(b.sku, 80); if (!sku) throw new Bad('Give the channel SKU'); const v = await listingBody(c, b);
    const r = await db.query(`insert into ecom_listing (company_id, channel_id, sku, title, item_id, pack_qty, combo, price, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (channel_id, sku) do nothing returning id`,
      [c, ch.id, sku, str(b.title, 200) || sku, v.item, v.pack, v.combo ? JSON.stringify(v.combo) : null, v.price, b.active !== false]);
    if (!r.rowCount) throw new Bad(`${ch.name} already has SKU ${sku}`, 409);
    await audit(db, req, 'ecom_listing', r.rows[0].id, 'insert', null, { sku, ...v }); return { id: r.rows[0].id }; }));
  app.put('/api/ecom/listings/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {};
    const old = (await db.query(`select * from ecom_listing where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such listing', 404); const v = await listingBody(c, b);
    await db.query(`update ecom_listing set title = $2, item_id = $3, pack_qty = $4, combo = $5, price = $6, active = $7 where id = $1`, [old.id, str(b.title, 200) || old.sku, v.item, v.pack, v.combo ? JSON.stringify(v.combo) : null, v.price, b.active !== false]);
    // Orders already in that waited for this SKU get their GST worked out now.
    if (v.item || v.combo) { const first = v.item ?? v.combo![0].item_id;
      const ls = (await db.query(`select ol.id, ol.amount::float amount, to_char(o.order_date,'YYYY-MM-DD') d, o.id order_id from ecom_order_line ol join ecom_order o on o.id = ol.order_id where ol.listing_id = $1 and o.invoice_id is null and ol.gst_rate is null`, [old.id])).rows;
      for (const l of ls) { const g = await B.gstRate(first, l.d); if (g == null) continue; const tx = r2(l.amount * 100 / (100 + g));
        await db.query(`update ecom_order_line set gst_rate = $2, taxable = $3, tax = $4 where id = $1`, [l.id, g, tx, r2(l.amount - tx)]);
        await db.query(`update ecom_order o set taxable = s.t, tax = s.x from (select sum(coalesce(taxable, amount)) t, sum(coalesce(tax,0)) x from ecom_order_line where order_id = $1) s where o.id = $1`, [l.order_id]); } }
    await audit(db, req, 'ecom_listing', old.id, 'update', old, v); return { ok: true }; }));
  app.delete('/api/ecom/listings/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const used = (await db.query(`select 1 from ecom_order_line where listing_id = $1 limit 1`, [req.params.id])).rowCount; if (used) throw new Bad('This SKU has orders: switch it off instead', 409);
    const r = await db.query(`delete from ecom_listing where id = $1 and company_id = $2 returning id`, [req.params.id, c]); if (!r.rowCount) throw new Bad('No such listing', 404);
    await audit(db, req, 'ecom_listing', req.params.id, 'delete', null, null); return { ok: true }; }));
  /** Maps unmapped SKUs to items whose code or name is the same as the SKU (spaces, dashes and case ignored). */
  app.post('/api/ecom/listings/automap', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const ch = req.body?.channel_id ? await E.channel(c, req.body.channel_id) : null;
    const r = await db.query(`update ecom_listing li set item_id = i.id from item i where li.company_id = $1 and ($2::uuid is null or li.channel_id = $2) and li.item_id is null and li.combo is null and i.company_id = $1 and i.is_active
      and (regexp_replace(lower(coalesce(i.code,'')), '[^a-z0-9]', '', 'g') = regexp_replace(lower(li.sku), '[^a-z0-9]', '', 'g') or lower(i.name) = lower(li.sku) or lower(i.name) = lower(coalesce(li.title,'')))
      and (select count(*) from item j where j.company_id = $1 and j.is_active and (regexp_replace(lower(coalesce(j.code,'')), '[^a-z0-9]', '', 'g') = regexp_replace(lower(li.sku), '[^a-z0-9]', '', 'g') or lower(j.name) = lower(li.sku) or lower(j.name) = lower(coalesce(li.title,'')))) = 1
      returning li.id`, [c, ch?.id ?? null]);
    return { mapped: r.rowCount }; }));
  /** Listings from the channel's listing report (sku, title, price). */
  app.post('/api/ecom/listings/import', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const ch = await E.channel(c, req.body?.channel_id);
    const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 5000) : []; let added = 0;
    for (const x of rows) { const sku = str(x.sku, 80); if (!sku) continue; const p = Number(String(x.price ?? '').replace(/[,₹\s]/g, ''));
      added += (await db.query(`insert into ecom_listing (company_id, channel_id, sku, title, price) values ($1,$2,$3,$4,$5) on conflict (channel_id, sku) do update set title = coalesce(excluded.title, ecom_listing.title), price = coalesce(excluded.price, ecom_listing.price) returning (xmax = 0) ins`,
        [c, ch.id, sku, str(x.title, 200) || sku, Number.isFinite(p) && p > 0 ? p : null])).rows[0]?.ins ? 1 : 0; }
    return { added, rows: rows.length }; }));

  // ---------- ECM-10 hourly auto-sync (test mode only until live APIs are approved), skipped where eCommerce is off ----------
  if (opts.scheduler) {
    const asUser = async <T>(user: string, company: string, fn: (as: { cookie: string }) => Promise<T>) => {
      const tok = randomBytes(32).toString('base64url'); const hash = createHash('sha256').update(tok).digest('hex');
      await db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '10 minutes')`, [hash, user, company]);
      try { return await fn({ cookie: 'nm_sid=' + tok }); } finally { await db.query('delete from app_session where token_hash = $1', [hash]); }
    };
    const tick = async () => {
      const due = (await db.query(`select id, company_id from ecom_channel where active and auto_sync and mode = 'test' and (last_sync_at is null or last_sync_at < now() - interval '55 minutes')`)).rows;
      for (const d of due) {
        if (!(await B.moduleOn(d.company_id, 'ecommerce'))) continue;
        const u = (await db.query(`select u.id from app_user u join user_company uc on uc.user_id = u.id and uc.company_id = $1 join role r on r.id = uc.role_id where u.status = 'active' and r.code in ('owner','accountant','sales') order by r.code = 'owner' desc limit 1`, [d.company_id])).rows[0];
        const ch = await E.channel(d.company_id, d.id).catch(() => null); if (!ch) continue;
        await (u ? asUser(u.id, d.company_id, as => E.syncTest(as, d.company_id, ch, todayIst())) : E.syncTest(null, d.company_id, ch)).catch(e => E.log(d.company_id, d.id, 'orders', false, 0, 'Auto-sync: ' + e.message));
      }
    };
    setTimeout(() => tick().catch(e => app.log.error(e)), 12000).unref(); setInterval(() => tick().catch(e => app.log.error(e)), 3600_000).unref();
  }
}
