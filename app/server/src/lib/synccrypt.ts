// EDN-05: the cloud copy is encrypted on the desktop before it leaves. The encryption key is derived from the sync key,
// which the cloud never keeps (only its SHA-256), so the cloud cannot read what it stores.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

const MAGIC = Buffer.from('NSY1');
export const newSyncKey = () => 'nsk_' + randomBytes(32).toString('base64url');
export const keyHash = (key: string) => createHash('sha256').update(key).digest('hex');
const encKey = (key: string) => Buffer.from(hkdfSync('sha256', Buffer.from(key), Buffer.from('numera-sync'), Buffer.from('backup-v1'), 32));
export function sealCopy(plain: Buffer, key: string) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', encKey(key), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
export function openCopy(sealed: Buffer, key: string) {
  if (!sealed.subarray(0, 4).equals(MAGIC)) throw new Error('This is not a Numera cloud copy');
  const d = createDecipheriv('aes-256-gcm', encKey(key), sealed.subarray(4, 16)); d.setAuthTag(sealed.subarray(16, 32));
  try { return Buffer.concat([d.update(sealed.subarray(32)), d.final()]); } catch { throw new Error('The copy could not be opened with this sync key'); }
}
