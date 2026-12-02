import { expect, test } from "@playwright/test"

const email = process.env.E2E_LOGIN_EMAIL
const password = process.env.E2E_LOGIN_PASSWORD

test("keeps the user authenticated on the protected page after reload", async ({ page }) => {
  test.skip(!email || !password, "Set E2E_LOGIN_EMAIL and E2E_LOGIN_PASSWORD to run this test.")

  const protectedPath = process.env.E2E_PROTECTED_PATH || "/appointments"
  const expected = new URL(protectedPath, "http://localhost")
  const remainsOnProtectedPage = (url: URL) =>
    url.pathname === expected.pathname && url.search === expected.search

  await page.goto(protectedPath)
  await expect(page).toHaveURL(/\/login\?next=/)

  await page.getByLabel(/Email/).fill(email!)
  await page.getByLabel(/Password/).fill(password!)
  await page.getByRole("button", { name: "Sign in" }).click()

  await expect(page).toHaveURL(remainsOnProtectedPage)
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()

  await page.reload()
  await expect(page).toHaveURL(remainsOnProtectedPage)
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
})
