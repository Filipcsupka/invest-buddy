import { expect, test } from "@playwright/test";

test("signs in the local owner account", async ({ page, context }) => {
  const email = process.env.E2E_OWNER_EMAIL;
  const password = process.env.E2E_OWNER_PASSWORD;
  expect(email).toBeTruthy();
  expect(password).toBeTruthy();
  const origin = new URL(test.info().project.use.baseURL as string).origin;
  const response = await page.request.post(`${origin}/api/auth/sign-in/email`, {
    headers: { origin },
    data: { email, password, callbackURL: "/en/dashboard" },
  });
  expect(response.status()).toBe(200);
  await context.addCookies([{ name: "ib_signed_in", value: "1", url: origin }]);
  await page.goto("/en/dashboard");
  await expect(page.locator('nav[data-audience="owner"]').first()).toBeVisible();
  await context.storageState({ path: "test-results/owner.json" });
});
