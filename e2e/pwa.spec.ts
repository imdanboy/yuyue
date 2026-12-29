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

test("navigation keeps its label while the destination is loading", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3210",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.route((url) => new URL(url).pathname === "/login", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });

  await page.goto("/invite/feedback-test");
  await page.getByRole("link", { name: /로그인으로/ }).click();
  await expect(page.locator(".navigation-link-content[aria-busy='true']")).toBeVisible();
  await expect(page.getByRole("link", { name: /로그인으로/ })).toBeVisible();
  await context.close();
});

test("login requests an email code without enabling public signup", async ({ page }) => {
  let requestBody: { email?: string; create_user?: boolean } | undefined;
  await page.setViewportSize({ width: 390, height: 844 });

  await page.route("**/auth/v1/otp**", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await page.goto("/login");
  await page.getByLabel("초대받은 이메일").fill("student@example.com");
  await page.getByRole("button", { name: "로그인 코드 받기" }).click();

  const codeInput = page.getByLabel("8자리 로그인 코드");
  await expect(codeInput).toBeVisible();
  await expect(codeInput).toHaveAttribute("autocomplete", "one-time-code");
  await expect(codeInput).toHaveAttribute("maxlength", "8");
  await expect(page.getByText("student@example.com", { exact: false })).toBeVisible();
  await expect(page.getByText("메일의 링크를 여는 대신 코드를 이 앱에 입력하면 바로 로그인됩니다.")).toBeVisible();
  const loginButton = await page.getByRole("button", { name: "로그인" }).boundingBox();
  const codeField = await codeInput.boundingBox();
  expect(loginButton?.width).toBeGreaterThan(280);
  expect(loginButton?.width).toBe(codeField?.width);
  await expect(codeInput).toHaveCSS("font-size", "16px");
  expect(requestBody?.email).toBe("student@example.com");
  expect(requestBody?.create_user).toBe(false);
});

test("login restores the code step after a reload and can resend without storing the code", async ({ page }) => {
  let requestCount = 0;
  await page.route("**/auth/v1/otp**", async (route) => {
    requestCount += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await page.goto("/login");
  await page.getByLabel("초대받은 이메일").fill("student@example.com");
  await page.getByRole("button", { name: "로그인 코드 받기" }).click();
  await expect(page.getByLabel("8자리 로그인 코드")).toBeVisible();
  await page.getByLabel("8자리 로그인 코드").fill("12345678");

  await page.reload();

  const codeInput = page.getByLabel("8자리 로그인 코드");
  await expect(codeInput).toBeVisible();
  await expect(codeInput).toHaveValue("");
  expect(await page.evaluate(() => window.sessionStorage.getItem("yuyue.login.email"))).toBe("student@example.com");
  expect(await page.evaluate(() => window.sessionStorage.getItem("yuyue.login.code-step"))).toBe("true");
  expect(await page.evaluate(() => Object.keys(window.sessionStorage).some((key) => key.toLowerCase().includes("code") && key !== "yuyue.login.code-step"))).toBe(false);

  await page.getByRole("button", { name: "코드 다시 받기" }).click();
  await expect(page.getByRole("status")).toHaveText("새 로그인 코드를 보냈습니다. 이메일을 확인해 주세요.");
  expect(requestCount).toBe(2);
});

test("login verifies the email code in the current app context", async ({ page }) => {
  let verificationBody: { email?: string; token?: string; type?: string } | undefined;
  const testCode = Array.from({ length: 8 }, (_, index) => String((index + 2) % 10)).join("");

  await page.route("**/auth/v1/otp**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.route("**/auth/v1/verify**", async (route) => {
    verificationBody = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: "otp_expired", message: "Invalid or expired OTP" }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("초대받은 이메일").fill("student@example.com");
  await page.getByRole("button", { name: "로그인 코드 받기" }).click();
  await page.getByLabel("8자리 로그인 코드").fill(testCode);
  await page.getByRole("button", { name: "로그인" }).click();

  await expect(page.getByRole("status")).toHaveText("코드가 올바르지 않거나 만료되었습니다. 새 코드를 요청해 주세요.");
  await expect(page.getByLabel("8자리 로그인 코드")).toHaveValue(testCode);
  expect(verificationBody).toMatchObject({ email: "student@example.com", token: testCode, type: "email" });
});

test("private settings page redirects unauthenticated visitors", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);
});

test("teacher class list requires an active admin", async ({ page }) => {
  await page.goto("/admin/classes");
  await expect(page).toHaveURL(/\/login/);
});

test("student home, reservations, and monthly requests require a session", async ({ page }) => {
  for (const route of ["/", "/me/reservations", "/me/reservations/list", "/request"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login/);
  }
});

test("login layout fits a narrow mobile viewport without a dead-end home link", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/login");

  const widths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  await expect(page.getByRole("link", { name: /홈으로/ })).toHaveCount(0);
});

test("push subscription API rejects malformed endpoints", async ({ request }) => {
  const response = await request.post("/api/push/subscriptions", {
    data: { endpoint: "http://not-a-push-service.invalid", keys: { p256dh: "bad", auth: "bad" } },
  });
  expect(response.status()).toBe(400);
});
