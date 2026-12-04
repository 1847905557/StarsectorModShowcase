import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { serveDist } from "./serve-dist.js";

const CASES = {
  polaris: {
    first: "fleet",
    far: "credits",
    dependency: "sections_mid",
    cover: "cover",
    past: "past-cover",
    capture: "s=fleet-reel&at=0.5&capture",
  },
  templars: {
    first: "contact",
    far: "end",
    dependency: "crusade",
    cover: "kv",
    past: "past-kv",
    capture: "s=contact&at=0.5&ship=tem_jesuit&capture",
  },
};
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
  const top = document.getElementById(chapter).getBoundingClientRect().top + scrollY;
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

export async function verifyInChromium({ dist, prefix, catalogs }) {
  const site = await serveDist(dist, prefix);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ["--no-proxy-server", "--disable-background-networking", "--enable-unsafe-swiftshader"],
    });

    async function test(name, run, { prefetch = false, expected404, reducedMotion = "reduce" } = {}) {
      const context = await browser.newContext({
        viewport: { width: 1365, height: 900 },
        reducedMotion,
      });
      try {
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
        assert.deepEqual(errors, [], name);
        console.log(`浏览器验收：${name}`);
      } finally {
        await context.close();
      }
    }

    await test("总入口指向两个展页", async (page) => {
      await page.goto(site.url);
      assert.deepEqual((await page.locator("a").evaluateAll((links) => links.map((a) => a.href))).sort(),
        [site.url + "polaris/", site.url + "templars/"]);
    });

    for (const [mod, { first, far, dependency }] of Object.entries(CASES)) {
      const { stages, urls } = catalogs[mod];
      await test(`${mod}：等待必要章节、落点、播放和切换`, async (page) => {
        const delayed = await hold(page, modulePattern(dependency));
        const unrelated = mod === "polaris"
          ? await hold(page, modulePattern("arrival"))
          : null;
        try {
          await page.goto(site.url + mod + "/", { waitUntil: "domcontentloaded" });
          await clickChapter(page, far);
          await delayed.arrived();
          await unrelated?.arrived();
          assert.match(await page.locator(status).textContent(), /正在打开/);
          assert.deepEqual(await page.evaluate(() => [scrollY, ...chapterScrolls]), [0]);
          delayed.release();
          // Polaris 的来者不会推移后文，即使它仍挂起，此处也必须到达远端章节。
          await waitForLanding(page, far);
          assert.deepEqual(await page.evaluate(() => chapterScrolls), [far]);
          unrelated?.release();
          await jumpToStage(page, first);
          const [initial, next] = stages[first];
          await waitForVideo(page, first, urls[initial].webm);
          await page.locator(`#${first} .aperture-wrap button[data-id="${next}"]`).click();
          await waitForVideo(page, first, urls[next].webm);
        } finally {
          delayed.release();
          unrelated?.release();
        }
      });
    }

    for (const [mod, { cover, past, far, capture }] of Object.entries(CASES)) {
      await test(mod + "：普通动效目录落点与截图入口", async (page) => {
        await page.goto(site.url + mod + "/");
        await page.locator("#" + cover).evaluate((el) => {
          window.scrollTo({
            top: scrollY + el.getBoundingClientRect().bottom - innerHeight * 0.6,
            behavior: "instant",
          });
        });
        await page.waitForFunction((cls) => document.body.classList.contains(cls), past);
        await page.locator(rail(far)).click();
        await waitForLanding(page, far);
        await page.goto(site.url + mod + "/?" + capture);
        await page.waitForFunction(() => document.body.classList.contains("capture"));
      }, { reducedMotion: "no-preference" });
    }

    await test("Templars：场景贴图就位不挡目录滚动，封面位置来自包内原件", async (page) => {
      const scene = await hold(page, modulePattern("scene"));
      const metadataRequests = [];
      page.on("request", (req) => {
        if (req.url().includes("cross.json")) {
          metadataRequests.push(req.url());
        }
      });
      try {
        await page.goto(site.url + "templars/");
        await clickChapter(page, "lattice");
        await scene.arrived();
        await waitForLanding(page, "lattice");
        assert.deepEqual(metadataRequests, []);
        const expected = JSON.parse(await readFile(
          new URL("../../posters/templars/assets/cover/layers/cross.json", import.meta.url), "utf8"));
        const left = await page.locator(".kv .L.cross").evaluate((el) => parseFloat(el.style.left));
        assert.ok(Math.abs(left - expected.box[0] * 100 / expected.w) < 0.001);
      } finally {
        scene.release();
      }
    });

    await test("连续点击只滚到最后选择", async (page) => {
      const delayed = await hold(page, modulePattern("sections_mid"));
      try {
        await page.goto(site.url + "polaris/");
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
      await page.goto(site.url + "polaris/");
      await clickChapter(page, "credits");
      await page.getByText("章节加载失败 · 请刷新").waitFor();
      assert.deepEqual(await page.evaluate(() => [scrollY, ...chapterScrolls]), [0]);
      await clickChapter(page, "arrival");
      await waitForLanding(page, "arrival");
    }, { expected404: modulePattern("sections_mid") });

    await test("封面空闲预取分段，滚动中断并继续同一分段", async (page) => {
      const first = Object.values(catalogs.templars.stages)[0][0];
      const url = site.url + "templars/" + catalogs.templars.urls[first].webm;
      const secondRange = "bytes=262144-524287";
      const outgoing = Promise.withResolvers();
      const resume = Promise.withResolvers();
      let secondCount = 0;
      await page.route(url, async (route) => {
        if (route.request().headers().range === secondRange && ++secondCount === 1) {
          outgoing.resolve();
          await resume.promise;
        }
        await route.continue().catch(() => {});
      });
      try {
        const firstResponse = page.waitForResponse((res) => res.url() === url && res.status() === 206);
        await page.goto(site.url + "templars/");
        const response = await firstResponse;
        assert.match(response.headers()["content-range"], /^bytes 0-262143\/\d+$/);
        assert.equal(response.request().resourceType(), "fetch");
        assert.equal(await page.locator(video("contact")).evaluate((el) => el.currentSrc), "");
        await waitForRequest(outgoing.promise, secondRange);
        const cancelled = page.waitForEvent("requestfailed", {
          predicate: (req) => req.url() === url && req.headers().range === secondRange,
        });
        await page.mouse.wheel(0, 300);
        await cancelled;
        resume.resolve();
        const continued = await page.waitForResponse(
          (res) => res.url() === url && res.request().headers().range === secondRange,
        );
        assert.equal(continued.status(), 206);
      } finally {
        resume.resolve();
      }
    }, { prefetch: true });

    await test("完整预取按指纹地址读取并复用为可播放 Blob", async (page) => {
      const { stages, urls } = catalogs.templars;
      const url = site.url + "templars/" + urls[stages.contact[0]].webm;
      const requests = [];
      page.on("request", (request) => {
        if (request.url() === url) {
          requests.push(request.resourceType());
        }
      });
      const last = page.waitForResponse((res) => {
        if (res.url() !== url || res.status() !== 206) return false;
        const range = res.headers()["content-range"].match(/^bytes (\d+)-(\d+)\/(\d+)$/);
        return Number(range[2]) + 1 === Number(range[3]);
      }, { timeout: 60_000 });
      await page.goto(site.url + "templars/");
      await (await last).finished();
      await jumpToStage(page, "contact");
      await waitForVideo(page, "contact", "blob:");
      assert.equal(
        requests.length,
        Math.ceil(Number((await last).headers()["content-range"].split("/")[1]) / (256 * 1024)),
      );
      assert.ok(requests.every((type) => type === "fetch"));
    }, { prefetch: true });
  } finally {
    await browser?.close();
    await site.close();
  }
}
