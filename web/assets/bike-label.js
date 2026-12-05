import { bikeById, bikePath, brand } from './rentals.js';
import { drawQr } from './qr-image.js';
import { renderSVG } from './uqr.js';
import { escapeHtml, icon } from './views.js';

function bikeUrl(id, href) {
  return new URL(href(bikePath(id)), window.location.origin + window.location.pathname).href;
}

export function bikeLabelDialog() {
  return `<dialog class="frame-label" id="frame-label" aria-labelledby="frame-label-title">
    <header><h2 id="frame-label-title" tabindex="-1" autofocus>QR-наклейка</h2><p data-label-station></p></header>
    <img width="840" height="1050" alt="">
    <div class="frame-label-actions"><a class="button button-dark" download>Скачать PNG</a>
      <form method="dialog"><button class="button button-outline">Закрыть</button></form></div>
  </dialog>
  <dialog class="rental-dialog fleet-labels-dialog" aria-labelledby="fleet-labels-title" data-fleet-labels-dialog>
    <header><span class="feature-icon">${icon('scan')}</span><div><h2 id="fleet-labels-title" tabindex="-1" autofocus>Лист QR-наклеек</h2>
      <p>Выберите велосипеды из текущего списка. На листе А4 помещается девять наклеек.</p></div></header>
    <div class="fleet-labels-tools"><p role="status" data-labels-count></p>
      <button type="button" class="button button-outline" data-labels-all>Снять выбор</button></div>
    <fieldset><legend>Велосипеды</legend><ul data-labels-list></ul></fieldset>
    <form method="dialog" class="fleet-labels-tools">
      <button class="button button-outline" type="submit">Закрыть</button>
      <button class="button button-dark" type="button" data-print-labels>${icon('print')} Распечатать</button>
    </form>
  </dialog>`;
}

function labelImage(url, bikeId) {
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  canvas.height = 1050;
  const ctx = canvas.getContext('2d');
  const center = canvas.width / 2;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#193a2c';
  ctx.fillRect(0, 0, canvas.width, 119);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e3f4b5';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(brand, center, 79);
  ctx.fillStyle = '#193a2c';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('Сканируйте для поездки', center, 202);

  drawQr(ctx, url, center, 551, 660);
  ctx.fillStyle = '#eef3e8';
  ctx.fillRect(0, 888, canvas.width, canvas.height - 888);
  ctx.fillStyle = '#38533e';
  ctx.font = '32px system-ui, sans-serif';
  ctx.fillText('Номер велосипеда', center, 944);
  ctx.fillStyle = '#173326';
  ctx.font = 'bold 49px monospace';
  ctx.fillText(bikeId.toUpperCase(), center, 1010, canvas.width - 56);
  return canvas.toDataURL('image/png');
}

function printLabelPages(bikes, href) {
  const sheet = document.createElement('article');
  sheet.className = 'fleet-print-sheet';
  sheet.dataset.fleetPrint = '';
  const labelsPerPage = 9;
  for (let i = 0; i < bikes.length; i += labelsPerPage) {
    const page = document.createElement('section');
    page.className = 'fleet-print-page';
    page.innerHTML = bikes.slice(i, i + labelsPerPage).map(bike => `<div class="fleet-print-label">
      <span>${brand} · Сканируйте для поездки</span>${renderSVG(bikeUrl(bike.id, href), { border: 4 })}
      <strong>${escapeHtml(bike.id.toUpperCase())}</strong><small>${escapeHtml(bike.station.name)}</small></div>`).join('');
    sheet.append(page);
  }
  document.body.append(sheet);
  window.addEventListener('afterprint', () => sheet.remove(), { once: true });
  window.print();
  return sheet;
}

export function mountBikeLabels(root, href, listedBikes) {
  const dialog = root.querySelector('#frame-label');
  const image = dialog.querySelector('img');
  const download = dialog.querySelector('[download]');
  root.querySelector('[data-fleet-list]').addEventListener('click', event => {
    const trigger = event.target.closest('[data-bike-label]');
    if (!trigger) return;
    const bike = bikeById(trigger.closest('[data-bike]').dataset.bike);
    if (!bike) return;
    image.src = labelImage(bikeUrl(bike.id, href), bike.id);
    image.alt = 'QR-код для выбора тарифа велосипеда ' + bike.id.toUpperCase();
    download.href = image.src;
    download.download = 'velostation-' + bike.id + '.png';
    dialog.querySelector('[data-label-station]').textContent = bike.station.name + ' · ' + bike.id.toUpperCase();
    dialog.showModal();
  });

  const batch = root.querySelector('[data-fleet-labels-dialog]');
  const list = batch.querySelector('[data-labels-list]');
  const count = batch.querySelector('[data-labels-count]');
  const toggle = batch.querySelector('[data-labels-all]');
  const print = batch.querySelector('[data-print-labels]');
  let printSheet;
  const checkboxes = () => [...list.querySelectorAll('input')];

  function sync() {
    const boxes = checkboxes();
    const selected = boxes.filter(box => box.checked).length;
    count.textContent = 'Выбрано ' + selected + ' из ' + boxes.length;
    toggle.textContent = selected === boxes.length ? 'Снять выбор' : 'Выбрать все';
    print.disabled = selected === 0;
  }

  root.querySelector('[data-fleet-labels]').addEventListener('click', () => {
    const bikes = listedBikes().map(bike => bikeById(bike.id)).filter(Boolean);
    if (!bikes.length) return;
    list.innerHTML = bikes.map(bike => `<li><label><input type="checkbox" value="${escapeHtml(bike.id)}" checked>
      <span><strong>${escapeHtml(bike.id.toUpperCase())}</strong><small>${escapeHtml(bike.station.name)}</small></span></label></li>`).join('');
    sync();
    batch.showModal();
  });
  list.addEventListener('change', sync);
  toggle.addEventListener('click', () => {
    const boxes = checkboxes();
    const select = boxes.some(box => !box.checked);
    for (const box of boxes) box.checked = select;
    sync();
  });
  print.addEventListener('click', () => {
    const bikes = checkboxes().filter(box => box.checked).map(box => bikeById(box.value)).filter(Boolean);
    if (!bikes.length) return;
    printSheet?.remove();
    printSheet = printLabelPages(bikes, href);
  });
  batch.addEventListener('close', () => printSheet?.remove());
  return () => { printSheet?.remove(); if (batch.open) batch.close(); if (dialog.open) dialog.close(); };
}
