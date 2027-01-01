import { expect, test, type Page } from "@playwright/test";
import { catalogCopy, filterCopy, tableCopy } from "../src/content/site-copy";

const pagination = (page: Page) =>
  page.getByRole("navigation", { name: catalogCopy.paginationLabel }).filter({ visible: true });
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const enlargeText = (page: Page) => page.addStyleTag({ content: "html { font-size: 200% !important }" });

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 720 } });

  for (const enlarged of [false, true]) {
    test(`paging buttons are large and never overlap${enlarged ? " with large text" : ""}`, async ({ page }) => {
      await page.goto("/?page=16");
      if (enlarged) await enlargeText(page);
      await expect(pagination(page).locator("[aria-current=page]")).toHaveText("16");
      const boxes = await pagination(page).getByRole("button").evaluateAll((buttons) =>
        buttons.map((button) => button.getBoundingClientRect().toJSON() as DOMRect));
      boxes.forEach((a, index) => {
        expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44);
        expect(a.left).toBeGreaterThanOrEqual(0);
        expect(a.right).toBeLessThanOrEqual(320);
        for (const b of boxes.slice(index + 1)) {
          expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(false);
        }
      });
    });
  }

  test("history: changing page shows the new results and Back returns to the old spot", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Back during a smooth scroll cancels the browser's position restore.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const next = pagination(page).getByRole("button", { name: catalogCopy.nextPageLabel });
    await next.scrollIntoViewIfNeeded();
    const before = await scrollY(page);
    await next.click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator("#dataset-catalog [data-catalog-card]").first()).toBeInViewport();
    await expect(page.locator("#results-title")).toBeFocused();
    await page.goBack();
    await expect(page).not.toHaveURL(/page=/);
    await expect.poll(() => scrollY(page)).toBe(before);
  });

  test("history: Back and reload keep the catalog position", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?page=2");
    await expect(pagination(page).locator("[aria-current=page]")).toHaveText("2");
    const link = page.locator("#dataset-catalog [data-catalog-card] a").nth(4);
    await link.scrollIntoViewIfNeeded();
    const before = await scrollY(page);
    expect(before).toBeGreaterThan(0);
    // WebKit records the position on the history entry shortly after scrolling.
    await page.waitForTimeout(500);

    await page.reload();
    await expect(pagination(page).locator("[aria-current=page]")).toHaveText("2");
    await expect.poll(() => scrollY(page)).toBe(before);

    await link.click();
    await expect(page).toHaveURL(/\/datasets\//);
    await expect.poll(() => scrollY(page)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/page=2/);
    await expect.poll(() => scrollY(page)).toBe(before);
  });

  test("form controls do not trigger iOS input zoom", async ({ page }) => {
    const small = () => page.locator("input:not([type=checkbox]), select, textarea").evaluateAll((controls) =>
      controls.filter((control) => parseFloat(getComputedStyle(control).fontSize) < 16).length);
    await page.goto("/contribute");
    expect(await small()).toBe(0);
    await page.goto("/");
    await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
    expect(await small()).toBe(0);
  });
});

test("removing a filter moves focus to the results and the drawer locks the page", async ({ page }) => {
  await page.goto("/?q=weather");
  await page.getByRole("button", { name: filterCopy.clearAllLabel }).press("Enter");
  await expect(page.locator("#results-title")).toBeFocused();

  await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("overflow", "hidden");
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
});

test("focused dropdowns show an outline", async ({ page }) => {
  await page.goto("/contribute");
  const theme = page.locator("#theme-guide");
  await theme.focus();
  await expect(theme).toHaveCSS("outline-style", "solid");
});

