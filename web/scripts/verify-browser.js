import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { serveDist } from "./serve-dist.js";
import { verifyResponsiveLayout } from "./verify-layout.js";
import { assertWebFonts } from "./verify-fonts.js";

const rail = (id) => `#chapter-rail a[data-id="${id}"]`;
const stage = (id) => `#${id} .aperture-wrap`;
const video = (id) => `#${id} video.reel`;
const status = "#topbar-loc .loc-name";
const modulePattern = (chunk) => new RegExp(`/assets/${chunk}-[^/]+[.]js$`);
const PREFETCH_CLIP = new URL("./fixtures/reel-prefetch.webm", import.meta.url);

// 封面期目录按设计尚未显示；直接激活实际按钮，控制首次加载时序。
const clickChapter = (page, id) => page.locator(rail(id)).evaluate((button) => button.click());

function waitForRequest(promise, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`未请求：${label}`)), 15_000);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function hold(page, pattern) {
  const arrived = Promise.withResolvers();
  const gate = Promise.withResolvers();
  await page.route(pattern, async (route) => {
    arrived.resolve();
    await gate.promise;
    await route.continue().catch(() => {});
  });
  return {
    arrived: () => waitForRequest(arrived.promise, pattern),
    release: gate.resolve,
  };
}

const waitForLanding = (page, id) => page.waitForFunction((chapter) => {
  const el = document.getElementById(chapter);
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const top = Math.max(0, el.getBoundingClientRect().top + scrollY - margin);
  return Math.abs(Math.min(top, document.documentElement.scrollHeight - innerHeight) - scrollY) <= 3;
}, id);

const jumpToStage = (page, id) => page.locator(stage(id)).evaluate((el) => {
  const rect = el.getBoundingClientRect();
  window.scrollTo({
    top: scrollY + rect.top + (rect.height - innerHeight) * 0.32,
    behavior: "instant",
  });
});

function waitForVideo(page, id, suffix) {
  return page.waitForFunction(({ selector, suffix }) => {
    const el = document.querySelector(selector);
    return el.currentSrc.includes(suffix) && !el.paused && el.currentTime > 0.04 && el.videoWidth === 2560;
  }, { selector: video(id), suffix });
}

async function verifyIndependentStartup({ test, site, url, hold, catalog }) {
  const { chapterLead, coverImages, coverWait } = site.browser;
  await test("入口脚本挂起时仍显示封面并可原生跳章", async (page) => {
    const entry = await hold(page, modulePattern(site.id));
    try {
      await page.goto(url, { waitUntil: "commit" });
      await entry.arrived();
      for (const selector of coverImages) {
        await page.waitForFunction((selector) => {
          const img = document.querySelector(selector);
          return img?.naturalWidth > 0 && img.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        }, selector);
      }
      await page.locator(".chapter-toggle").click();
      const [target] = site.chapters.slice(1);
      await page.locator(rail(target.id)).click();
      assert.equal(new URL(page.url()).hash, `#${target.id}`);
      await waitForLanding(page, target.id);
    } finally {
      entry.release();
    }
  });

  await test("封面资源挂起时章节仍可挂载和跳转", async (page) => {
    const cover = await hold(page, coverWait);
    try {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await cover.arrived();
      const target = Object.keys(catalog.stages)[0];
      await clickChapter(page, target);
      await page.locator(chapterLead.ready).first().waitFor({ state: "attached" });
      await waitForLanding(page, target);
    } finally {
      cover.release();
    }
  });
}

async function verifyChapterAndReel({ test, site, url, catalog }) {
  const { far, dependency, unrelated } = site.browser;
  const [first] = Object.keys(catalog.stages);
  await test("章节落点与实录播放", async (page) => {
    const delayed = dependency ? await hold(page, modulePattern(dependency)) : null;
    const other = unrelated ? await hold(page, modulePattern(unrelated)) : null;
    try {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await clickChapter(page, far);
      if (delayed) {
        await delayed.arrived();
        await other?.arrived();
        assert.match(await page.locator(status).textContent(), /正在打开/);
        assert.deepEqual(await page.evaluate(() => [scrollY, ...chapterScrolls]), [0]);
        delayed.release();
      }
      // 只等待会改变目标落点的章节，独立模块放行前也能完成滚动。
      await waitForLanding(page, far);
      assert.deepEqual(await page.evaluate(() => chapterScrolls), [far]);
      other?.release();
      if (first) {
        await jumpToStage(page, first);
        const [initial, next] = catalog.stages[first];
        await waitForVideo(page, first, catalog.urls[initial].webm);
        if (next) {
          await page.locator(`#${first} .aperture-wrap button[data-id="${next}"]`).click();
          await waitForVideo(page, first, catalog.urls[next].webm);
        }
      }
    } finally {
      delayed?.release();
      other?.release();
    }
  });
}

