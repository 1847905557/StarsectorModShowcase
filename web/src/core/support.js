// 设备能力判断：决定给完整版还是简化版
import { trackReelForeground } from "./reel-prefetch.js";

export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function hasWebGL2() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/** 触屏为主、屏幕窄的设备给简化版 */
export function isSmallTouch() {
  return window.matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
}

export function loadImage(url) {
  return trackReelForeground(new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`图片加载失败: ${url}`));
    img.src = url;
  }));
}
