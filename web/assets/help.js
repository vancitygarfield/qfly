import { bookingDays, bookingGroupLimit, openingHours, rentalDurations, stations } from './rentals.js';
import { escapeHtml, icon } from './views.js';

function helpGroups(catalogUnavailable) {
  const canSchedule = !catalogUnavailable && stations.length && rentalDurations.length && bookingDays > 0;
  const schedule = canSchedule ? ['/booking/new?mode=schedule', 'Выбрать время'] : ['/stations', 'Посмотреть станции'];
  const group = ['group', 'Можно забронировать несколько велосипедов?',
    `В одной брони можно выбрать до ${bookingGroupLimit} велосипедов одного типа. Станция, время выдачи и длительность будут общими. Перед подтверждением вы увидите общую стоимость.`,
    '/pricing', 'Рассчитать стоимость на компанию', 'компания вместе несколько групповой'];
  return [
    ['scan', 'Начало поездки', [
      ['start', 'Как начать поездку по QR?', 'Отсканируйте код на раме и выберите тариф. Если вы уже вошли, сразу откроется таймер. Если сайт попросит войти, выбранный тариф сохранится.', '/booking/new', 'Открыть сканер', 'первый раз кьюар qr-код'],
      ['scan', 'Что делать, если QR не считывается?', 'Введите номер с рамы и нажмите «Найти велосипед». Можно также загрузить фотографию QR-кода в сканере.', '/booking/new?mode=number', 'Ввести номер с рамы', 'камера разрешение фото фотография кьюар работает плохо номер рамы'],
      ['payment', 'Можно ли оплатить прокат на сайте?', 'До начала поездки вы увидите стоимость тарифа. Онлайн-оплата пока недоступна.', '/pricing', 'Посмотреть тарифы', 'карта оплата цена тенге деньги'],
    ]],
    ['calendar', 'Бронь на время', [
      ['schedule', 'На сколько дней вперёд можно забронировать?', canSchedule ? `Выберите дату на ближайшие ${bookingDays} дн. и время выдачи. Доступная длительность проката — ${rentalDurations.join(', ')} ч.` : catalogUnavailable ? 'Доступные даты и тарифы можно проверить после восстановления связи.' : 'Бронирование на время пока недоступно.', ...schedule, 'календарь завтра время свободные часы'],
      ...(canSchedule && bookingGroupLimit > 1 ? [group] : []),
      ['ticket', 'Что показать при выдаче?', 'В кабинете откройте «Билет с QR» для нужной брони и нажмите «Показать крупно». Покажите код сотруднику на станции. Кнопка «Скачать QR-билет» сохранит картинку для показа без связи.', '/account', 'Открыть кабинет', 'талон билет получить выдача сотрудник'],
      ['change', 'Как перенести или отменить бронь?', 'До начала брони откройте билет в кабинете. Нажмите «Перенести бронь», чтобы выбрать другой свободный интервал, или «Отменить бронь», чтобы отказаться от поездки.', '/account', 'Перейти к броням', 'опоздал отказаться передвинуть изменить другое время'],
    ]],
    ['pin', 'Поездка и возврат', [
      ['return', 'Где вернуть велосипед?', 'Верните велосипед на станцию выдачи. На экране поездки есть название станции, ориентиры и карта. В окне «Маршрут до станции» можно открыть навигатор или скачать картинку с адресом и координатами.', '/stations', 'Посмотреть карту', 'парковка парковать сдать где оставлять'],
      ['finish', 'Как завершить поездку и записать пробег?', 'Для поездки по QR вернитесь на станцию выдачи, нажмите «Завершить поездку» и подтвердите возврат. При желании укажите километры. Если вы получили велосипед по брони на время, возврат оформляет сотрудник.', '/account', 'Открыть кабинет', 'закончить выезд остановить таймер километраж'],
      ['offline', 'Что делать, если пропадёт интернет?', 'На экране поездки нажмите «Сохранить для офлайна». В этой вкладке останутся станция возврата, координаты и время окончания тарифа. Для подтверждения возврата нужна связь либо сотрудник на станции.', '/account', 'Открыть поездку в кабинете', 'офлайн сеть без интернета нет связи'],
      ['issue', 'Что делать, если у велосипеда неисправность?', 'Остановитесь в безопасном месте. На экране поездки откройте «Сообщить о неисправности» и опишите проблему с велосипедом. Если продолжать ехать небезопасно, обратитесь к сотруднику станции выдачи.', '/account', 'Открыть поездку в кабинете', 'сломался тормоза цепь колесо проблема'],
    ]],
  ];
}

