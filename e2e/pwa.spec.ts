import { expect, test } from "@playwright/test";

test("PWA manifest exposes install metadata and icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();

  const manifest = await response.json();
  expect(manifest.name).toContain("yuyue");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ src: "/icons/icon-192.png", sizes: "192x192" }),
      expect.objectContaining({ src: "/icons/icon-512.png", sizes: "512x512" }),
    ]),
  );
});

test("service worker registers from the public app shell", async ({ page }) => {
  await page.goto("/login");
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/");
    return registration?.active?.scriptURL.endsWith("/sw.js") ?? false;
  });
});

test("private settings page redirects unauthenticated visitors", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);
});

test("push subscription API rejects malformed endpoints", async ({ request }) => {
  const response = await request.post("/api/push/subscriptions", {
    data: { endpoint: "http://not-a-push-service.invalid", keys: { p256dh: "bad", auth: "bad" } },
  });
  expect(response.status()).toBe(400);
});
