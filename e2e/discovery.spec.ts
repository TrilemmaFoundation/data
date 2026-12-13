import { expect, test } from "@playwright/test";
import {
  catalogCopy,
  datasetCardCopy,
  datasetGuideCopy,
  filterChipPrefixes,
  filterCopy,
  notFoundCopy,
  tableCopy,
} from "../src/content/site-copy";
import { getActiveDatasets, getAllDatasets, getCatalogDatasets } from "../src/lib/datasets";
import { getAllCollections, STARTER_COLLECTION_ID } from "../src/lib/collections";
import { CATALOG_PAGE_SIZE, EMPTY_FILTERS, deriveCatalogPage, filterDatasets } from "../src/lib/search";
import { getVocabulary, toVocabularySnapshot } from "../src/lib/vocabulary";
import {
  FOUNDATION_CHARTER_URL,
  FOUNDATION_PRIVACY_URL,
  FOUNDATION_TERMS_URL,
} from "../src/lib/seo";

const DATASET_COUNT = getActiveDatasets().length;
const CATALOG_PAGES = Math.ceil(DATASET_COUNT / CATALOG_PAGE_SIZE);
const LAST_PAGE_ITEMS = DATASET_COUNT % CATALOG_PAGE_SIZE || CATALOG_PAGE_SIZE;
const FIRST_CATALOG_NAME = deriveCatalogPage(getCatalogDatasets(), EMPTY_FILTERS, null, 1)
  .paginated.items[0]!.name;
const FIRST_GEOTIFF_NAME = deriveCatalogPage(
  getCatalogDatasets(), { ...EMPTY_FILTERS, query: "GeoTIFF" }, null, 1,
).paginated.items[0]!.name;
const FIRST_WILDFIRE_NAME = deriveCatalogPage(
  getCatalogDatasets(), { ...EMPTY_FILTERS, query: "wildfire" }, null, 1,
).paginated.items[0]!.name;
const FIRST_FILINGS_NAME = deriveCatalogPage(
  getCatalogDatasets(), { ...EMPTY_FILTERS, query: "company filings" }, null, 1,
).paginated.items[0]!.name;
const STARTER_PAGE = Math.floor(
  getCatalogDatasets().findIndex(({ id }) =>
    getAllCollections().find(({ id }) => id === STARTER_COLLECTION_ID)?.dataset_ids.includes(id),
  ) / CATALOG_PAGE_SIZE,
) + 1;
const EARTHQUAKE_HAZARD_COUNT = filterDatasets(
  getCatalogDatasets(),
  { ...EMPTY_FILTERS, query: "earthquake", domains: ["Natural Hazards"] },
  toVocabularySnapshot(getVocabulary()),
).length;

