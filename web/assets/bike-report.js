import { bikeById, bikePath, formatDateTime } from './rentals.js';
import { bikeReportReasons, reportHistoryQuery, reportNoteLimit, reportPageSize, reportStates, staffReportStates } from './bike-report-data.js';
import { escapeHtml, icon, intro } from './views.js';
import { staffBikePath } from './fleet-status.js';

function reportDetails(report, includeReason = true) {
  return `${includeReason ? `<strong>${escapeHtml(bikeReportReasons[report.reason])}</strong>` : ''}
    ${report.note ? `<p class="bike-report-note">${escapeHtml(report.note)}</p>` : ''}
    <small>Отправлено <time datetime="${new Date(report.createdAt).toISOString()}">${formatDateTime(report.createdAt)}</time> по Астане</small>`;
}

export function bikeReportView(bike, bookingId, result, staff) {
  const back = bookingId ? '/booking/' + encodeURIComponent(bookingId) : bike ? bikePath(bike.id) : '/booking/new';
  const report = result?.report;
  const confirmed = report && report.closedAt == null;
  const resolution = report?.repairStartedAt != null ? 'Велосипед передан в ремонт' : 'Сообщение проверено';
  const subtitle = bike ? (result.supported && !confirmed ? 'Сообщение увидят сотрудники проката.' : '')
    : 'Введите номер велосипеда или отсканируйте QR на раме.';
  return `<section class="container page narrow">
    <a class="back-link ride-back" href="${escapeHtml(back)}">${icon('arrow')} ${bookingId ? 'К поездке' : 'К велосипеду'}</a>
    ${intro('Сообщить о неисправности', subtitle)}
    ${bike ? `<div class="card form-card form-grid bike-report-card">
      <header class="bike-report-target"><span class="feature-icon">${icon('tool')}</span><div><h2>${escapeHtml(bike.id.toUpperCase())}</h2>
        <p>${escapeHtml(bike.station.name)}</p></div></header>
      ${report ? `<section class="bike-report-result" tabindex="-1"${confirmed ? ' data-bike-report-confirm role="status"' : ''}>
        <h3>${confirmed ? 'Сообщение принято' : resolution}</h3>${reportDetails(report)}
        ${confirmed ? `<p>${report.assignedAt != null ? 'Сотрудник взял обращение в работу.' : 'Ожидает проверки сотрудником.'}</p>`
          : `<small>Отмечено ${formatDateTime(report.closedAt)} по Астане</small>`}
        <a href="${staff ? '/staff/reports' : '/account/reports'}">${staff ? 'Обращения по парку' : 'Мои обращения'} ${icon('arrow')}</a></section>` : ''}
      ${!result.supported ? '<p class="fleet-note">Сообщения пока недоступны. Обратитесь к сотруднику на станции.</p>' : confirmed ? '' :
        `<form data-action="sendBikeReport" class="form-grid">
          <input type="hidden" name="bikeId" value="${escapeHtml(bike.id)}">
          <input type="hidden" name="bookingId" value="${escapeHtml(bookingId)}">
          <label>Что нужно проверить
            <select name="reason" required><option value="">Выберите неисправность</option>
              ${Object.entries(bikeReportReasons).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}
            </select></label>
          <label>Подробности <small>Необязательно</small>
            <textarea name="note" rows="3" maxlength="${reportNoteLimit}" placeholder="Например, спускает заднее колесо"></textarea></label>
          <button type="submit" class="button button-dark">Отправить сообщение</button>
          <p class="form-message" role="status"></p>
        </form>`}
    </div>` : '<a class="button button-dark" href="/booking/new">К QR-сканеру</a>'}
  </section>`;
}

function reportedRepairForm(report) {
  return `<details class="report-repair-form">
    <summary>${icon('tool')} В ремонт <i class="history-chevron" aria-hidden="true"></i></summary>
    <form class="form-grid" data-action="repairReportedBike">
      <input type="hidden" name="id" value="${escapeHtml(report.id)}">
      <label>Описание для журнала ремонта
        <textarea name="note" rows="3" maxlength="${reportNoteLimit}">${escapeHtml(report.note || bikeReportReasons[report.reason])}</textarea></label>
      <p>Велосипед исключается из аренды. Если ремонт уже открыт, обращение будет связано с ним.</p>
      <button type="submit" class="button button-dark">Отправить в ремонт</button>
      <p class="form-message" role="status"></p>
    </form></details>`;
}

