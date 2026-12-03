// 两个详情页共用的导出脚本：把每个 .slice 导出为 PNG/JPG；过高的切片在 data-cut 处切分。
// 依赖 posters/shared/vendor/modern-screenshot.umd.js（全局 modernScreenshot）。
// 页面约定：CSS 变量 --bg0 为导出底色；工具栏元素 id 为 exp-*、nav；不导出的元素加 .no-export。
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const logEl = $("exp-log");
  const log = (msg) => { logEl.textContent += msg + "\n"; logEl.scrollTop = logEl.scrollHeight; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const BG = getComputedStyle(document.documentElement).getPropertyValue("--bg0").trim() || "#000";
  // 每节大标题：圣殿骑士团用 .av-title / .ph h2 / .final .w，北极星之首用 .chapter h2；两边封面都是 .cover-title h1
  const TITLE = ".av-title, .ph h2, .chapter h2, .cover-title h1, .final .w";

  // 只截取页面内容，工具栏和切片按钮不进入图片
  const filter = (node) => !(node.classList && (node.classList.contains("no-export")));

  /** 计算切分位置（CSS 像素，相对切片顶部）。优先在 data-cut 元素的上沿切。 */
  function cutPositions(slice, maxH) {
    const top = slice.getBoundingClientRect().top;
    const total = slice.offsetHeight;
    const marks = [...slice.querySelectorAll("[data-cut]")]
      .map((el) => Math.round(el.getBoundingClientRect().top - top - 24)) // 留出 24px 呼吸空间
      .filter((y) => y > 0 && y < total)
      .sort((a, b) => a - b);

    const cuts = [0];
    let start = 0;
    while (total - start > maxH) {
      const fit = marks.filter((y) => y > start + 200 && y <= start + maxH);
      const next = fit.length ? fit[fit.length - 1] : start + maxH;
      if (!fit.length) log(`  · 未找到切点，在 ${next}px 处硬切`);
      cuts.push(next);
      start = next;
    }
    cuts.push(total);
    return cuts;
  }

  function download(canvas, filename, type, quality) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        resolve();
      }, type, quality);
    });
  }

  /** 目录与导出文件名共用：「编号_标题」，标题取自本节实际的大标题 */
  function sliceLabel(slice) {
    const no = (slice.dataset.name || "").split("_")[0];
    const t = slice.querySelector(TITLE);
    const title = t ? t.textContent.replace(/\s+/g, "").trim() : (slice.dataset.name || "slice");
    return { no, title, file: `${no}_${title}`.replace(/[\\/:*?"<>|]/g, "") };
  }

  /** 整页背景（背景线、噪点、纸边渐变）画在 .page 上，切片本身是透明的。
      导出前把 .page 的背景按本切片在页内的位置原样搬到切片上，导出后还原。 */
  function withPageBackground(slice) {
    if (slice.classList.contains("cover")) return () => {};      // 封面自带不透明背景，页背景本来就被它盖住
    const page = slice.closest(".page");
    if (!page) return () => {};
    const cs = getComputedStyle(page);
    // 页本身没有背景（北极星之首：每节自带底色）时不搬，否则会用透明背景盖掉切片自己的底色
    if (cs.backgroundImage === "none" && /^(transparent|rgba\(.*,\s*0\))$/.test(cs.backgroundColor)) return () => {};
    const W = page.offsetWidth, H = page.offsetHeight, top = slice.offsetTop;
    const split = (v) => v.split(/,(?![^(]*\))/).map((x) => x.trim());
    const sizes = split(cs.backgroundSize).map((v) => v.split(/\s+/).map((u, i) =>
      u.endsWith("%") ? (parseFloat(u) / 100) * (i ? H : W) + "px" : u).join(" "));
    const pos = split(cs.backgroundPosition).map((v) => {
      const [x, y] = v.split(/\s+/);
      return `${x} calc(${y || "0px"} - ${top}px)`;
    });
    const keep = slice.getAttribute("style");
    Object.assign(slice.style, {
      backgroundColor: cs.backgroundColor, backgroundImage: cs.backgroundImage,
      backgroundSize: sizes.join(", "), backgroundRepeat: cs.backgroundRepeat, backgroundPosition: pos.join(", "),
    });
    return () => (keep === null ? slice.removeAttribute("style") : slice.setAttribute("style", keep));
  }

  async function renderSlice(slice, scale) {
    const restore = withPageBackground(slice);
    try {
      return await modernScreenshot.domToCanvas(slice, { scale, backgroundColor: BG, filter });
    } finally {
      restore();
    }
  }

  async function exportSlice(slice, opts) {
    const name = sliceLabel(slice).file;
    log(`${name}：${slice.offsetHeight}px`);
    const cuts = cutPositions(slice, opts.maxH);
    log(`  → ${cuts.length - 1} 张`);

    const full = await renderSlice(slice, opts.scale);

    const k = full.width / slice.offsetWidth; // 实际像素倍率
    for (let i = 0; i < cuts.length - 1; i++) {
      const y0 = Math.round(cuts[i] * k);
      const h = Math.round(cuts[i + 1] * k) - y0;
      const part = document.createElement("canvas");
      part.width = full.width;
      part.height = h;
      part.getContext("2d").drawImage(full, 0, y0, full.width, h, 0, 0, full.width, h);
      const suffix = cuts.length > 2 ? `_${String(i + 1).padStart(2, "0")}` : "";
      await download(part, `${name}${suffix}.${opts.ext}`, opts.type, opts.quality);
      await sleep(250);
    }
  }

  function readOpts() {
    return {
      scale: Number($("exp-scale").value) || 2,
      type: $("exp-format").value === "png" ? "image/png" : "image/jpeg",
      ext: $("exp-format").value === "png" ? "png" : "jpg",
      quality: Math.min(1, Math.max(0.5, Number($("exp-quality").value) / 100 || 0.9)),
      maxH: Math.max(600, Number($("exp-maxh").value) || 2400),
    };
  }

  async function run(slices) {
    const btn = $("exp-all");
    btn.disabled = true;
    logEl.textContent = "";
    try {
      if (location.protocol === "file:" && document.querySelector('img[src^="../"], img[src^="assets/"]')) {
        log("提示：当前以 file:// 打开未打包的源文件，浏览器可能拒绝读取本地图片。请使用 dist/ 下的打包版本。");
      }
      await document.fonts.ready;
      const opts = readOpts();
      for (const s of slices) await exportSlice(s, opts);
      log("完成。");
    } catch (e) {
      log("导出失败：" + (e && e.message ? e.message : e));
      console.error(e);
    } finally {
      btn.disabled = false;
    }
  }

  const slices = [...document.querySelectorAll(".slice")];
  $("exp-all").addEventListener("click", () => run(slices));
  $("exp-format").addEventListener("change", (e) => { $("exp-quality").disabled = e.target.value === "png"; });
  $("exp-cuts").addEventListener("change", (e) => document.body.classList.toggle("show-cuts", e.target.checked));

  // 目录：列出所有切片，点击跳转，滚动时高亮当前章节（位于工具栏内，不会被导出）
  const nav = $("nav");
  const links = slices.map((s) => {
    const a = document.createElement("a");
    const { no, title } = sliceLabel(s);
    a.innerHTML = `<i>${no}</i>${title}`;
    a.href = "#";
    a.addEventListener("click", (e) => { e.preventDefault(); s.scrollIntoView({ behavior: "smooth" }); });
    nav.appendChild(a);
    return a;
  });
  const markCurrent = () => {
    const y = window.innerHeight * 0.35;
    let cur = 0;
    slices.forEach((s, i) => { if (s.getBoundingClientRect().top <= y) cur = i; });
    links.forEach((a, i) => a.classList.toggle("on", i === cur));
  };
  window.addEventListener("scroll", markCurrent, { passive: true });
  window.__renderSlice = renderSlice;   // 供打包后的自检脚本调用（不影响页面）
  markCurrent();

  // 每个切片右上角的单独导出按钮
  for (const s of slices) {
    const b = document.createElement("button");
    b.className = "slice-btn no-export";
    b.textContent = "导出此段";
    b.addEventListener("click", () => run([s]));
    s.appendChild(b);
  }
})();
