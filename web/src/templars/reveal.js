// 编辑部级入场编排（触发即完成，不绑死滚轮中间态）：
//   · 章节报头：基线遮罩升起，完成后移除裁切让暗红辉光自然散开
//   · 血红竖轴：随滚动顺滑向下绘制（连续结构量才跟手，且只向下生长不回缩）
//   · 常规条目：徽记与文案平稳落位；贴图暗部光学显影（无激光扫描线）；威胁条平滑伸展；铭文与编队错拍浮现
//   · 武器陈列带（.rail）：中线向两侧画出两道发丝线，十三件武器依次暗部显影落位
//   · 压轴血红块（大主教、无毁湖光）：深红幕布沉重向下展开，主贴图原地暗影显影，结论压轴
//   · 结尾（.av-colo / .av-end）与视窗引导栏（.aperture-lead）：克制错拍落定
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const EASE = "power3.out";
const EASE_HEAVY = "power4.out";

/** 给元素包一层基线裁剪遮罩，便于从基线平稳升起 */
function wrapLineMask(el) {
  if (!el || el.querySelector(":scope > .mask-inner")) return el?.querySelector(":scope > .mask-inner");
  const inner = document.createElement("span");
  inner.className = "mask-inner";
  while (el.firstChild) inner.appendChild(el.firstChild);
  el.classList.add("mask-wrap");
  el.appendChild(inner);
  return inner;
}

/**
 * 为自然滚动的档案容器装配入场动效。
 * @param {Iterable<HTMLElement>} containers
 * @param {{ immediate?: boolean, reducedMotion?: boolean, sound?: { enabled: boolean, play: Function } }} opts
 */
export function setupEditorialReveals(containers, { immediate = false, reducedMotion = false, sound = null } = {}) {
  const triggers = [];
  for (const container of containers) prepareEditorialReveals(container, immediate || reducedMotion, sound, triggers);
  for (const trigger of triggers) ScrollTrigger.create(trigger);
}

