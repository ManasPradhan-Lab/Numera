// SAL-14 digital signature: keep a .pfx (encrypted, password not kept), sign an invoice PDF, check it, detect a change.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import forge from 'node-forge';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
function pfx(cn: string, pass: string, days = 365) {
  const keys = forge.pki.rsa.generateKeyPair(2048); const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey; cert.serialNumber = '0a1b2c'; cert.validity.notBefore = new Date(Date.now() - 864e5); cert.validity.notAfter = new Date(Date.now() + days * 864e5);
  const attrs = [{ name: 'commonName', value: cn }, { name: 'organizationName', value: 'Api Test Co' }, { name: 'countryName', value: 'IN' }];
  cert.setSubject(attrs); cert.setIssuer(attrs); cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], pass, { algorithm: '3des' });
  return Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary').toString('base64');
}
before(async () => {
  S = await signedIn('owner');
  id.cust = ok(await S.call('POST', '/api/ledgers', { name: 'Ds Customer', group_id: await S.group('sd') })).id;
  id.svc = ok(await S.call('POST', '/api/items', { name: 'Ds Consulting', hsn: '998311', uqc: 'OTH', is_service: true, gst_rate: 18 })).id;
});
after(async () => { await S.done(); });

test('dsc: keep certificate, sign invoice PDF, verify, tampering detected, wrong password refused', async () => {
  const inv = ok(await S.call('POST', '/api/invoices', { kind: 'sales', date: '2026-09-10', party_id: id.cust, lines: [{ item_id: id.svc, qty: 2, rate: 7500 }] }));
  assert.equal((await S.call('POST', `/api/invoices/${inv.id}/pdf`, { sign: true, password: 'x' })).status, 409);   // no certificate yet
  const plain = ok(await S.call('POST', `/api/invoices/${inv.id}/pdf`, {}));
  assert.equal(plain.signed, false); assert.ok(Buffer.from(plain.pdf, 'base64').subarray(0, 5).toString() === '%PDF-');
  const file = pfx('Ramesh Sharma', 'secret1');
  assert.equal((await S.call('POST', '/api/dsc', { file, password: 'wrong' })).status, 400);
  assert.equal((await S.call('POST', '/api/dsc', { file: pfx('Old', 'p', -2), password: 'p' })).status, 400);   // expired
  const d = ok(await S.call('POST', '/api/dsc', { file, password: 'secret1' }));
  assert.equal(d.subject, 'Ramesh Sharma'); assert.equal(d.self_signed, true); assert.ok(d.days_left >= 364);
  const raw = (await S.db.query('select p12 from company_dsc where company_id = $1', [S.company])).rows[0].p12 as Buffer;
  assert.ok(!raw.equals(Buffer.from(file, 'base64')));   // kept encrypted
  assert.equal((await S.call('POST', `/api/invoices/${inv.id}/pdf`, { sign: true, password: 'nope' })).status, 400);
  const sg = ok(await S.call('POST', `/api/invoices/${inv.id}/pdf`, { sign: true, password: 'secret1' }));
  assert.equal(sg.signed, true); assert.equal(sg.signer, 'Ramesh Sharma');
  const v = ok(await S.call('POST', '/api/dsc/verify', { file: sg.pdf }));
  assert.equal(v.signed, true); assert.equal(v.valid, true); assert.equal(v.signer, 'Ramesh Sharma'); assert.equal(v.ours.number, inv.number); assert.ok(v.signed_at);
  // change one byte inside the signed part
  const bad = Buffer.from(sg.pdf, 'base64'); bad[400] = bad[400] ^ 1;
  const v2 = ok(await S.call('POST', '/api/dsc/verify', { file: bad.toString('base64') }));
  assert.equal(v2.signed, true); assert.equal(v2.valid, false); assert.equal(v2.ours, null);
  const v3 = ok(await S.call('POST', '/api/dsc/verify', { file: plain.pdf })); assert.equal(v3.signed, false);
  assert.equal(ok(await S.call('GET', '/api/dsc/signed')).length, 1);
  ok(await S.call('DELETE', '/api/dsc')); assert.equal(ok(await S.call('GET', '/api/dsc')), null);
});
