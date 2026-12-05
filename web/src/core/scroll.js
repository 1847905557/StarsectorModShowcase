// 平滑滚动（Lenis）与 GSAP ScrollTrigger 接在一起：ScrollTrigger 读 Lenis 的滚动位置
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export function setupScroll({ reducedMotion = false } = {}) {
  if (reducedMotion) return { lenis: null, gsap, ScrollTrigger };
  // 元素入场与滚轮解耦后，采用略带阻尼的平滑滚动以建立沉稳质感
  const lenis = new Lenis({
    lerp: 0.13,
    wheelMultiplier: 0.95,
    // 紧凑舞台的说明、状态面板和目录各自在可用高度内滚动。
    prevent: (node) => node.matches(".aperture-stage .beats, .aperture-stage .hud, .chapter-rail")
      && node.scrollHeight > node.clientHeight
      && getComputedStyle(node).overflowY === "auto",
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  return { lenis, gsap, ScrollTrigger };
}

export { gsap, ScrollTrigger };