test("discovery keeps valid URL state and ignores unknown filters", async ({ page }) => {
  await page.goto("/?domain=Natural%20Hazards,Unknown&difficulty=novice");

  await expect(page.getByLabel(catalogCopy.activeFiltersAriaLabel)).toContainText(
    `${filterChipPrefixes.domains}: Natural Hazards`,
  );
  await expect(page.getByLabel(catalogCopy.activeFiltersAriaLabel)).not.toContainText("Unknown");
  await expect(page.getByLabel(catalogCopy.activeFiltersAriaLabel)).not.toContainText("novice");

  await page.getByLabel(catalogCopy.searchLabel).fill("earthquake");
  await expect(page).toHaveURL(/q=earthquake/);
  await expect(page.getByRole("link", { name: "USGS Earthquake Catalog" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(catalogCopy.resultStatus(EARTHQUAKE_HAZARD_COUNT));

  await page.getByRole("link", { name: "USGS Earthquake Catalog" }).click();
  await expect(page).toHaveURL(/\/datasets\/usgs-earthquakes\/?$/);
  await page.goBack();
  await expect(page.getByLabel(catalogCopy.searchLabel)).toHaveValue("earthquake");
});

test("search preserves typed spaces and finds dataset formats", async ({ page }) => {
  await page.goto("/");
  const search = page.getByLabel(catalogCopy.searchLabel);

  await search.pressSequentially("world development");
  await expect(search).toHaveValue("world development");

  await search.fill("GeoTIFF");
  await expect(page.getByRole("link", { name: FIRST_GEOTIFF_NAME })).toBeVisible();
  await expect(
    page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }),
  ).toBeVisible();

  await page.goto("/?q=wildfire");
  await expect(page.getByRole("link", { name: FIRST_WILDFIRE_NAME })).toBeVisible();
  await page.goto("/?q=company+filings");
  await expect(
    page.getByRole("link", { name: FIRST_FILINGS_NAME }),
  ).toBeVisible();
});

test("search keeps the typed value and the URL in sync", async ({ page }) => {
  await page.goto("/");
  const search = page.getByLabel(catalogCopy.searchLabel);
  await search.fill("earth");
  await expect(page).toHaveURL(/q=earth/);
  await search.fill("");
  await expect(page).not.toHaveURL(/[?&]q=/);
  await search.fill("earthquake");
  await expect(page).toHaveURL(/q=earthquake/);
  await expect(page.getByLabel(catalogCopy.searchLabel)).toHaveValue("earthquake");
});

test("rapid controls keep every selected filter in the URL", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");

  await page.locator("#desktop-dataset-theme").selectOption("Technology & Cybersecurity");
  await page.locator("#desktop-dataset-difficulty").selectOption("beginner");
  await page.getByLabel(catalogCopy.searchLabel).fill("vulnerability");

  await expect(page).toHaveURL((url) =>
    url.searchParams.get("q") === "vulnerability" &&
    url.searchParams.get("theme") === "Technology & Cybersecurity" &&
    url.searchParams.get("difficulty") === "beginner",
  );
  await expect(
    page.getByRole("link", { name: "CISA Known Exploited Vulnerabilities Catalog" }),
  ).toBeVisible();
});

test("same-task control changes and a search keystroke are all written to the URL synchronously", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  // Dispatch both control changes and the keystroke in one task, before React
  // re-renders. Each write must already include every earlier write when the task ends.
  const searchAfterTask = await page.evaluate(() => {
    const setSelectValue = (id: string, value: string) => {
      const select = document.getElementById(id) as HTMLSelectElement;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    };
    setSelectValue("desktop-dataset-theme", "Technology & Cybersecurity");
    setSelectValue("desktop-dataset-difficulty", "beginner");
    const search = document.getElementById("dataset-search") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "vulnerability");
    search.dispatchEvent(new Event("input", { bubbles: true }));
    return location.search;
  });

  const params = new URLSearchParams(searchAfterTask);
  expect(params.get("q")).toBe("vulnerability");
  expect(params.get("theme")).toBe("Technology & Cybersecurity");
  expect(params.get("difficulty")).toBe("beginner");
  await expect(page).toHaveURL((url) =>
    url.searchParams.get("q") === "vulnerability" &&
    url.searchParams.get("theme") === "Technology & Cybersecurity" &&
    url.searchParams.get("difficulty") === "beginner",
  );
});

test("a trailing space in the search survives a control change", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const search = page.getByLabel(catalogCopy.searchLabel);

  await search.fill("world ");
  await page.locator("#desktop-dataset-theme").selectOption("Technology & Cybersecurity");
  await expect(page).toHaveURL((url) => url.searchParams.get("theme") === "Technology & Cybersecurity");
  await expect(search).toHaveValue("world ");
});

test("leaving the catalog restores the browser's scroll restoration mode", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __initialScrollRestoration?: string }).__initialScrollRestoration =
      history.scrollRestoration;
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => history.scrollRestoration)).toBe("manual");

  await page.getByRole("link", { name: "AEMET Spain CAP Warnings" }).click();
  await expect(page).toHaveURL(/\/datasets\/aemet-cap-warnings\/?$/);
  const initial = await page.evaluate(() => (window as unknown as { __initialScrollRestoration?: string }).__initialScrollRestoration);
  await expect.poll(() => page.evaluate(() => history.scrollRestoration)).toBe(initial);
});

