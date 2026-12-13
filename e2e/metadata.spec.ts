import { expect, test } from "@playwright/test";
import { siteCopy } from "../src/content/site-copy";
import { getActiveDatasets } from "../src/lib/datasets";
import { getAllCollections } from "../src/lib/collections";
import { DATASET_THEMES } from "../src/lib/schema";

const appNames = [
  ["titanskies", "TitanSkies"],
  ["hyperoptions", "HyperOptions"],
  ["travelcanary", "TravelCanary"],
  ["househunter", "HouseHunter"],
  ["rockyroad", "RockyRoad"],
  ["stackingsats", "StackingSats"],
] as const;

test("public routes expose canonical and social metadata", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
    "content",
    "strict-origin-when-cross-origin",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://data.trilemma.foundation",
  );
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
    "content",
    siteCopy.name,
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );

  await page.goto("/contribute");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://data.trilemma.foundation/contribute",
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    "https://data.trilemma.foundation/contribute",
  );
});

test("dataset guides expose canonical metadata and valid JSON-LD", async ({
  page,
}) => {
  await page.goto("/datasets/usgs-earthquakes");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://data.trilemma.foundation/datasets/usgs-earthquakes",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "USGS Earthquake Catalog",
  );
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
    "content",
    siteCopy.name,
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://data.trilemma.foundation/foundation/logos/trilemma-foundation-logo-white.png",
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    "content",
    "https://data.trilemma.foundation/foundation/logos/trilemma-foundation-logo-white.png",
  );
  await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute(
    "content",
    "Trilemma Foundation",
  );

  const jsonLd = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? "null",
  );
  expect(jsonLd).toMatchObject({
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "USGS Earthquake Catalog",
    url: "https://data.trilemma.foundation/datasets/usgs-earthquakes",
  });
  expect(jsonLd.keywords).toEqual(
    expect.arrayContaining(["Natural Hazards", "Geospatial", "Hazard Monitoring"]),
  );
});

test("Apps listing and each project have their own canonical and social metadata", async ({ page }) => {
  for (const [path, title] of [["/apps", "Apps"], ...appNames.map(([slug, name]) => [`/apps/${slug}`, name])] as const) {
    await page.goto(path);
    const canonical = `https://data.trilemma.foundation${path}`;
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/);
  }
});

test("robots and sitemap enumerate the public static application", async ({
  request,
}) => {
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  await expect(robots.text()).resolves.toContain(
    "Sitemap: https://data.trilemma.foundation/sitemap.xml",
  );

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const body = await sitemap.text();
  expect(body).toContain("<loc>https://data.trilemma.foundation</loc>");
  expect(body).toContain("<loc>https://data.trilemma.foundation/collections</loc>");
  expect(body).toContain("<loc>https://data.trilemma.foundation/contribute</loc>");
  expect(body).toContain("<loc>https://data.trilemma.foundation/apps</loc>");
  for (const [slug] of appNames) {
    expect(body).toContain(`<loc>https://data.trilemma.foundation/apps/${slug}</loc>`);
  }
  expect(body).not.toContain("<loc>https://data.trilemma.foundation/compare</loc>");
  const datasets = getActiveDatasets();
  for (const dataset of datasets) {
    expect(body).toContain(
      `<loc>https://data.trilemma.foundation/datasets/${dataset.id}</loc>`,
    );
  }
  const extra =
    1 + 1 + 1 + DATASET_THEMES.length + getAllCollections().length;
  expect(body.match(/<loc>/g)).toHaveLength(datasets.length + extra + 7);
});
