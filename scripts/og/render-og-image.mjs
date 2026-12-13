// Renders public/og-image.png, the 1200x630 social card for the catalog.
// Brand v1.3 ink card: white logo top-left, gold Label, paper Title, mist URL.
// Run: node scripts/og/render-og-image.mjs
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const outputPath = join(root, "public", "og-image.png");

const [logo, poppins, poppinsBold, inter] = await Promise.all([
  readFile(join(root, "public", "foundation", "logos", "trilemma-foundation-logo-white.png")),
  readFile(join(root, "public", "foundation", "fonts", "poppins-latin-600-normal.woff2")),
  readFile(join(root, "public", "foundation", "fonts", "poppins-latin-700-normal.woff2")),
  readFile(join(root, "public", "foundation", "fonts", "inter-latin-400-normal.woff2")),
]);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @font-face { font-family: "Poppins"; font-weight: 600; src: url(data:font/woff2;base64,${poppins.toString("base64")}) format("woff2"); }
  @font-face { font-family: "Poppins"; font-weight: 700; src: url(data:font/woff2;base64,${poppinsBold.toString("base64")}) format("woff2"); }
  @font-face { font-family: "Inter"; font-weight: 400; src: url(data:font/woff2;base64,${inter.toString("base64")}) format("woff2"); }
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { background: #101521; color: #F6F5F0; font-family: Inter, Arial, sans-serif; }
  .card { box-sizing: border-box; width: 1200px; height: 630px; padding: 80px; display: flex; flex-direction: column; justify-content: space-between; }
  .logo { display: block; width: 300px; height: auto; }
  .label { margin: 0 0 24px; font-family: Poppins, Arial, sans-serif; font-weight: 600; font-size: 20px; line-height: 1; letter-spacing: 0.18em; text-transform: uppercase; color: #E3B656; }
  .title { margin: 0; max-width: 960px; font-family: Poppins, Arial, sans-serif; font-weight: 700; font-size: 64px; line-height: 1.1; letter-spacing: -0.01em; color: #F6F5F0; }
  .url { margin: 32px 0 0; font-size: 24px; line-height: 1.55; color: #AAB2C6; }
</style>
</head>
<body>
  <main class="card">
    <img class="logo" alt="Trilemma Foundation" src="data:image/png;base64,${logo.toString("base64")}" />
    <div>
      <p class="label">Trilemma Data</p>
      <h1 class="title">Choose a Dataset, Build a Microproduct</h1>
      <p class="url">data.trilemma.foundation</p>
    </div>
  </main>
</body>
</html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({
    type: "png",
    clip: { x: 0, y: 0, width: 1200, height: 630 },
  });
  await writeFile(outputPath, png);
  console.log(`Wrote ${outputPath} (${png.length} bytes)`);
} finally {
  await browser.close();
}