function reportAssignmentForm(report, action) {
  const label = { claim: 'Взять в работу', release: 'Вернуть в очередь', transfer: 'Подтвердить передачу' }[action];
  return `<form data-action="updateReportAssignment" class="report-assignment-form">
    <input type="hidden" name="id" value="${escapeHtml(report.id)}">
    <input type="hidden" name="action" value="${action}">
    <input type="hidden" name="expected" value="${escapeHtml(report.assignmentRevision)}">
    <button type="submit" class="button ${action === 'release' ? 'button-outline' : 'button-dark'}">${label}</button>
    <p class="form-message" role="status" tabindex="-1"></p>
    <button type="button" class="button button-outline report-reload" data-retry>${icon('refresh')} Обновить очередь</button>
  </form>`;
}

function reportRow(report, { staff, staffId, canAssign }) {
  const bike = bikeById(report.bikeId);
  const reviewed = report.closedAt != null;
  const sentToRepair = report.repairStartedAt != null;
  const assigned = report.assignedAt != null;
  const own = Boolean(report.assignedTo && report.assignedTo === staffId);
  const canReview = staff && !reviewed && (!canAssign || !report.assignedTo || own);
  const takeover = canAssign && !reviewed && report.assignedTo && !own;
  const card = staff ? staffBikePath(report.bikeId, sentToRepair ? { repair: '1' } : undefined) : bike && bikePath(bike.id);
  const cardLabel = staff ? sentToRepair ? 'История ремонтов' : 'Карточка велосипеда' : 'К велосипеду';
  const links = (card ? `<a class="button button-outline" href="${escapeHtml(card)}">${cardLabel}</a>` : '') +
    (!staff && report.bookingId ? `<a class="button button-outline" href="/booking/${encodeURIComponent(report.bookingId)}">Открыть поездку</a>` : '');
  const assignment = staff && canAssign && !reviewed && !takeover ? reportAssignmentForm(report, own ? 'release' : 'claim') : '';
  const close = canReview ? `<form data-action="closeBikeReport">
    <input type="hidden" name="id" value="${escapeHtml(report.id)}">
    <button type="submit" class="button ${canAssign && !own ? 'button-outline' : 'button-dark'}">Отметить проверенным</button>
    <p class="form-message" role="status"></p>
  </form>` : '';
  return `<li class="card bike-report-row" data-report-id="${escapeHtml(report.id)}" data-report-phase="${sentToRepair ? 'repair' : reviewed ? 'reviewed' : assigned ? 'assigned' : 'new'}">
    <header><div><h2>${escapeHtml(bikeReportReasons[report.reason] || 'Неисправность')}</h2>
      <p>${escapeHtml(report.bikeId.toUpperCase())}${staff && bike ? ' · ' + escapeHtml(bike.station.name) : ''}</p></div>
      <span class="badge ${sentToRepair ? 'report-sent-repair' : reviewed ? 'ready' : assigned ? 'report-in-work' : 'later'}">${sentToRepair
        ? 'Передано в ремонт' : reviewed ? 'Проверено' : assigned ? 'В работе' : staff ? 'К проверке' : 'На проверке'}</span></header>
    <div class="bike-report-facts">
      <div class="bike-report-summary">${reportDetails(report, false)}
        ${reviewed ? `<small>${sentToRepair ? 'Передано в ремонт' : 'Проверено'} ${formatDateTime(report.closedAt)} по Астане</small>` : ''}</div>
      ${staff && canAssign && assigned ? `<p class="report-assignee">${icon('user')}
      <span><strong>${own && !reviewed ? 'У меня в работе' : 'Исполнитель · ' + escapeHtml(report.assignedName || 'Сотрудник')}</strong>
        <small>С ${formatDateTime(report.assignedAt)} по Астане</small></span></p>` : ''}
    </div>
    ${links || close || assignment ? `<div class="record-actions">${own ? close + assignment : assignment + close}${links}</div>` : ''}
    ${takeover ? `<details class="report-transfer-form">
      <summary>${icon('refresh')} Передать себе <i class="history-chevron" aria-hidden="true"></i></summary>
      <p>После передачи вы сможете проверить обращение или отправить велосипед в ремонт.</p>
      ${reportAssignmentForm(report, 'transfer')}</details>` : ''}
    ${canReview && bike && report.repairStartedAt === null ? reportedRepairForm(report) : ''}
  </li>`;
}

