// 晶格护盾的两道着色：移植自 Templars/data/shaders/tem_lattice_shield_mask.frag 与 tem_lattice_shield.frag。
// 原版是 GLSL 430，这里改成 WebGL2（three.js 的 GLSL3 模式，varying 由 three 映射，输出自行声明）；
// 命中数据改用 uniform 数组传入，单位为屏幕像素。

export const MAX_HITS = 64;

/** 第一道：把蜂巢纹样裁成舰船比例，乘以舰体不透明度与当前护盾颜色，画进遮罩缓冲 */
export const maskVert = /* glsl */ `
varying vec2 fragUV;
void main() {
  fragUV = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const maskFrag = /* glsl */ `
precision highp float;
layout(location = 0) out highp vec4 fragColor;
varying vec2 fragUV;
uniform sampler2D latticeMask;
uniform sampler2D shipMask;
uniform vec4 maskColor;
uniform float latticeAspect;
uniform float quadAspect;

void main() {
  vec2 uv = fragUV;
  float scaleU = 1.0;
  float scaleV = 1.0;
  if (quadAspect < latticeAspect) {
    scaleU = quadAspect / latticeAspect;
  } else {
    scaleV = latticeAspect / quadAspect;
  }
  uv = vec2(0.5) + (uv - vec2(0.5)) * vec2(scaleU, scaleV);
  vec4 lattice = texture(latticeMask, uv);
  float hullAlpha = texture(shipMask, fragUV).a;
  fragColor = vec4(lattice.rgb * maskColor.rgb * hullAlpha, lattice.a * hullAlpha * maskColor.a);
}`;

/** 第二道：按命中点照亮遮罩，再与画面合成；附带画面扭曲（GraphicsLib DistortionEntity 的近似） */
export const compositeVert = /* glsl */ `
varying vec2 fragUV;
void main() {
  fragUV = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** nDist：同时生效的画面扭曲个数上限 */
export const makeCompositeFrag = (nDist = 2) => /* glsl */ `
precision highp float;
layout(location = 0) out highp vec4 fragColor;
varying vec2 fragUV;
uniform sampler2D tex;
uniform sampler2D buf;
uniform vec2 resolution;
uniform int size;
uniform vec4 hits[${MAX_HITS}];   // xy = 屏幕像素，z = 半径（像素），w = 强度
uniform vec4 dist[${nDist}];             // xy = 圆心（像素），z = 半径（像素），w = 强度（正 = 外推，负 = 内收）
uniform float distHardness[${nDist}];    // 边缘硬度（setRingHardness）

void main() {
  vec2 px = fragUV * resolution;
  vec2 uv = fragUV;

  // 扭曲：圆盘内沿径向偏移，越靠边缘越强，过了边缘迅速归零
  for (int i = 0; i < ${nDist}; i++) {
    vec4 D = dist[i];
    if (D.z <= 0.0 || D.w == 0.0) continue;
    vec2 d = px - D.xy;
    float x = length(d) / D.z;
    if (x >= 1.0) continue;
    float edge = 1.0 - smoothstep(mix(0.2, 0.95, distHardness[i]), 1.0, x);
    uv -= normalize(d + 1e-4) * x * edge * D.w * D.z * 0.12 / resolution;
  }

  vec3 color = texture(tex, uv).xyz;
  vec4 maskColor = texture(buf, uv);
  maskColor.a *= 2.0;

  float alpha = (maskColor.r + maskColor.g + maskColor.b) * 0.333333;
  if (alpha > 0.0) {
    float illumination = 0.0;
    for (int i = 0; i < ${MAX_HITS}; i++) {
      if (i >= size) break;
      vec4 hitData = hits[i];
      vec2 delta = px - hitData.xy;
      float distSq = dot(delta, delta);
      if (distSq < hitData.z * hitData.z) {
        float magnitude = hitData.w * (hitData.z - sqrt(distSq)) / hitData.z;
        illumination += magnitude;
      }
    }
    illumination = sqrt(illumination * 0.3) * alpha * 5.0;
    vec3 result = maskColor.rgb * max(illumination, maskColor.a);
    maskColor.rgb = maskColor.rgb * 0.75 + max(illumination, maskColor.a) * 0.25;
    vec3 diff = max(maskColor.rgb - color, 0.0);
    diff = sqrt(diff);
    result = result * diff + color;
    color = mix(color, result, alpha);
  }

  fragColor = vec4(color, 1.0);
}`;
export const compositeFrag = makeCompositeFrag(2);

/** 星点：大小随深度，缓慢闪烁 */
export const starVert = /* glsl */ `
attribute float aSize;
attribute float aSeed;
uniform float time;
uniform float pxRatio;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * pxRatio;
  vAlpha = 0.55 + 0.45 * sin(time * (0.6 + aSeed * 1.7) + aSeed * 40.0);
}`;

export const starFrag = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  float a = exp(-d * 4.0) * vAlpha;
  gl_FragColor = vec4(vec3(0.78, 0.9, 1.0) * a, a);
}`;

/** 粒子与弹丸共用：hit_glow 贴图的点精灵，颜色和透明度逐点给出 */
export const glowVert = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
uniform float pxScale;
varying vec4 vColor;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * pxScale;
  vColor = aColor;
}`;

export const glowFrag = /* glsl */ `
uniform sampler2D map;   // 原版 graphics/fx/hit_glow.webp
varying vec4 vColor;
void main() {
  float a = texture2D(map, gl_PointCoord).a * vColor.a;
  gl_FragColor = vec4(vColor.rgb * a, a);
}`;
