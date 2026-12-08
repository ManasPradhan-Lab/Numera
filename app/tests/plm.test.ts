// PLM-01..08 Product lifecycle management: rules (revision letters, lifecycle moves, BOM compare, cost roll-up, stage approvals, loops),
// and the flows: parts with makers and tags, BOM revisions and direct first release into manufacturing, lifecycle change order,
// BOM change order with redline, impact, approvals by named approvers, reject, apply (supersede, manufacturing BOM, production orders
// moved, standard cost), documents with check-out, document change order, change requests, obsolete, where-used, import from
// manufacturing BOMs, dashboard and alerts, module switched off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { forget } from '../server/src/lib/console.ts';
import { nextRev, validRev, lifecycleMove, directRelease, diffBom, rollUp, stagePassed, makesLoop, mayApprove } from '../server/src/plm/core.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const bad = async (p: Promise<any>, re?: RegExp, code = 400) => { const r = await p; assert.equal(r.status, code, JSON.stringify(r.body)); if (re) assert.match(r.body.error, re); return r.body; };
const ist = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10);
const file = (text: string, mime = 'application/pdf') => `data:${mime};base64,` + Buffer.from(text).toString('base64');
let other: (m: string, u: string, p?: unknown) => Promise<{ status: number; body: any }>; let otherId = '';

before(async () => {
  S = await signedIn('owner');
  for (const [k, name, rate] of [['fan', 'Ceiling Fan 1200mm', 0], ['motor', 'Fan Motor 75W', 900], ['blade', 'Blade Aluminium', 60], ['blade2', 'Blade ABS Plastic', 45], ['screw', 'Screw M5', 1], ['canopy', 'Canopy Set', 80]] as const) {
    id['i_' + k] = ok(await S.call('POST', '/api/items', { name, hsn: '8414', uqc: 'NOS', gst_rate: 18 })).id;
    if (rate) ok(await S.call('PUT', '/api/stock/opening', { item_id: id['i_' + k], qty: 100, rate }));
  }
  // A second user (store role) in the same company, to approve and to try a checked-out document.
  otherId = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, $1, 'Mohan Store' from company where id = $2 returning id`, [`plm${Date.now()}@numera.test`, S.company])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='store'))`, [otherId, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), otherId, S.company]);
  other = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
});
after(async () => { await S.done(); });

