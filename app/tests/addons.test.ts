// PLT-19: add-ons install fields and reports, skip what is already there, remove cleanly (keeping filled-in values), and files are checked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
before(async () => { S = await signedIn('accountant'); });
after(async () => { await S.done(); });
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

test('addon.catalogue: every catalogue add-on installs, its reports run, and it removes cleanly', async () => {
  const cat = ok(await S.call('GET', '/api/addons')).catalogue;
  assert.ok(cat.length >= 8);
  for (const m of cat) {
    const r = ok(await S.call('POST', '/api/addons/install/' + m.key, {}));
    assert.equal(r.fields.length + r.skipped.filter((x: string) => !x.startsWith('Report')).length, m.fields.length, m.key);
    for (const id of r.reports) { const rep = (await S.db.query('select source, spec from saved_report where id = $1', [id])).rows[0]; ok(await S.call('POST', '/api/reports/builder/run', { source: rep.source, ...rep.spec })); }
  }
  assert.equal((await S.call('POST', '/api/addons/install/transport', {})).status, 409);
  // Workshop's "Vehicle No" was already added by Transport: skipped, and left alone when Workshop is removed.
  const all = ok(await S.call('GET', '/api/addons')).installed; const ws = all.find((a: any) => a.key === 'workshop');
  assert.ok(ws.skipped.some((x: string) => x.startsWith('Vehicle No')));
  const fields = async () => (await S.db.query(`select label, is_active from custom_field where company_id = $1 and entity = 'voucher' order by label`, [S.company])).rows;
  ok(await S.call('POST', `/api/addons/${ws.id}/remove`, {}));
  assert.ok((await fields()).some(f => f.label === 'Vehicle No') && !(await fields()).some(f => f.label === 'Job Card No'));
  // A field with a value is switched off, not deleted.
  const tr = all.find((a: any) => a.key === 'transport'); const fid = (await S.db.query(`select id from custom_field where company_id = $1 and label = 'Transporter' and entity = 'voucher'`, [S.company])).rows[0].id;
  await S.db.query(`insert into custom_value (company_id, field_id, record_id, value) values ($1,$2,gen_random_uuid(),'"VRL Logistics"')`, [S.company, fid]);
  const rm = ok(await S.call('POST', `/api/addons/${tr.id}/remove`, {})); assert.equal(rm.kept, 1);
  assert.equal((await S.db.query('select is_active from custom_field where id = $1', [fid])).rows[0].is_active, false);
});

test('addon.file: export a set-up and install it elsewhere; bad files refused', async () => {
  const m = ok(await S.call('GET', '/api/addons/export')); assert.ok(m.fields.length > 0 && m.reports.length > 0);
  for (const bad of ['not json', JSON.stringify({ key: 'x1', name: 'X', fields: [{ entity: 'secrets', label: 'A', type: 'text' }] }),
    JSON.stringify({ key: 'x2', name: 'X', reports: [{ name: 'R', source: 'entries', spec: { columns: ['ledger'], filters: [{ column: 'pg_shadow', op: 'eq', value: 1 }] } }] }),
    JSON.stringify({ key: 'x3', name: 'X', reports: [{ name: 'R', source: 'entries', spec: { columns: ['ledger; drop table ledger'] } }] })]) {
    const r = await S.call('POST', '/api/addons/file', { manifest: bad }); assert.ok(r.status >= 400, bad); }
  assert.equal((await S.db.query(`select count(*)::int n from addon_install where company_id = $1 and addon_key like 'x%'`, [S.company])).rows[0].n, 0);
  const own = { key: 'my_shop', name: 'My Shop', fields: [{ entity: 'item', label: 'Rack', type: 'choice', options: ['A1', 'A2'] }], reports: [] };
  const r = ok(await S.call('POST', '/api/addons/file', { manifest: JSON.stringify(own) })); assert.equal(r.fields.length, 1);
  const v = await S.call('POST', '/api/addons/file', { manifest: own }); assert.equal(v.status, 409);
});
