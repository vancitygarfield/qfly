import { brand } from './rentals.js';
import { bikePhotoUrl } from './views.js';

const filename = 'velostation-ride.png';

export async function createTripCard({ type, bike, duration, distance }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Не удалось подготовить изображение.');
  const landscape = context.createLinearGradient(70, 0, 1010, 1080);
  landscape.addColorStop(0, '#173b2d');
  landscape.addColorStop(1, type === 'electric' ? '#245157' : '#3b5a36');
  context.fillStyle = landscape;
  context.fillRect(0, 0, 1080, 1080);

  function text(value, x, y, size, color, max = 936) {
    context.font = size + ' system-ui, sans-serif';
    context.fillStyle = color;
    context.fillText(value, x, y, max);
  }
  function panel(x, y, w, h, radius, color) {
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fillStyle = color;
    context.fill();
  }
  context.strokeStyle = '#ddefba25';
  context.lineWidth = 2;
  for (let radius = 82; radius < 400; radius += 28) {
    context.beginPath();
    context.ellipse(1028, 142, radius * .78, radius, -.52, 0, Math.PI * 2);
    context.stroke();
  }
  text(brand, 72, 94, 'bold 38px', '#d9efa5');
  text('Моя поездка', 72, 181, 'bold 78px', '#fff');

  const src = bikePhotoUrl(type);
  const photo = src ? new Image() : null;
  if (photo) {
    photo.src = src;
    try { await photo.decode(); } catch { /* The summary is available without the photo. */ }
  }
  const hasPhoto = photo?.naturalWidth > 0;
  const photoHeight = 544;
  panel(72, 227, 936, photoHeight, 38, '#d6e7c3');
  if (hasPhoto) {
    context.save();
    context.clip();
    const scale = Math.max(936 / photo.naturalWidth, photoHeight / photo.naturalHeight);
    const width = photo.naturalWidth * scale;
    const height = photo.naturalHeight * scale;
    context.drawImage(photo, 72 + (936 - width) / 2, 227 + (photoHeight - height) / 2, width, height);
    context.restore();
  } else {
    context.save();
    context.clip();
    context.strokeStyle = '#adc79f';
    for (let radius = 80; radius < 590; radius += 36) {
      context.beginPath();
      context.arc(888, 621, radius, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
    text(bike, 120, 520, 'bold 58px', '#204633', 846);
  }
  const rows = [['Пробег', distance], ['Время в прокате', duration]].filter(([, value]) => value);
  const cellWidth = 936 / rows.length;
  const statsY = 806;
  rows.forEach(([label, value], index) => {
    const x = 72 + cellWidth * index;
    panel(x, statsY, cellWidth - (rows.length > 1 ? 12 : 0), 159, 30, '#fff');
    text(label, x + 27, statsY + 46, '30px', '#42614f', cellWidth - 65);
    text(value, x + 27, statsY + 119, 'bold 59px', '#18402e', cellWidth - 65);
  });
  if (hasPhoto) text(bike, 72, 1020, '32px', '#e0eddd');

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('Не удалось подготовить изображение.');
  return new File([blob], filename, { type: blob.type });
}
