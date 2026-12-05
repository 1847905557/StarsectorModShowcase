// Canvas 和 DOM 共用同一套等宽字族。
export const canvasMono = getComputedStyle(document.documentElement).getPropertyValue("--f-mono").trim();

export function loadCanvasFont() {
  return document.fonts.load('10px "Showcase Mono"', "0123456789");
}