function reportBikeFilter(bikeId, state, allBikes) {
  return `<form class="report-bike-filter" data-action="filterBikeReports" role="search" aria-label="Обращения по велосипеду">
    <input type="hidden" name="state" value="${escapeHtml(state)}">
    <div><label for="report-bike-filter">Номер велосипеда</label><input id="report-bike-filter" name="bike" type="search" maxlength="64"
      autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Например, BAITEREK-CITY-01" value="${escapeHtml(bikeId?.toUpperCase())}" required></div>
    <button class="button button-dark" type="submit" aria-label="Найти обращения">${icon('search')} <span>Найти<span class="report-bike-search-wide"> обращения</span></span></button>
    ${bikeId ? `<a class="report-clear-bike" href="${escapeHtml(allBikes)}">Все велосипеды</a>` : ''}
    <p class="form-message" role="status" tabindex="-1"></p>
  </form>`;
}

export function bikeReportHistoryView(filters, { reports = [], supported, legacy, canAssign, visibleState }, { staff, staffId, notice } = {}) {
  const { bikeId, cursor } = filters;
  const state = visibleState ?? filters.state;
  const base = staff ? '/staff/reports' : '/account/reports';
  const link = (options) => base + '?' + reportHistoryQuery({ ...filters, cursor: null, ...options });
  const back = staff ? '/staff/bikes' + (bikeId ? '?' + new URLSearchParams({ q: bikeId }) : '') : '/account';
  const backLabel = staff ? bikeId ? 'К карточке велосипеда' : 'К велосипедам' : 'Личный кабинет';
  const visible = legacy ? reports : reports.slice(0, reportPageSize);
  const last = visible.at(-1);
  const older = !legacy && reports.length > reportPageSize && link({ cursor: { time: last.createdAt, id: last.id } });
  const empty = cursor ? 'На этой странице обращений нет.' : state === 'mine' ? 'У вас нет обращений в работе.'
    : state === 'unassigned' ? 'Открытых обращений без исполнителя нет.' : state === 'open' ? 'Открытых сообщений пока нет.'
    : state === 'reviewed' ? 'Проверенных сообщений пока нет.' : bikeId ? 'Сообщений об этом велосипеде пока нет.' : 'Обращений пока нет.';
  const backLink = `<a class="back-link ride-back" href="${escapeHtml(back)}">${icon('arrow')} ${backLabel}</a>`;
  return `<section class="container ${staff ? 'ops-page staff-reports' : 'page customer-reports'} bike-reports-page">
    ${staff ? `<header class="ops-shift-head reports-head">${backLink}<div class="ops-title ops-shift-title"><div><h1>Сообщения о неисправностях</h1>
        <p>${bikeId ? 'Обращения по велосипеду ' + escapeHtml(bikeId.toUpperCase()) : 'Проверяйте обращения и назначайте ответственного.'}</p></div>
      <button type="button" class="button button-outline" data-retry aria-label="Обновить">${icon('refresh')} <span>Обновить</span></button></div></header>` :
      backLink + intro('Мои обращения', 'Сообщения о велосипедах и их статус.')}
    ${notice ? `<p class="ops-notice" tabindex="-1" data-report-notice role="status">${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    ${supported || staff ? `<div class="${staff ? 'ops-panel report-controls' : ''}"><nav class="report-filters" aria-label="Статус обращения">
      ${Object.entries(staff && canAssign ? staffReportStates : reportStates).map(([key, title]) => `<a class="button button-outline" href="${escapeHtml(link({ state: key }))}"${state === key ? ' aria-current="page"' : ''}>${!staff && key === 'open' ? 'На проверке' : title}</a>`).join('')}
      </nav>${staff ? reportBikeFilter(bikeId, state, link({ bikeId: null })) : ''}</div>` : ''}
    ${supported && staff && visible.length ? `<p class="report-visible-count">Обращений на странице · ${visible.length}</p>` : ''}
    ${!supported ? '<p class="card empty">История обращений пока недоступна.</p>' : !visible.length ? `<div class="card empty"><p>${empty}</p>
      ${!staff && state === 'all' && !cursor ? `<a class="button button-dark" href="/booking/new">${icon('scan')} Найти велосипед по QR</a>` : ''}</div>` :
      `<ul class="record-list bike-report-list">${visible.map(report => reportRow(report, { staff, staffId, canAssign })).join('')}</ul>`}
    ${legacy && reports.length === 100 ? '<p class="fleet-note">Показаны последние 100 сообщений.</p>' : ''}
    ${cursor || older ? `<nav class="report-page-nav" aria-label="Страницы обращений">
      ${cursor ? `<a class="button button-outline" href="${escapeHtml(link())}">К новым</a>` : ''}
      ${older ? `<a class="button button-dark" href="${escapeHtml(older)}">Более ранние ${icon('arrow')}</a>` : ''}</nav>` : ''}
  </section>`;
}
