// 真 WebGL + GLSL 双 FBO Ping-Pong 后处理引擎（100vw × 100vh 全像素 GPU 实时演算）
//
// 本轮核心修正：
//   1. 彻底删光随机闪烁的粗红霓虹扫描杠与模糊红雾；
//   2. 边缘数据黑洞改为刀切硬边纯黑锯齿块（无棉絮红烟）；
//   3. 全面拉高暗色系 GPU 断层错切与 FBO 泥化刷新节奏（24Hz 尖锐阶跃跳变），同时绝不产生全屏高亮度白屏频闪。

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Pass 1：双缓冲 Ping-Pong 反馈（高速分列像素泥化 Data-Moshing + 暗色磷光烧屏）
const FEEDBACK_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform sampler2D uPrev;
uniform float uTime;
uniform float uFeedback;
uniform float uMelt;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  vec2 srcUv = vec2(vUv.x, 1.0 - vUv.y);
  vec4 cur = texture2D(uSource, srcUv);

  // 22Hz 尖锐分列泥化流淌：每列按不连续阶跃速率向下/横向撕拖
  float stepT = floor(uTime * 22.0);
  float col = floor(vUv.x * 130.0);
  float colRand = hash11(col + stepT * 0.31);
  float drop = uMelt * (0.0024 + colRand * 0.0135);
  float driftX = (hash11(floor(vUv.y * 64.0) + col * 0.11 + stepT * 0.17) - 0.5) * uMelt * 0.009;
  vec2 prevUv = clamp(vUv + vec2(driftX, drop), 0.0, 1.0);
  vec4 prev = texture2D(uPrev, prevUv);

  vec3 decayed = prev.rgb * vec3(0.96, 0.89, 0.90) * uFeedback;
  vec3 outCol = max(cur.rgb, decayed);
  outCol = mix(outCol, mix(cur.rgb, prev.rgb * vec3(1.04, 0.86, 0.88), 0.54), uMelt * 0.48);
  gl_FragColor = vec4(outCol, max(cur.a, prev.a * uFeedback));
}
`;

// Pass 2：100vw × 100vh 终极全像素畸变 + 刀切硬边纯黑锯齿残缺 + 光标 UV 扰动 + 真 CRT 断电坍缩
const DISPLAY_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uShear;       // 水平构造断层像素撕裂强度 (0..1.4)
uniform float uChroma;      // 真 RGB 色道分离强度 (0..1.2)
uniform float uVoid;        // 刀切硬边锯齿纯黑空洞强度 (0..1.0)
uniform float uVignette;    // 黑水暗角压迫强度 (0..1.0)
uniform float uCrimson;     // 暗血红压抑染晕 (0..1.0)
uniform float uLash;        // 突发尖细鞭裂强度 (0..1.0，仅在冲击瞬间或间歇 2-3 帧猛抽)
uniform float uCollapse;    // 真 CRT 断电坍缩进度 (0..1.0)
uniform float uSingleCut;   // 单次受限冷灰负片定格 (0..0.38, 绝不连闪)
uniform float uOverlay;     // 1.0 = 搜索阶段透明叠加层, 0.0 = 封锁阶段渲染
uniform float uKeepAlpha;   // 1.0 = 阶段 A 保留未碎区域透明（直接透出底下真实网页！）, 0.0 = 全屏不透明
uniform vec2 uMouse;        // 归一化光标位置 (0..1)
uniform float uMousePow;    // 光标扰动强度 (0..1)

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// 硬边阶梯块状锯齿噪声（完全取代模糊红雾，形成刀切像素断裂感）
float steppedVoidField(vec2 uv, float t) {
  vec2 q1 = floor(uv * vec2(44.0, 26.0)) / vec2(44.0, 26.0);
  vec2 q2 = floor(uv * vec2(16.0, 10.0)) / vec2(16.0, 10.0);
  float slow = floor(t * 14.0) * 0.07;
  float n1 = noise(q1 * vec2(8.0, 6.0) + vec2(slow, 0.0));
  float n2 = noise(q2 * vec2(5.0, 4.0) - vec2(0.0, slow * 0.5));
  return n1 * 0.55 + n2 * 0.45;
}

// 计算最多 3 道突发式、两端锐利衰减、中间夹带高频电弧断缺的 1px 尖细侵略性鞭裂（绝非通屏直尺死线）
vec3 computeRazorLashes(vec2 uv, vec2 res, float t, float strength) {
  if (strength < 0.02) return vec3(0.0);
  float stepF = floor(t * 36.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float gate = hash12(vec2(fi * 13.7, stepF * 1.19));
    // 冲击爆发峰值（strength >= 0.95）时第 0 道保底必出，绝不因随机漏闪
    bool forceFirst = (i == 0 && strength >= 0.95);
    if (!forceFirst && gate < 1.0 - strength * 0.68) continue;
    float ly = 0.08 + 0.84 * hash12(vec2(fi * 5.3 + 2.1, stepF * 0.73));
    float dyPx = abs(uv.y - ly) * res.y;
    if (dyPx > 1.35) continue;
    float cx = 0.14 + 0.72 * hash12(vec2(fi * 9.1, stepF * 1.47));
    float halfW = 0.12 + 0.30 * hash12(vec2(fi * 3.9, stepF * 0.91));
    float distX = abs(uv.x - cx) / max(0.01, halfW);
    if (distX >= 1.0) continue;
    // 两端锋利尖细衰减 + 高频电弧断点
    float taper = pow(1.0 - distX, 1.45);
    float frag = step(0.24, hash12(vec2(floor(uv.x * 150.0), stepF * 1.7 + fi * 11.0)));
    float core = (1.0 - smoothstep(0.0, 1.25, dyPx)) * taper * frag;
    float spark = step(0.84, hash12(vec2(floor(uv.x * 90.0), stepF * 2.3 + fi))) * core;
    acc += vec3(1.0, 0.14, 0.22) * core * 1.15 + vec3(1.0, 0.86, 0.90) * spark * 0.95;
  }
  return acc;
}

void main() {
  vec2 uv = vUv;
  vec2 aspect = vec2(uRes.x / max(1.0, uRes.y), 1.0);

  // ---------------- 1. 真实 GLSL CRT 断电坍缩（沿 Y 压成极细亮线再沿 X 缩成死点熄灭）
  float beamGlow = 0.0;
  if (uCollapse > 0.001) {
    float cy = clamp(uCollapse / 0.72, 0.0, 1.0);
    float cx = clamp((uCollapse - 0.68) / 0.32, 0.0, 1.0);
    float scaleY = mix(1.0, 0.0045, cy * cy);
    float scaleX = mix(1.0, 0.006, cx * cx);
    vec2 cUv = (uv - 0.5) / vec2(scaleX, scaleY) + 0.5;
    float inBox = step(0.0, cUv.x) * step(cUv.x, 1.0) * step(0.0, cUv.y) * step(cUv.y, 1.0);
    float lineDist = abs(uv.y - 0.5);
    float xMask = smoothstep(0.52 * scaleX, 0.0, abs(uv.x - 0.5));
    beamGlow = exp(-lineDist * 260.0) * xMask * (1.0 - cx) * 0.72;
    if (inBox < 0.5) {
      vec3 deadCol = vec3(0.68, 0.88, 0.96) * beamGlow;
      gl_FragColor = vec4(deadCol, 1.0);
      return;
    }
    uv = cUv;
  }

  // ---------------- 2. 24Hz 尖锐不连续水平构造断层 UV 真实撕裂（绝不慢吞吞）
  float fastStep = floor(uTime * 24.0);
  float bandA = floor(uv.y * 28.0);
  float bandB = floor(uv.y * 86.0);
  float rA = hash12(vec2(bandA, fastStep * 0.41));
  float rB = hash12(vec2(bandB, fastStep * 0.73 + 5.7));
  float faultA = step(0.66, rA) * (rA - 0.80) * 0.16 * uShear;
  float faultB = step(0.76, rB) * (rB - 0.87) * 0.11 * uShear;
  float microTear = (hash12(vec2(floor(uv.y * 220.0), fastStep)) - 0.5) * 0.006 * uShear;

  vec2 centered = uv - 0.5;
  float r2 = dot(centered, centered);
  vec2 warpedUv = uv + centered * (r2 * 0.09 * uShear) + vec2(faultA + faultB + microTear, 0.0);

  // ---------------- 3. 鼠标光标实时 UV 物理撕扯扰动
  float mouseHalo = 0.0;
  if (uMousePow > 0.01) {
    vec2 mDelta = (uv - uMouse) * aspect;
    float md = length(mDelta);
    float pull = exp(-md * md * 34.0) * uMousePow;
    float mSnap = (hash12(vec2(floor(uv.y * 140.0), fastStep)) - 0.5) * 0.036 * pull;
    warpedUv.x += mSnap;
    warpedUv.y += mDelta.y * 0.055 * pull;
    mouseHalo = smoothstep(0.18, 0.0, md) * uMousePow;
  }

  // ---------------- 4. 叠加模式（第 1~3 次搜索：零霓虹灯管、零模糊红雾、零竖向小红伪影、仅突发尖细鞭裂）
  if (uOverlay > 0.5) {
    float edgeX = abs(uv.x - 0.5) * 2.0;
    float edgeY = abs(uv.y - 0.5) * 2.0;
    float edgeDist = max(edgeX * 0.96, edgeY * 0.86);

    // 避开中央终端列，在左右两翼啃出干净锋利的纯黑阶梯锯齿残缺（无散落小红短杠、无红烟）
    float centerSafe = step(0.24, abs(uv.x - 0.5));
    float field = steppedVoidField(uv, uTime);
    float threshold = 1.08 - uVoid * 0.42;
    float hardVoid = step(threshold, field * 0.56 + edgeDist * 0.58) * centerSafe * step(0.08, uVoid);

    float vig = smoothstep(0.38, 1.02, length((uv - 0.5) * vec2(1.14, 1.04))) * (0.48 + uVignette * 0.40);
    float grain = (hash12(floor(uv * uRes * 0.5) + floor(uTime * 18.0)) - 0.5) * 0.045;
    vec3 lash = computeRazorLashes(uv, uRes, uTime, uLash);

    vec3 col = vec3(0.004, 0.006, 0.010);
    col += vec3(0.14, 0.24, 0.30) * max(0.0, grain);
    col += lash;
    col = mix(col, vec3(0.56, 0.64, 0.68), uSingleCut);

    float lashA = clamp(max(lash.r, max(lash.g, lash.b)), 0.0, 0.98);
    float alpha = clamp(max(vig, hardVoid * 0.97) + lashA + uSingleCut * 0.85, 0.0, 0.99);
    gl_FragColor = vec4(col, alpha);
    return;
  }

  // ---------------- 5. 封锁现场全屏模式：对 FBO 纹理执行真 RGB 色道分离采样
  float chromaOff = (0.0026 + 0.0092 * uChroma) * (0.65 + abs(faultA) * 20.0 + mouseHalo * 1.5);
  vec2 uvR = clamp(warpedUv + vec2(chromaOff, 0.0), 0.0, 1.0);
  vec2 uvG = clamp(warpedUv, 0.0, 1.0);
  vec2 uvB = clamp(warpedUv - vec2(chromaOff * 1.2, 0.0), 0.0, 1.0);

  vec4 sG = texture2D(uTex, uvG);
  float r = texture2D(uTex, uvR).r;
  float g = sG.g;
  float b = texture2D(uTex, uvB).b;
  float srcA = max(sG.a, max(texture2D(uTex, uvR).a, texture2D(uTex, uvB).a));
  vec3 col = vec3(r, g, b);

  // 阶段 A 透明透传模式：未碎裂区域 alpha=0，直接原样露出底下真实网页本体！
  if (uKeepAlpha > 0.5) {
    vec3 lashA = computeRazorLashes(uv, uRes, uTime, uLash);
    float la = clamp(max(lashA.r, max(lashA.g, lashA.b)), 0.0, 0.96);
    float outA = clamp(max(srcA, la), 0.0, 1.0);
    if (outA < 0.01) {
      gl_FragColor = vec4(0.0);
      return;
    }
    col = col * (1.0 - (0.5 + 0.5 * sin(uv.y * uRes.y * 1.55)) * 0.10) + lashA;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), outA);
    return;
  }

  // 压抑暗血红基调（零亮白闪烁）
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(luma) * vec3(1.08, 0.88, 0.90), uCrimson * 0.42);
  col += vec3(0.26, 0.02, 0.035) * (uCrimson * 0.26 * (0.3 + abs(faultA) * 18.0));

  // 封锁边缘同样用干净的纯黑硬边锯齿残缺（无散落小红短杠）
  if (uVoid > 0.01) {
    float eDist = max(abs(uv.x - 0.5) * 1.85, abs(uv.y - 0.5) * 1.72);
    float coreKeep = step(0.26, length((uv - vec2(0.5, 0.50)) * vec2(1.25, 1.5)));
    float fld = steppedVoidField(warpedUv, uTime);
    float th = 1.12 - uVoid * 0.36;
    float vMask = step(th, fld * 0.52 + eDist * 0.54) * coreKeep;
    col = mix(col, vec3(0.003, 0.004, 0.006), vMask * 0.97);
  }

  // 极细磷光微纹 + 18Hz 暗部胶片颗粒 + 突发式 1~3 道尖细高亮断续信号鞭裂
  float scanline = 1.0 - (0.5 + 0.5 * sin(uv.y * uRes.y * 1.55)) * 0.12;
  col *= scanline;
  float gr = (hash12(floor(uv * uRes * 0.65) + floor(uTime * 18.0)) - 0.5) * 0.05;
  col += gr;
  col += computeRazorLashes(uv, uRes, uTime, uLash);

  // 黑水压迫暗角
  float dist = length((uv - 0.5) * vec2(1.12, 1.04));
  float vig = 1.0 - smoothstep(0.32, 0.98, dist) * (0.42 + uVignette * 0.44);
  col *= vig;

  // CRT 坍缩高亮线叠加
  col += vec3(0.75, 0.92, 0.98) * beamGlow;

  // 单次受限冷灰负片定格（绝不连闪）
  if (uSingleCut > 0.005) {
    vec3 neg = vec3(0.56, 0.64, 0.68) - col * 0.65;
    col = mix(col, max(vec3(0.0), neg), uSingleCut);
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error("GLSL compile error: " + info);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error("GLSL link error: " + info);
  }
  return prog;
}

export class GLHorrorEngine {
  constructor(canvas, { alpha = false } = {}) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl", {
      alpha,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    this.ok = false;
    if (!this.gl) return;

    const gl = this.gl;
    try {
      this.fbProg = linkProgram(gl, VERT_SRC, FEEDBACK_FRAG);
      this.dispProg = linkProgram(gl, VERT_SRC, DISPLAY_FRAG);
    } catch (err) {
      console.error("[GLHorrorEngine]", err);
      return;
    }

    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    this.srcTex = this.makeTex();
    this.fbos = [null, null];
    this.fboIdx = 0;

    this.fbU = {
      aPos: gl.getAttribLocation(this.fbProg, "aPos"),
      uSource: gl.getUniformLocation(this.fbProg, "uSource"),
      uPrev: gl.getUniformLocation(this.fbProg, "uPrev"),
      uTime: gl.getUniformLocation(this.fbProg, "uTime"),
      uFeedback: gl.getUniformLocation(this.fbProg, "uFeedback"),
      uMelt: gl.getUniformLocation(this.fbProg, "uMelt"),
    };
    this.dispU = {
      aPos: gl.getAttribLocation(this.dispProg, "aPos"),
      uTex: gl.getUniformLocation(this.dispProg, "uTex"),
      uRes: gl.getUniformLocation(this.dispProg, "uRes"),
      uTime: gl.getUniformLocation(this.dispProg, "uTime"),
      uShear: gl.getUniformLocation(this.dispProg, "uShear"),
      uChroma: gl.getUniformLocation(this.dispProg, "uChroma"),
      uVoid: gl.getUniformLocation(this.dispProg, "uVoid"),
      uVignette: gl.getUniformLocation(this.dispProg, "uVignette"),
      uCrimson: gl.getUniformLocation(this.dispProg, "uCrimson"),
      uLash: gl.getUniformLocation(this.dispProg, "uLash"),
      uCollapse: gl.getUniformLocation(this.dispProg, "uCollapse"),
      uSingleCut: gl.getUniformLocation(this.dispProg, "uSingleCut"),
      uOverlay: gl.getUniformLocation(this.dispProg, "uOverlay"),
      uKeepAlpha: gl.getUniformLocation(this.dispProg, "uKeepAlpha"),
      uMouse: gl.getUniformLocation(this.dispProg, "uMouse"),
      uMousePow: gl.getUniformLocation(this.dispProg, "uMousePow"),
    };

    this.W = 0;
    this.H = 0;
    this.ok = true;
  }

  makeTex() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  createFBO(w, h) {
    const gl = this.gl;
    const tex = this.makeTex();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex };
  }

  resize(w, h, dpr = 1) {
    if (!this.ok) return;
    const gl = this.gl;
    const pw = Math.max(320, Math.round(w * dpr));
    const ph = Math.max(240, Math.round(h * dpr));
    if (pw === this.W && ph === this.H) return;
    this.W = pw;
    this.H = ph;
    this.canvas.width = pw;
    this.canvas.height = ph;

    for (const old of this.fbos) {
      if (!old) continue;
      gl.deleteFramebuffer(old.fbo);
      gl.deleteTexture(old.tex);
    }
    this.fbos = [this.createFBO(pw, ph), this.createFBO(pw, ph)];
    this.clearHistory();
  }

  clearHistory() {
    if (!this.ok) return;
    const gl = this.gl;
    for (const f of this.fbos) {
      if (!f) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  uploadSource(sourceCanvas) {
    if (!this.ok || !sourceCanvas) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
  }

  render(params = {}) {
    if (!this.ok || !this.W || !this.H) return;
    const gl = this.gl;
    const {
      time = 0,
      feedback = 0,
      melt = 0,
      shear = 0,
      chroma = 0,
      voidAmt = 0,
      vignette = 0.5,
      crimson = 0,
      lash = 0,
      collapse = 0,
      singleCut = 0,
      overlay = false,
      keepAlpha = false,
      mouseX = 0.5,
      mouseY = 0.5,
      mousePow = 0,
    } = params;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);

    let finalTex = this.srcTex;
    if (!overlay && this.fbos[0] && this.fbos[1]) {
      const readFbo = this.fbos[this.fboIdx];
      const writeFbo = this.fbos[1 - this.fboIdx];
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo.fbo);
      gl.viewport(0, 0, this.W, this.H);
      gl.useProgram(this.fbProg);
      gl.enableVertexAttribArray(this.fbU.aPos);
      gl.vertexAttribPointer(this.fbU.aPos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
      gl.uniform1i(this.fbU.uSource, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, readFbo.tex);
      gl.uniform1i(this.fbU.uPrev, 1);

      gl.uniform1f(this.fbU.uTime, time);
      gl.uniform1f(this.fbU.uFeedback, feedback);
      gl.uniform1f(this.fbU.uMelt, melt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      this.fboIdx = 1 - this.fboIdx;
      finalTex = writeFbo.tex;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.W, this.H);
    if (overlay || keepAlpha) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.useProgram(this.dispProg);
    gl.enableVertexAttribArray(this.dispU.aPos);
    gl.vertexAttribPointer(this.dispU.aPos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, finalTex);
    gl.uniform1i(this.dispU.uTex, 0);
    gl.uniform2f(this.dispU.uRes, this.W, this.H);
    gl.uniform1f(this.dispU.uTime, time);
    gl.uniform1f(this.dispU.uShear, shear);
    gl.uniform1f(this.dispU.uChroma, chroma);
    gl.uniform1f(this.dispU.uVoid, voidAmt);
    gl.uniform1f(this.dispU.uVignette, vignette);
    gl.uniform1f(this.dispU.uCrimson, crimson);
    gl.uniform1f(this.dispU.uLash, lash);
    gl.uniform1f(this.dispU.uCollapse, collapse);
    gl.uniform1f(this.dispU.uSingleCut, singleCut);
    gl.uniform1f(this.dispU.uOverlay, overlay ? 1.0 : 0.0);
    gl.uniform1f(this.dispU.uKeepAlpha, keepAlpha ? 1.0 : 0.0);
    gl.uniform2f(this.dispU.uMouse, mouseX, 1.0 - mouseY);
    gl.uniform1f(this.dispU.uMousePow, mousePow);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
