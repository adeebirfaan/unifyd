import assert from 'node:assert/strict';
import test from 'node:test';

import { QR_NAME_MAX, fitInside, isQrLargeEnough, largestQr, parsePaymentQr, qrCropRect, qrFileName, validateQrName } from '../lib/paymentQr.ts';

const saved = { name: 'Adi (RHB)', image: 'user-1.png', width: 800, height: 1000 };

test('the display name is required and at most 40 characters', () => {
  assert.equal(validateQrName('Adi (RHB)'), null);
  assert.equal(validateQrName('   '), 'required');
  assert.equal(validateQrName('a'.repeat(QR_NAME_MAX)), null);
  assert.equal(validateQrName('a'.repeat(QR_NAME_MAX + 1)), 'tooLong');
});

test('a saved QR is read back, and anything broken counts as none', () => {
  assert.deepEqual(parsePaymentQr(JSON.stringify({ ...saved, name: ' Adi (RHB) ', extra: 1 })), saved);
  for (const raw of [null, '', 'not json', 'null', '[]', JSON.stringify({ ...saved, name: '' }), JSON.stringify({ ...saved, image: '' }), JSON.stringify({ ...saved, width: 0 }), JSON.stringify({ ...saved, height: '9' })]) {
    assert.equal(parsePaymentQr(raw), null);
  }
});

test('the QR keeps its own proportions inside the box', () => {
  assert.deepEqual(fitInside({ width: 600, height: 600 }, { width: 232, height: 280 }), { width: 232, height: 232 });
  assert.deepEqual(fitInside({ width: 500, height: 1000 }, { width: 232, height: 280 }), { width: 140, height: 280 });
  assert.deepEqual(fitInside({ width: 100, height: 100 }, { width: 232, height: 280 }), { width: 232, height: 232 });
});

test('tiny pictures are refused, and file names keep the picture type', () => {
  assert.equal(isQrLargeEnough({ width: 200, height: 900 }), true);
  assert.equal(isQrLargeEnough({ width: 199, height: 900 }), false);
  assert.equal(qrFileName('u', 5, 'file:///cache/A.PNG'), 'u-5.png');
  assert.equal(qrFileName('u', 5, 'content://media/42'), 'u-5.jpg');
});

const corners = (x, y, side) => [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }];
const phone = { width: 1000, height: 1600 };

test('the crop is a square around the QR with an even margin', () => {
  const crop = { originX: 70, originY: 850, width: 600, height: 600 };
  assert.deepEqual(qrCropRect({ data: 'a', cornerPoints: corners(120, 900, 500) }, phone, 0.1, false), crop);
  // Without corners the bounds are used.
  assert.deepEqual(qrCropRect({ data: 'a', cornerPoints: [], bounds: { origin: { x: 120, y: 900 }, size: { width: 500, height: 500 } } }, phone, 0.1, false), crop);
  // The same QR as an iPhone reports it: 900 from the top is 200 from the bottom.
  assert.deepEqual(qrCropRect({ data: 'a', cornerPoints: corners(120, 200, 500) }, phone, 0.1, true), crop);
});

test('the crop stays inside the picture, and an unusable position gives none', () => {
  assert.deepEqual(qrCropRect({ data: 'a', cornerPoints: corners(0, 0, 1000) }, { width: 1000, height: 1000 }, 0.1, false), { originX: 0, originY: 0, width: 1000, height: 1000 });
  assert.equal(qrCropRect({ data: 'a', cornerPoints: [], bounds: { origin: { x: 0, y: 0 }, size: { width: 0, height: 0 } } }, phone, 0.1, false), null);
  assert.equal(qrCropRect({ data: 'a' }, phone, 0.1, false), null);
});

test('the biggest readable QR is used', () => {
  const small = { data: 'small', cornerPoints: corners(0, 0, 80) };
  const big = { data: 'big', cornerPoints: corners(100, 100, 400) };
  assert.equal(largestQr([small, big]).data, 'big');
  assert.equal(largestQr([{ ...big, data: '' }, small]).data, 'small');
  assert.equal(largestQr([]), null);
});
