export const odometerStoragePrefix = 'velostation-odometer:';
export const reminderStoragePrefix = 'velostation-ride-reminder:';

function clear(prefix, id) {
  try {
    if (id) sessionStorage.removeItem(prefix + id);
    else for (const key of Object.keys(sessionStorage)) if (key.startsWith(prefix)) sessionStorage.removeItem(key);
  } catch { /* The tab can continue with the live data. */ }
}

export const clearRideOdometer = id => clear(odometerStoragePrefix, id);
export const clearRideReminder = id => clear(reminderStoragePrefix, id);