test('plm01.rules: revision letters, lifecycle moves, compare, cost roll-up, loops, stage approvals', () => {
  assert.equal(nextRev('A'), 'B'); assert.equal(nextRev('H'), 'J'); assert.equal(nextRev('N'), 'P'); assert.equal(nextRev('Y'), 'AA'); assert.equal(nextRev('AY'), 'BA'); assert.equal(nextRev('01'), '02'); assert.equal(nextRev(''), 'A');
  assert.ok(validRev('C')); assert.ok(!validRev('I')); assert.ok(!validRev('O')); assert.ok(validRev('03'));
  assert.equal(lifecycleMove('design', 'prototype', false), null); assert.match(lifecycleMove('prototype', 'released', false)!, /change order/); assert.equal(lifecycleMove('prototype', 'released', true), null);
  assert.match(lifecycleMove('released', 'obsolete', false)!, /change order/); assert.match(lifecycleMove('obsolete', 'design', false)!, /obsolete/);
  assert.equal(directRelease('prototype', false), null); assert.equal(directRelease('released', false), null); assert.match(directRelease('released', true)!, /change order/);
  const d = diffBom([{ part_id: 'a', qty: 1 }, { part_id: 'b', qty: 2 }, { part_id: 'c', qty: 3 }], [{ part_id: 'a', qty: 1 }, { part_id: 'b', qty: 4 }, { part_id: 'd', qty: 1 }]);
  assert.deepEqual(d.map(x => x.part_id + x.change), ['cremoved', 'dadded', 'bqty', 'asame']);
  const boms = new Map([['top', { output_qty: 1, lines: [{ part_id: 'sub', qty: 2 }, { part_id: 'x', qty: 1, wastage_pct: 10 }] }], ['sub', { output_qty: 2, lines: [{ part_id: 'y', qty: 4 }] }]]);
  const rates: Record<string, number> = { x: 100, y: 5 }; const r = rollUp('top', boms, p => rates[p] ?? null);
  assert.equal(r.cost, 2 * (4 * 5 / 2) + 110); assert.deepEqual(r.missing, []);
  assert.deepEqual(rollUp('top', new Map([['top', { output_qty: 1, lines: [{ part_id: 'z', qty: 1 }] }]]), () => null).missing, ['z']);
  assert.ok(makesLoop('a', 'b', p => p === 'b' ? ['c'] : p === 'c' ? ['a'] : [])); assert.ok(!makesLoop('a', 'b', p => p === 'b' ? ['c'] : []));
  assert.deepEqual(stagePassed('none', [], []), { passed: true, waiting: [] });
  assert.equal(stagePassed('any', [], [{ user_id: 'u', action: 'approve' }]).passed, true);
  assert.deepEqual(stagePassed('all', ['u', 'v'], [{ user_id: 'u', action: 'approve' }]), { passed: false, waiting: ['v'] });
  assert.equal(stagePassed('all', ['u', 'v'], [{ user_id: 'u', action: 'approve' }, { user_id: 'v', action: 'approve' }]).passed, true);
  assert.equal(stagePassed('any', ['u', 'v'], [{ user_id: 'u', action: 'reject' }, { user_id: 'v', action: 'approve' }]).passed, false);
  assert.ok(mayApprove([], 'u', true)); assert.ok(!mayApprove(['v'], 'u', true)); assert.ok(mayApprove(['u'], 'u', false));
});

test('plm02.parts: numbers, makers, tags, stock item link, lifecycle before release', async () => {
  id.fan = ok(await S.call('POST', '/api/plm/parts', { number: 'fan 1200', name: 'Ceiling Fan 1200mm', item_id: id.i_fan, lifecycle: 'prototype', tags: ['BIS', 'RoHS'] })).id;
  const f = ok(await S.call('GET', '/api/plm/parts/' + id.fan)); assert.equal(f.number, 'FAN-1200'); assert.equal(f.revision, 'A'); assert.deepEqual(f.tags, ['BIS', 'RoHS']); assert.equal(f.revisions.length, 1);
  const mk = async (name: string, item: string, extra: any = {}) => ok(await S.call('POST', '/api/plm/parts', { name, item_id: item, make_buy: 'buy', lifecycle: 'prototype', ...extra })).id;
  id.motor = await mk('Fan Motor 75W', id.i_motor, { makers: [{ maker: 'Crompton', maker_part: 'CM-75', preferred: true }, { maker: 'Havells', status: 'trial' }] });
  id.blade = await mk('Blade Aluminium', id.i_blade); id.blade2 = await mk('Blade ABS Plastic', id.i_blade2); id.screw = await mk('Screw M5', id.i_screw); id.canopy = await mk('Canopy Set', id.i_canopy);
  const m = ok(await S.call('GET', '/api/plm/parts/' + id.motor)); assert.match(m.number, /^PRT-\d{4}$/); assert.equal(m.makers.length, 2); assert.equal(m.makers[0].preferred, true);
  await bad(S.call('POST', '/api/plm/parts', { number: 'FAN-1200', name: 'Copy' }), /already used/, 409);
  await bad(S.call('POST', '/api/plm/parts', { name: 'Second fan link', item_id: id.i_fan }), /already part FAN-1200/);
  await bad(S.call('POST', '/api/plm/parts', { name: 'Bad rev', revision: 'I' }), /Revision/);
  await bad(S.call('POST', '/api/plm/parts', { name: 'Two preferred', makers: [{ maker: 'A', preferred: true }, { maker: 'B', preferred: true }] }), /one maker/);
  await bad(S.call('POST', `/api/plm/parts/${id.fan}/lifecycle`, { to: 'released' }), /change order/, 409);
  const tmp = ok(await S.call('POST', '/api/plm/parts', { name: 'Throwaway', lifecycle: 'concept' })).id;
  ok(await S.call('POST', `/api/plm/parts/${tmp}/lifecycle`, { to: 'design' })); ok(await S.call('DELETE', '/api/plm/parts/' + tmp));
  assert.equal((await other('POST', '/api/plm/parts', { name: 'By store' })).status, 200);   // store role may edit engineering data
  const list = ok(await S.call('GET', '/api/plm/parts?q=blade')); assert.equal(list.length, 2);
});

