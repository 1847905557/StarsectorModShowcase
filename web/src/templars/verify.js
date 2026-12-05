import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import textures from "./lattice/textures.json" with { type: "json" };
import { assertWithin, bottom, right } from "../../scripts/verify-layout.js";

export async function verifyLayout(page, { width }) {
  await assertWithin(page.locator(".kv-foot > *, #end .av-colo dl"), width);
  await page.locator(".av-title:visible").evaluateAll((titles) => {
    for (const title of titles) {
      const range = new Range();
      range.selectNodeContents(title);
      const box = range.getBoundingClientRect();
      if (box.left < -1 || box.right > innerWidth + 1) throw new Error(`章节标题出屏：${title.textContent}`);
    }
  });
}

export async function verify({
  test, url, site, catalog, hold, modulePattern, clickChapter, waitForLanding, waitForRequest, video,
}) {
  await test("场景贴图就位不挡目录滚动，封面位置来自包内原件", async (page) => {
    const scene = await hold(page, modulePattern("scene"));
    const metadataRequests = [];
    const texturesByUrl = new Set(Object.values(textures).map((file) => url + file));
    const requestedTextures = new Set();
    page.on("request", (req) => {
      if (texturesByUrl.has(req.url())) requestedTextures.add(req.url());
      if (req.url().includes("cross.json")) {
        metadataRequests.push(req.url());
      }
    });
    try {
      await page.goto(url);
      await clickChapter(page, "lattice");
      await waitForLanding(page, "lattice");
      const wrap = page.locator("#lattice .aperture-wrap");
      assert.ok((await wrap.boundingBox()).y > 900);
      // 章节已经挂载，等浏览器处理可见性；静态档案不应触发任何模拟素材。
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(requestedTextures.size, 0);
      await page.locator("#lattice [data-jump-phase=standby]").click();
      await scene.arrived();
      await page.locator("#lattice .aperture-stage.armed").waitFor();
      assert.deepEqual(requestedTextures, texturesByUrl);
      assert.deepEqual(metadataRequests, []);
      const expected = JSON.parse(await readFile(
        site.extraInputs.coverPosition, "utf8"));
      const left = await page.locator(".kv .L.cross").evaluate((el) => parseFloat(el.style.left));
      assert.ok(Math.abs(left - expected.box[0] * 100 / expected.w) < 0.001);
    } finally {
      scene.release();
    }
  });

  await test("封面空闲预取分段，滚动中断并继续同一分段", async (page) => {
    const first = Object.values(catalog.stages)[0][0];
    const clipUrl = url + catalog.urls[first].webm;
    const secondRange = "bytes=65536-131071";
    const outgoing = Promise.withResolvers();
    const resume = Promise.withResolvers();
    let secondCount = 0;
    await page.route(clipUrl, async (route) => {
      if (route.request().headers().range === secondRange && ++secondCount === 1) {
        outgoing.resolve();
        await resume.promise;
      }
      await route.continue().catch(() => {});
    });
    try {
      const firstResponse = page.waitForResponse((res) => res.url() === clipUrl && res.status() === 206);
      await page.goto(url);
      const response = await firstResponse;
      assert.match(response.headers()["content-range"], /^bytes 0-65535\/\d+$/);
      assert.equal(response.request().resourceType(), "fetch");
      assert.equal(await page.locator(video("contact")).evaluate((el) => el.currentSrc), "");
      await waitForRequest(outgoing.promise, secondRange);
      const cancelled = page.waitForEvent("requestfailed", {
        predicate: (req) => req.url() === clipUrl && req.headers().range === secondRange,
      });
      await page.mouse.wheel(0, 300);
      await cancelled;
      resume.resolve();
      const continued = await page.waitForResponse(
        (res) => res.url() === clipUrl && res.request().headers().range === secondRange,
      );
      assert.equal(continued.status(), 206);
    } finally {
      resume.resolve();
    }
  }, { prefetch: true });

  await test("封面不滚动也继续预取远端图片，并与实录分段轮换", async (page) => {
    const farUrl = url + "bg/smite.webp";
    const pictureUrls = new Set(catalog.pictures.map(({ file }) => url + file));
    const requests = [];
    page.on("request", (request) => {
      if (request.resourceType() !== "fetch") return;
      if (pictureUrls.has(request.url())) {
        requests.push("picture");
      } else if (request.headers().range && request.url().endsWith(".webm")) {
        requests.push("video");
      }
    });
    const far = page.waitForResponse(
      (res) => res.url() === farUrl && res.ok() && res.request().resourceType() === "fetch",
      { timeout: 60_000 },
    );
    await page.goto(url);
    await (await far).finished();
    assert.equal(await page.evaluate(() => scrollY), 0);
    const firstPicture = requests.indexOf("picture");
    assert.ok(firstPicture > 0 && requests.slice(firstPicture + 1).includes("video"), requests.join(", "));
    const transfer = await page.evaluate(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      return performance.getEntriesByName(url).find((entry) => entry.initiatorType === "img").transferSize;
    }, farUrl);
    assert.equal(transfer, 0);
  }, { prefetch: true });

  await test("跳转时暂停正在下载的后台图片", async (page) => {
    const weapon = url + "static/weapons/clarent_tube.webp";
    const outgoing = Promise.withResolvers();
    const resume = Promise.withResolvers();
    await page.route(weapon, async (route) => {
      if (route.request().resourceType() === "fetch") {
        outgoing.resolve();
        await resume.promise;
      }
      await route.continue().catch(() => {});
    });
    try {
      await page.goto(url);
      await waitForRequest(outgoing.promise, weapon);
      const cancelled = page.waitForEvent("requestfailed", {
        predicate: (request) => request.url() === weapon && request.resourceType() === "fetch",
      });
      await clickChapter(page, "lattice");
      await cancelled;
      await waitForLanding(page, "lattice");
    } finally {
      resume.resolve();
    }
  }, { prefetch: true });

  await test("矮横屏晶格模拟、独立滚动与下一章", async (page) => {
    await page.goto(url + "?s=lattice&at=0.50");
    const stage = page.locator("#lattice .aperture-stage.armed");
    await stage.waitFor();
    const boxes = await Promise.all([".index", ".aperture-frame", ".beats", ".hud", ".stage-meta"]
      .map((sel) => stage.locator(sel).boundingBox()));
    const [tabs, frame, notes, hud, meta] = boxes;
    assert.ok(bottom(tabs) <= frame.y && bottom(tabs) <= hud.y);
    assert.ok(right(frame) <= hud.x && right(notes) <= hud.x);
    assert.ok(bottom(frame) <= notes.y && Math.max(bottom(notes), bottom(hud)) <= meta.y && bottom(meta) <= 390);
    await assertWithin(stage.locator(".index button, .hud, .stage-next"), 844);
    const before = await page.evaluate(() => scrollY);
    await stage.locator(".hud").hover();
    await page.mouse.wheel(0, 96);
    await page.waitForFunction(() => document.querySelector("#lattice .hud").scrollTop > 0);
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - before) <= 2, "面板滚动不带动舞台离开");
    const lastFire = stage.locator(".fire .opts button").last();
    await lastFire.click();
    assert.equal(await lastFire.getAttribute("aria-checked"), "true");
    await stage.locator(".index button[data-id='priwen']").click();
    assert.equal(await stage.locator(".beat.on").getAttribute("data-beat"), "priwen");
    await stage.locator(".stage-next").click();
    await waitForLanding(page, "crusade");
  }, { viewport: { width: 844, height: 390 }, reducedMotion: "no-preference" });

  await test("窄屏圣战剪影解码保持章节落点", async (page) => {
    const silhouettes = await hold(page, /\/silhouettes\/[^/]+\.webp$/);
    try {
      await page.goto(url);
      await clickChapter(page, "end");
      await waitForLanding(page, "end");
      await silhouettes.arrived();
      const before = await page.evaluate(() => scrollY);
      const images = page.locator("#crusade .sight-item img");
      assert.equal(await images.count(), 2);
      silhouettes.release();
      await images.evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - before) <= 2);
      await waitForLanding(page, "end");
    } finally {
      silhouettes.release();
    }
  }, { viewport: { width: 320, height: 568 } });

}
