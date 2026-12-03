// 开场 · 主 KV：单一光影法则「哥特暗堂点亮」（约 2.1 秒收束，随时可向下滚动）
//   · 星云与哥特尖拱在极慢纵深沉降中显影
//   · 圣殿十字与辉光从暗部光学燃起并收束，不做方形裁切炸开
//   · 标题基线遮罩升起，克制庄严，无 RGB 错位、无打字机
//   · 向下滚时画面向深处温和退远压暗，「势力概述」纸面平顺承接（无断头中轴脊线）
import { clamp01 } from "../core/timeline.js";

const decode = (img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {}));

// 内联封面几何元数据（原 cover/layers/cross.json），消除首屏动画前的串行网络往返
const CROSS_META = {
  w: 2160, h: 3000,
  box: [424, 584, 1735, 1895],
  shade: { color: [6, 2, 3], y0: 0.58967, a1: 0.8235 },
};

/**
 * @returns {Promise<{tl: gsap.core.Timeline, paint: (p: number) => void}>}
 */
export async function setupKV(root, { gsap, ScrollTrigger, topbar }) {
  const q = (s) => root.querySelector(s);
  const art = q(".kv-art"), L = (n) => q(`.L.${n}`);
  const dim = q(".kv-dim"), cue = q(".kv-cue");

  const meta = CROSS_META;
  const [x0, y0, x1, y1] = meta.box, pc = (v, d) => `${((v / d) * 100).toFixed(3)}%`;
  Object.assign(L("cross").style, { left: pc(x0, meta.w), top: pc(y0, meta.h), width: pc(x1 - x0, meta.w), height: pc(y1 - y0, meta.h) });
  const [r, g, b] = meta.shade.color;
  L("shade").style.background = `linear-gradient(180deg, rgba(${r},${g},${b},0) ${(meta.shade.y0 * 100).toFixed(3)}%, rgba(${r},${g},${b},${meta.shade.a1}) 100%)`;

  const latin = q(".kv-title .latin"), h1 = q(".kv-title h1"), sub = q(".kv-title .sub");
  const foot = q(".kv-foot");

  // 初始暗场（h1 用竖向 clip-path 从基线揭开，不套 overflow:hidden，保证 40px 暗红辉光自然散开不被切出方框）
  gsap.set(art, { scale: 1.045 });
  gsap.set(L("base"), { opacity: 0, filter: "brightness(0.32)" });
  gsap.set(L("arches"), { opacity: 0, "--draw": 0 });
  gsap.set(L("cross"), { opacity: 0, scale: 0.965, filter: "brightness(0.25) blur(3px)" });
  gsap.set(L("glow"), { opacity: 0, filter: "brightness(1.22)" });
  gsap.set([L("pattern"), L("hero")], { opacity: 0 });
  gsap.set(latin, { opacity: 0, y: 8 });
  gsap.set(h1, { opacity: 0, y: 18, clipPath: "inset(100% -25% 0% -25%)" });
  gsap.set(sub, { opacity: 0, y: 8 });
  gsap.set(foot, { opacity: 0, y: 6 });
  if (cue) gsap.set(cue, { opacity: 0 });
  if (topbar) gsap.set(topbar, { opacity: 0, y: -6 });

  const tl = gsap.timeline({ paused: true });
  tl
    // 1. 暗堂开启：底图星云与整体纵深微收束
    .to(art, { scale: 1, duration: 1.85, ease: "power3.out" }, 0)
    .to(L("base"), { opacity: 1, filter: "brightness(1)", duration: 1.35, ease: "power2.out" }, 0)
    // 2. 哥特尖拱自下而上轻柔显出
    .set(L("arches"), { opacity: 1 }, 0.08)
    .to(L("arches"), { "--draw": 1, duration: 1.1, ease: "power2.out" }, 0.08)
    // 3. 圣殿十字从暗影光学燃起，辉光随后温柔托起并收束
    .to(L("cross"), { opacity: 1, scale: 1, filter: "brightness(1) blur(0px)", duration: 1.05, ease: "power3.out" }, 0.28)
    .to(L("glow"), { opacity: 1, duration: 0.75, ease: "power2.out" }, 0.46)
    .to(L("glow"), { filter: "brightness(1)", duration: 0.85, ease: "power2.out" }, 0.56)
    .to(L("pattern"), { opacity: 1, duration: 0.9, ease: "power1.inOut" }, 0.55)
    // 4. 标题以基线遮罩升起，克制庄严，完成后辉光无裁切边界
    .to(latin, { opacity: 1, y: 0, duration: 0.65, ease: "power3.out" }, 0.78)
    .to(h1, { opacity: 1, y: 0, clipPath: "inset(-80% -25% -80% -25%)", duration: 0.9, ease: "power4.out" }, 0.88)
    .to(sub, { opacity: 1, y: 0, duration: 0.75, ease: "power3.out" }, 1.12)
    // 5. 原图定格（补全胶片颗粒）与页脚、顶栏、微弱下拉指引轻落
    .to(L("hero"), { opacity: 1, duration: 0.55, ease: "none" }, 1.25)
    .to(foot, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" }, 1.32);
  if (topbar) tl.to(topbar, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" }, 1.38);
  if (cue) tl.to(cue, { opacity: 1, duration: 0.7, ease: "power2.out" }, 1.55);

  // 仅等待首帧核心层（base + cross），并设 900ms 兜底超时；次要层（hero 在 t=1.25s 才淡入）绝不卡死开场动画
  const keyImgs = [L("base"), L("cross")].filter(Boolean);
  await Promise.race([
    Promise.all(keyImgs.map(decode)),
    new Promise((r) => setTimeout(r, 900)),
  ]);

  // 滚动转场（KV 165vh，#overview margin-top -70vh）：
  //   0–0.42：标题、页脚与下拉提示柔和退场
  //   0–1.00：整座圣殿十字向远景深处沉退（scale 1 → 0.92，微幅上移并沉入暗幕），下一节纸面平顺承接
  const title = q(".kv-title");
  const paint = (p) => {
    const t = clamp01(p / 0.42);
    const te = t * t * (3 - 2 * t);
    title.style.opacity = (1 - te).toFixed(3);
    title.style.transform = `translateY(${(-te * 24).toFixed(2)}px)`;
    foot.style.opacity = (1 - clamp01(p / 0.3)).toFixed(3);
    if (cue) cue.style.opacity = (1 - clamp01(p / 0.14)).toFixed(3);

    const k = clamp01(p);
    const ke = k * k * (3 - 2 * k);
    // 仅在真正滚动离开 KV 后接管 art 的缩放/位移，不打断首屏入场动画
    if (k > 0.001) {
      if (tl.isActive()) tl.progress(1);
      art.style.transform = `translateY(${(-ke * 7).toFixed(3)}vh) scale(${(1 - ke * 0.08).toFixed(4)})`;
    } else if (!tl.isActive()) {
      art.style.transform = "translateY(0vh) scale(1)";
    }
    dim.style.opacity = (ke * 0.86).toFixed(3);
  };

  ScrollTrigger.create({
    trigger: root,
    start: "top top",
    end: "bottom bottom",
    onUpdate: (s) => paint(s.progress),
  });
  paint(0);
  return { tl, paint };
}
