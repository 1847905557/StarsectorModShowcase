import assert from "node:assert/strict";

const VIEWPORTS = [
  [1920, 1080], [1280, 1024], [1101, 900], [1024, 768], [768, 1024], [844, 390],
  [320, 568], [360, 640], [430, 932, true], [390, 844, true], [320, 568, true], [667, 375, true],
];

export const bottom = (box) => box.y + box.height;
export const right = (box) => box.x + box.width;
const press = (locator, touch) => touch ? locator.tap() : locator.click();
export const menu = (page) => page.locator(".chapter-toggle");
export const chapter = (page, id) => page.locator(`#chapter-rail a[data-id="${id}"]`);

export async function assertViewport(page, width, height) {
  const sizes = await page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement;
    return [clientWidth, scrollWidth, innerWidth, innerHeight];
  });
  assert.deepEqual(sizes, [width, width, width, height], "整页宽度与浏览器视口一致");
}

export async function assertNoHorizontalScroll(page) {
  const overflow = await page.locator("body *").evaluateAll((elements) => elements.filter((el) => {
    return el.scrollWidth > el.clientWidth + 1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowX);
  }).map((el) => el.outerHTML.split(">")[0]));
  assert.deepEqual(overflow, [], "页面内没有可以横向滚动的区域");
}

export async function assertWithin(locator, width) {
  for (const el of await locator.all()) {
    const box = await el.boundingBox();
    assert.ok(box && box.x >= -1 && right(box) <= width + 1, await el.evaluate((node) => node.outerHTML.slice(0, 160)));
  }
}

export async function openMenu(page, width, height, touch) {
  await press(menu(page), touch);
  assert.equal(await menu(page).getAttribute("aria-expanded"), "true");
  const panel = page.locator("#chapter-rail");
  await panel.waitFor();
  await assertWithin(panel, width);
  const box = await panel.boundingBox();
  assert.ok(box.y >= 0 && bottom(box) <= height, "短视口内目录可独立滚动");
}

export async function verifyResponsiveLayout({ test, site, url, clickChapter, waitForLanding, verifyLayout }) {
  const { far, touchFallback } = site.browser;
  for (const [width, height, touch = false] of VIEWPORTS) {
    const simple = Boolean(touch && touchFallback);
    await test(`${width}×${height}${touch ? " 触屏" : ""}版面与目录`, async (page) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator("body").evaluate((el) => el.classList.contains("simple")), simple);
      if (await menu(page).isVisible()) {
        await openMenu(page, width, height, touch);
        if (simple) {
          assert.equal(await page.locator("#chapter-rail a:visible").count(), touchFallback.chapters);
          await press(chapter(page, touchFallback.id), touch);
          await waitForLanding(page, touchFallback.id);
          await openMenu(page, width, height, touch);
        }
        await press(chapter(page, far), touch);
        assert.equal(await menu(page).getAttribute("aria-expanded"), "false");
      } else {
        await clickChapter(page, far);
      }
      await waitForLanding(page, far);
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: "instant" });
        return document.fonts.ready;
      });
      await assertViewport(page, width, height);
      await assertNoHorizontalScroll(page);
      await assertWithin(page.locator(".topbar .brand, .topbar .chapter-toggle:visible, .topbar button:visible"), width);
      await verifyLayout?.(page, { width, height, touch, simple });
    }, { viewport: { width, height }, touch });
  }
}
