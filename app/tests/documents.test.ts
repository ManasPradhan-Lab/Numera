// DOC-01..02 Documents: vault with versions and expiry; approval routes signed off in turn against the exact file.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { signedIn } from './session.ts';
import { stateOf, fileOf } from '../server/src/routes/documents.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {}; const as: Record<string, (m: string, u: string, p?: any) => Promise<any>> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const pdf = (s: string) => Buffer.from('%PDF-1.4\n' + s).toString('base64');
const png = Buffer.from('89504e470d0a1a0a0000', 'hex').toString('base64');
const addUser = async (name: string, role: string) => {
  const t = (await S.db.query(`select tenant_id from company where id = $1`, [S.company])).rows[0].tenant_id;
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) values ($1,$2,$3) returning id`, [t, `doc${Date.now()}${Math.random()}@numera.test`, name])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code=$3))`, [u, S.company, role]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  as[name] = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload, headers: { cookie: 'nm_sid=' + tok } }); return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null }; };
  return u;
};
before(async () => { S = await signedIn('owner'); id.acc = await addUser('Asha Accounts', 'accountant'); id.sales = await addUser('Sunil Sales', 'sales'); id.view = await addUser('Vik Viewer', 'viewer'); });
after(async () => { await S.done(); });

test('doc.rules: state by expiry and reminder window; file types', () => {
  assert.deepEqual(stateOf({ status: 'active', expires_on: '2026-12-01', remind_days: 30 }, '2026-12-07'), { state: 'expired', days_left: -6 });
  assert.deepEqual(stateOf({ status: 'active', expires_on: '2027-01-05', remind_days: 30 }, '2026-12-07'), { state: 'expiring', days_left: 29 });
  assert.equal(stateOf({ status: 'active', expires_on: '2027-03-05', remind_days: 30 }, '2026-12-07').state, 'valid');
  assert.equal(stateOf({ status: 'active', expires_on: null, remind_days: 30 }, '2026-12-07').state, 'no_expiry');
  assert.equal(stateOf({ status: 'archived', expires_on: '2020-01-01', remind_days: 30 }, '2026-12-07').state, 'archived');
  assert.equal(fileOf({ file: 'data:application/pdf;base64,' + pdf('x'), name: 'a.pdf' }).mime, 'application/pdf');
  assert.equal(fileOf({ file: Buffer.from('PK\x03\x04rest').toString('base64'), name: 'Lease.docx' }).mime, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.throws(() => fileOf({ file: Buffer.from('PK\x03\x04rest').toString('base64'), name: 'x.zip' }), /PDF, JPG/);
  assert.throws(() => fileOf({ file: Buffer.from('MZ....').toString('base64'), name: 'a.exe' }), /PDF, JPG/);
});

test('doc.vault: numbering, expiry states, search, versions, roles, confidential', async () => {
  const on = new Date(Date.now() + 5.5 * 36e5); const plus = (n: number) => new Date(on.getTime() + n * 864e5).toISOString().slice(0, 10);
  const f = ok(await S.call('POST', '/api/documents', { title: 'Factory licence', category: 'licence', party: 'Directorate of Industrial Safety', ref_no: 'FL/123', issued_on: '2024-01-01', expires_on: plus(20), file: pdf('licence'), name: 'factory licence.pdf', tags: 'plant, statutory' }));
  assert.equal(f.number, 'DOC/0001'); id.lic = f.id;
  id.ins = ok(await S.call('POST', '/api/documents', { title: 'Fire insurance', category: 'insurance', expires_on: plus(-3), file: png, name: 'policy.png' })).id;
  id.nda = ok(await S.call('POST', '/api/documents', { title: 'Distributor agreement', category: 'agreement', party: 'Metro Traders', expires_on: plus(200), remind_days: 60, file: pdf('nda'), name: 'agreement.pdf' })).id;
  id.sal = ok(await S.call('POST', '/api/documents', { title: 'MD salary terms', category: 'contract', confidential: true, file: pdf('salary'), name: 'terms.pdf' })).id;
  assert.equal((await S.call('POST', '/api/documents', { title: 'x', category: 'licence', issued_on: '2026-05-01', expires_on: '2026-04-01', file: png })).status, 400);
  assert.equal((await S.call('POST', '/api/documents', { title: 'x', category: 'licence' })).status, 400);
  let l = ok(await S.call('GET', '/api/documents'));
  assert.deepEqual(l.map((d: any) => [d.number, d.state]), [['DOC/0002', 'expired'], ['DOC/0001', 'expiring'], ['DOC/0003', 'valid'], ['DOC/0004', 'no_expiry']]);
  assert.equal(ok(await S.call('GET', '/api/documents?q=statutory')).length, 1);
  assert.equal(ok(await S.call('GET', '/api/documents?state=expired'))[0].title, 'Fire insurance');
  // confidential: hidden from sales, open to accountant
  assert.equal(ok(await as['Sunil Sales']('GET', '/api/documents')).length, 3); assert.equal((await as['Sunil Sales']('GET', '/api/documents/' + id.sal)).status, 404);
  assert.equal(ok(await as['Asha Accounts']('GET', '/api/documents')).length, 4);
  assert.equal((await as['Vik Viewer']('POST', '/api/documents', { title: 'x', category: 'other', file: png })).status, 403);
  // renewal: new version with new dates
  assert.equal((await S.call('POST', `/api/documents/${id.ins}/versions`, { file: png, name: 'policy.png' })).status, 400);   // same file
  const v = ok(await S.call('POST', `/api/documents/${id.ins}/versions`, { file: pdf('renewed'), name: 'policy 2027.pdf', issued_on: plus(-2), expires_on: plus(363), note: 'Renewed for 2027' })); assert.equal(v.version, 2);
  const d = ok(await S.call('GET', '/api/documents/' + id.ins)); assert.equal(d.state, 'valid'); assert.deepEqual(d.versions.map((x: any) => x.version), [2, 1]);
  assert.notEqual((await S.app.inject({ method: 'GET', url: `/api/documents/${id.ins}/versions/1/file` })).statusCode, 200);   // signed-in only
  const r = await S.call('GET', `/api/documents/${id.ins}/versions/2/file`); assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'application/pdf');
  assert.equal((await S.call('POST', `/api/documents/${id.nda}/archive`, {})).status, 400);
  ok(await S.call('POST', `/api/documents/${id.nda}/archive`, { reason: 'Distributor left' })); assert.equal(ok(await S.call('GET', '/api/documents')).length, 3);
  assert.equal(ok(await S.call('GET', '/api/documents?state=archived')).length, 1); ok(await S.call('POST', `/api/documents/${id.nda}/archive`, { restore: true }));
});

