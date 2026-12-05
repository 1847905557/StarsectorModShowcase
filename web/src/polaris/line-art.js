// 由弦长和弧高确定圆半径。
export function arcRadius(chord, rise) {
  return chord ** 2 / (8 * rise) + rise / 2;
}