test("Next links and Back keep working after leaving the catalog, and external pushState still updates the controls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.locator("#desktop-dataset-theme").selectOption("Technology & Cybersecurity");
  await expect(page).toHaveURL((url) => url.searchParams.get("theme") === "Technology & Cybersecurity");
  // A full page load would clear this marker, so it proves every navigation below is client-side.
  await page.evaluate(() => {
    (window as unknown as { __clientNavMarker?: boolean }).__clientNavMarker = true;
  });

  for (let cycle = 0; cycle < 3; cycle++) {
    await page.getByRole("link", { name: "CISA Known Exploited Vulnerabilities Catalog" }).click();
    await expect(page).toHaveURL(/\/datasets\/cisa-known-exploited-vulnerabilities\/?$/);
    await page.goBack();
    await expect(page).toHaveURL((url) => url.searchParams.get("theme") === "Technology & Cybersecurity");
    await expect(page.locator("#desktop-dataset-theme")).toHaveValue("Technology & Cybersecurity");
  }
  expect(await page.evaluate(() => (window as unknown as { __clientNavMarker?: boolean }).__clientNavMarker)).toBe(true);

  await page.evaluate(() => history.pushState(history.state, "", "/?theme=Markets%20%26%20Economics&difficulty=beginner"));
  await expect(page.locator("#desktop-dataset-theme")).toHaveValue("Markets & Economics");
  await expect(page.locator("#desktop-dataset-difficulty")).toHaveValue("beginner");
});

test("catalog controls keep the history stack unchanged and pagination adds one entry", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const pagination = page.getByRole("navigation", { name: catalogCopy.paginationLabel });
  const historyLength = () => page.evaluate(() => history.length);

  const start = await historyLength();
  await pagination.getByRole("button", { name: catalogCopy.pageLabel(2), exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  expect(await historyLength()).toBe(start + 1);

  const afterPage = await historyLength();
  await page.getByLabel(catalogCopy.searchLabel).fill("earth");
  await expect(page).toHaveURL(/q=earth/);
  await page.locator("#desktop-dataset-theme").selectOption("Technology & Cybersecurity");
  await expect(page).toHaveURL((url) => url.searchParams.get("theme") === "Technology & Cybersecurity");
  await page.getByRole("button", { name: tableCopy.sortBy("Dataset", false) }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("sort") === "name");
  expect(await historyLength()).toBe(afterPage);
});

test("a deep link restores every control, and Back and Forward restore each page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(
    "/?q=data&theme=Markets%20%26%20Economics&access=api&difficulty=beginner&apiKey=false&sort=name&order=desc&page=2",
  );
  const pagination = page.getByRole("navigation", { name: catalogCopy.paginationLabel });
  const expectRestoredControls = async () => {
    await expect(page.getByLabel(catalogCopy.searchLabel)).toHaveValue("data");
    await expect(page.locator("#desktop-dataset-theme")).toHaveValue("Markets & Economics");
    await expect(page.locator("#desktop-dataset-access")).toHaveValue("api");
    await expect(page.locator("#desktop-dataset-difficulty")).toHaveValue("beginner");
    await expect(page.locator("#desktop-dataset-api-key")).toHaveValue("false");
    await expect(page).toHaveURL((url) =>
      url.searchParams.get("sort") === "name" && url.searchParams.get("order") === "desc",
    );
  };

  await expectRestoredControls();
  await expect(pagination.getByRole("button", { name: catalogCopy.pageLabel(2), exact: true })).toHaveAttribute("aria-current", "page");

  await pagination.getByRole("button", { name: catalogCopy.previousPageLabel }).click();
  await expect(page).not.toHaveURL(/page=/);
  await page.goBack();
  await expect(page).toHaveURL(/page=2/);
  await expectRestoredControls();
  await expect(pagination.getByRole("button", { name: catalogCopy.pageLabel(2), exact: true })).toHaveAttribute("aria-current", "page");

  await page.goForward();
  await expect(page).not.toHaveURL(/page=/);
  await expect(pagination.getByRole("button", { name: catalogCopy.pageLabel(1), exact: true })).toHaveAttribute("aria-current", "page");
});

