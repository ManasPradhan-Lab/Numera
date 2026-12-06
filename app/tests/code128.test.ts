// INV-06 barcode labels: our Code 128 drawing must match the standard (reference output taken from JsBarcode for the same text).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { code128 } from '../web/src/lib/code128.ts';

test('inv.barcode: Code 128 labels encode to the standard bar pattern', () => {
  assert.equal(code128('SN-0042'), '1101001000011011101000101110001101001101110010011101100100111011001100100111011001110010111011000101100011101011');
  assert.throws(() => code128('₹10'), /plain letters/);
});
