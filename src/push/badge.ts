/** Clears the app icon badge a freezer reminder set (public/push-sw.js), where supported. */
export function clearReminderBadge() {
  if ("clearAppBadge" in navigator) void navigator.clearAppBadge().catch(() => {});
}
