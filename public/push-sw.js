// Freezer reminders sent by the Worker (worker/push.ts). The generated service worker loads this
// file with importScripts. Every push shows a notification: Safari revokes permission otherwise.

const fallbackUrl = "/weekmenu";

function readNotice(event) {
  try {
    const notice = event.data?.json();
    if (notice && typeof notice.title === "string") return notice;
  } catch {
    // Not JSON: show the generic reminder below.
  }
  return { title: "Recepten", body: "Kijk even op het weekmenu.", url: fallbackUrl, tag: "menu" };
}

/** Only paths of this app; anything else opens the week menu. */
function safePath(url) {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//")
    ? url
    : fallbackUrl;
}

self.addEventListener("push", (event) => {
  const notice = readNotice(event);
  const shown = self.registration.showNotification(notice.title, {
    body: notice.body,
    tag: notice.tag,
    icon: "/icons/pwa-192x192.png",
    data: { url: safePath(notice.url) },
  });
  // The icon badge clears when the week menu opens. iOS Home Screen apps and desktop Chromium
  // support it; Android shows its own dot for an unread notification instead.
  const badge =
    notice.badge && typeof self.navigator?.setAppBadge === "function"
      ? self.navigator.setAppBadge(1).catch(() => {})
      : null;
  event.waitUntil(Promise.all([shown, badge]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(safePath(event.notification.data?.url), self.location.origin).href;
  event.waitUntil(openApp(url));
});

async function openApp(url) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
  if (open) {
    const focused = await open.focus();
    const navigated = await (focused ?? open).navigate?.(url).catch(() => null);
    if (navigated) return navigated;
  }
  return self.clients.openWindow(url);
}