for (const [width, path] of [[1024, "/"], [1280, "/"], [320, "/contribute"], [320, "/datasets/nasa-firms"]] as const) {
  test(`enlarged text causes no sideways scrolling on ${path} at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    if (path === "/") await expect(page.getByRole("table", { name: tableCopy.caption })).toBeVisible();
    await enlargeText(page);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test("history: Back still renders the catalog after leaving and returning to it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const cards = page.locator("#dataset-catalog [data-catalog-card]");
  const current = pagination(page).locator("[aria-current=page]");
  const openAndReturn = async () => {
    await cards.first().locator("a").click();
    await expect(page).toHaveURL(/\/datasets\//);
    await expect(page.locator("#dataset-catalog")).toHaveCount(0);
    await page.goBack();
    await expect(cards.first()).toBeVisible();
  };

  await openAndReturn();
  for (const number of [2, 3, 4]) {
    await pagination(page).getByRole("button", { name: catalogCopy.nextPageLabel }).click();
    await expect(current).toHaveText(String(number));
    await openAndReturn();
    await expect(page).toHaveURL(new RegExp(`page=${number}`));
    await expect(current).toHaveText(String(number));
  }
  await page.goBack();
  await expect(current).toHaveText("3");
});

test("history: clicking the current page adds no entry", async ({ page }) => {
  await page.goto("/?page=2");
  const current = pagination(page).locator("[aria-current=page]");
  await expect(current).toHaveText("2");
  const length = await page.evaluate(() => history.length);
  await current.click();
  await expect(current).toHaveText("2");
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test("changing page does not scroll while the result count is visible", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1200 });
  // html scrolls smoothly; without this the position could be read before it moves.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await pagination(page).getByRole("button", { name: catalogCopy.nextPageLabel }).click();
  await expect(page).toHaveURL(/page=2/);
  // The scroll decision is made in the next frame.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(await scrollY(page)).toBe(0);
});

test("the drawer's Clear All keeps focus once nothing is left to clear", async ({ page }) => {
  await page.goto("/?domain=Natural%20Hazards");
  await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
  const clear = page.getByRole("dialog").getByRole("button", { name: filterCopy.clearAllLabel });
  await clear.press("Enter");
  await expect(page).not.toHaveURL(/domain=/);
  await expect(clear).toBeDisabled();
  await expect(clear).toBeFocused();
});

test("pages opt out of telephone number detection", async ({ page }) => {
  for (const path of ["/", "/contribute", "/datasets/nasa-firms"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="format-detection"]')).toHaveAttribute("content", "telephone=no");
  }
});

test("history: the Datasets header link resets a search and a filter", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const datasets = page.getByRole("navigation", { name: "Primary", exact: true })
    .getByRole("link", { name: "Datasets", exact: true });
  const count = page.locator("#results-title");
  const search = page.getByLabel(catalogCopy.searchLabel);
  const theme = page.locator("#desktop-dataset-theme");
  const total = await count.innerText();
  const firstRow = page.getByRole("table", { name: tableCopy.caption }).getByRole("row").nth(1);
  const firstName = await firstRow.getByRole("link").textContent() ?? "";

  for (const narrow of [() => search.fill("water"), () => theme.selectOption({ index: 1 })]) {
    await narrow();
    await expect(page).toHaveURL(/[?&](q|theme)=/);
    await expect(count).not.toHaveText(total);
    await datasets.click();
    await expect(page).toHaveURL((url) => url.search === "");
    await expect(count).toHaveText(total);
    await expect(search).toHaveValue("");
    await expect(theme).toHaveValue("");
    await expect(firstRow.getByRole("link")).toHaveText(firstName);
  }
});

test("step numbers stay on one line on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/datasets/nasa-firms");
  const lines = await page.locator("#getting-started ol li.flex > span:first-child").evaluateAll((numbers) =>
    numbers.map((number) => {
      const range = document.createRange();
      range.selectNodeContents(number);
      return new Set(Array.from(range.getClientRects(), (box) => Math.round(box.top))).size;
    }));
  expect(lines.length).toBeGreaterThan(0);
  expect(lines).toEqual(lines.map(() => 1));
});

for (const [path, link, section] of [
  ["/apps/travelcanary", 'nav[aria-label="Data source groups"] li:nth-child(2) a', "h3"],
  ["/datasets/nasa-firms", 'header a[href="#getting-started"]', "section"],
  ["/datasets/nasa-firms", ".skip-link", "main"],
] as const) {
  test(`history: Back returns to ${path} after following ${link}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    const heading = await page.locator("main h1").innerText();
    const anchor = page.locator(link);
    const hash = (await anchor.getAttribute("href"))!;
    const target = page.locator(`${section}${hash}, ${section}[aria-labelledby="${hash.slice(1)}"]`).first();
    const top = () => target.evaluate((element) => Math.round(element.getBoundingClientRect().top));
    // The keyboard reaches the skip link, which sits off screen until focused.
    await anchor.press("Enter");
    await expect.poll(() => page.evaluate(() => location.hash)).toBe(hash);
    const landed = await top();
    await anchor.press("Enter");
    await expect.poll(top).toBe(landed);

    // The breadcrumb is a router link; clicking it from script leaves the scroll alone.
    await page.locator('main nav[aria-label="Breadcrumb"] a').evaluate((element: HTMLElement) => element.click());
    await expect(page.locator("main h1")).not.toHaveText(heading);
    await page.goBack();
    await expect(page.locator("main h1")).toHaveText(heading);
    await expect.poll(top).toBe(landed);
  });
}

