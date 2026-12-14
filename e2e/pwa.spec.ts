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

test("login requests an email code without enabling public signup", async ({ page }) => {
  let requestBody: { email?: string; create_user?: boolean } | undefined;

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
  await expect(page.getByText("메일의 링크를 여는 대신, 코드를 이 앱에 입력해 주세요.")).toBeVisible();
  expect(requestBody?.email).toBe("student@example.com");
  expect(requestBody?.create_user).toBe(false);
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
  await expect(page.getByLabel("8자리 로그인 코드")).toHaveValue("");
  expect(verificationBody).toMatchObject({ email: "student@example.com", token: testCode, type: "email" });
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