test('doc.approvals: route in turn, own request refused, reject needs a reason, new version supersedes', async () => {
  assert.equal((await S.call('POST', `/api/documents/${id.nda}/approvals`, { approvers: [S.user] })).status, 400);
  assert.equal((await S.call('POST', `/api/documents/${id.sal}/approvals`, { approvers: [id.sales] })).status, 400);   // confidential
  const a = ok(await S.call('POST', `/api/documents/${id.nda}/approvals`, { approvers: [id.acc, id.sales], purpose: 'Sign the distributor agreement' })); assert.equal(a.number, 'DA/0001'); assert.equal(a.next, 'Asha Accounts');
  assert.equal((await S.call('POST', `/api/documents/${id.nda}/approvals`, { approvers: [id.acc] })).status, 409);
  assert.equal((await as['Sunil Sales']('POST', `/api/documents/approvals/${a.id}/decide`, { decision: 'approve' })).status, 403);   // not their turn
  assert.equal(ok(await as['Asha Accounts']('GET', '/api/documents/approvals/list?mine=1')).length, 1);
  assert.deepEqual(ok(await as['Asha Accounts']('POST', `/api/documents/approvals/${a.id}/decide`, { decision: 'approve', note: 'Terms checked' })), { status: 'pending', next: 'Sunil Sales' });
  assert.equal((await as['Sunil Sales']('POST', `/api/documents/approvals/${a.id}/decide`, { decision: 'reject' })).status, 400);
  assert.deepEqual(ok(await as['Sunil Sales']('POST', `/api/documents/approvals/${a.id}/decide`, { decision: 'approve' })), { status: 'approved', next: null });
  const d = ok(await S.call('GET', '/api/documents/' + id.nda)); const ap = d.approvals[0];
  assert.equal(ap.status, 'approved'); assert.equal(ap.sha256, d.versions[0].sha256); assert.deepEqual(ap.steps.map((s: any) => s.decision), ['approved', 'approved']);
  // second round on the licence: superseded by a new version, then recalled
  const b = ok(await S.call('POST', `/api/documents/${id.lic}/approvals`, { approvers: [id.acc] }));
  const v = ok(await S.call('POST', `/api/documents/${id.lic}/versions`, { file: pdf('licence v2'), name: 'licence.pdf' })); assert.deepEqual(v.superseded, [b.number]);
  assert.equal((await as['Asha Accounts']('POST', `/api/documents/approvals/${b.id}/decide`, { decision: 'approve' })).status, 409);
  const c = ok(await S.call('POST', `/api/documents/${id.lic}/approvals`, { approvers: [id.acc] }));
  assert.equal((await as['Sunil Sales']('POST', `/api/documents/approvals/${c.id}/recall`)).status, 403);
  assert.equal((await S.call('POST', `/api/documents/${id.lic}/archive`, { reason: 'x' })).status, 400);   // approval running
  ok(await S.call('POST', `/api/documents/approvals/${c.id}/recall`));
  const s = ok(await S.call('GET', '/api/documents/summary/all')); assert.equal(s.documents, 4); assert.equal(s.expiring, 1); assert.equal(s.expired, 0); assert.equal(s.pending, 0);
  const al = ok(await S.call('GET', '/api/alerts')); assert.ok(al.alerts.some((x: any) => x.code === 'doc_expiring'));
});
