import assert from "node:assert/strict";

export async function assertWebFonts(page, samples) {
  const requests = [];
  const record = (request) => {
    if (request.resourceType() === "font") requests.push(request.url());
  };
  // 新文档从发布产物取字体，关闭 local() 匹配和浏览器缓存。
  const cdp = await page.context().newCDPSession(page);
  page.on("request", record);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    await cdp.send("CSS.setLocalFontsEnabled", { enabled: false });
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.reload();
    const origin = new URL(page.url()).origin;
    const { root } = await cdp.send("DOM.getDocument");
    for (const { selector, family, file, weight } of samples) {
      const locator = page.locator(selector).first();
      await locator.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const actualWeight = await locator.evaluate(async (el) => {
        await document.fonts.ready;
        return getComputedStyle(el).fontWeight;
      });
      const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      assert.ok(fonts.length && fonts.every((font) => font.isCustomFont && font.familyName === family),
        `${selector} 应使用站内 ${family}，实际为 ${JSON.stringify(fonts)}`);
      if (weight !== undefined) assert.equal(actualWeight, String(weight), selector);
      assert.ok(requests.some((request) => {
        const font = new URL(request);
        return font.origin === origin && font.pathname.endsWith(`/fonts/${file}`);
      }), `${selector} 未从发布包请求 ${file}`);
    }
  } finally {
    page.off("request", record);
    await cdp.detach();
  }
}
