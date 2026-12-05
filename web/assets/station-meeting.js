import { escapeHtml, icon } from './views.js';

export const meetingNote = station => typeof station?.meeting_note === 'string' ? station.meeting_note.trim() : '';

export function stationMeeting(station, live = false) {
  const note = meetingNote(station);
  if (!note && !live) return '';
  return `<div class="station-meeting"${live ? ' data-station-meeting' : ''}${note ? '' : ' hidden'}>
    ${icon('pin')}<div><strong>Как найти станцию</strong><p>${escapeHtml(note)}</p></div>
  </div>`;
}