test("catalog summary text does not overflow at 320px with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/?page=2");
  await page.waitForLoadState("networkidle");
  // Double every element's computed font size once, so the scale does not compound.
  await page.evaluate(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>("body, body *"));
    const sizes = elements.map((element) => parseFloat(getComputedStyle(element).fontSize));
    elements.forEach((element, index) => {
      element.style.setProperty("font-size", `${sizes[index]! * 2}px`, "important");
    });
  });
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test("the hero title leads into build paths without a jump CTA", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const hero = page.getByRole("region", { name: catalogCopy.heroTitle });
  await expect(hero.getByRole("heading", { name: catalogCopy.heroTitle })).toBeVisible();
  await expect(hero.locator("button, a, input, select, textarea")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: catalogCopy.buildPathsTitle })).toBeVisible();
  await expect(page.getByRole("table", { name: tableCopy.caption })).toBeVisible();
});

test("starter highlighting stays on the unfiltered catalog", async ({ page }) => {
  await page.goto(`/?page=${STARTER_PAGE}`);
  await expect(
    page.getByText(datasetCardCopy.goodFirstBuildLabel).filter({ visible: true }).first(),
  ).toBeVisible();

  await page.goto("/?q=weather");
  await expect(page.getByRole("link", { name: "National Weather Service API" })).toBeVisible();
  await expect(page.getByText(datasetCardCopy.goodFirstBuildLabel)).toHaveCount(0);
});

test("catalog pagination keeps global order and canonical URL state", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const table = page.getByRole("table", { name: tableCopy.caption });
  const pagination = page.getByRole("navigation", { name: catalogCopy.paginationLabel });

  await expect(table.getByRole("row")).toHaveCount(CATALOG_PAGE_SIZE + 1);
  await expect(pagination.getByRole("button", { name: catalogCopy.previousPageLabel })).toBeDisabled();
  await expect(pagination.getByRole("button", { name: catalogCopy.pageLabel(1), exact: true })).toHaveAttribute("aria-current", "page");

  await pagination.getByRole("button", { name: catalogCopy.pageLabel(CATALOG_PAGES) }).click();
  await expect(page).toHaveURL(new RegExp(`page=${CATALOG_PAGES}`));
  await expect(table.getByRole("row")).toHaveCount(LAST_PAGE_ITEMS + 1);
  await expect(pagination).toContainText(
    catalogCopy.pageStatus(
      CATALOG_PAGES,
      CATALOG_PAGES,
      DATASET_COUNT - LAST_PAGE_ITEMS + 1,
      DATASET_COUNT,
      DATASET_COUNT,
    ),
  );

  await page.reload();
  await expect(pagination.getByRole("button", { name: catalogCopy.pageLabel(CATALOG_PAGES) })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).not.toHaveURL(/page=/);
  await expect(table.getByRole("row")).toHaveCount(CATALOG_PAGE_SIZE + 1);

  await page.goto("/?page=999");
  await expect(page).toHaveURL(new RegExp(`page=${CATALOG_PAGES}`));
  await page.goto("/?page=invalid");
  await expect(page).not.toHaveURL(/page=/);
});

test("pagination previous and next stay put when the page list changes", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const pagination = page.getByRole("navigation", { name: catalogCopy.paginationLabel });
  const previous = pagination.getByRole("button", { name: catalogCopy.previousPageLabel });
  const next = pagination.getByRole("button", { name: catalogCopy.nextPageLabel });
  const before = {
    previous: await previous.boundingBox(),
    next: await next.boundingBox(),
  };

  await pagination.getByRole("button", {
    name: catalogCopy.pageLabel(2),
    exact: true,
  }).click();
  const after = {
    previous: await previous.boundingBox(),
    next: await next.boundingBox(),
  };

  expect(after.previous?.x).toBeCloseTo(before.previous?.x ?? Number.NaN, 0);
  expect(after.next?.x).toBeCloseTo(before.next?.x ?? Number.NaN, 0);
});

