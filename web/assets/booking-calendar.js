import { brand, formatDateTime, pickupOpensAt } from './rentals.js';

const encoder = new TextEncoder();
const calendarTime = time => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
const calendarText = value => value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[;,]/g, '\\$&');

function foldLine(value) {
  let length = 0;
  let line = '';
  for (const char of value) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) {
      line += '\r\n ';
      length = 1;
    }
    line += char;
    length += bytes;
  }
  return line;
}

export function bookingCalendar(booking, station, ticketUrl, now) {
  const url = new URL(ticketUrl);
  const title = brand + ' · ' + station.name;
  const number = booking.id.slice(0, 8).toUpperCase();
  const description = [
    'Бронь № ' + number,
    'Выдача с ' + formatDateTime(pickupOpensAt(booking)) + ' по Астане.',
    'Покажите билет с QR-кодом сотруднику на станции.',
    url.href,
  ].join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Velostation//Bike Rental//RU',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + booking.id + '@' + url.hostname,
    'DTSTAMP:' + calendarTime(now),
    'DTSTART:' + calendarTime(booking.startsAt),
    'DTEND:' + calendarTime(booking.endsAt),
    'SUMMARY:' + calendarText(title),
    'LOCATION:' + calendarText([station.name, station.area, 'Астана'].filter(Boolean).join(', ')),
    'DESCRIPTION:' + calendarText(description),
    'URL:' + url.href,
  ];
  if (Number.isFinite(station.lat) && Number.isFinite(station.lon)) lines.push('GEO:' + station.lat + ';' + station.lon);
  lines.push('BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:' + calendarText(title),
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.map(foldLine).join('\r\n') + '\r\n');
}