test('plm03.boms: draft, loop and obsolete checks, direct first release into manufacturing, compare, tree', async () => {
  await bad(S.call('POST', '/api/plm/boms', { part_id: id.motor, lines: [] }), /bought-out/);
  const b = ok(await S.call('POST', '/api/plm/boms', { part_id: id.fan, output_qty: 1, lines: [{ part_id: id.motor, qty: 1 }, { part_id: id.blade, qty: 3, wastage_pct: 2 }, { part_id: id.screw, qty: 6 }] }));
  id.bomA = b.id; assert.equal(b.rev, 'A');
  await bad(S.call('POST', '/api/plm/boms', { part_id: id.fan, lines: [] }), /still in work/, 409);
  await bad(S.call('PUT', '/api/plm/boms/' + id.bomA, { lines: [{ part_id: id.fan, qty: 1 }] }), /cannot go under it/);
  const one = ok(await S.call('GET', '/api/plm/boms/' + id.bomA)); assert.equal(one.lines.length, 3);
  assert.equal(one.cost, 900 + 3 * 60 * 1.02 + 6 * 1);    // stock rates rolled up
  const r = ok(await S.call('POST', `/api/plm/boms/${id.bomA}/release`, {})); assert.equal(r.rev, 'A'); assert.match(r.mfg_bom, /FAN-1200 Rev A/);
  const mfg = (await S.db.query(`select b.is_default, (select count(*)::int from bom_line l where l.bom_id = b.id) n from bom b where b.item_id = $1`, [id.i_fan])).rows; assert.equal(mfg.length, 1); assert.equal(mfg[0].is_default, true); assert.equal(mfg[0].n, 3);
  await bad(S.call('PUT', '/api/plm/boms/' + id.bomA, { lines: [{ part_id: id.motor, qty: 1 }] }), /cannot be changed/, 409);
  // A production order on the present manufacturing BOM (to be moved by the change order later).
  const mb = (await S.db.query(`select id from bom where item_id = $1`, [id.i_fan])).rows[0].id;
  id.po = ok(await S.call('POST', '/api/production-orders', { date: ist(), bom_id: mb, qty: 50 })).id;
  const t = ok(await S.call('GET', `/api/plm/boms/${id.bomA}/tree`)); assert.equal(t.rows.length, 3); assert.equal(t.rows[0].level, 1);
  const wu = ok(await S.call('GET', '/api/plm/where-used/' + id.screw)); assert.equal(wu.rows[0].number, 'FAN-1200');
});

