import assert from "node:assert/strict";
import { assertNoHorizontalScroll, assertViewport, assertWithin, bottom, chapter, menu, openMenu } from "../../scripts/verify-layout.js";

export async function verifyLayout(page, { width }) {
  const frame = page.locator(".lineup-frame");
  assert.equal(await frame.locator(".ln-ship").count(), 30);
  await assertWithin(frame.locator(".ln-ship"), width);
  const map = page.locator(".orrery-frame");
  assert.equal(await map.locator(".orrery-body").count(), 6);
  await assertWithin(map.locator(".pw, .pt"), width);
  await assertWithin(page.locator(".ctree .ct-node"), width);
  for (const chart of [frame, map, page.locator(".ac-tree")]) {
    assert.equal(await chart.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
  }
  if (await frame.locator(".ln-compact-art").first().isVisible()) {
    await page.waitForFunction(() => [...document.querySelectorAll(".ln-compact-horizons")].every((el) => el.getAttribute("d")?.includes("A")));
    await assertWithin(frame.locator(".ln-compact-art"), width);
  }
  if (await map.locator(".orrery-route").isVisible()) {
    await page.waitForFunction(() => document.querySelector(".orrery-route path").getAttribute("d")?.includes("A"));
    await assertWithin(map.locator(".orrery-route"), width);
  }
  const boxes = await Promise.all([".cover-title", ".cover-kv", ".cover-notes"].map((sel) => page.locator(sel).boundingBox()));
  assert.ok(bottom(boxes[0]) <= boxes[1].y && bottom(boxes[1]) <= boxes[2].y, "封面文字区域互不覆盖");
}

export async function verify({ test, url, catalog, hold, modulePattern, clickChapter, waitForLanding, waitForVideo }) {
  await test("星云跨章淡入淡出，停稳后只绘制可见层", async (page) => {
    await page.goto(url);
    await page.locator(".nb-cover.is-visible").waitFor({ state: "attached" });
    assert.equal(await page.locator("#nebula-stage .nb-layer.is-visible").count(), 1);

    // 保留淡出中的旧层；稳定后只剩新层参加混合。
    await clickChapter(page, "credits");
    await waitForLanding(page, "credits");
    await page.locator(".nb-credits.is-visible").waitFor({ state: "attached" });
    await page.waitForFunction(() => {
      const layer = document.querySelector(".nb-credits");
      return Number(layer.style.opacity) === 0.44 && document.querySelectorAll("#nebula-stage .is-visible").length === 1;
    });
    const settled = await page.locator(".nb-credits").evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.visibility, style.mixBlendMode, parseFloat(style.opacity)];
    });
    assert.deepEqual(settled.slice(0, 2), ["visible", "screen"]);
    assert.ok(settled[2] > 0);

    await page.evaluate(() => {
      const el = document.getElementById("arrival");
      // 只改变上游章节的版面，再前往致谢章；星云必须跟随变更后的坐标。
      el.style.paddingBottom = `${parseFloat(getComputedStyle(el).paddingBottom) + 1600}px`;
      document.getElementById("credits").scrollIntoView({ behavior: "instant" });
    });
    await waitForLanding(page, "credits");
    await page.waitForFunction((opacity) => {
      const layer = document.querySelector(".nb-credits");
      return layer.classList.contains("is-visible") && Math.abs(parseFloat(layer.style.opacity) - opacity) < 0.003;
    }, settled[2]);

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.locator(".nb-cover.is-visible").waitFor({ state: "attached" });
    await page.waitForFunction(() => document.querySelectorAll("#nebula-stage .is-visible").length === 1);
    assert.equal(await page.locator(".nb-credits").evaluate((layer) => getComputedStyle(layer).visibility), "hidden");
    assert.equal(await page.locator(".nb-credits").evaluate((layer) => getComputedStyle(layer).willChange), "auto");
  });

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

  await test("星图纵读、横向手势与学院节点", async (page) => {
    await page.goto(url);
    await openMenu(page, 390, 844, true);
    await chapter(page, "academy").tap();
    await waitForLanding(page, "academy");
    const nodes = page.locator(".ctree .ct-node");
    await assertWithin(nodes, 390);
    await nodes.last().tap();
    assert.ok(await nodes.last().evaluate((el) => el.classList.contains("pinned")));
    await openMenu(page, 390, 844, true);
    await chapter(page, "system").tap();
    await waitForLanding(page, "system");
    const map = page.locator(".orrery-frame");
    const bodies = map.locator(".orrery-body");
    assert.deepEqual(await bodies.locator("h4").allTextContents(), ["Veles", "Perun", "Chernobog", "Belobog", "Hors", "？"]);
    const rows = await Promise.all((await bodies.all()).map((el) => el.boundingBox()));
    assert.ok(rows.every((box, index) => !index || bottom(rows[index - 1]) <= box.y));
    const hors = bodies.filter({ hasText: "Hors" });
    await hors.locator(".pw").tap();
    await hors.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const client = await page.context().newCDPSession(page);
    const before = await page.evaluate(() => [scrollX, scrollY]);
    for (const x of [330, 280, 230, 180, 130, 80, 40]) {
      await client.send("Input.dispatchTouchEvent", {
        type: x === 330 ? "touchStart" : "touchMove", touchPoints: [{ x, y: 422 }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    assert.deepEqual(await page.evaluate(() => [scrollX, scrollY]), before);
    assert.equal(await map.evaluate((el) => el.scrollLeft), 0);
    await assertNoHorizontalScroll(page);
  }, { viewport: { width: 390, height: 844 }, touch: true });

  await test("Skia 四个表情共用战斗通讯", async (page) => {
    await page.goto(url);
    await openMenu(page, 390, 844, true);
    await chapter(page, "story").tap();
    await waitForLanding(page, "story");
    const story = page.locator("#story");
    const comms = story.locator(".face-comms");
    const quotes = [
      ["relaxed", "RELAXED // 战斗开始", '"...加油...Skia！"'],
      ["thinking", "THINKING // 抵达前线", '"北天极学院里接受的特训...是时候派上用场辽..."'],
      ["closed", "DROWSY // 遭遇强敌", '"...击毁之后，能分给咱一些残片当纪念品么..."'],
      ["sad", "QUIET // 舰船被毁", '"...为什么会这样呢...唔..."'],
    ];
    assert.equal(await story.locator(".faces button").count(), 4);
    assert.equal(await comms.count(), 1);
    assert.equal(await story.locator(".lines, .aq-arc, .aq-compact-arc").count(), 0);
    assert.equal(await comms.locator(".fc-line").textContent(), quotes[0][2]);
    const readQuote = () => comms.locator(".fc-code, .fc-line").allTextContents();
    for (const [mood, code, line] of quotes) {
      await story.locator(`.faces [data-mood="${mood}"]`).tap();
      assert.equal(await story.locator('.faces [aria-pressed="true"]').getAttribute("data-mood"), mood);
      assert.equal(await story.locator(".st-fig .halo").getAttribute("data-mood"), mood);
      assert.deepEqual(await readQuote(), [code, line]);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await assertWithin(comms, 320);
    await assertViewport(page, 320, 568);
    await assertNoHorizontalScroll(page);
  }, { viewport: { width: 390, height: 844 }, touch: true });

  await test("30 艘舰船的窄屏说明、实录及横竖屏切换", async (page) => {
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

    await assertViewport(page, 390, 844);
    await assertNoHorizontalScroll(page);

    const crescent = page.locator(".ln-ship[data-id='PLSP_crescent']");
    await crescent.tap();
    const row = frame.locator(".ln-row").filter({ has: crescent });
    assert.equal(await crescent.evaluate((el) => getComputedStyle(el).borderTopWidth), "0px");
    const aim = await row.locator(".ln-compact-art").evaluate((svg) => {
      const icon = svg.parentElement.querySelector('.ln-ship[aria-pressed="true"] .ln-icon').getBoundingClientRect();
      const circle = svg.querySelector(".row-reticle circle");
      return Math.abs(svg.getBoundingClientRect().left + circle.cx.baseVal.value - icon.left - icon.width / 2);
    });
    assert.ok(aim < 1, "选中圆环对准舰影");
    const arcDirections = await frame.locator(".ln-compact-horizons").evaluateAll((paths) => paths.flatMap((path) => {
      const arc = document.createElementNS("http://www.w3.org/2000/svg", "path");
      return path.getAttribute("d").match(/M[^M]+/g).map((segment) => {
        arc.setAttribute("d", segment);
        return arc.getPointAtLength(arc.getTotalLength() / 2).y < arc.getPointAtLength(0).y;
      });
    }));
    assert.ok(arcDirections.length > 0 && arcDirections.every(Boolean), "舰队地平线弧与原版同向，中央抬高");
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
