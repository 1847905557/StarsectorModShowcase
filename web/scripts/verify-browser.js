import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { serveDist } from "./serve-dist.js";
import { verifyResponsiveLayout } from "./verify-layout.js";
import { assertWebFonts } from "./verify-fonts.js";

const rail = (id) => `#chapter-rail button[data-id="${id}"]`;
const stage = (id) => `#${id} .aperture-wrap`;
const video = (id) => `#${id} video.reel`;
const status = "#topbar-loc .loc-name";
const modulePattern = (chunk) => new RegExp(`/assets/${chunk}-[^/]+[.]js$`);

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
      await verifyChapterAndReel(context);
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
