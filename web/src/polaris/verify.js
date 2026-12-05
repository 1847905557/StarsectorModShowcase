import assert from "node:assert/strict";
import { assertViewport, assertWithin, bottom, chapter, menu, openMenu } from "../../scripts/verify-layout.js";

export async function verifyLayout(page, { width }) {
  const frame = page.locator(".lineup-frame");
  assert.equal(await frame.locator(".ln-ship").count(), 30);
  const dims = await frame.evaluate((el) => [el.clientWidth, el.scrollWidth]);
  if (width >= 1125 || width <= 900) assert.equal(dims[0], dims[1]);
  else assert.ok(dims[1] > dims[0], "窄桌面的比例图在自己的图幅内横滑");
  const boxes = await Promise.all([".cover-title", ".cover-kv", ".cover-notes"].map((sel) => page.locator(sel).boundingBox()));
  assert.ok(bottom(boxes[0]) <= boxes[1].y && bottom(boxes[1]) <= boxes[2].y, "封面文字区域互不覆盖");
}

export async function verify({ test, url, catalog, hold, modulePattern, clickChapter, waitForLanding, waitForVideo }) {
  await test("连续点击只滚到最后选择", async (page) => {
    const delayed = await hold(page, modulePattern("sections_mid"));
    try {
      await page.goto(url);
      await clickChapter(page, "credits");
      await delayed.arrived();
      await clickChapter(page, "arrival");
      await waitForLanding(page, "arrival");
      const completed = page.waitForResponse(modulePattern("sections_mid"));
      delayed.release();
      await completed;
      await page.waitForTimeout(200);
      assert.deepEqual(await page.evaluate(() => chapterScrolls), ["arrival"]);
    } finally {
      delayed.release();
    }
  });

  await test("必要章节缺失时留在原处，仍可打开其他章节", async (page) => {
    await page.route(modulePattern("sections_mid"), (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto(url);
    await clickChapter(page, "credits");
    await page.getByText("章节加载失败 · 请刷新").waitFor();
    assert.deepEqual(await page.evaluate(() => [scrollY, ...chapterScrolls]), [0]);
    await clickChapter(page, "arrival");
    await waitForLanding(page, "arrival");
  }, { expected404: modulePattern("sections_mid") });

  await test("Polaris：30 艘舰船的窄屏说明、比例图、实录及横竖屏切换", async (page) => {
    await page.goto(url);
    await openMenu(page, 390, 844, true);
    await page.keyboard.press("Escape");
    assert.equal(await menu(page).getAttribute("aria-expanded"), "false");
    await openMenu(page, 390, 844, true);
    await chapter(page, "fleet").tap();
    await waitForLanding(page, "fleet");
    const frame = page.locator(".lineup-frame");
    assert.equal(await frame.locator(".ln-row").count(), 5);
    const ships = frame.locator(".ln-ship");
    await assertWithin(ships, 390);
    const selected = await ships.evaluateAll((buttons) => buttons.map((button) => {
      button.click();
      const name = button.querySelector(".ln-cap").lastChild.textContent;
      const note = document.getElementById(button.getAttribute("aria-controls"));
      const bounds = note.getBoundingClientRect();
      return button.getAttribute("aria-pressed") === "true" && note.querySelector(".nt-head b").textContent === name
        && bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth && note.scrollWidth === note.clientWidth;
    }));
    assert.deepEqual(selected, Array(30).fill(true), "每艘都有完整可读的本组注记");

    const view = page.locator(".lineup-view");
    await view.tap();
    assert.equal(await view.getAttribute("aria-pressed"), "true");
    assert.equal(await frame.evaluate((el) => { el.scrollLeft = 200; return el.scrollLeft; }), 200);
    await assertViewport(page, 390, 844);
    await view.tap();
    assert.equal(await view.getAttribute("aria-pressed"), "false");
    assert.equal(await frame.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
    assert.equal(await ships.count(), 30);

    const crescent = page.locator(".ln-ship[data-id='PLSP_crescent']");
    await crescent.tap();
    const row = frame.locator(".ln-row").filter({ has: crescent });
    await row.locator(".nt-jump").tap();
    await waitForVideo(page, "fleet", catalog.urls.fleet_03.webm);
    const stage = page.locator("#fleet .aperture-stage.armed");
    await stage.locator(".fleet-index button").first().tap();
    await waitForVideo(page, "fleet", catalog.urls.fleet_01.webm);
    await page.setViewportSize({ width: 667, height: 375 });
    await assertViewport(page, 667, 375);
    await assertWithin(ships, 667);
  }, { viewport: { width: 390, height: 844 }, touch: true });
}
