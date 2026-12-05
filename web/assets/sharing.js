export async function shareOrCopy(payload, clipboardText) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(clipboardText);
    return 'copied';
  } catch {
    return 'manual';
  }
}
