// 平滑滚动（Lenis）与 GSAP ScrollTrigger 接在一起：ScrollTrigger 读 Lenis 的滚动位置
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export function setupScroll({ reducedMotion = false } = {}) {
  if (reducedMotion) return { lenis: null, gsap, ScrollTrigger };
  const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  return { lenis, gsap, ScrollTrigger };
}

export { gsap, ScrollTrigger };
