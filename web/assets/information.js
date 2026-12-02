import { bikeCards, escapeHtml, intro } from './views.js';
import { bookingDays, money, openingHours, rentalDurations, types } from './rentals.js';

export function pricing() {
  const catalog = Object.values(types);
  if (!catalog.length) return `<section class="container page">${intro('Тарифы проката', 'Тарифы пока недоступны.')}</section>`;
  return `<section class="container page">
    ${intro('Тарифы проката', 'Цена зависит от типа велосипеда и длительности. Стоимость поездки будет видна до бронирования.')}
    ${bikeCards()}
    <section class="card rate-table"><h2>Стоимость поездки</h2>
      <table><thead><tr><th scope="col">Время</th>${catalog.map((type) => `<th scope="col">${escapeHtml(type.name)}</th>`).join('')}</tr></thead>
      <tbody>${rentalDurations.map((hours) => `<tr><th scope="row">${hours} ч</th>${catalog.map((type) => `<td>${money(hours * type.price)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </section>
  </section>`;
}
export function faq() {
  const questions = [
    ['Как начать поездку?', 'Отсканируйте QR на велосипеде и выберите тариф. Поездка начнётся сразу после выбора или после входа в аккаунт. Завершите её на экране с таймером.'],
    ['За сколько можно забронировать поездку?', `Глубина бронирования — ${bookingDays} дн. Длительность проката — ${rentalDurations.join(', ')} ч. Станции работают ежедневно ${openingHours} по времени Астаны.`],
    ['Где забрать и вернуть велосипед?', 'Возьмите и верните велосипед на той же станции. Для выдачи при брони на время покажите сотруднику номер брони из личного кабинета.'],
    ['Как отменить бронь?', 'Откройте бронь в личном кабинете и нажмите «Отменить бронь» до её начала.'],
    ['Можно ли оплатить прокат на сайте?', 'На сайте можно рассчитать стоимость и оформить бронь. Онлайн-оплаты здесь нет.'],
  ];
  return `<section class="container page narrow">
    ${intro('Вопросы о прокате', 'Как выбрать велосипед, забронировать время и вернуть его после поездки.')}
    <div class="faq">${questions.map(([question, answer]) => `<details><summary>${question}</summary><p>${answer}</p></details>`).join('')}</div>
  </section>`;
}
