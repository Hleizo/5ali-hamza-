import { sandbox } from "../backend/tests/sandbox.mjs";
export async function signIn(page, url, server) {
  if (!server) server = await sandbox(url);
  await page.route(/\/(api|auth)\//, async (route) => {
    const r = route.request(),
      src = new URL(r.url());
    const response = await route.fetch({
      url: server.url + src.pathname + src.search,
      headers: { ...(await r.allHeaders()), origin: url },
    });
    await route.fulfill({ response });
  });
  await page.goto(url);
  await page.locator("[name=email]").fill("test@example.org");
  await page.locator("[name=password]").fill("fixture");
  await page
    .locator("form button[type=submit],form button.primary")
    .last()
    .click();
  await page.locator('[name="اسم المالك"]').waitFor();
  return server;
}
export async function loggedOut(page) {
  await page.route(/\/(api|auth)\//, (route) =>
    route.request().url().endsWith("/auth/status")
      ? route.fulfill({ json: { hasSession: false } })
      : route.fulfill({ status: 401 }),
  );
}
