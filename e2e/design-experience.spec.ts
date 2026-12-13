import { expect, test } from '@playwright/test';

const families = ['/', '/apps', '/collections', '/collections/first-builds', '/themes/environment-hazards', '/datasets/usgs-earthquakes', '/datasets/nasa-firms', '/contribute', '/404'];
for (const width of [320, 390, 768, 1023, 1024, 1280, 1536]) {
  test(`shared surfaces reflow at ${width}px`, async ({ page, browserName }, info) => {
    test.skip(browserName !== 'chromium' && ![390, 1280].includes(width));
    for (const path of families) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if ([390,1280].includes(width)) await page.screenshot({ path: info.outputPath(`${path.replace(/[^a-z0-9]/gi, '_') || 'home'}.png`) });
    }
  });
}

test('200% text and reduced motion retain search and reading context', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of families) {
    await page.goto(path);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('main h1')).toBeVisible();
  }
});

test('TravelCanary source list remains readable at narrow and desktop widths and 200% text', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium');
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/apps/travelcanary');
    const sources = page.locator('main section[aria-labelledby="app-sources-title"] > section > ul > li');
    expect(await sources.count()).toBeGreaterThan(20);
    await sources.last().scrollIntoViewIfNeeded();
    await expect(sources.last()).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 390) {
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByRole('heading', { level: 1, name: 'TravelCanary' })).toBeVisible();
    }
  }
});

test('guide anchors use the shared shell offset without an extra fixed-header gap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/datasets/usgs-earthquakes');
    await page.locator('a[href="#getting-started"]').click();
    const shell = await page.locator('header.foundation-header').boundingBox();
    const section = await page.locator('#getting-started').boundingBox();
    expect(section!.y - shell!.height).toBeGreaterThanOrEqual(16);
    expect(section!.y - shell!.height).toBeLessThanOrEqual(33);
    await expect(page.locator('#guide-title')).toBeInViewport({ ratio: 1 });
  }
});

test('catalog and contribution fields use the accessible input boundary token', async ({ page }) => {
  for (const path of ['/', '/contribute']) {
    await page.goto(path);
    for (const field of await page.locator('input[type="search"], select, textarea').all()) {
      await expect(field).toHaveCSS('border-color', 'rgb(87, 96, 117)');
    }
  }
});

test('contribution labels stay directly above their controls when the form reflows', async ({ page }) => {
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/contribute');
    for (const id of ['theme-guide', 'difficulty-guide']) {
      const label = await page.locator(`label[for="${id}"]`).boundingBox();
      const field = await page.locator(`#${id}`).boundingBox();
      expect(Math.abs(label!.x - field!.x)).toBeLessThanOrEqual(1);
      expect(field!.y - label!.y - label!.height).toBeGreaterThanOrEqual(7);
      expect(field!.y - label!.y - label!.height).toBeLessThanOrEqual(9);
    }
  }
});




