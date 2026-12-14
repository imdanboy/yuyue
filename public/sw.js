const FALLBACK_URL = "/";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Keep authenticated pages network-only; this worker intentionally does not
// cache private booking data or promise offline access.
self.addEventListener("fetch", (event) => {
  if (event.request.method === "GET" && new URL(event.request.url).origin === self.location.origin) {
    event.respondWith(fetch(event.request));
  }
});

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data?.text() ?? "" };
  }

  const title = typeof message.title === "string" ? message.title : "yuyue 알림";
  const options = {
    body: typeof message.body === "string" ? message.body : "새 알림이 있습니다.",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: typeof message.tag === "string" ? message.tag : undefined,
    data: { url: typeof message.url === "string" ? message.url : FALLBACK_URL },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requestedUrl = event.notification.data?.url;
  const targetUrl = new URL(
    typeof requestedUrl === "string" && requestedUrl.startsWith("/") ? requestedUrl : FALLBACK_URL,
    self.location.origin,
  ).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        return existing.navigate(targetUrl).then(() => existing.focus());
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
