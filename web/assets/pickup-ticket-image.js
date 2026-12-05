import { bookingState, brand, formatDateTime, formatSlot, pickupOpensAt } from './rentals.js';
import { drawQr } from './qr-image.js';
import { meetingNote } from './station-meeting.js';

function wrapNote(ctx, note, width) {
  if (!note) return [];
  ctx.font = '26px system-ui, sans-serif';
  const lines = [];
  for (const part of note.split(/\r?\n/)) {
    let current = '';
    for (const word of part.trim().split(/\s+/)) {
      const joined = [current, word].filter(Boolean).join(' ');
      if (current && ctx.measureText(joined).width > width) {
        lines.push(current);
        current = word;
      } else current = joined;
    }
    if (current) lines.push(current);
  }
  return lines;
}

function ticketImage(url, booking, number, station, demo, returning) {
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  const ctx = canvas.getContext('2d');
  const instructions = wrapNote(ctx, meetingNote(station), canvas.width - 100);
  canvas.height = 1190 + (instructions.length ? 43 + 34 * instructions.length : 0);
  const center = canvas.width / 2;
  const line = (text, y, font, color) => {
    ctx.font = font + ' system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text, center, y, canvas.width - 80);
  };
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#193a2c';
  ctx.fillRect(0, 0, canvas.width, 142);
  line(brand, 67, 'bold 49px', '#e3f4b5');
  line((demo ? 'Демо-билет' : 'Билет') + (returning ? ' на возврат' : ' на выдачу'), 113, '29px', '#eef5e3');
  line('Бронь № ' + number, 211, 'bold 39px', '#193a2c');

  drawQr(ctx, url, center, 526, 576);

  ctx.fillStyle = '#eef3e8';
  ctx.fillRect(0, 832, canvas.width, canvas.height - 832);
  line(station?.name ?? booking.stationId, 890, 'bold 41px', '#193a2c');
  if (station?.area) line(station.area, 929, '29px', '#38533e');
  line(returning ? 'Вернуть до · время Астаны' : 'Выдача по времени Астаны', 986, 'bold 26px', '#38533e');
  line(returning ? formatDateTime(booking.endsAt) : formatSlot(pickupOpensAt(booking), booking.endsAt, { includeYear: true }), 1029, '33px', '#193a2c');
  line('Велосипед ' + booking.bikeId.toUpperCase(), 1084, '28px', '#38533e');
  if (instructions.length) {
    line('Как найти станцию', 1132, 'bold 25px', '#38533e');
    instructions.forEach((text, index) => line(text, 1165 + 34 * index, '26px', '#193a2c'));
  }
  line('Данные на момент сохранения', canvas.height - 44, '23px', '#526056');
  return canvas.toDataURL('image/png');
}

export function mountBookingTicketDownload(pass, booking, number, station, returning) {
  const button = pass.querySelector(returning ? '[data-save-return]' : '[data-save-pickup]');
  const status = pass.querySelector('[data-pickup-save-status]');
  let image;
  button.addEventListener('click', () => {
    if (bookingState(booking) !== (returning ? 'picked_up' : 'booked')) {
      status.textContent = 'Срок билета истёк.';
      return;
    }
    try {
      image ??= ticketImage(pass.dataset.ticketUrl, booking, number, station, pass.hasAttribute('data-demo-pass'), returning);
      const link = document.createElement('a');
      link.href = image;
      link.download = (returning ? 'velostation-return-' : 'velostation-ticket-') + number + '.png';
      pass.append(link);
      link.click();
      link.remove();
      status.textContent = 'Билет подготовлен. Его можно открыть в загрузках.';
    } catch {
      status.textContent = 'Скачать билет не удалось. Откройте QR крупно и сделайте снимок экрана.';
    }
  });
}