async function verifyChapterLead({ test, site, url, catalog }) {
  const lead = site.browser.chapterLead;
  if (!lead) return;
  const [reelId, [clip]] = Object.entries(catalog.stages)[0];
  await test("750 px 提前准备章节，未见舞台不拉取前台媒体", async (page) => {
    const clipUrl = url + catalog.urls[clip].webm;
    const requests = [];
    page.on("request", (req) => requests.push(req.url()));
    const approach = (distance) => page.evaluate(async ({ id, distance }) => {
      const rect = document.getElementById(id).getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, scrollY + rect.top - innerHeight - distance), behavior: "instant" });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, { id: reelId, distance });
    await page.goto(url);
    await approach(850);
    assert.ok(!requests.some((requestUrl) => modulePattern(lead.chunk).test(requestUrl)));
    await approach(650);
    await page.locator(lead.ready).first().waitFor({ state: "attached" });
    const [chapterDistance, stageDistance] = await page.evaluate((id) => {
      const root = document.getElementById(id);
      return [root, root.querySelector(".aperture-wrap")].map((el) => el.getBoundingClientRect().top - innerHeight);
    }, reelId);
    assert.ok(chapterDistance > 0 && chapterDistance < 750);
    assert.ok(stageDistance > 0);
    assert.ok(requests.some((requestUrl) => modulePattern(lead.chunk).test(requestUrl)));
    assert.ok(!requests.includes(clipUrl));
    await jumpToStage(page, reelId);
    await waitForVideo(page, reelId, catalog.urls[clip].webm);
    assert.ok(requests.includes(clipUrl));
  });
}

async function verifyReelContinuation({ test, url, catalog, clickChapter, waitForLanding, jumpToStage, waitForVideo }) {
  const [id, [clip]] = Object.entries(catalog.stages)[0];
  const clipUrl = url + catalog.urls[clip].webm;
  await test("实录部分预取后续读原片，定位并继续播放", async (page) => {
    const requests = [];
    const context = page.context();
    const cached = 128 * 1024;
    const partial = page.waitForResponse((res) => res.url() === clipUrl && res.status() === 206
      && res.request().headers().range === "bytes=65536-131071");
    const tail = context.waitForEvent("response", (res) => res.url() === clipUrl
      && res.request().serviceWorker() && res.request().headers().range?.startsWith(`bytes=${cached}-`));
    context.on("request", (req) => { if (req.url() === clipUrl) requests.push(req.headers().range); });
    await page.goto(url);
    const prefix = await partial;
    await prefix.finished();
    const total = Number(prefix.headers()["content-range"].split("/")[1]);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith("/reel-resume.js"));
    await clickChapter(page, id);
    await waitForLanding(page, id);
    await jumpToStage(page, id);
    await waitForVideo(page, id, "?showcase-resume=");
    const response = await tail;
    assert.equal(response.status(), 206);
    assert.equal(response.headers()["content-range"], `bytes ${cached}-${total - 1}/${total}`);
    assert.equal(Number(response.headers()["content-length"]), total - cached);
    assert.deepEqual(requests, ["bytes=0-65535", "bytes=65536-131071", `bytes=${cached}-${total - 1}`]);

    const seek = await page.locator(video(id)).evaluate(async (el) => {
      const target = el.duration * 0.7;
      const finished = new Promise((resolve) => el.addEventListener("seeked", resolve, { once: true }));
      el.currentTime = target;
      await finished;
      return [target, el.currentTime, el.videoWidth, el.videoHeight];
    });
    assert.ok(Math.abs(seek[0] - seek[1]) < 0.3);
    assert.deepEqual(seek.slice(2), [2560, 1440]);
    await page.waitForFunction(({ id, target }) => {
      const el = document.querySelector(`#${id} video.reel`);
      return !el.paused && el.currentTime > target + 0.04;
    }, { id, target: seek[1] });
  }, { prefetch: true });
}

