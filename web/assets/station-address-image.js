import { brand, openingHours } from './rentals.js';
import { drawQr } from './qr-image.js';
import { meetingNote } from './station-meeting.js';
import { stationMapPoint } from './station-links.js';

const font = ' system-ui, sans-serif';

function wrap(context, text, width) {
  return text.split(/\r?\n/).flatMap(paragraph => {
    const lines = [];
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (!line || context.measureText(next).width <= width) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    return lines;
  });
}

export function stationAddressImage(station, coordinates) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  canvas.width = 780;
  const pad = 48;
  const textWidth = canvas.width - 2 * pad;
  context.font = '30px' + font;
  const address = wrap(context, station.area || '', textWidth);
  const note = wrap(context, meetingNote(station), textWidth);
  const directionsY = 222 + 39 * address.length + (note.length ? 54 + note.length * 39 : 0);
  canvas.height = directionsY + 267;

  function text(value, x, y, size, color, max = textWidth) {
    context.font = size + font;
    context.fillStyle = color;
    context.fillText(value, x, y, max);
  }
  context.fillStyle = '#f5f8ee';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#1b3d30';
  context.fillRect(0, 0, canvas.width, 124);
  text(brand, pad, 72, 'bold 42px', '#d5ed9c');
  text(station.name, pad, 197, 'bold 48px', '#153428');
  address.forEach((line, index) => text(line, pad, 247 + index * 39, '30px', '#355441'));
  if (note.length) {
    const y = 257 + address.length * 39;
    text('Как найти станцию', pad, y, 'bold 28px', '#355441');
    note.forEach((line, index) => text(line, pad, y + 39 + index * 39, '30px', '#153428'));
  }
  context.fillStyle = '#e5efde';
  context.fillRect(0, directionsY + 18, canvas.width, canvas.height - directionsY - 18);
  drawQr(context, stationMapPoint(station), 149, directionsY + 139, 202);
  text('Координаты станции', 280, directionsY + 82, 'bold 27px', '#153428', 444);
  text(coordinates, 280, directionsY + 123, '30px', '#153428', 444);
  if (openingHours) text(openingHours + ' · время Астаны', 280, directionsY + 167, '24px', '#355441', 444);
  text('QR открывает точку на карте', 280, directionsY + 209, '24px', '#355441', 444);
  return canvas.toDataURL('image/png');
}
