import { expect, test, type Page } from "@playwright/test";

/**
 * The core journey, in a real browser, on the offline engine:
 * create a prep space from pasted notes → kit builds → review a flashcard → take a quiz → mock interview.
 */

const NOTES = `# React

React uses a virtual DOM to reconcile changes efficiently between renders.
**useEffect** — runs after render; its dependency array controls when it re-runs.
**useMemo** — caches the result of an expensive calculation between renders.
**useCallback** — returns a memoized callback that only changes when its dependencies change.
**useRef** — holds a mutable value that does not trigger a re-render when it changes.
Avoid calling hooks inside loops or conditions, because React relies on call order.

# JavaScript

The event loop processes the call stack, then microtasks such as promises, then macrotasks like setTimeout.
**Closure** — a function that remembers the variables from the scope where it was created.
**Promise** — an object representing a value that may be available now, later or never.
Hoisting moves declarations to the top of their scope before code runs.`;

let counter = 0;
const uniqueEmail = (name: string) => `${name}-${Date.now()}-${counter++}@example.com`;

/** Sign in with the test-only email form (enabled by AUTH_TEST_LOGIN in playwright.config.ts). */
async function signIn(page: Page, email: string, next = "/dashboard") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === next);
}

async function createSpace(page: Page, title = "Frontend notes") {
  await page.goto("/prep/new");
  await page.getByRole("button", { name: /Interview/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Role").fill("Frontend Developer");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByPlaceholder(/Title/).fill(title);
  await page.getByPlaceholder(/Paste a job description/).fill(NOTES);
  await page.getByRole("button", { name: "Build my study kit" }).click();

  await page.waitForURL(/\/prep\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  // generation runs in the background; the page refreshes itself when the kit is ready
  await expect(page.getByRole("navigation", { name: "Prep Space sections" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Your kit is ready|Building|Generating/i)).toHaveCount(0, { timeout: 60_000 });
  return id;
}

test("create a prep space and study with it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const id = await createSpace(page);

  await test.step("learn page shows the topics from the notes", async () => {
    await page.goto(`/prep/${id}/learn`);
    await expect(page.getByRole("heading", { name: "React" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "JavaScript" }).first()).toBeVisible();
  });

  await test.step("review a flashcard", async () => {
    await page.goto(`/prep/${id}/flashcards`);
    await page.getByRole("button", { name: "Show answer" }).click();
    const good = page.getByRole("button", { name: /^Good/ });
    await expect(good).toBeEnabled();
    const review = page.waitForResponse((r) => r.url().includes("/review") && r.request().method() === "POST");
    await good.click();
    expect((await review).ok()).toBe(true);
    await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();

    // skip, then step back through what you've done
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(page.getByText("You skipped this card. It comes back at the end.")).toBeVisible();
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(page.getByText(/You rated this Good/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    // back at the live card: you can answer again
    await expect(page.getByRole("button", { name: "Show answer" })).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText("You skipped this card. It comes back at the end.")).toBeVisible();
  });

  await test.step("take a quiz to the results screen", async () => {
    await page.goto(`/prep/${id}/quiz`);
    await page.getByRole("button", { name: "Start quiz" }).click();
    await page.waitForURL(/\/quiz\/[0-9a-f-]{36}$/);

    for (let i = 0; i < 40; i++) {
      const results = page.getByRole("button", { name: "See results" });
      const next = page.getByRole("button", { name: "Next question" });
      if (await results.isVisible()) {
        await results.click();
        break;
      }
      if (await next.isVisible()) {
        await next.click();
        continue;
      }
      const radios = page.getByRole("radio");
      if (await radios.count()) await radios.first().click();
      else await page.getByLabel("Your answer").fill("It caches values between renders");
      await page.getByRole("button", { name: /^(Check|Submit answer)$/ }).click();
      await expect(next.or(results)).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "New quiz" })).toBeVisible();
  });

  await test.step("answer a mock interview question", async () => {
    await page.goto(`/prep/${id}/mock`);
    await page.getByRole("button", { name: "Start session" }).click();
    await page.waitForURL(/\/mock\/[0-9a-f-]{36}$/);
    const box = page.getByLabel("Your answer");
    await expect(box).toBeEnabled({ timeout: 30_000 });
    await box.fill("useEffect runs after render, and the dependency array decides when it runs again. For example, fetching data when an id changes.");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(/useEffect runs after render, and the dependency array/)).toBeVisible();
    await expect(box).toBeEnabled({ timeout: 30_000 });
    page.on("dialog", (d) => d.accept());
    await page.getByRole("button", { name: /End & get report/ }).click();
    await expect(page.getByText(/Session complete/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/before answering any questions/)).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});

test("a new visitor goes straight in, and signing in later keeps their Prep Spaces", async ({ page, request }) => {
  // No sign-in screen: the dashboard opens with an empty, private space for this browser.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Private to this browser").first()).toBeVisible();
  // A client with no cookie at all (not a browser) gets nothing.
  expect((await request.get("/api/prep/00000000-0000-0000-0000-000000000000/flashcards/due")).status()).toBe(401);

  const id = await createSpace(page, "Made before signing in");
  await signIn(page, uniqueEmail("later"), "/dashboard");
  await expect(page.locator(`a[href="/prep/${id}"]`).first()).toBeVisible();
});

test("two people on different browsers each see only their own Prep Spaces", async ({ browser }) => {
  const amaka = await (await browser.newContext()).newPage();
  const tobi = await (await browser.newContext()).newPage();

  const amakasSpace = await createSpace(amaka, "Amaka's biology notes");
  await amaka.goto("/dashboard");
  await expect(amaka.locator(`a[href="/prep/${amakasSpace}"]`).first()).toBeVisible();

  await tobi.goto("/dashboard");
  await expect(tobi.getByRole("heading", { name: /Hello/ })).toBeVisible();
  await expect(tobi.locator(`a[href="/prep/${amakasSpace}"]`)).toHaveCount(0);
  expect((await tobi.goto(`/prep/${amakasSpace}/learn`))?.status()).toBe(404);
  expect((await tobi.request.get(`/api/prep/${amakasSpace}/flashcards/due`)).status()).toBe(404);
  expect((await tobi.request.delete(`/api/prep/${amakasSpace}`)).status()).toBe(404);

  // Amaka's space is untouched
  expect((await amaka.request.get(`/api/prep/${amakasSpace}/flashcards/due`)).ok()).toBe(true);
});

test("someone signed in on a shared computer can sign out without leaving their spaces behind", async ({ page }) => {
  const amaka = uniqueEmail("amaka");
  await signIn(page, amaka);
  const id = await createSpace(page, "Amaka's chemistry notes");

  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/dashboard");
  await expect(page.locator(`a[href="/prep/${id}"]`)).toHaveCount(0);

  await signIn(page, amaka);
  await expect(page.locator(`a[href="/prep/${id}"]`).first()).toBeVisible();
});