async function verifyMediaQueue({ test, url, catalog, site }) {
  const stages = Object.entries(catalog.stages);
  if (stages.length < 2) return;
  await test("封面字体挂起时整页预取、远端续跑、让路续传与缓存复用", async (page) => {
    const font = await hold(page, "**/fonts/ShowcaseSerif.woff2");
    const clip = await readFile(PREFETCH_CLIP);
    const chunkBytes = 64 * 1024;
    const ranges = Array.from({ length: Math.ceil(clip.length / chunkBytes) }, (_, i) =>
      `bytes=${i * chunkBytes}-${(i + 1) * chunkBytes - 1}`);
    assert.ok(ranges.length > 1 && clip.length % chunkBytes > 0, "短片需要多个分段及短尾段");
    const clipUrls = stages.map(([, [id]]) => url + catalog.urls[id].webm);
    const [first, second] = clipUrls;
    const last = `bytes ${(ranges.length - 1) * chunkBytes}-${clip.length - 1}/${clip.length}`;
    const imageUrls = new Set(catalog.pictures.map(({ file }) => url + file));
    const sequence = [];
    const holdSecond = Promise.withResolvers();
    const resume = Promise.withResolvers();
    const requests = new Map(clipUrls.map((clipUrl) => [clipUrl, []]));
    let held = false;
    page.on("request", (request) => {
      if (request.resourceType() === "fetch") {
        sequence.push(request.url());
      }
    });
    await page.route((target) => requests.has(target.href), async (route) => {
      const request = route.request();
      const range = request.headers().range;
      const target = request.url();
      requests.get(target).push({ type: request.resourceType(), range });
      if (request.resourceType() !== "fetch" || !ranges.includes(range)) {
        await route.abort();
        return;
      }
      if (target === second && range === ranges[1] && !held) {
        held = true;
        holdSecond.resolve();
        await resume.promise;
      }
      const [start, requestedEnd] = range.slice(6).split("-").map(Number);
      const end = Math.min(clip.length - 1, requestedEnd);
      await route.fulfill({
        status: 206,
        contentType: "video/webm",
        headers: { "Content-Range": `bytes ${start}-${end}/${clip.length}`, "Accept-Ranges": "bytes" },
        body: clip.subarray(start, end + 1),
      }).catch(() => {});
    });
    const assertRequests = (clipUrl, ordered) => assert.deepEqual(requests.get(clipUrl), ordered.map((range) => ({ type: "fetch", range })));
    try {
      const finish = page.waitForResponse((res) => res.url() === second && res.headers()["content-range"] === last, { timeout: 35_000 });
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await font.arrived();
      await waitForRequest(holdSecond.promise, "远端舞台第二段");
      assert.equal(await page.evaluate(() => document.fonts.status), "loading");
      assert.equal(await page.evaluate(() => scrollY), 0);
      assertRequests(first, ranges);
      const firstVideo = sequence.indexOf(first), secondVideo = sequence.indexOf(second);
      assert.ok(sequence.slice(firstVideo + 1, secondVideo).some((requestUrl) => imageUrls.has(requestUrl)), "首段期间图片和实录交替");
      assertRequests(second, ranges.slice(0, 2));
      const cancelled = page.waitForEvent("requestfailed", {
        predicate: (req) => req.url() === second && req.headers().range === ranges[1],
      });
      await page.mouse.wheel(0, 120);
      await cancelled;
      resume.resolve();
      await (await finish).finished();
      // 回近处和进远处都应直接复用，而不是只留最后一个 Blob。
      const near = stages[0][0], far = stages[1][0];
      await clickChapter(page, near);
      await waitForLanding(page, near);
      await jumpToStage(page, near);
      await waitForVideo(page, near, "blob:");
      await clickChapter(page, far);
      await waitForLanding(page, far);
      await jumpToStage(page, far);
      await waitForVideo(page, far, "blob:");
      assertRequests(first, ranges);
      assertRequests(second, [ranges[0], ranges[1], ...ranges.slice(1)]);
    } finally {
      font.release();
      resume.resolve();
    }
  }, { prefetch: true });

  if (site.browser.touchFallback) {
    await test("触屏简化版只预取可展示的图片", async (page) => {
      const requests = [];
      page.on("request", (req) => {
        if (req.resourceType() === "fetch") requests.push(req.url());
      });
      const firstPicture = page.waitForResponse((res) => res.ok() && res.request().resourceType() === "fetch"
        && res.url().startsWith(url) && res.url().endsWith(".webp"));
      await page.goto(url);
      await (await firstPicture).finished();
      assert.ok(await page.locator("body.simple").count());
      assert.equal(await page.locator(".aperture-wrap:visible").count(), 0);
      assert.ok(requests.length > 0 && requests.every((requestUrl) => requestUrl.endsWith(".webp") && !requestUrl.includes("/video/")));
    }, { prefetch: true, viewport: { width: 390, height: 844 }, touch: true });
  }
}