test("pagination next and previous keep the catalog from jumping to the top", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await page.getByRole("navigation", { name: catalogCopy.paginationLabel }).scrollIntoViewIfNeeded();
  const pagination = page.getByRole("navigation", { name: catalogCopy.paginationLabel });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await pagination.getByRole("button", { name: catalogCopy.nextPageLabel }).click();
  await expect(page).toHaveURL(/page=2/);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(pagination.getByRole("button", { name: catalogCopy.previousPageLabel })).toBeVisible();

  await pagination.getByRole("button", { name: catalogCopy.previousPageLabel }).click();
  await expect(page).not.toHaveURL(/page=/);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("deep catalog links show page context and a result above the fold", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const pageNumber = Math.min(4, CATALOG_PAGES);
  const start = (pageNumber - 1) * CATALOG_PAGE_SIZE + 1;
  const end = Math.min(pageNumber * CATALOG_PAGE_SIZE, DATASET_COUNT);
  await page.goto(`/?page=${pageNumber}`);

  await expect(
    page.getByText(catalogCopy.pageSummary(pageNumber, CATALOG_PAGES, start, end)),
  ).toBeVisible();
  const firstResult = page
    .getByRole("table", { name: tableCopy.caption })
    .getByRole("row")
    .nth(1);
  const bounds = await firstResult.boundingBox();
  expect(bounds?.y).toBeLessThan(800);
  expect(
    bounds ? bounds.y + bounds.height : Number.POSITIVE_INFINITY,
  ).toBeLessThan(800);
});

test("pagination resets for catalog changes and restores through guide history", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?page=2");
  await expect(page.locator("#dataset-catalog [data-catalog-card]")).toHaveCount(CATALOG_PAGE_SIZE);

  await page.getByLabel(catalogCopy.searchLabel).fill("legislation");
  await expect(page).not.toHaveURL(/page=/);
  await expect(page.getByRole("link", { name: "Congress.gov Legislation API" }).first()).toBeVisible();

  await page.goto("/?page=2");
  const guide = page.locator("#dataset-catalog [data-catalog-card] a").first();
  const guideName = await guide.innerText();
  await guide.click();
  await expect(page.getByRole("heading", { level: 1, name: guideName })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator("#dataset-catalog [data-catalog-card]")).toHaveCount(CATALOG_PAGE_SIZE);
});

test("long active filters do not create mobile horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const query = "x".repeat(200);
  await page.goto(`/?q=${query}`);
  await expect(
    page.getByLabel(
      catalogCopy.removeFilter(`${filterChipPrefixes.query}: ${query}`),
    ),
  ).toBeVisible();

  const widths = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(widths.scroll).toBe(widths.client);
});