export function faq(params, { catalogUnavailable = false } = {}) {
  const selected = params.get('question');
  return `<section class="container page help-page">
    <header class="help-heading"><div><h1>Вопросы о прокате</h1><p>От первого сканирования до возврата на станцию.</p></div>
      <div class="help-search" role="search" aria-label="Вопросы о прокате">
        <label for="help-search">Найти ответ</label>
        <div class="help-search-field">${icon('search')}<input id="help-search" type="search" autocomplete="off" placeholder="Например, не работает QR" maxlength="100">
          <button type="button" class="help-clear" data-help-clear aria-label="Очистить поиск" hidden>${icon('close')}</button></div>
        <p class="sr-only" role="status" data-help-count></p>
      </div>
    </header>
    <div class="help-layout"><div class="faq">
      ${helpGroups(catalogUnavailable).map(([symbol, title, questions]) => `<section class="card faq-group" data-help-group>
        <h2><span>${icon(symbol)}</span>${title}</h2>
        ${questions.map(([key, question, answer, link, action, terms]) => `<details data-help-terms="${escapeHtml(terms)}"${selected === key ? ' open data-help-target' : ''}><summary>${question}</summary>
          <div class="faq-answer"><p>${escapeHtml(answer)}</p><a href="${escapeHtml(link)}">${action} ${icon('arrow')}</a></div>
        </details>`).join('')}
      </section>`).join('')}
      <section class="card help-empty" data-help-empty hidden><h2>Ответ не найден</h2><p>Попробуйте короткий запрос, например «возврат», «бронь» или «QR».</p>
        <button type="button" class="button button-outline" data-help-clear>Показать все вопросы</button></section>
    </div>
    <aside class="help-side">
      <div class="card faq-hours"><div class="faq-hours-copy"><h2>${icon('clock')} Часы работы станций</h2>
        ${catalogUnavailable || !openingHours ? '<p>Уточняются</p>' : `<strong>${escapeHtml(openingHours)}</strong><p>Ежедневно, по времени Астаны</p>`}
        <a class="button button-primary" href="/stations">${icon('map')} Карта станций</a>
      </div></div>
      <div class="card help-links"><h2>Быстрые действия</h2>
        <a href="/booking/new?mode=number">${icon('scan')} Ввести номер велосипеда ${icon('arrow')}</a>
        <a href="/account">${icon('calendar')} Открыть мои брони ${icon('arrow')}</a>
      </div>
    </aside></div>
  </section>`;
}

const words = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').match(/[\p{L}\p{N}]+/gu) ?? [];
const searchWords = value => words(value).filter(word => !['что', 'как', 'по', 'на', 'или', 'и', 'если', 'не', 'где'].includes(word));

export function mountFaq(main) {
  const field = main.querySelector('#help-search');
  if (!field) return;
  const groups = Array.from(main.querySelectorAll('[data-help-group]'), group => ({
    group,
    topics: Array.from(group.querySelectorAll('details'), topic => ({
      topic, terms: words(`${group.querySelector('h2').textContent} ${topic.textContent} ${topic.dataset.helpTerms}`),
    })),
  }));
  const clear = main.querySelector('.help-clear');
  const count = main.querySelector('[data-help-count]');
  const empty = main.querySelector('[data-help-empty]');
  field.addEventListener('input', filter);
  for (const button of main.querySelectorAll('[data-help-clear]')) {
    button.addEventListener('click', () => {
      field.value = '';
      filter();
      field.focus();
    });
  }
  function filter() {
    const query = searchWords(field.value);
    let matches = 0;
    for (const { group, topics } of groups) {
      let visible = 0;
      for (const { topic, terms } of topics) {
        topic.hidden = !query.every(word => terms.some(term => term.startsWith(word)));
        if (!topic.hidden) visible++;
      }
      group.hidden = visible === 0;
      matches += visible;
    }
    clear.hidden = !field.value;
    empty.hidden = matches > 0;
    count.textContent = !query.length ? 'Показаны все вопросы.' : matches ? `Найдено ответов: ${matches}.` : 'Ответ не найден.';
  }
}