test('plm04.lifecycle: release a part through a change order with default stages', async () => {
  const e = ok(await S.call('POST', '/api/plm/ecos', { kind: 'lifecycle', part_id: id.fan, to_state: 'released', title: 'Release fan for production', reason: 'Pilot lot passed' })); assert.match(e.number, /^ECO-0001$/);
  let x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.status, 'draft'); assert.equal(x.stage.name, 'Draft'); assert.equal(x.can.move, true); assert.equal(x.can.approve, false);
  await bad(S.call('POST', `/api/plm/ecos/${e.id}/apply`), /not approved/, 409);
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/move`)); x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.status, 'in_review'); assert.equal(x.stage.name, 'Approval');
  await bad(S.call('POST', `/api/plm/ecos/${e.id}/move`), /needs approval/, 409);
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/approve`, { comment: 'ok' })); x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.status, 'approved');
  await bad(S.call('POST', `/api/plm/ecos/${e.id}/approve`), /not waiting/, 409);
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/apply`)); const p = ok(await S.call('GET', '/api/plm/parts/' + id.fan)); assert.equal(p.lifecycle, 'released');
  for (const k of ['motor', 'blade', 'blade2', 'screw', 'canopy']) await S.db.query(`update plm_part set lifecycle = 'released' where id = $1`, [id[k]]);
});

test('plm05.bom-eco: redline, impact, named approvers, reject, apply (supersede, manufacturing BOM, production orders moved, standard cost)', async () => {
  await bad(S.call('POST', '/api/plm/boms', { part_id: id.fan, lines: [] }), /change order/, 409);
  // Named approvers: the second stage needs Mohan (store), the third has none named (anyone who may edit).
  const st = ok(await S.call('GET', '/api/plm/stages')); const bomSt = st.stages.filter((s: any) => s.eco_kind === 'bom'); assert.equal(bomSt.length, 3);
  ok(await S.call('PUT', '/api/plm/stages/bom', { stages: bomSt.map((s: any, i: number) => ({ name: s.name, rule: s.rule, approvers: i === 1 ? [otherId] : [] })) }));
  // Standard cost before (labour and overhead carry over).
  ok(await S.call('POST', '/api/costing/standards', { item_id: id.i_fan, from_date: '2026-04-01', lines: [{ item_id: id.i_motor, qty: 1, rate: 900 }], labour: 50, overhead: 30 }));
  const e = ok(await S.call('POST', '/api/plm/ecos', { kind: 'bom', part_id: id.fan, title: 'Plastic blades and canopy', reason: 'Cost down', move_orders: true, annual_qty: 1000, due_on: ist(7) })); id.eco = e.id;
  await bad(S.call('POST', '/api/plm/ecos', { kind: 'bom', part_id: id.fan, title: 'Second' }), /already open/, 409);
  let x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.new_rev, 'B'); assert.equal(x.old_rev, 'A'); assert.equal(x.new_bom.lines.length, 3); assert.equal(x.diff.every((d: any) => d.change === 'same'), true);
  ok(await S.call('PUT', '/api/plm/boms/' + x.new_bom_id, { lines: [{ part_id: id.motor, qty: 1 }, { part_id: id.blade2, qty: 3 }, { part_id: id.screw, qty: 4 }, { part_id: id.canopy, qty: 1 }] }));
  const im = ok(await S.call('GET', `/api/plm/ecos/${e.id}/impact`));
  assert.deepEqual(im.diff.map((d: any) => d.change).sort(), ['added', 'added', 'qty', 'removed', 'same']);
  assert.equal(im.cost.old, 1089.6); assert.equal(im.cost.new, 900 + 135 + 4 + 80); assert.equal(im.cost.per_unit, 29.4); assert.equal(im.cost.yearly, 29400);
  const rem = im.removed.find((r: any) => r.part_id === id.blade); assert.equal(rem.stock_qty, 100); assert.equal(rem.stock_value, 6000); assert.equal(im.stock_at_risk, 6000);
  assert.equal(im.orders.length, 1); assert.ok(im.warnings.some((w: string) => /production order/.test(w)));
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/move`)); x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.stage.name, 'Engineering Review');
  assert.equal(x.can.approve, false); await bad(S.call('POST', `/api/plm/ecos/${e.id}/approve`), /not an approver/, 403);
  const mine = ok(await other('GET', '/api/plm/ecos?mine=1')); assert.equal(mine.length, 1);
  // Reject sends it back to Draft; the BOM can be changed again; then approved by Mohan and the next stage by the owner.
  await bad(other('POST', `/api/plm/ecos/${e.id}/reject`, {}), /what must change/);
  ok(await other('POST', `/api/plm/ecos/${e.id}/reject`, { comment: 'Keep 6 screws' })); x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.status, 'draft'); assert.equal(x.stage.name, 'Draft');
  ok(await S.call('PUT', '/api/plm/boms/' + x.new_bom_id, { lines: [{ part_id: id.motor, qty: 1 }, { part_id: id.blade2, qty: 3 }, { part_id: id.screw, qty: 6 }, { part_id: id.canopy, qty: 1 }] }));
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/move`));
  ok(await other('POST', `/api/plm/ecos/${e.id}/approve`, { comment: 'Fine' })); x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.stage.name, 'Production and Costing Sign-off');
  await bad(S.call('PUT', '/api/plm/stages/bom', { stages: [{ name: 'Only' }] }), /being removed/, 409);
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/approve`)); x = ok(await S.call('GET', '/api/plm/ecos/' + e.id)); assert.equal(x.status, 'approved'); assert.equal(x.can.apply, true);
  await bad(S.call('PUT', '/api/plm/boms/' + x.new_bom_id, { lines: [{ part_id: id.motor, qty: 1 }] }), /frozen/, 409);
  const r = ok(await S.call('POST', `/api/plm/ecos/${e.id}/apply`));
  assert.equal(r.rev, 'B'); assert.equal(r.superseded, 'A'); assert.match(r.mfg_bom, /Rev B/); assert.equal(r.moved_orders.length, 1); assert.equal(r.cost_new, 1121); assert.equal(r.std_cost, 1121 + 80);
  const p = ok(await S.call('GET', '/api/plm/parts/' + id.fan)); assert.equal(p.revision, 'B'); assert.deepEqual(p.boms.map((b: any) => b.status).sort(), ['released', 'superseded']);
  const po = (await S.db.query(`select b.name from production_order o join bom b on b.id = o.bom_id where o.id = $1`, [id.po])).rows[0]; assert.match(po.name, /Rev B/);
  const def = (await S.db.query(`select name from bom where item_id = $1 and is_default`, [id.i_fan])).rows; assert.equal(def.length, 1); assert.match(def[0].name, /Rev B/);
  const cmp = ok(await S.call('GET', `/api/plm/boms/compare?a=${id.bomA}&b=${x.new_bom_id}`)); assert.equal(cmp.cost_change, 31.4); assert.ok(cmp.lines.some((l: any) => l.change === 'removed'));
  await bad(S.call('POST', `/api/plm/ecos/${e.id}/apply`), /already applied/, 409);
});