test("header and footer expose shared and local destinations", async ({ page }) => {
  await page.goto("/");
  const local = page.getByRole("navigation", { name: "Primary", exact: true });
  const datasets = local.getByRole("link", { name: "Datasets", exact: true });
  await expect(datasets).toHaveAttribute("href", "/");
  await expect(datasets).toHaveAttribute("aria-current", "page");
  await page.goto("/datasets/nws-weather-api/");
  await expect(datasets).toHaveAttribute("aria-current", "page");
  for (const [path, label] of [["/collections/first-builds", "Build Paths"], ["/contribute", "Contribute"]]) {
    await page.goto(path);
    await expect(local.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(datasets).not.toHaveAttribute("aria-current");
  }
  const legal = page.locator("footer.foundation-footer");
  for (const [label, href] of [["Charter", FOUNDATION_CHARTER_URL], ["Privacy Policy", FOUNDATION_PRIVACY_URL], ["Terms and Conditions", FOUNDATION_TERMS_URL]]) {
    await expect(legal.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
});


test("whitespace-only shared queries remain unfiltered", async ({ page }) => {
  await page.goto("/?q=+++");

  await expect(
    page.getByRole("heading", { name: catalogCopy.buildPathsTitle }),
  ).toBeVisible();
  await expect(page.getByLabel(catalogCopy.activeFiltersAriaLabel)).toHaveCount(0);
});

test("mobile filters restore focus and the zero state recovers", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?q=no-such-dataset-anywhere");

  await expect(page.getByRole("heading", { name: catalogCopy.emptyTitle })).toBeVisible();
  await page.getByRole("button", { name: catalogCopy.clearFiltersLabel }).click();
  await expect(page.locator("#dataset-catalog [data-catalog-card]").first()).toBeVisible();

  const trigger = page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.getByRole("button", { name: catalogCopy.closeFiltersLabel }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.getByRole("dialog").getByRole("button").last().click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("catalog uses a desktop table and mobile cards at the lg breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("table", { name: tableCopy.caption })).toBeVisible();
  await expect(page.locator("#dataset-catalog [data-catalog-card]").first()).toBeHidden();

  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.getByRole("table", { name: tableCopy.caption })).toBeHidden();
  await expect(page.locator("#dataset-catalog [data-catalog-card]").first()).toBeVisible();
});

test("catalog search stays wide enough to read and cards use a single guide link", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto("/");
  const search = page.getByLabel(catalogCopy.searchLabel);
  expect((await search.boundingBox())?.width ?? 0).toBeGreaterThan(250);
  await expect(page.locator("#dataset-catalog [data-catalog-card]").first().locator("a")).toHaveCount(1);

  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");
  expect((await search.boundingBox())?.width ?? 0).toBeGreaterThan(280);
  await expect(page.locator("#desktop-dataset-theme")).toBeVisible();
  await expect(page.locator("#desktop-dataset-access")).toBeHidden();
  await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
  await expect(page.locator("#drawer-dataset-access")).toBeVisible();
  await expect(page.locator("#drawer-dataset-api-key")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("link", { name: FIRST_CATALOG_NAME, exact: true }),
  ).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator("#desktop-dataset-access")).toBeVisible();
  await expect(page.locator("#desktop-dataset-api-key")).toBeVisible();
});

test("dataset and collection cards are clickable across the card body", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const datasetCard = page.locator("#dataset-catalog [data-catalog-card]").first();
  const datasetBox = await datasetCard.boundingBox();
  expect(datasetBox).toBeTruthy();
  await datasetCard.click({
    position: { x: 24, y: Math.max(8, (datasetBox?.height ?? 0) - 18) },
  });
  await expect(page).toHaveURL(/\/datasets\//);

  await page.goto("/");
  const collectionCard = page.locator("[data-collection-card]").first();
  const collectionBox = await collectionCard.boundingBox();
  expect(collectionBox).toBeTruthy();
  await collectionCard.click({
    position: { x: 24, y: Math.max(8, (collectionBox?.height ?? 0) - 18) },
  });
  await expect(page).toHaveURL(/\/collections\//);

  await page.goto("/collections");
  const listingCard = page.getByRole("article").first();
  const listingBox = await listingCard.boundingBox();
  expect(listingBox).toBeTruthy();
  await listingCard.click({
    position: { x: 24, y: Math.max(8, (listingBox?.height ?? 0) - 18) },
  });
  await expect(page).toHaveURL(/\/collections\/.+/);
});

test("the sticky table header meets the site header without exposing rows", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");

  const table = page.getByRole("table", { name: tableCopy.caption });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await table.evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 50));

  const siteHeader = await page.locator("header").first().boundingBox();
  const tableHeader = await table.getByRole("columnheader").first().boundingBox();
  expect(siteHeader).not.toBeNull();
  expect(tableHeader).not.toBeNull();
  expect(tableHeader!.y).toBeCloseTo(siteHeader!.y + siteHeader!.height, 0);
});

