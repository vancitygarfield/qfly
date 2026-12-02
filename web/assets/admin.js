import { accountMenu } from './account.js';
import { bookingRows, staffActions } from './booking.js';
import { bookingState, stations } from './rentals.js';
import { intro } from './views.js';

export function adminView(user, bookings) {
  const live = bookings.filter((booking) => ['booked', 'picked_up'].includes(bookingState(booking)));
  return `<section class="container page">
    ${intro('Выдача и возврат', 'Управление активными бронями на станциях велопроката. Выдача открывается за 15 минут до начала.')}
    ${accountMenu(user)}
    <div class="staff-metrics">
      <div class="card"><strong>${stations.length}</strong> Станций</div>
      <div class="card"><strong>${live.filter((booking) => booking.status === 'booked').length}</strong> Ожидают выдачи</div>
      <div class="card"><strong>${live.filter((booking) => booking.status === 'picked_up').length}</strong> В прокате</div>
    </div>
    ${live.length ? bookingRows(live, staffActions) : '<div class="card empty"><h2>Активных броней пока нет</h2></div>'}
  </section>`;
}
