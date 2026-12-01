// 各舰级的舰船系统：逐项对照 Templars/src/data/scripts/shipsystems/ 下的 TEM_*Stats.java
// 每个系统按原版的状态机走：IN（充能）→ ACTIVE → OUT（收尾）→ 冷却；effectLevel 在 IN 时 0→1、OUT 时 1→0。

export class ShipSystem {
  /** in / active / out：秒，取自 data/shipsystems/ship_systems.csv */
  constructor(scene, ship, { in: tin = 0, active = 0, out = 0 } = {}) {
    this.scene = scene;
    this.ship = ship;
    this.timing = { in: tin, active, out };
    this.state = "idle";
    this.t = 0;
    this.rest = 1.6;
  }

  get busy() { return this.state !== "idle"; }

  get effectLevel() {
    const { in: tin, out } = this.timing;
    if (this.state === "in") return tin > 0 ? Math.min(1, this.t / tin) : 1;
    if (this.state === "active") return 1;
    if (this.state === "out") return out > 0 ? Math.max(0, 1 - this.t / out) : 0;
    return 0;
  }

  start() {
    this.state = "in";
    this.t = 0;
    this.onStart?.();
  }

  advance(dt) {
    if (this.state === "idle") return;
    this.t += dt;
    const { in: tin, active, out } = this.timing;
    if (this.state === "in" && this.t >= tin) { this.state = "active"; this.t = 0; this.onActive?.(); }
    if (this.state === "active" && this.t >= active) { this.state = "out"; this.t = 0; this.onOut?.(); }
    if (this.state === "out" && this.t >= out) { this.state = "idle"; this.t = 0; this.onEnd?.(); }
    if (this.state !== "idle") this.apply?.(this.state, this.effectLevel, dt);
  }
}

export const SYSTEMS = {};