test("desktop quick facets filter by theme, access, difficulty, and API key", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");

  await page.locator("#desktop-dataset-theme").selectOption("Technology & Cybersecurity");
  await expect(page).toHaveURL((url) => url.searchParams.get("theme") === "Technology & Cybersecurity");
  await expect(page.getByRole("link", { name: "CISA Known Exploited Vulnerabilities Catalog" })).toBeVisible();

  await page.locator("#desktop-dataset-access").selectOption("api");
  await page.locator("#desktop-dataset-api-key").selectOption("true");
  await expect(page.getByRole("link", { name: "Chrome UX Report API" })).toBeVisible();
  await page.locator("#desktop-dataset-access").selectOption("download");
  await page.locator("#desktop-dataset-difficulty").selectOption("beginner");
  await page.locator("#desktop-dataset-api-key").selectOption("false");
  await expect(page.getByRole("link", { name: "CISA Known Exploited Vulnerabilities Catalog" })).toBeVisible();
});

test("desktop sorting is shareable, reversible, and restores the promoted order", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const table = page.getByRole("table", { name: tableCopy.caption });
  const firstDataRow = () => table.getByRole("row").nth(1);
  await expect(firstDataRow()).toContainText(FIRST_CATALOG_NAME);

  await page.getByRole("button", { name: tableCopy.sortBy("Dataset", false) }).click();
  await expect(page).toHaveURL((url) =>
    url.searchParams.get("sort") === "name" && url.searchParams.get("order") === "asc",
  );
  await expect(firstDataRow()).toContainText(FIRST_CATALOG_NAME);

  await page.getByRole("button", { name: tableCopy.sortBy("Dataset", "asc") }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("order") === "desc");
  await expect(firstDataRow()).not.toContainText(FIRST_CATALOG_NAME);

  await page.getByRole("button", { name: tableCopy.sortBy("Dataset", "desc") }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("sort"));
  await expect(firstDataRow()).toContainText(FIRST_CATALOG_NAME);

  await page.goto("/?sort=updates&order=asc");
  const sortedFirst = firstDataRow().getByRole("link").first();
  await expect(sortedFirst).toBeVisible();
  await sortedFirst.click();
  await expect(page).toHaveURL(/\/datasets\/[^/]+\/?$/);
  await page.goBack();
  await expect(page).toHaveURL((url) => url.searchParams.get("sort") === "updates");
});

test("mobile filter drawer closes at the desktop breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/");

  await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: catalogCopy.drawerTitle });
  await expect(dialog).toBeVisible();

  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(dialog).toBeHidden();
  await expect(page.locator("#desktop-dataset-theme")).toBeVisible();
  await expect(
    page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }),
  ).toBeFocused();
});

test("advanced desktop filters stay within the drawer and remain fully reachable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: catalogCopy.drawerTitle });
  const scroller = dialog.locator(".overflow-y-auto");
  await dialog.locator("summary").filter({ hasText: filterCopy.domainLabel }).click();
  await dialog.locator("summary").filter({ hasText: filterCopy.formatLabel }).click();
  const dimensions = await scroller.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(dimensions.clientHeight).toBeLessThanOrEqual(900);
  expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(
    dialog.locator("summary").filter({ hasText: filterCopy.geographyLabel }),
  ).toBeVisible();
});

test("the filter drawer can apply a domain filter", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: filterCopy.moreFiltersLabel, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: catalogCopy.drawerTitle });
  await dialog.locator("summary").filter({ hasText: filterCopy.domainLabel }).click();
  await dialog.locator("label").filter({ hasText: "Natural Hazards" }).click();
  await expect(page).toHaveURL((url) =>
    url.searchParams.getAll("domain").includes("Natural Hazards"),
  );
  await expect(page.getByLabel(catalogCopy.activeFiltersAriaLabel)).toContainText(
    `${filterChipPrefixes.domains}: Natural Hazards`,
  );
});