test('one shared header renders and offsets track its actual height', async ({ page }) => {
  for (const width of [320, 390, 768, 1023, 1024, 1279, 1280, 1536]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const header = page.locator('header.foundation-header');
    const logo = page.getByRole('link', { name: 'Trilemma Foundation home' });
    await expect(page.locator('header')).toHaveCount(1);
    await expect(header).toBeVisible();
    await expect(header.locator('nav[aria-label="Primary"]')).toHaveCount(1);
    await expect(header.getByRole('link', { name: /^(Tournaments|Playbook|Catalog|Mentorship|Manifesto|Projects)$/ })).toHaveCount(0);
    const menu = page.getByRole('button', { name: 'Open Menu', exact: true });
    await expect(header).toHaveAttribute('data-row', /^(desktop|menu)$/);
    const desktopRow = (await header.getAttribute('data-row')) === 'desktop';
    if (desktopRow) await expect(menu).toBeHidden();
    else await expect(menu).toBeVisible();
    const box = await header.boundingBox();
    const logoBox = await logo.boundingBox();
    await expect(logo).toHaveAttribute('href', 'https://www.trilemma.foundation/');
    await expect(logo.locator('img')).toHaveAttribute('src', '/foundation/logos/trilemma-foundation-logo-dark.png');
    await expect(logo.locator('img')).toHaveAttribute('alt', '');
    await expect.poll(() => logo.locator('img').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    expect(box!.y).toBe(0);
    expect(logoBox!.width).toBeGreaterThanOrEqual(44);
    expect(logoBox!.height).toBeGreaterThanOrEqual(44);
    expect(logoBox!.x + logoBox!.width / 2).toBeCloseTo(box!.x + box!.width / 2, 0);
    expect(box!.height).toBeLessThan(desktopRow ? 65 : 120);
    await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--foundation-shell-height')))).toBeCloseTo(box!.height, 0);
    for (const link of await header.locator('a:visible').all()) await expect(link).toBeInViewport({ ratio: 1 });
  }
});

for (const [width, textScale, row] of [
  [1024, 100, 'menu'],
  [1279, 100, 'menu'],
  [1280, 100, 'desktop'],
  [1280, 125, 'menu'],
  [1536, 125, 'desktop'],
] as const) {
  test(`header row at ${width}px with ${textScale}% text is ${row}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await page.evaluate((scale) => {
      document.documentElement.style.fontSize = `${scale}%`;
    }, textScale);
    const header = page.locator('header.foundation-header');
    await expect(header).toHaveAttribute('data-row', row);
    const primary = header.getByRole('navigation', { name: 'Primary', exact: true });
    const menu = page.getByRole('button', { name: 'Open Menu', exact: true });
    if (row === 'desktop') {
      await expect(primary).toBeVisible();
      await expect(menu).toBeHidden();
    } else {
      await expect(primary).toBeHidden();
      await expect(menu).toBeVisible();
    }
  });
}

test('narrow header keeps the site name, logo, and menu button in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/apps');
  const header = page.locator('header.foundation-header');
  const brand = header.getByRole('link', { name: 'Data', exact: true });
  const logo = header.getByRole('link', { name: 'Trilemma Foundation home' });
  const menu = header.getByRole('button', { name: 'Open Menu', exact: true });
  const brandBox = await brand.boundingBox();
  const logoBox = await logo.boundingBox();
  expect(brandBox!.y).toBeCloseTo(logoBox!.y, 0);
  for (const target of [brand, logo, menu]) await expect(target).toBeInViewport({ ratio: 1 });
});

test('mobile menu lists the primary routes at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/apps');
  const panel = page.locator('#mobile-navigation');
  await page.getByRole('button', { name: 'Open Menu', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Close Menu', exact: true })).toBeVisible();
  await expect(panel.getByRole('link')).toHaveText(['Datasets', 'Apps', 'Build Paths', 'Contribute']);
  await expect(panel.getByRole('link', { name: 'Apps', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('mobile menu traps focus and Escape returns focus to Open Menu at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/apps');
  const openButton = page.getByRole('button', { name: 'Open Menu', exact: true });
  // The trap cycles from the menu button through the panel links and back.
  const focusInMenu = () => page.evaluate(() => {
    const active = document.activeElement;
    return Boolean(active?.closest('#mobile-navigation') || active?.getAttribute('aria-label') === 'Close Menu');
  });
  await openButton.click();
  await expect(page.locator('#mobile-navigation')).toHaveAttribute('data-open', 'true');
  await expect(page.locator('#main-content')).toHaveAttribute('inert', '');
  await expect.poll(focusInMenu).toBe(true);
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press('Tab');
    expect(await focusInMenu(), `Tab ${press + 1}`).toBe(true);
  }
  for (let press = 0; press < 3; press++) {
    await page.keyboard.press('Shift+Tab');
    expect(await focusInMenu(), `Shift+Tab ${press + 1}`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-navigation')).toHaveAttribute('data-open', 'false');
  await expect(page.getByRole('button', { name: 'Open Menu', exact: true })).toBeFocused();
});

test('centered Foundation link and header routes remain usable with 200% header text', async ({ page }) => {
  for (const width of [320, 1024, 1279, 1280, 1536]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/apps');
    await page.addStyleTag({ content: '.foundation-header a { font-size: 28px !important; }' });
    const header = page.locator('header.foundation-header');
    const logo = page.getByRole('link', { name: 'Trilemma Foundation home' });
    const headerBox = await header.boundingBox();
    const logoBox = await logo.boundingBox();
    expect(logoBox!.x + logoBox!.width / 2).toBeCloseTo(headerBox!.x + headerBox!.width / 2, 0);
    const targets = [
      header.getByRole('link', { name: 'Data', exact: true }),
      logo,
      header.getByRole('button', { name: 'Open Menu', exact: true }),
      ...await header.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('link').all(),
    ];
    const visible = [];
    for (const target of targets) if (await target.isVisible()) visible.push(target);
    const boxes = await Promise.all(visible.map((target) => target.boundingBox()));
    for (const box of boxes) expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    for (const link of visible) await expect(link).toBeInViewport({ ratio: 1 });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false);
      }
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('header navigation links change routes from the keyboard', async ({ page }) => {
  await page.goto('/');
  const primary = page.getByRole('navigation', { name: 'Primary', exact: true });
  const apps = primary.getByRole('link', { name: 'Apps', exact: true });
  await apps.focus();
  await expect(apps).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/apps\/?$/);
  await expect(primary.getByRole('link', { name: 'Apps', exact: true })).toHaveAttribute('aria-current', 'page');
});
