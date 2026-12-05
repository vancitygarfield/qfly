const draftKey = 'velostation-booking-draft';
export const bookingPath = /^\/booking\/([a-f0-9-]{36})$/;

export function clearDraft() {
  try { sessionStorage.removeItem(draftKey); } catch { /* Booking still works with storage disabled. */ }
}

export function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(draftKey)) ?? {}; } catch { return {}; }
}

export function saveDraft(data) {
  try { sessionStorage.setItem(draftKey, JSON.stringify(data)); } catch { /* Keep the current selection on the page. */ }
}
