// 滚动时间轴的小工具：关键帧取值与平滑
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (t) => t * t * (3 - 2 * t);

/** keys：[[进度, 值1, 值2, …], …]，按进度分段平滑插值，返回第 col 列 */
export function sample(keys, p, col = 1) {
  if (p <= keys[0][0]) return keys[0][col];
  for (let i = 1; i < keys.length; i++) {
    const [p1] = keys[i], [p0] = keys[i - 1];
    if (p <= p1) return keys[i - 1][col] + (keys[i][col] - keys[i - 1][col]) * smooth((p - p0) / (p1 - p0));
  }
  return keys[keys.length - 1][col];
}

/** 区间 [a, b] 的出现程度：两端各用 fade 的长度淡入淡出；a ≤ 0 表示一开始就在 */
export function window01(p, a, b, fade = 0.02) {
  const kIn = a <= 0 ? 1 : smooth(clamp01((p - a) / fade));
  return Math.min(kIn, smooth(clamp01((b - p) / fade)));
}