function prepareEditorialReveals(container, instant, sound, triggers) {

  // 1. 章节报头
  for (const head of container.querySelectorAll(".av-head")) {
    const code = head.querySelector(".av-code");
    const title = head.querySelector(".av-title");
    const old = head.querySelector(".av-old");
    const epi = head.querySelector(".av-epi");
    if (instant) continue;

    const titleInner = wrapLineMask(title);
    if (code) gsap.set(code, { opacity: 0, y: 8 });
    if (titleInner) gsap.set(titleInner, { yPercent: 108, opacity: 0 });
    if (old) gsap.set(old, { opacity: 0, y: 10 });
    if (epi) gsap.set(epi, { opacity: 0, y: 12 });

    triggers.push({
      trigger: head,
      start: "top 86%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (code) tl.to(code, { opacity: 1, y: 0, duration: 0.55, ease: EASE }, 0);
        if (titleInner) {
          tl.to(titleInner, {
            yPercent: 0, opacity: 1, duration: 0.85, ease: EASE_HEAVY,
            onComplete: () => title?.classList.remove("mask-wrap"),
          }, 0.06);
        }
        if (old) tl.to(old, { opacity: 1, y: 0, duration: 0.7, ease: EASE }, 0.22);
        if (epi) tl.to(epi, { opacity: 1, y: 0, duration: 0.75, ease: EASE }, 0.26);
      },
    });
  }

  // 2. 血红竖轴（连续结构量：随阅读进度顺滑向下画出）
  for (const list of container.querySelectorAll(".av-list, .av-ships")) {
    if (instant) {
      list.style.setProperty("--axis", "1");
      continue;
    }
    list.style.setProperty("--axis", "0");
    const state = { v: 0 };
    triggers.push({
      trigger: list,
      start: "top 82%",
      end: "bottom 65%",
      scrub: 0.35,
      onUpdate: (self) => {
        state.v = Math.max(state.v, self.progress);
        list.style.setProperty("--axis", state.v.toFixed(4));
      },
    });
  }

  // 3. 常规条目（不含 .apex）
  for (const row of container.querySelectorAll(".av-row:not(.apex)")) {
    const crest = row.querySelector(".id");
    const sprs = [...row.querySelectorAll(".spr img")];
    const figs = [...row.querySelectorAll(".spr figcaption")];
    const blocks = [...row.querySelectorAll(".ct, .tx > h3, .tx > .la, .tx > p")];
    const hostItems = [...row.querySelectorAll(".host li")];
    const inscript = row.querySelector(".inscript");
    const bars = [...row.querySelectorAll(".threat i")];

    if (instant) {
      for (const b of bars) b.style.setProperty("--bar", "1");
      continue;
    }

    if (crest) gsap.set(crest, { opacity: 0, scale: 0.88 });
    if (sprs.length) gsap.set(sprs, { opacity: 0, scale: 0.95, filter: "brightness(0.32) contrast(1.12)" });
    if (figs.length) gsap.set(figs, { opacity: 0, y: 6 });
    if (blocks.length) gsap.set(blocks, { opacity: 0, y: 14 });
    if (hostItems.length) gsap.set(hostItems, { opacity: 0, x: 12 });
    if (inscript) gsap.set(inscript, { opacity: 0, y: 10 });
    for (const b of bars) b.style.setProperty("--bar", "0");

    triggers.push({
      trigger: row,
      start: "top 86%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (crest) tl.to(crest, { opacity: 1, scale: 1, duration: 0.55, ease: EASE }, 0);
        if (sprs.length) {
          tl.to(sprs, {
            opacity: 1, scale: 1, filter: "brightness(1) contrast(1)",
            duration: 0.85, stagger: 0.1, ease: "power2.out", clearProps: "transform,filter",
          }, 0.06);
        }
        if (figs.length) tl.to(figs, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: EASE }, 0.24);
        if (blocks.length) tl.to(blocks, { opacity: 1, y: 0, duration: 0.72, stagger: 0.06, ease: EASE }, 0.08);
        if (hostItems.length) tl.to(hostItems, { opacity: 1, x: 0, duration: 0.58, stagger: 0.06, ease: EASE }, 0.18);
        if (inscript) tl.to(inscript, { opacity: 1, y: 0, duration: 0.65, ease: EASE }, 0.26);
        if (bars.length) {
          const proxy = { k: 0 };
          tl.to(proxy, {
            k: 1, duration: 0.7, ease: EASE_HEAVY,
            onUpdate: () => { for (const b of bars) b.style.setProperty("--bar", proxy.k.toFixed(3)); },
          }, 0.24);
        }
      },
    });
  }

  // 4. 十三件武器陈列带（.rail）：中线向两侧画发丝线 → 武器暗部错拍显影 → 拉丁名轻落
  for (const rail of container.querySelectorAll(".rail")) {
    const rows = [...rail.querySelectorAll(".row")];
    const imgs = [...rail.querySelectorAll("figure img")];
    const caps = [...rail.querySelectorAll("figure figcaption")];
    if (instant) {
      for (const r of rows) r.style.setProperty("--line", "1");
      continue;
    }

    for (const r of rows) r.style.setProperty("--line", "0");
    gsap.set(imgs, { opacity: 0, scale: 0.92, filter: "brightness(0.28) contrast(1.12)" });
    gsap.set(caps, { opacity: 0, y: 4 });

    triggers.push({
      trigger: rail,
      start: "top 84%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        const proxy = { k: 0 };
        tl.to(proxy, {
          k: 1, duration: 0.75, ease: EASE_HEAVY,
          onUpdate: () => { for (const r of rows) r.style.setProperty("--line", proxy.k.toFixed(3)); },
        }, 0);
        tl.to(imgs, {
          opacity: 1, scale: 1, filter: "brightness(1) contrast(1)",
          duration: 0.68, stagger: 0.038, ease: "power2.out", clearProps: "transform,filter",
        }, 0.1);
        tl.to(caps, {
          opacity: 0.8, y: 0, duration: 0.5, stagger: 0.038, ease: EASE, clearProps: "opacity,transform",
        }, 0.22);
      },
    });
  }

  // 5. 压轴血红块（大主教、无毁湖光）：四拍「最高警戒截断」——与常规条目的温润节奏形成强烈反差
  //    ① 钢印级 0.18s 骤然拍下 + 短促暗红亮度过冲（若开启声音配低沉警告音）
  //    ② 顶部经文、徽记与发丝内框按军用雷达截获节奏两次干脆闪定
  //    ③ 巨字与主贴图原地短距重落定格，随后留出约 0.22s 压迫静默
  //    ④ 纯白满格威胁条猛然拉满，最高司令部裁决句一击定格
  //    此外在块体处于视口中央时温和压暗周边常规条目，让血红警戒接管整屏视线
  for (const apex of container.querySelectorAll(".av-row.apex")) {
    const inscr = apex.querySelector(".inscr");
    const id = apex.querySelector(".id");
    const title = apex.querySelector("h3");
    const la = apex.querySelector(".la");
    const threat = apex.querySelector(".threat i");
    const verdict = apex.querySelector(".verdict");
    const rest = [...apex.querySelectorAll(".bounty, .sys, .note, .jump-row")];
    const retinue = apex.querySelector(".retinue");
    const spr = apex.querySelector(".apex-spr img");
    const listWrap = apex.closest(".av-ships, .av-list");

    if (instant) {
      if (threat) threat.style.setProperty("--bar", "1");
      apex.style.setProperty("--frame-op", "1");
      continue;
    }

    gsap.set(apex, { clipPath: "inset(0% 0% 100% 0%)", filter: "brightness(1.45) contrast(1.08)" });
    apex.style.setProperty("--frame-op", "0");
    if (inscr) gsap.set(inscr, { opacity: 0 });
    if (id) gsap.set(id, { opacity: 0, scale: 0.94 });
    if (title) gsap.set(title, { opacity: 0, y: 12 });
    if (la) gsap.set(la, { opacity: 0, y: 8 });
    if (threat) threat.style.setProperty("--bar", "0");
    if (verdict) gsap.set(verdict, { opacity: 0, y: 10 });
    if (rest.length) gsap.set(rest, { opacity: 0, y: 8 });
    if (retinue) gsap.set(retinue, { opacity: 0, y: 10 });
    if (spr) gsap.set(spr, { opacity: 0, scale: 1.06, filter: "brightness(0.18) contrast(1.18)" });

    triggers.push({
      trigger: apex,
      start: "top 80%",
      once: true,
      onEnter: () => {
        if (sound?.enabled) sound.play("warning", { pitch: 0.64, volume: 0.26 });
        const tl = gsap.timeline();
        // 第一拍：钢印级极速切开 + 瞬时暗红闪压回落
        tl.to(apex, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.18, ease: "expo.out" }, 0)
          .to(apex, { filter: "brightness(1) contrast(1)", duration: 0.42, ease: "power3.out" }, 0.04);

        // 第二拍：经文、徽记与发丝内框两次干脆闪定（雷达截获锁死）
        const frameProxy = { v: 0 };
        const setFrame = () => apex.style.setProperty("--frame-op", frameProxy.v.toFixed(3));
        const lockEls = [inscr, id].filter(Boolean);
        tl.to(frameProxy, { v: 1, duration: 0.05, ease: "none", onUpdate: setFrame }, 0.08)
          .to(frameProxy, { v: 0.28, duration: 0.05, ease: "none", onUpdate: setFrame }, 0.13)
          .to(frameProxy, { v: 1, duration: 0.08, ease: "none", onUpdate: setFrame }, 0.18);
        if (lockEls.length) {
          tl.to(lockEls, { opacity: 1, scale: 1, duration: 0.05, ease: "none" }, 0.08)
            .to(lockEls, { opacity: 0.3, duration: 0.05, ease: "none" }, 0.13)
            .to(lockEls, { opacity: 1, duration: 0.08, ease: "none" }, 0.18);
        }

        // 第三拍：巨字与巨舰/武器原地重击落位，紧接 0.22s 刻意压迫停顿
        if (title) tl.to(title, { opacity: 1, y: 0, duration: 0.38, ease: EASE_HEAVY }, 0.16);
        if (la) tl.to(la, { opacity: 1, y: 0, duration: 0.34, ease: EASE }, 0.22);
        if (spr) {
          tl.to(spr, {
            opacity: 1, scale: 1, filter: "brightness(1) contrast(1)",
            duration: 0.56, ease: EASE_HEAVY,
          }, 0.18);
        }

        // 第四拍（0.56s 起）：威胁条猛然拉满 + 白色裁决句压轴一击定格
        if (threat) {
          const proxy = { k: 0 };
          tl.to(proxy, {
            k: 1, duration: 0.34, ease: "expo.out",
            onUpdate: () => threat.style.setProperty("--bar", proxy.k.toFixed(3)),
          }, 0.54);
        }
        if (verdict) tl.to(verdict, { opacity: 1, y: 0, duration: 0.42, ease: EASE_HEAVY }, 0.58);
        if (rest.length) tl.to(rest, { opacity: 1, y: 0, duration: 0.42, stagger: 0.07, ease: EASE }, 0.68);
        if (retinue) tl.to(retinue, { opacity: 1, y: 0, duration: 0.5, ease: EASE }, 0.78);
      },
    });

    // 环境氛围联动：压轴块位于阅读区中央时温和压暗上方常规条目，强化红色接管感
    if (listWrap) {
      triggers.push({
        trigger: apex,
        start: "top 68%",
        end: "bottom 30%",
        onToggle: (self) => {
          listWrap.classList.toggle("apex-focus", self.isActive);
          apex.classList.toggle("apex-active", self.isActive);
        },
      });
    }
  }

  // 6. 结语（势力概述警诫）
  for (const decree of container.querySelectorAll(".av-decree")) {
    const w = decree.querySelector(".w");
    const la = decree.querySelector(".la");
    if (instant) continue;
    if (w) gsap.set(w, { opacity: 0, y: 18 });
    if (la) gsap.set(la, { opacity: 0, y: 10 });
    triggers.push({
      trigger: decree,
      start: "top 86%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (w) tl.to(w, { opacity: 1, y: 0, duration: 0.85, ease: EASE_HEAVY }, 0);
        if (la) tl.to(la, { opacity: 1, y: 0, duration: 0.65, ease: EASE }, 0.16);
      },
    });
  }

  // 7. 视窗引导栏（.aperture-lead）
  for (const lead of container.querySelectorAll(".aperture-lead")) {
    const line = lead.querySelector(".al-line");
    const texts = [...lead.querySelectorAll(".al-code, .al-note")];
    if (instant) continue;
    if (line) gsap.set(line, { scaleX: 0, transformOrigin: "left" });
    if (texts.length) gsap.set(texts, { opacity: 0, y: 6 });
    triggers.push({
      trigger: lead,
      start: "top 90%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (line) tl.to(line, { scaleX: 1, duration: 0.75, ease: EASE_HEAVY }, 0);
        if (texts.length) tl.to(texts, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: EASE }, 0.08);
      },
    });
  }

  // 8. 结尾署名栏（#end）
  for (const colo of container.querySelectorAll(".av-colo")) {
    const items = [...colo.querySelectorAll("dl > div")];
    const endMark = container.querySelector(".av-end");
    if (instant) continue;
    gsap.set(items, { opacity: 0, y: 10 });
    if (endMark) gsap.set(endMark, { opacity: 0, y: 12 });
    triggers.push({
      trigger: colo,
      start: "top 86%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        tl.to(items, { opacity: 1, y: 0, duration: 0.6, stagger: 0.045, ease: EASE }, 0);
        if (endMark) tl.to(endMark, { opacity: 1, y: 0, duration: 0.75, ease: EASE }, 0.32);
      },
    });
  }
}
