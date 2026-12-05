import { encode } from './uqr.js';

export function drawQr(context, value, cx, cy, maxSize) {
  const qr = encode(value, { border: 4, ecc: 'M' });
  const cell = Math.floor(maxSize / qr.size);
  const x = Math.floor(cx - qr.size * cell / 2);
  const y = Math.floor(cy - qr.size * cell / 2);
  const size = qr.size * cell;
  context.fillStyle = '#fff';
  context.fillRect(x, y, size, size);
  context.fillStyle = '#000';
  qr.data.forEach((row, rowIndex) => row.forEach((dark, columnIndex) => {
    if (dark) context.fillRect(x + columnIndex * cell, y + rowIndex * cell, cell, cell);
  }));
}