async function verifyMotionAndCapture({ test, site, url }) {
  const { cover, past, far, capture } = site.browser;
  await test("普通动效目录落点与截图入口", async (page) => {
    await page.goto(url);
    await page.locator("#" + cover).evaluate((el) => {
      window.scrollTo({
        top: scrollY + el.getBoundingClientRect().bottom - innerHeight * 0.6,
        behavior: "instant",
      });
    });
    await page.waitForFunction((cls) => document.body.classList.contains(cls), past);
    await page.locator(rail(far)).click();
    await waitForLanding(page, far);
    await page.goto(url + "?" + capture);
    await page.waitForFunction(() => document.body.classList.contains("capture"));
  }, { reducedMotion: "no-preference" });
}

export async function verifyInChromium({ dist, prefix, sites, catalogs }) {
  const started = performance.now();
  const seconds = (since) => ((performance.now() - since) / 1000).toFixed(2);
  const server = await serveDist(dist, prefix);
  let passed = 0;
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ["--no-proxy-server", "--disable-background-networking", "--enable-unsafe-swiftshader"],
    });

    async function test(scope, name, run, {
      prefetch = false, expected404, reducedMotion = "reduce", viewport = { width: 1365, height: 900 }, touch = false,
    } = {}) {
      const label = `[${scope}] ${name}`;
      const began = performance.now();
      let context;
      try {
        context = await browser.newContext({ viewport, screen: viewport, hasTouch: touch, isMobile: touch, reducedMotion });
        const page = await context.newPage();
        page.setDefaultTimeout(15_000);
        await page.addInitScript(({ prefetch }) => {
          if (!prefetch) {
            Object.defineProperty(Navigator.prototype, "connection", {
              get: () => ({ saveData: true }),
            });
          }
          window.chapterScrolls = [];
          const scroll = Element.prototype.scrollIntoView;
          Element.prototype.scrollIntoView = function (options) {
            if (options?.behavior === "instant") {
              chapterScrolls.push(this.id);
            }
            return scroll.call(this, options);
          };
        }, { prefetch });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("response", (response) => {
          if (
            response.status() >= 400 &&
            !expected404?.test(response.url()) &&
            !response.url().endsWith("/favicon.ico")
          ) {
            errors.push(`${response.status()} ${response.url()}`);
          }
        });
        await run(page);
        assert.deepEqual(errors, []);
      } catch (cause) {
        console.error(`浏览器验收：${label} · 失败 · ${seconds(began)} s`);
        throw new Error(label, { cause });
      } finally {
        await context?.close();
      }
      passed++;
      console.log(`浏览器验收：${label} · ${seconds(began)} s`);
    }

    await test("global", "总入口按声明指向全部展页", async (page) => {
      await page.goto(server.url);
      assert.deepEqual(await page.locator("#showcase-sites a").evaluateAll((links) => links.map((a) => a.href)),
        sites.map(({ href }) => server.url + href));
    });

    await test("global", "总入口使用发布包里的中文字体", async (page) => {
      await page.goto(server.url);
      await assertWebFonts(page, [
        { selector: "h1", family: "Showcase Index", file: "ShowcaseIndex.woff2", weight: 600 },
        { selector: "#showcase-sites a", family: "Showcase Index", file: "ShowcaseIndex.woff2", weight: 400 },
      ]);
    });

    for (const site of sites) {
      const url = server.url + site.href;
      const context = {
        test: test.bind(null, `shared/${site.id}`),
        site, url, catalog: catalogs[site.id], hold, modulePattern, clickChapter, waitForLanding,
        waitForRequest, jumpToStage, waitForVideo, video,
      };
      const suite = site.browser.suite
        ? await import(pathToFileURL(join(site.source, site.browser.suite)).href)
        : {};
      if (site.browser.fonts) {
        await context.test("标题、正文与界面实际使用发布包字体", async (page) => {
          await page.goto(url);
          await assertWebFonts(page, site.browser.fonts);
        });
      }
      await verifyIndependentStartup(context);
      await verifyChapterAndReel(context);
      await verifyChapterLead(context);
      await verifyMediaQueue(context);
      await verifyReelContinuation(context);
      if (site.browser.capture) await verifyMotionAndCapture(context);
      await verifyResponsiveLayout({ ...context, verifyLayout: suite.verifyLayout });
      await suite.verify?.({ ...context, test: test.bind(null, `site/${site.id}`) });
    }
    console.log(`浏览器验收：${passed} 项通过 · 总耗时 ${seconds(started)} s`);
  } finally {
    await browser?.close();
    await server.close();
  }
}
