// Ⅸ 天青石交互式检索终端（Farer 公开档案库 → 漏洞注入 → 三连访问受限 → 强制读取崩坏演出）
// 既支持纯点击高亮引用词走完，也支持真实键盘输入与大量世界观风味检索词。

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** 将模板中的 [[词条]] 或 [[显示|目标]] 转为终端内可点击检索引用 */
function linkify(text) {
  return text.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, label, target) => {
    const q = target || label;
    return `<button type="button" class="t-ref" data-q="${escHtml(q)}">${escHtml(label)}</button>`;
  });
}

// ------------------------------------------------------------------ 世界观风味词库（与天青石主链独立，纯属档案风味）
const FLAVOR_DB = [
  {
    keys: ["北极星", "北极星之首", "polaris", "polaris prime", "plsp"],
    res: '关联条目 6840 项。大崩塌后迁入英仙座的外来势力，现据守 [[Triglav]] 星系。季度战舰组装量异常，去向未明。关联：[[北极星-天枢]]、[[北天极学院]]',
  },
  {
    keys: ["triglav", "星系", "特里格拉夫"],
    res: '主恒星：白色恒星 Triglav。已登记有人世界 5 处：[[Veles]]、[[Perun]]、[[Chernobog]]、[[Belobog]]、[[Hors]]。外缘存在 1 处未登记空位坐标。',
  },
  {
    keys: ["perun", "首府"],
    res: 'Triglav 恒星系内北极星首府，运行于多层小行星带之间。曾爆发「Perun 近轨道战役」，[[北天极学院]] 坐落于此。',
  },
  {
    keys: ["veles", "关隘"],
    res: 'Triglav 星系关隘。高空拉锯战与低空轰炸已在其地表留下无法抹除的创痕。',
  },
  {
    keys: ["vesna", "气态巨行星"],
    res: 'Triglav 中轨气态巨行星，拥有两颗有人卫星：[[Chernobog]] 与 [[Belobog]]。',
  },
  {
    keys: ["chernobog", "军事要塞"],
    res: '运行于小行星带与 [[Vesna]] 轨道间的贫瘠星球，几乎无生产价值，依仗天险建有加工基地与军事堡垒。',
  },
  {
    keys: ["belobog", "穹顶都市"],
    res: '阴冷沉默的沙海世界。穹顶都市与生态巢区自崖边与谷底生长而出。',
  },
  {
    keys: ["hors", "自由港"],
    res: '永久冰层包裹的外缘岩质星体，海盗自由港。唯有走投无路的落魄者会在此休整。',
  },
  {
    keys: ["北天极学院", "学院", "academy", "特质树"],
    res: '位于 [[Perun]] 的军事理论圣地。不对外部舰长开放，但允许副官前往进修并习得北极星特质体系。关联人员：[[Skia Athea]]',
  },
  {
    keys: ["凌日", "transiting", "凌日级", "凌日-级"],
    res: '凌日-级战列舰 · 旗舰级天青工艺主力舰。搭载惯性投射闪现与海量 [[精加工天青素]] 器件，维护开支极为高昂。',
  },
  {
    keys: ["凌日-级部署许可", "部署许可"],
    res: '仅限 [[北极星-天枢]] 直属编队签发。该舰级单季度调拨去向与维护预算已被归档。',
  },
  {
    keys: ["光行差", "aberration", "时空破裂装置"],
    res: '光行差-级驱逐舰 · 高速游击平台。其时空破裂装置像消耗廉价耗材般吞吐 [[粗加工天青素]]。',
  },
  {
    keys: ["真空星", "vacstar"],
    res: '真空星-级战列舰 · 前置脉冲炮阵与中程火力支柱，典型后-决战教条产物。',
  },
  {
    keys: ["新月", "newmoon", "朔望传送门"],
    res: '新月-级护卫舰 · 可于远端展开朔望传送门直接自门内侧射，其牵制力足以令主力舰不得不重视。',
  },
  {
    keys: ["导热管线", "零点幅能释放装置", "战机链接系统"],
    res: '天青工艺通用核心组件。与 [[天青素龙骨]]、[[星辉调频器]] 共同构成北极星的高耗散幅能架构。',
  },
  {
    keys: ["天青素龙骨", "龙骨", "keel"],
    res: '所有天青工艺舰船内置插件。将幅能寄存器一半效用转化为耗散；耗散改装多于电容时延伸实弹与能量武器射程。',
  },
  {
    keys: ["晶格颤振", "颤振", "flutter", "冲击枪", "phonon"],
    res: '作战分析摘要：由冲击枪系武器深埋于目标船体与护盾之中的不稳定共振能量，持续蓄积后可由扳机式武器引爆崩解。',
  },
  {
    keys: ["星辉调频器", "幅能网络", "星核校准器"],
    res: '集团作战核心舰船插件：星辉调频器可在友舰间自动同步软幅能、提升战线持续火力输出效率；星核校准器按全场友舰数量缩短战术系统冷却。',
  },
  {
    keys: ["skia", "athea", "skia athea", "学员", "普通学员"],
    res: '档案编号 [未归档] · [[北天极学院]] 普通学员。备注：说话慢吞吞、似乎总没睡醒，签署临时雇佣合同时未核验直系履历。',
  },
  {
    keys: ["great", "莫诺科", "理财"],
    res: '莫诺科远洋公司船员。财务备注：对黄金及高风险理财产品有着异乎寻常的执着。',
  },
  {
    keys: ["太乙", "sovereign", "穹楼", "典藏款", "pcx", "天极之壁"],
    res: '该词条的公开讨论记录均已于未知时间点戛然而止。',
  },
  {
    keys: ["龙虾", "lobster", "龙虾之主", "沃尔图恩"],
    res: '[异常条目] 沃尔图恩蓝龙虾？……不，这不在北极星的编制表里。',
  },
  {
    keys: ["farer", "数据库", "档案库"],
    res: 'Farer 公共星域档案库 v4.12 · 权限校验模块运行中（检测到 1 项未归档边缘异常）。关联：[[北极星-天枢]]、[[天青院]]',
  },
];

