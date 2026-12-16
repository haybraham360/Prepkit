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

async function createSpace(page: Page) {
  await page.goto("/prep/new");
  await page.getByRole("button", { name: /Interview/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Role").fill("Frontend Developer");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByPlaceholder(/Title/).fill("Frontend notes");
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

test("workspaces are private to each browser", async ({ page, browser }) => {
  const id = await createSpace(page);
  const other = await browser.newContext();
  const stranger = await other.newPage();
  const res = await stranger.goto(`/prep/${id}/learn`);
  expect(res?.status()).toBe(404);
  expect((await stranger.request.get(`/api/prep/${id}/flashcards/due`)).status()).toBe(404);
  expect((await stranger.request.delete(`/api/prep/${id}`)).status()).toBe(404);
  await other.close();

  // the owner still has it
  expect((await page.request.get(`/api/prep/${id}/flashcards/due`)).ok()).toBe(true);
});

test("open a workspace on another device with a one-time code", async ({ page, browser }) => {
  // laptop: has a prep space, asks for a code
  await page.goto("/prep/new");
  await page.getByRole("button", { name: /General study/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Name this Prep Space").fill("Transfer me");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByPlaceholder(/Paste a job description/).fill(NOTES);
  await page.getByRole("button", { name: "Build my study kit" }).click();
  await page.waitForURL(/\/prep\/[0-9a-f-]{36}$/);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Get a code" }).click();
  const code = (await page.getByLabel("Transfer code").textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // phone: a fresh browser with its own empty workspace
  const ctx = await browser.newContext();
  const phone = await ctx.newPage();
  await phone.goto("/dashboard");
  await expect(phone.getByText("Transfer me")).toHaveCount(0);

  await phone.goto("/settings");
  await phone.getByLabel("Code").fill("WRNG-2345");
  await phone.getByRole("button", { name: "Open workspace" }).click();
  await expect(phone.getByText(/wrong or has expired/)).toBeVisible();

  await phone.getByLabel("Code").fill(code.toLowerCase());
  await phone.getByRole("button", { name: "Open workspace" }).click();
  await phone.waitForURL(/\/dashboard$/);
  await expect(phone.getByText("Transfer me").first()).toBeVisible();

  // the code is spent
  const ctx2 = await browser.newContext();
  const third = await ctx2.newPage();
  await third.goto("/settings");
  await third.getByLabel("Code").fill(code);
  await third.getByRole("button", { name: "Open workspace" }).click();
  await expect(third.getByText(/wrong or has expired/)).toBeVisible();

  // and the laptop still has its workspace
  await page.goto("/dashboard");
  await expect(page.getByText("Transfer me").first()).toBeVisible();
  await ctx.close();
  await ctx2.close();
});
