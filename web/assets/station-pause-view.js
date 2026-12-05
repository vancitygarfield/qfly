import { formatDateTime } from './rentals.js';

export const pauseUntilLabel = ({ until }) => 'Пауза проката до ' + formatDateTime(until);
export const pauseMessage = pause => pauseUntilLabel(pause) + (pause.reason ? ' · ' + pause.reason : '');
