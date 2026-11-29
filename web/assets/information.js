import { limits, money, priceFor, tariff } from './delivery.js';

export function about() {
  return `
    <header class="page-intro">
      <p class="eyebrow">Астана</p><h1>Зона полётов</h1>
      <p class="lead">Выберите точки из каталога площадок QFly. Маршрут рассчитывается по прямой между ними.</p>
    </header>
    <div class="columns">
      <section class="panel">
        <h2>Площадки отправления и выдачи</h2>
        <ul class="clean-list">
          <li><strong>Левый берег</strong><span>Байтерек, Хан Шатыр, Парк влюблённых</span></li>
          <li><strong>Южная часть города</strong><span>EXPO, Ботанический сад, Астана Арена</span></li>
          <li><strong>Правый берег</strong><span>Набережная, Дворец школьников, Астана Нұрлы Жол</span></li>
        </ul>
      </section>
      <section class="panel dark-panel">
        <h2>Условия маршрута</h2>
        <p>Расстояние между площадками до ${limits.distance} км, вес посылки до ${limits.weight} кг. После расчёта диспетчер подбирает подходящий борт.</p>
        <a class="button button-light" href="/order/new">Выбрать маршрут</a>
      </section>
    </div>`;
}

export function pricing() {
  const scenarios = [[2, .5], [5, 1], [10, 3]];
  return `
    <header class="page-intro">
      <p class="eyebrow">Стоимость доставки</p><h1>Тарифы</h1>
      <p class="lead">Цена складывается из базовой ставки, расстояния и веса посылки. Итог виден до оформления заказа.</p>
    </header>
    <section class="metric-strip pricing-strip" aria-label="Состав тарифа">
      <div><strong>${money(tariff.base)}</strong><span>Базовая ставка</span></div>
      <div><strong>${money(tariff.distance)}</strong><span>За километр</span></div>
      <div><strong>${money(tariff.weight)}</strong><span>За килограмм</span></div>
    </section>
    <section class="panel">
      <h2>Примеры расчёта</h2>
      <table><thead><tr><th scope="col">Маршрут</th><th scope="col">Вес</th><th scope="col">Стоимость</th></tr></thead>
      <tbody>${scenarios.map(([distance, weight]) =>
        `<tr><td>${distance} км</td><td>${weight.toLocaleString('ru-KZ')} кг</td><td>${money(priceFor(distance, weight))}</td></tr>`).join('')}</tbody></table>
    </section>
    <div class="section-actions"><a class="button button-primary" href="/order/new">Рассчитать свой маршрут</a></div>`;
}

export function faq() {
  const questions = [
    ['Что можно отправить?', `Документы, подарки и другие небольшие посылки весом до ${limits.weight} кг. Упакуйте содержимое перед передачей.`],
    ['Откуда заберут посылку?', 'Выберите одну из площадок в каталоге. Её адрес появится в деталях заказа.'],
    ['Как узнать цену?', 'Укажите две площадки и вес. Стоимость появится рядом со схемой маршрута.'],
    ['Как отследить доставку?', 'Откройте заказ в личном кабинете. На странице видны этапы доставки и данные борта.'],
    ['Как подтвердить получение?', 'Когда посылка прибудет на площадку, введите четырёхзначный PIN из карточки заказа.'],
    ['Можно ли отменить заказ?', 'Пока заказ ожидает отправки, его можно отменить в карточке заказа.'],
  ];
  return `
    <header class="page-intro"><p class="eyebrow">Поддержка</p><h1>Вопросы о доставке</h1></header>
    <div class="faq-list">${questions.map(([question, answer]) =>
      `<details><summary>${question}</summary><p>${answer}</p></details>`).join('')}</div>`;
}