test("history: Back works between two sections of one page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/apps/travelcanary");
  const links = page.locator('nav[aria-label="Data source groups"] a');
  await links.nth(0).click();
  await expect.poll(() => scrollY(page)).toBeGreaterThan(0);
  const first = await scrollY(page);
  await links.nth(2).click();
  await expect.poll(() => scrollY(page)).toBeGreaterThan(first);
  const second = await scrollY(page);
  await page.goBack();
  // WebKit restores a native fragment entry a little short of where it landed.
  await expect.poll(async () => Math.abs((await scrollY(page)) - first)).toBeLessThan(100);
  await page.goForward();
  await expect.poll(() => scrollY(page)).toBe(second);
});

test.describe("iPad landscape", () => {
  test.use({ hasTouch: true, viewport: { width: 1133, height: 744 } });

  test("no filter drawer value is cut off", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
    // A select sized to its own content is as wide as its longest option.
    const cut = await page.getByRole("dialog").locator("select").evaluateAll((selects) =>
      selects.filter((select) => {
        const natural = select.cloneNode(true) as HTMLSelectElement;
        natural.style.cssText = "width:auto;position:absolute;visibility:hidden";
        select.parentElement!.append(natural);
        const needed = natural.getBoundingClientRect().width;
        natural.remove();
        return select.getBoundingClientRect().width < needed - 0.5;
      }).length);
    expect(cut).toBe(0);
  });
});

test("history: an entry made before hydration on another page reloads it", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/datasets/nasa-firms", { waitUntil: "commit" });
  const heading = page.locator("main h1");
  const name = await heading.innerText();
  // With no script yet, this leaves the first entry without router state.
  await page.locator('header a[href="#getting-started"]').click();
  release();
  await page.waitForFunction(() => history.state !== null);
  await page.locator('main nav[aria-label="Breadcrumb"] a').click();
  await expect(page.locator("#dataset-catalog")).toBeVisible();
  await page.evaluate(() => history.go(-2));
  await expect(heading).toHaveText(name);
  await expect(page.locator("#dataset-catalog")).toHaveCount(0);
});

test("history: in-page links never reload the page", async ({ page }) => {
  for (const path of ["/datasets/nasa-firms/", "/contribute", "/no-such-page/"]) {
    await page.goto(path);
    await page.waitForFunction(() => history.state !== null);
    await page.evaluate(() => { (window as unknown as { kept?: boolean }).kept = true; });
    await page.locator(".skip-link").press("Enter");
    await page.waitForFunction(() => location.hash === "#main-content" && history.state !== null);
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept), path).toBe(true);
  }
});

test("history: an in-page link used while another page is loading keeps its own page for Back", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let requested = false;
  await page.route("**/*", async (route) => {
    if (route.request().headers().rsc) {
      requested = true;
      await held;
    }
    await route.continue();
  });
  await page.goto("/apps/travelcanary");
  await page.waitForFunction(() => history.state?.__NA);
  const heading = page.locator("main h1");
  const name = await heading.innerText();
  const link = page.locator('nav[aria-label="Data source groups"] a').nth(1);
  const hash = (await link.getAttribute("href"))!;
  await page.getByRole("navigation", { name: "Primary", exact: true })
    .getByRole("link", { name: "Datasets", exact: true }).click();
  await expect.poll(() => requested).toBe(true);
  await link.click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(hash);
  await expect(heading).toHaveText(name);
  release();
  await expect(page.locator("#dataset-catalog")).toBeVisible();
  await page.goBack();
  await expect(heading).toHaveText(name);
  await expect(page.locator("#dataset-catalog")).toHaveCount(0);
  await page.goForward();
  await expect(page.locator("#dataset-catalog")).toBeVisible();
});

test("history: Back to an in-page link after a search keeps the search", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => history.state?.__NA);
  const count = page.locator("#results-title");
  const total = await count.innerText();
  const search = page.getByLabel(catalogCopy.searchLabel);
  await search.fill("water");
  await expect(page).toHaveURL(/q=water/);
  await expect(count).not.toHaveText(total);
  const found = await count.innerText();
  await page.locator(".skip-link").press("Enter");
  await expect(page).toHaveURL(/q=water#main-content/);
  const primary = page.getByRole("navigation", { name: "Primary", exact: true });
  await primary.getByRole("link", { name: "Apps", exact: true }).click();
  await expect(page.locator("#dataset-catalog")).toHaveCount(0);
  await page.goBack();
  await expect(count).toHaveText(found);
  await expect(search).toHaveValue("water");
  await primary.getByRole("link", { name: "Datasets", exact: true }).click();
  await expect(count).toHaveText(total);
  await expect(search).toHaveValue("");
});

test("a select that draws past its box does not widen the page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/contribute");
  await enlargeText(page);
  // WebKit on Linux ignores overflow on a select; a wider font makes the value longer.
  await page.addStyleTag({ content: "select { overflow: visible !important; font-family: Verdana, monospace !important }" });
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
});
