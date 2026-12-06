import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inWords } from '../server/src/lib/words.ts';
test('bank.cheque: amount in words uses lakh and crore', () => {
  assert.equal(inWords(125000.5), 'Rupees One Lakh Twenty Five Thousand and Paise Fifty Only');
  assert.equal(inWords(10000000), 'Rupees One Crore Only');
  assert.equal(inWords(999), 'Rupees Nine Hundred Ninety Nine Only');
  assert.equal(inWords(4512345678), 'Rupees Four Hundred Fifty One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only');
});