test("application copy reflows across supported viewport widths", async ({ page }) => {
  for (const width of [360, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const heroTitle = page.getByRole("heading", { name: catalogCopy.heroTitle });
    await expect(heroTitle).toBeVisible();
    // The results group sits on its own line below the title at every width.
    const titleBox = (await heroTitle.boundingBox())!;
    const resultsBox = (await page.locator("#results-title").boundingBox())!;
    expect(resultsBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
    if (width === 360) {
      const lineWidths = await heroTitle.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()]
          .map((box) => box.width)
          .filter((width) => width > 1);
      });
      expect(lineWidths.length).toBeGreaterThan(1);
      expect(lineWidths.at(-1) ?? 0).toBeGreaterThan(220);
    }

    const cards = page.locator("#dataset-catalog [data-catalog-card]");
    if (width < 1024) {
      await expect(cards.first()).toBeVisible();
    } else {
      await expect(page.getByRole("table", { name: tableCopy.caption })).toBeVisible();
      await expect(cards.first()).toBeHidden();
    }
    if (width >= 768 && width < 1024) {
      const [first, second] = await Promise.all([
        cards.nth(0).boundingBox(),
        cards.nth(1).boundingBox(),
      ]);
      expect(first?.y).toBe(second?.y);
      expect(first?.height).toBe(second?.height);
    }
    if (width === 1440) {
      expect((await page.locator("#results-title").boundingBox())?.y).toBeLessThan(220);
      await expect(page.getByRole("heading", { name: catalogCopy.buildPathsTitle })).toBeVisible();
    }

    let documentWidth = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(documentWidth.scroll).toBe(documentWidth.client);

    await page.goto("/datasets/nasa-firms");
    await expect(
      page.getByRole("heading", { name: datasetGuideCopy.guideTitle }),
    ).toBeVisible();
    documentWidth = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(documentWidth.scroll).toBe(documentWidth.client);
  }
});

test("every dataset guide reflows on a mobile viewport", async ({ page }) => {
  test.setTimeout(Math.max(150_000, getAllDatasets().length * 1_200));
  await page.setViewportSize({ width: 360, height: 900 });

  for (const dataset of getAllDatasets()) {
    await page.goto(`/datasets/${dataset.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: dataset.name }),
    ).toBeVisible();

    const widths = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(widths.scroll, `${dataset.id} should not scroll horizontally`).toBe(
      widths.client,
    );
  }
});

test("the global not-found page offers route-neutral recovery", async ({ page }) => {
  for (const path of ["/missing-page", "/apps/not-a-project"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: notFoundCopy.title }),
    ).toBeVisible();
    await expect(page.getByText(notFoundCopy.description)).toBeVisible();
    await expect(
      page.getByRole("link", { name: notFoundCopy.datasetsLabel }),
    ).toHaveAttribute("href", "/");
    await expect(
      page.getByRole("link", { name: notFoundCopy.appsLabel }),
    ).toHaveAttribute("href", "/apps");
  }
});

for (const width of [320, 390, 768, 1023, 1024, 1280, 1536]) {
  test(`search remains visible and stationary while filtering at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const search = page.getByLabel(catalogCopy.searchLabel);
    await expect(search).toBeInViewport({ ratio: 1 });
    await search.focus();
    const before = (await search.boundingBox())!;
    await search.fill('zzzz-no-dataset');
    await expect(page).toHaveURL(/q=zzzz-no-dataset/);
    await expect(search).toBeFocused();
    await expect(search).toBeInViewport({ ratio: 1 });
    const after = (await search.boundingBox())!;
    expect(Math.abs(after.y - before.y)).toBeLessThan(2);
    await search.fill('');
    await expect(search).toBeInViewport({ ratio: 1 });
  });
}

test("the catalog header does not reflow when the page summary clears at 1024px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");
  // Text metrics vary by platform and font loading. A few percent wider title must not
  // decide whether the results count wraps, or the page below it jumps.
  await page.addStyleTag({ content: "#catalog-hero-title { letter-spacing: 0.5px; }" });
  await expect(
    page.getByText(catalogCopy.pageSummary(1, CATALOG_PAGES, 1, Math.min(CATALOG_PAGE_SIZE, DATASET_COUNT))),
  ).toBeVisible();
  const search = page.getByLabel(catalogCopy.searchLabel);
  const before = (await search.boundingBox())!;
  await search.fill("zzzz-no-dataset");
  await expect(page).toHaveURL(/q=zzzz-no-dataset/);
  await expect(page.locator("#results-title")).toHaveText(catalogCopy.resultCount(0));
  const after = (await search.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});