const FLAVOR_SUGGESTIONS = ["北极星", "Triglav", "凌日", "北天极学院", "Skia Athea", "晶格颤振"];

export class CelestiteTerminal {
  constructor(probeEl, { rumorEl, sectionEl, sky, nebula, audio, fx, onBreach, onReset, onPreload, reducedMotion = false } = {}) {
    this.root = probeEl;
    this.rumorEl = rumorEl;
    this.sectionEl = sectionEl || probeEl.closest("#celestine");
    this.sky = sky;
    this.nebula = nebula;
    this.audio = audio;
    this.fx = fx;
    this.onBreach = onBreach;
    this.onReset = onReset;
    this.onPreload = onPreload;
    this.reducedMotion = reducedMotion;

    this.injected = false;
    this.denyCount = 0;
    this.breached = false;
    this.breaching = false;
    this.timers = [];

    this.mountUI();
    this.bindRumorTrigger();
    this.reset({ silent: true });
  }

  schedule(fn, ms) {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((x) => x !== id);
      fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
  }

  mountUI() {
    this.root.innerHTML = `
      <div class="term-bar">
        <span class="term-id">FARER ARCHIVE // QUERY</span>
      </div>
      <div class="term-log" aria-live="polite"></div>
      <form class="term-form" autocomplete="off">
        <span class="term-prompt"><b>›</b><span class="term-verb">检索</span></span>
        <input type="text" class="term-input" placeholder="天青素" spellcheck="false" aria-label="检索档案词条">
        <button type="submit" class="term-go" aria-label="执行检索"><svg class="term-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M10 2v4H2m2.5-2.5L2 6l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.1"/></svg></button>
      </form>
      <div class="term-force-wrap" hidden>
        <button type="button" class="term-force-btn" data-act="force">
          <span class="tf-prefix">›</span>
          <span class="tf-label">强制读取</span>
          <span class="tf-addr">[0x7F3A]</span>
        </button>
        <div class="term-force-warn">[ OVERRIDE // 未授权越权 · 建议立即中止 ]</div>
      </div>
      <div class="term-chips" aria-label="关联检索词"></div>
    `;

    this.logEl = this.root.querySelector(".term-log");
    this.formEl = this.root.querySelector(".term-form");
    this.verbEl = this.root.querySelector(".term-verb");
    this.inputEl = this.root.querySelector(".term-input");
    this.forceWrap = this.root.querySelector(".term-force-wrap");
    this.forceBtn = this.root.querySelector(".term-force-btn");
    this.chipsEl = this.root.querySelector(".term-chips");

    this.forceLabelEl = this.root.querySelector(".term-force-btn .tf-label");
    this.forceBtn.addEventListener("pointerenter", () => {
      if (this.breaching || this.breached) return;
      this.audio?.playCue("btn_arm");
      if (!this.reducedMotion && this.forceLabelEl) {
        this.forceLabelEl.textContent = "强制▯取";
        this.schedule(() => {
          if (this.forceLabelEl) this.forceLabelEl.textContent = "强制读取";
        }, 110);
      }
    });

    this.formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      if (this.breaching || this.breached) return;
      if (this.denyCount >= 3) {
        this.doForceRead();
        return;
      }
      const raw = (this.inputEl.value || "").trim() || this.inputEl.placeholder;
      this.inputEl.value = "";
      this.runQuery(raw);
    });

    this.root.querySelector(".term-prompt")?.addEventListener("click", () => {
      if (this.denyCount >= 3 && !this.breaching && !this.breached) this.doForceRead();
    });

    this.root.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-q], [data-act]");
      if (!btn) return;
      const act = btn.dataset.act;
      if (this.breaching || this.breached) return;
      if (act === "inject") {
        this.doInject();
        return;
      }
      if (act === "force") {
        this.doForceRead();
        return;
      }
      const q = btn.dataset.q;
      if (q) this.runQuery(q);
    });
  }

  getRumorEl() {
    return this.sectionEl?.querySelector(".public .rumor") || this.rumorEl;
  }

  bindRumorTrigger() {
    const pub = this.sectionEl?.querySelector(".public");
    const initRumor = this.getRumorEl();
    if (initRumor) {
      initRumor.setAttribute("role", "button");
      initRumor.setAttribute("tabindex", "0");
    }
    if (!pub) return;
    const fire = (target) => {
      const r = target?.closest?.(".rumor");
      if (!r || this.breaching || this.breached || r.dataset.murdered) return;
      this.root.scrollIntoView({ behavior: "smooth", block: "center" });
      this.schedule(() => this.runQuery("天青石"), 260);
    };
    pub.addEventListener("click", (e) => fire(e.target));
    pub.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const r = e.target?.closest?.(".rumor");
        if (r && !this.breaching && !this.breached && !r.dataset.murdered) {
          e.preventDefault();
          fire(r);
        }
      }
    });
  }

  appendLine(cls, html) {
    const div = document.createElement("div");
    div.className = cls;
    div.innerHTML = html;
    this.logEl.appendChild(div);
    return div;
  }

  renderChips() {
    if (this.breached || this.breaching) {
      this.chipsEl.innerHTML = "";
      return;
    }
    if (this.denyCount >= 3) {
      this.chipsEl.innerHTML = "";
      return;
    }
    const items = [];
    if (this.denyCount > 0) {
      items.push(`<button type="button" class="t-chip alert" data-q="天青石">天青石</button>`);
    }
    for (const w of FLAVOR_SUGGESTIONS) {
      items.push(`<button type="button" class="t-chip" data-q="${w}">${w}</button>`);
    }
    this.chipsEl.innerHTML = items.join("");
  }

  /** 恢复到初始状态：预置第一条「天青素」检索结果，无需任何教程文字即可看出线索与交互方式 */
  reset({ silent = false } = {}) {
    this.clearTimers();
    this.injected = false;
    this.denyCount = 0;
    this.breached = false;
    this.breaching = false;

    this.root.classList.remove("is-tense", "is-critical", "is-breached");
    this.formEl.hidden = false;
    this.forceWrap.hidden = true;
    this.forceBtn.classList.remove("is-arming");
    this.verbEl.textContent = "检索";
    this.inputEl.readOnly = false;
    this.inputEl.value = "";
    this.inputEl.placeholder = "天青素 / 原料来源";
    this.logEl.innerHTML = "";
    for (const b of document.querySelectorAll("#chapter-rail button")) b.classList.remove("dim-anom");
    const brandLat = document.querySelector(".topbar .brand .latin");
    const brandZh = document.querySelector(".topbar .brand span:last-child");
    if (brandLat) brandLat.textContent = "Polaris Prime";
    if (brandZh) brandZh.textContent = "北极星之首";

    // 预置首条公开检索，直接露出「粗加工天青素 / 精加工天青素 / 原料来源」可点引用
    this.appendLine("pl", "<b>›</b>检索　天青素");
    this.appendLine("r", linkify("关联条目 2417 项。最常搜索项：[[粗加工天青素]]、[[精加工天青素]]　·　[[天青素 / 原料来源]]"));
    this.renderChips();

    if (!silent) {
      this.fx?.setLevel(0);
      this.sky?.setDarkness(0);
      this.sky?.setAnomaly({ freeze: 0, driftDown: 0, voidRadius: 0 });
      if (this.nebula?.root) this.nebula.root.style.opacity = "1";
      this.audio?.hardSilence(false);
      this.audio?.stopDissonanceDrone(0.25);
      this.audio?.setMode("starsystem");
      this.onReset?.();
    }
  }

  /** 归一化匹配用户输入 */
  normalize(raw) {
    return raw.trim().toLowerCase().replace(/\s+/g, " ");
  }

  runQuery(raw) {
    const q = raw.trim();
    if (!q) return;
    const norm = this.normalize(q);

    // 特殊指令：直接输入强制读取
    if (norm === "强制读取" || norm === "force" || norm === "override") {
      if (this.denyCount >= 1 || this.injected) {
        this.doForceRead();
        return;
      }
    }
    // 特殊指令：直接输入注入漏洞
    if (norm.includes("注入") || norm.includes("漏洞") || norm === "inject") {
      this.doInject();
      return;
    }

    // 1. 主线线索链（完全保留原版逐字文案）
    if (norm === "天青素" || norm === "celestine") {
      this.audio?.playCue("tick");
      this.appendLine("pl", `<b>›</b>检索　${escHtml(q)}`);
      this.appendLine("r", linkify("关联条目 2417 项。最常搜索项：[[粗加工天青素]]、[[精加工天青素]]　·　[[天青素 / 原料来源]]"));
      this.inputEl.placeholder = "天青素 / 原料来源";
      return;
    }

    if (norm === "粗加工天青素" || norm === "粗加工") {
      this.audio?.playCue("tick");
      this.appendLine("pl", "<b>›</b>检索　粗加工天青素");
      this.appendLine("r", linkify("关联条目 1382 项。最常搜索项：[[导热管线]]、[[时空破裂装置]]"));
      return;
    }

    if (norm === "精加工天青素" || norm === "精加工") {
      this.audio?.playCue("tick");
      this.appendLine("pl", "<b>›</b>检索　精加工天青素");
      this.appendLine("r", linkify("关联条目 964 项。最常搜索项：[[零点幅能释放装置]]、[[战机链接系统]]"));
      return;
    }

    if (norm.includes("原料") || norm.includes("来源")) {
      this.audio?.playCue("tick");
      this.appendLine("pl", "<b>›</b>检索　天青素 / 原料来源");
      this.appendLine("r", linkify('无公开条目。引用词条 1 项："[[北极星-天枢]]"'));
      this.inputEl.placeholder = "北极星-天枢";
      return;
    }

    if (norm === "北极星-天枢" || norm === "天枢" || norm === "北极星天枢") {
      this.audio?.playCue("tick");
      this.appendLine("pl", "<b>›</b>检索　北极星-天枢");
      this.appendLine("r", linkify("关联条目 3051 项。最常搜索项：[[凌日-级部署许可]]、[[天青院]]"));
      this.inputEl.placeholder = "天青院";
      return;
    }

    if (norm === "天青院") {
      this.audio?.playCue("tick");
      this.appendLine("pl", "<b>›</b>检索　天青院");
      this.appendLine("r", "无公开条目。");
      if (!this.injected) {
        this.schedule(() => {
          if (this.injected || this.breached) return;
          this.appendLine("r anom", `检测到未校验接口　<button type="button" class="t-act" data-act="inject">› 注入　Farer 数据库漏洞</button>`);
          this.inputEl.placeholder = "注入 Farer 数据库漏洞";
        }, this.reducedMotion ? 0 : 340);
      }
      return;
    }

    if (norm === "天青石" || norm === "celestite") {
      this.doQueryCelestite();
      return;
    }

    // 2. 风味检索词库
    const hit = FLAVOR_DB.find((entry) => entry.keys.some((k) => norm === k || (k.length >= 2 && norm.includes(k))));
    this.audio?.playCue("tick");
    this.appendLine("pl", `<b>›</b>检索　${escHtml(q)}`);
    if (hit) {
      this.appendLine("r", linkify(hit.res));
    } else {
      this.appendLine("r", linkify(`无公开条目。可检索关联词条：[[天青素]]、[[北极星]]、[[Triglav]]`));
    }
  }

  /** 禁用此前旧的内联异常指令与重试按钮，保持日志整洁 */
  retireOldCrackButtons() {
    for (const b of this.logEl.querySelectorAll(".t-act, .t-retry")) {
      b.disabled = true;
      b.classList.add("spent");
    }
  }

  /** 对真实网页 100% 全像素施加沉重物理异变：屏震 + SVG 像素置换冲量爆发/回收 + 真实 DOM 逐字黑块吞噬 + WebGL 有机黑洞 */
  triggerEnvironmentAnomaly(level, { instant = false } = {}) {
    const railBtns = [...document.querySelectorAll("#chapter-rail button")];
    const locName = document.querySelector("#topbar-loc .loc-name");
    const locCode = document.querySelector("#topbar-loc .loc-code");
    const brandLat = document.querySelector(".topbar .brand .latin");
    const brandZh = document.querySelector(".topbar .brand span:last-child");

    if (level === 1) {
      // 第 1 次禁词触发时后台静默预热 Three.js 深渊舞台，点「强制读取」时直接秒开
      this.onPreload?.();
      // 第 1 次：「天青石」180ms 狠砸涂黑 + 阻尼屏震 + SVG 像素冲量爆发(58)与回收 + WebGL 全屏压暗 + 左下角暗流启动时间戳
      this.fx?.slamRumorRedaction(this.getRumorEl(), { instant });
      this.fx?.setLevel(1);
      this.fx?.pushFeedSequence([
        { delay: 0, text: "[FARER-MON] QUERY INTERCEPTED // KEYWORD: #0x7F3A", tone: "dim" },
        { delay: 170, text: "> 正在开启时间戳... 04:17:22.016", tone: "cold" },
        { delay: 390, text: "[WATCH] CELESTITE DETECTED — LOGGING SESSION", tone: "warn" },
      ], { instant, stage: 1 });
      if (!instant) {
        this.fx?.triggerImpact({ peakScale: 58, residualScale: 0, shakePx: 9.5, aftershock: 14 });
      }
      this.sky?.setAnomaly({ freeze: 1 });
      this.sky?.setDarkness(0.50);
      if (this.nebula?.root) this.nebula.root.style.opacity = "0.28";
      railBtns[2]?.classList.add("dim-anom");
      railBtns[5]?.classList.add("dim-anom");
      this.schedule(() => {
        if (!this.breached && this.denyCount === 1) this.sky?.setAnomaly({ freeze: 0 });
      }, 220);
    } else if (level === 2) {
      // 第 2 次：全站 00～Ⅹ 全域真实 DOM 暴烈逐字涂黑 + 顶栏劫持 + WebGL 刀切硬边纯黑残缺 + 左下角被动定位警报
      this.fx?.slamRumorRedaction(this.getRumorEl(), { instant: true });
      this.fx?.redactEntireSite(this.sectionEl, { instant });
      this.fx?.setLevel(2);
      this.fx?.pushFeedSequence([
        { delay: 0, text: "04:17:22.016  CELESTITE DETECTED (x3)", tone: "warn" },
        { delay: 180, text: "[TRACE] UNAUTHORIZED REPEAT QUERY — SESSION FLAGGED", tone: "alert" },
        { delay: 410, text: "[TRACE] PASSIVE ORIGIN LOCK INITIATED... 31%", tone: "alert" },
        { delay: 680, text: "04:17:22.016  CELESTITE DETECTED (x12)  [REDACTED]", tone: "hot" },
      ], { instant, stage: 2 });
      if (!instant) {
        this.fx?.triggerImpact({ peakScale: 84, residualScale: 0, shakePx: 14.0, aftershock: 22 });
      }
      this.sky?.setDarkness(0.76);
      this.sky?.setAnomaly({ freeze: 0.72, driftDown: 0.40 });
      if (this.nebula?.root) this.nebula.root.style.opacity = "0.08";
      [0, 1, 2, 4, 5, 7].forEach((idx) => railBtns[idx]?.classList.add("dim-anom"));
      if (brandLat) brandLat.textContent = "FARER // RESTRICTED";
      if (brandZh) brandZh.textContent = "受限检索";
      if (locCode) locCode.textContent = "0x7F3A";
      if (locName) locName.textContent = "N.00██ · FLAGGED";
      this.audio?.startDissonanceDrone();
      this.audio?.updateDissonanceDrone(0.28);
    } else if (level === 3) {
      // 第 3 次：全屏高压临界 + 左下角反追踪锁死 + 破损违禁越权按钮 [ › 强制读取 [0x7F3A] ] 成形
      this.fx?.slamRumorRedaction(this.getRumorEl(), { instant: true });
      this.fx?.redactEntireSite(this.sectionEl, { instant: true });
      this.fx?.setLevel(3);
      this.fx?.pushFeedSequence([
        { delay: 0, text: "04:17:21.994  CELESTITE DETECTED (x47)  [CLOCK DRIFT]", tone: "hot" },
        { delay: 190, text: "[ALERT] COUNTER-TRACE LOCKING LOCAL ENDPOINT... 78%", tone: "hot" },
        { delay: 410, text: "[WARN]  TERMINATE CONNECTION IMMEDIATELY", tone: "crit" },
        { delay: 630, text: "> MEMORY INTEGRITY: COMPROMISED // 0x7F3A", tone: "alert" },
      ], { instant, stage: 3 });
      if (!instant) {
        this.fx?.triggerImpact({ peakScale: 64, residualScale: 0, shakePx: 10.5, aftershock: 12 });
      }
      this.sky?.setDarkness(0.90);
      this.sky?.setAnomaly({ freeze: 1, driftDown: 0.58 });
      if (this.nebula?.root) this.nebula.root.style.opacity = "0.02";
      railBtns.forEach((b) => b.classList.add("dim-anom"));
      if (brandLat) brandLat.textContent = "FARER // RESTRICTED";
      if (brandZh) brandZh.textContent = "受限检索";
      if (locCode) locCode.textContent = "OVERRIDE";
      if (locName) locName.textContent = "N.00██ · ARMED";
      this.audio?.startDissonanceDrone();
      this.audio?.updateDissonanceDrone(0.52);
    }
  }

  doInject() {
    if (this.breaching || this.breached) return;
    this.retireOldCrackButtons();
    this.injected = true;
    this.audio?.playCue("inject");
    this.appendLine("pl", "<b>›</b>注入　Farer 数据库漏洞");
    this.appendLine("r", linkify('注入完成。隐藏引用 1 项："[[天青石]]"'));
    this.inputEl.placeholder = "天青石";
    this.renderChips();
  }

  /** 三连检索「天青石」：第 1 次即全屏异变，第 2 次全域侵蚀+光标红十字追踪，第 3 次锁定强制读取 */
  doQueryCelestite() {
    this.retireOldCrackButtons();
    this.denyCount += 1;

    if (this.denyCount === 1) {
      this.audio?.playCue("tape_hitch");
      this.appendLine("pl", "<b>›</b>检索　天青石");
      const resEl = this.appendLine(
        "r hl",
        '关联条目 1 项，<span class="glitch-word">0x7F3A</span>　<button type="button" class="t-retry" data-q="天青石"><svg class="term-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M9.8 4.5a4 4 0 1 0 .2 2.6M10 1.6v3.1H6.9" fill="none" stroke="currentColor" stroke-width="1.1"/></svg> 重新检索：天青石</button>',
      );
      this.schedule(() => {
        const w = resEl.querySelector(".glitch-word");
        if (w) w.textContent = "访问受限 // 时间戳已开启";
      }, this.reducedMotion ? 0 : 180);
      this.triggerEnvironmentAnomaly(1, { instant: this.instantMode });
      this.inputEl.value = "天青石";
      this.inputEl.focus({ preventScroll: true });
    } else if (this.denyCount === 2) {
      this.audio?.playCue("tear_hit");
      this.appendLine("pl d1", "<b>›</b>检索　天青石");
      this.appendLine(
        "r hl d1",
        '关联条目 1 项，访问受限 // 会话已标记　<button type="button" class="t-retry danger" data-q="天青石"><svg class="term-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M9.8 4.5a4 4 0 1 0 .2 2.6M10 1.6v3.1H6.9" fill="none" stroke="currentColor" stroke-width="1.1"/></svg> 再次强行检索：天青石</button>',
      );
      this.root.classList.add("is-tense");
      this.triggerEnvironmentAnomaly(2, { instant: this.instantMode });
      this.inputEl.value = "天青石";
      this.inputEl.focus({ preventScroll: true });
    } else {
      this.audio?.playCue("btn_arm");
      this.appendLine("pl d2", "<b>›</b>检索　天青石");
      this.appendLine("r hl d2", "关联条目 1 项，访问受限 // 越权拦截就绪");
      this.root.classList.add("is-tense", "is-critical");
      this.triggerEnvironmentAnomaly(3, { instant: this.instantMode });

      // 彻底隐藏灰输入框，亮出高亮、明确可点击的暗红实体按钮 [ › 强制读取 0x7F3A ]（带 220ms 破壳闪动成形）
      this.formEl.hidden = true;
      this.forceWrap.hidden = false;
      this.forceBtn.classList.remove("is-arming");
      void this.forceBtn.offsetWidth;
      if (!this.reducedMotion && !this.instantMode) {
        this.forceBtn.classList.add("is-arming");
      }
      this.forceBtn.focus({ preventScroll: true });
    }
    this.renderChips();
  }

  /** 不可逆的强制读取 → 原位锚定按钮坐标并启动全屏真 WebGL + Three.js 墙皮碎裂崩坏舞台 */
  doForceRead() {
    if (this.breaching || this.breached) return;
    const anchorRect = this.forceBtn && !this.forceWrap.hidden ? this.forceBtn.getBoundingClientRect() : null;
    this.retireOldCrackButtons();
    this.breaching = true;
    this.formEl.hidden = true;
    this.forceWrap.hidden = true;
    this.chipsEl.innerHTML = "";
    this.root.classList.add("is-tense", "is-critical", "is-breached");

    this.appendLine("pl d3", "<b>›</b>强制读取");
    this.appendLine("r hex", '0x0000 0x0000 0x7F3A 0x0000 <span class="q4">????</span>');
    this.appendLine("r ts-on", '<span data-term-status>时间戳已锁死 04:17:21.994 // 正在绕过远端封锁...</span>');

    this.breaching = false;
    this.breached = true;
    this.onBreach?.({ animate: !this.reducedMotion, anchorRect });
  }

  /** 完整还原原版标准检索序列（供无头截图模式使用） */
  populateCanonicalLog() {
    this.logEl.innerHTML = `
      <div class="pl"><b>›</b>检索　天青素</div>
      <div class="r">关联条目 2417 项。最常搜索项：粗加工天青素、精加工天青素</div>
      <div class="pl"><b>›</b>检索　粗加工天青素</div>
      <div class="r">关联条目 1382 项。最常搜索项：导热管线、时空破裂装置</div>
      <div class="pl"><b>›</b>检索　精加工天青素</div>
      <div class="r">关联条目 964 项。最常搜索项：零点幅能释放装置、战机链接系统</div>
      <div class="pl"><b>›</b>检索　天青素 / 原料来源</div>
      <div class="r">无公开条目。引用词条 1 项："北极星-天枢"</div>
      <div class="pl"><b>›</b>检索　北极星-天枢</div>
      <div class="r">关联条目 3051 项。最常搜索项：凌日-级部署许可、天青院</div>
      <div class="pl"><b>›</b>检索　天青院</div>
      <div class="r">无公开条目。</div>
      <div class="pl"><b>›</b>注入　Farer 数据库漏洞</div>
      <div class="r">注入完成。隐藏引用 1 项："天青石"</div>
      <div class="pl"><b>›</b>检索　天青石</div>
      <div class="r hl">关联条目 1 项，访问受限 // 时间戳已开启 04:17:22.016</div>
      <div class="pl d1"><b>›</b>检索　天青石</div>
      <div class="r hl d1">关联条目 1 项，访问受限 // 会话已标记</div>
      <div class="pl d2"><b>›</b>检索　天青石</div>
      <div class="r hl d2">关联条目 1 项，访问受限 // 越权拦截就绪</div>
      <div class="pl d3"><b>›</b>强制读取</div>
      <div class="r hex">0x0000 0x0000 0x7F3A 0x0000 <span class="q4">????</span></div>
      <div class="r ts-on"><span data-term-status>时间戳已锁死 04:17:21.994 // 连接已被远端熔断 · 残片已截留</span></div>
    `;
  }

  /** 无头截图专用：无延迟直接进入完整的已解锁黑域状态 */
  completeInstant() {
    this.clearTimers();
    this.injected = true;
    this.denyCount = 3;
    this.breaching = false;
    this.breached = true;
    this.formEl.hidden = true;
    this.forceWrap.hidden = true;
    this.chipsEl.innerHTML = "";
    this.root.classList.add("is-tense", "is-critical", "is-breached");
    this.populateCanonicalLog();
    this.onBreach?.({ animate: false, silentScroll: true });
  }
}