test('plm06.documents: numbers, check-out, versions, release, revise only by change order once the part is released', async () => {
  const d = ok(await S.call('POST', '/api/plm/docs', { title: 'Fan assembly drawing', kind: 'drawing', part_id: id.fan, file: file('drawing A v1'), file_name: 'fan-asm.pdf' })); id.doc = d.id; assert.equal(d.number, 'DRW-0001');
  ok(await S.call('POST', `/api/plm/docs/${d.id}/checkout`));
  await bad(other('POST', `/api/plm/docs/${d.id}/checkout`), /working on/, 409);
  await bad(other('POST', `/api/plm/docs/${d.id}/files`, { file: file('x'), file_name: 'x.pdf' }), /checked out/, 409);
  await bad(S.call('POST', `/api/plm/docs/${d.id}/release`), /check it in/, 409);
  ok(await S.call('POST', `/api/plm/docs/${d.id}/files`, { file: file('drawing A v2'), file_name: 'fan-asm.pdf', note: 'Dimensions added' }));
  const one = ok(await S.call('GET', '/api/plm/docs/' + d.id)); assert.equal(one.files.length, 2); assert.equal(one.checked_out_by, null);
  const got = await S.call('GET', `/api/plm/docs/${d.id}/files/2`); assert.equal(got.status, 200);
  ok(await S.call('POST', `/api/plm/docs/${d.id}/release`));
  await bad(S.call('POST', `/api/plm/docs/${d.id}/files`, { file: file('y'), file_name: 'y.pdf' }), /revise it first/, 409);
  await bad(S.call('POST', `/api/plm/docs/${d.id}/revise`), /through a change order/, 409);
  // Document change order: rev B drafted, file uploaded, review, apply releases rev B.
  const e = ok(await S.call('POST', '/api/plm/ecos', { kind: 'document', doc_id: d.id, title: 'Drawing for plastic blades' }));
  let doc = ok(await S.call('GET', '/api/plm/docs/' + d.id)); assert.equal(doc.rev, 'B'); assert.equal(doc.status, 'draft');
  await bad(S.call('POST', `/api/plm/ecos/${e.id}/move`), /Upload the file of rev B/);
  ok(await S.call('POST', `/api/plm/docs/${d.id}/files`, { file: file('drawing B'), file_name: 'fan-asm-B.pdf' }));
  await bad(S.call('POST', `/api/plm/docs/${d.id}/release`), /released by ECO/, 409);
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/move`)); ok(await S.call('POST', `/api/plm/ecos/${e.id}/approve`)); ok(await S.call('POST', `/api/plm/ecos/${e.id}/apply`));
  doc = ok(await S.call('GET', '/api/plm/docs/' + d.id)); assert.equal(doc.rev, 'B'); assert.equal(doc.status, 'released'); assert.equal(doc.files[0].rev, 'B');
  // Cancelling a document change order puts the document back.
  const e2 = ok(await S.call('POST', '/api/plm/ecos', { kind: 'document', doc_id: d.id, title: 'Try C' }));
  await bad(S.call('POST', `/api/plm/ecos/${e2.id}/cancel`, {}), /reason/);
  ok(await S.call('POST', `/api/plm/ecos/${e2.id}/cancel`, { reason: 'Not needed' }));
  doc = ok(await S.call('GET', '/api/plm/docs/' + d.id)); assert.equal(doc.rev, 'B'); assert.equal(doc.status, 'released');
});

test('plm07.ecr-obsolete: change requests, convert, make a part obsolete, where-used and import from manufacturing BOMs', async () => {
  const r = ok(await other('POST', '/api/plm/ecrs', { title: 'Aluminium blade no longer needed', part_id: id.blade, kind: 'cost', source_ref: 'CPA/0007' }));   // anyone can raise
  await bad(S.call('POST', `/api/plm/ecrs/${r.id}/decide`, { decision: 'reject' }), /why/);
  ok(await S.call('POST', `/api/plm/ecrs/${r.id}/decide`, { decision: 'accept' }));
  const e = ok(await S.call('POST', `/api/plm/ecrs/${r.id}/convert`, { kind: 'obsolete', disposition: 'scrap' }));
  const ecr = ok(await S.call('GET', '/api/plm/ecrs')).find((x: any) => x.id === r.id); assert.equal(ecr.status, 'converted'); assert.equal(ecr.eco, e.number);
  const im = ok(await S.call('GET', `/api/plm/ecos/${e.id}/impact`)); assert.equal(im.removed[0].stock_value, 6000); assert.ok(!im.warnings.some((w: string) => /Still used/.test(w)));
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/move`)); ok(await S.call('POST', `/api/plm/ecos/${e.id}/approve`));
  ok(await other('POST', `/api/plm/ecos/${e.id}/approve`));   // "Purchase and Stores Sign-off" (all, none named): one approval
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/apply`));
  assert.equal(ok(await S.call('GET', '/api/plm/parts/' + id.blade)).lifecycle, 'obsolete');
  const bom = ok(await S.call('POST', '/api/plm/ecos', { kind: 'bom', part_id: id.fan, title: 'Try old blade' }));
  const x = ok(await S.call('GET', '/api/plm/ecos/' + bom.id));
  await bad(S.call('PUT', '/api/plm/boms/' + x.new_bom_id, { lines: [{ part_id: id.blade, qty: 3 }] }), /obsolete/);
  ok(await S.call('POST', `/api/plm/ecos/${bom.id}/cancel`, { reason: 'No' })); assert.equal((await S.db.query(`select 1 from plm_bom where id = $1`, [x.new_bom_id])).rowCount, 0);
  // Import: a manufacturing BOM made outside PLM becomes parts and a released rev A.
  const pump = ok(await S.call('POST', '/api/items', { name: 'Water Pump', hsn: '8413', uqc: 'NOS', gst_rate: 18 })).id;
  ok(await S.call('POST', '/api/boms', { name: 'Pump std', item_id: pump, output_qty: 1, is_default: true, lines: [{ kind: 'input', item_id: id.i_motor, qty: 1 }, { kind: 'input', item_id: id.i_screw, qty: 8 }] }));
  const imp = ok(await S.call('POST', '/api/plm/parts/from-boms')); assert.equal(imp.boms, 1); assert.equal(imp.parts, 1);
  const pp = ok(await S.call('GET', '/api/plm/parts?q=water pump'))[0]; assert.equal(pp.lifecycle, 'released'); assert.equal(pp.bom_rev, 'A');
  assert.equal(ok(await S.call('POST', '/api/plm/parts/from-boms')).boms, 0);   // not twice
  const wu = ok(await S.call('GET', '/api/plm/where-used/' + id.motor)); assert.deepEqual(wu.rows.map((r: any) => r.number).sort(), ['FAN-1200', pp.number].sort());
});

test('plm08.dashboard: counts, history, alerts; switched off: routes 403 and alerts skipped', async () => {
  const e = ok(await S.call('POST', '/api/plm/ecos', { kind: 'lifecycle', part_id: id.canopy, to_state: 'obsolete', title: 'Drop canopy', due_on: ist(-2) }));
  ok(await S.call('POST', '/api/plm/ecrs', { title: 'Noise at speed 5', part_id: id.fan, kind: 'defect' }));
  const d = ok(await S.call('GET', '/api/plm/dashboard')); assert.ok(d.parts >= 7); assert.equal(d.overdue, 1); assert.equal(d.ecr_new, 1); assert.ok(d.applied_90 >= 4); assert.ok(d.releases.length >= 1);
  const h = ok(await S.call('GET', '/api/plm/parts/' + id.fan)); assert.ok(h.ecos.length >= 3); assert.ok(h.revisions.length >= 3); assert.equal(h.docs.length, 1);
  const all = ok(await S.call('GET', '/api/alerts')); const list = all.alerts ?? all; assert.ok(list.some((a: any) => a.code === 'plm_overdue')); assert.ok(list.some((a: any) => a.code === 'plm_ecr'));
  ok(await S.call('POST', `/api/plm/ecos/${e.id}/cancel`, { reason: 'Keep it' }));
  // Restore as Copy carries every PLM table (change orders point back at BOMs and requests without a loop).
  const bk = ok(await S.call('POST', '/api/backups')); const rc = ok(await S.call('POST', '/api/backups/restore', { backup_id: bk.id }));
  const cid = rc.company_id ?? rc.id; if (cid) { const n = (await S.db.query(`select count(*)::int n from plm_eco where company_id = $1`, [cid])).rows[0].n; assert.ok(n >= 5);
    const back = (await S.db.query(`select count(*)::int n from plm_bom b join plm_eco e on e.id = b.eco_id where b.company_id = $1 and e.company_id = $1`, [cid])).rows[0].n; assert.ok(back >= 1); }
  await S.db.query(`insert into company_module (company_id, module_key, enabled) values ($1,'plm',false) on conflict (company_id, module_key) do update set enabled = false`, [S.company]); forget();
  try {
    assert.equal((await S.call('GET', '/api/plm/parts')).status, 403);
    const a2 = ok(await S.call('GET', '/api/alerts')); assert.ok(!(a2.alerts ?? a2).some((a: any) => String(a.code).startsWith('plm_')));
    assert.equal((await S.call('GET', '/api/boms')).status, 200);    // manufacturing keeps working
  } finally { await S.db.query(`delete from company_module where company_id = $1 and module_key = 'plm'`, [S.company]); forget(); }
});
