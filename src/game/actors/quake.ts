// The Quake: from level 6, the line itself turns on Wavell. A fuzz comes in from both
// edges of the screen at once, along the line, closing in on him wherever he goes, and
// turns from the line's yellow to orange as it nears him. When the two fronts meet at him,
// the whole line turns into a saw in one go, its teeth out on both sides and flashing
// red-orange, for a couple of seconds. On the line he takes one hit; a bubble that touches
// the teeth bursts. The way out is to float, high enough, before the fronts meet.
//
// It is drawn over the line, not spliced into it: it covers every creature too.

import type { SpringLine } from '../line';
import { COLORS, Neon, clamp, smooth, polyPath } from '../../core/neon';

/** The fuzz: distance between its points (u), and its height, faint at the start and full when the fronts meet (u). */
const FUZZ_STEP = 1.4;
const FUZZ = 3.6;
/** The saw: its teeth's spacing (u), their height (u), and how fast they run along the line (u/s). */
const TOOTH = 9;
export const TOOTH_H = 10;
const TOOTH_RUN = 140;
/** How long the teeth take to come out, and to go back in (s). */
export const SAW_OPEN = 0.12;
export const SAW_CLOSE = 0.25;
/** The saw's flashes, between red-orange and orange: how many a second. */
const FLASH_RATE = 10;
const RED_ORANGE = '#ff3d12';

/** Between two colours #rrggbb, k of the way. */
function mix(a: string, b: string, k: number) {
  const ch = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * clamp(k, 0, 1)).toString(16).padStart(2, '0')).join('');
}

export class Quake {
  state: 'close' | 'saw' | 'done' = 'close';
  /** Seconds into its state. */
  t = 0;
  private time = 0;
  /** Where Wavell is: the fronts close in on him. */
  at: number;
  /** Set for the one step in which the fronts meet and the saw comes out. */
  justCut = false;
  /** It has hit him once: it never hits him again. */
  hit = false;
  /** Cuts off its sounds, if it goes early. */
  hush?: () => void;

  /**
   * at: where Wavell is. left, right: how far the edges of the screen are from him (u), where
   * the fronts start. warn: how long they take to meet (s). hold: how long the saw stays out (s).
   */
  constructor(at: number, public left: number, public right: number, public warn: number, public hold: number) { this.at = at; }

  /** at: where Wavell is now. */
  update(dt: number, at: number) {
    this.time += dt;
    this.t += dt;
    this.at = at;
    this.justCut = false;
    if (this.state === 'close' && this.t >= this.warn) { this.state = 'saw'; this.t = 0; this.justCut = true; }
    else if (this.state === 'saw' && this.t >= SAW_OPEN + this.hold + SAW_CLOSE) this.state = 'done';
  }

  /** Stop at once (the boss is coming, back to the title). */
  end() { this.state = 'done'; this.hush?.(); }

  /** How far the fronts have come, 0..1: 1 when they meet at him. */
  get closing() { return this.state === 'close' ? clamp(this.t / this.warn, 0, 1) : 1; }

  /** Where the two fronts are now, [left, right]. */
  get fronts(): [number, number] {
    const k = 1 - this.closing;
    return [this.at - this.left * k, this.at + this.right * k];
  }

  /** How far the teeth are out, 0..1: the same all along the line. */
  get teeth() {
    if (this.state !== 'saw') return 0;
    const s = this.t;
    if (s < SAW_OPEN) return smooth(s / SAW_OPEN);
    if (s < SAW_OPEN + this.hold) return 1;
    return 1 - smooth(clamp((s - SAW_OPEN - this.hold) / SAW_CLOSE, 0, 1));
  }

  /** Do its teeth hurt now? */
  get harmful() { return this.teeth > 0.5; }

  /** How high the teeth reach off the line now (u). */
  get reach() { return TOOTH_H * this.teeth; }

  /** Over the line from x0 to x1: the fuzz closing in from both sides, then the saw, its teeth on both sides running opposite ways. */
  draw(neon: Neon, line: SpringLine, x0: number, x1: number) {
    if (this.state === 'done') return;
    if (this.state === 'close') {
      const k = this.closing, [l, r] = this.fronts;
      // From the line's yellow to orange as it nears him, faster and harder.
      const color = mix(COLORS.line, COLORS.danger, smooth(k * 1.4));
      const rate = 50 + 60 * k, amp = FUZZ * (0.35 + 0.65 * k);
      for (const [a, b] of [[x0, Math.min(l, x1)], [Math.max(r, x0), x1]]) {
        if (b <= a) continue;
        const fuzz = new Path2D();
        let first = true;
        for (let i = Math.ceil(a / FUZZ_STEP); i * FUZZ_STEP <= b; i++) {
          const x = i * FUZZ_STEP;
          // It grows in over the last few u to each front, so the front has an edge, not a wall.
          const edge = clamp(Math.min(Math.abs(x - l), Math.abs(x - r)) / 12, 0.3, 1);
          const jitter = 0.5 + 0.5 * Math.abs(Math.sin(this.time * rate + i * 1.9) + 0.5 * Math.sin(this.time * rate * 1.6 + i * 3.7));
          const y = line.sample(x) + (i % 2 ? 1 : -1) * amp * edge * jitter;
          if (first) { fuzz.moveTo(x, y); first = false; } else fuzz.lineTo(x, y);
        }
        neon.glow(fuzz, color, 0.5, 0.6 + 0.6 * k);
      }
      return;
    }

    const k = this.teeth;
    if (k <= 0) return;
    // Flashing red-orange and orange, hardest as it cuts.
    const flash = Math.sin(this.time * FLASH_RATE * Math.PI * 2) > 0;
    const color = flash ? RED_ORANGE : COLORS.danger;
    const burst = this.t < 0.3 ? 1 - this.t / 0.3 : 0;
    // Saw teeth: a steep face and a long back, leaning the way they run. On top they run
    // right, underneath left, like a band saw's two sides.
    for (const side of [1, -1]) {
      const shift = (((side * this.time * TOOTH_RUN) % TOOTH) + TOOTH) % TOOTH;
      const pts: number[] = [];
      for (let n = Math.floor((x0 - shift) / TOOTH); n * TOOTH + shift <= x1 + TOOTH; n++) {
        const base = n * TOOTH + shift;
        const back = side > 0 ? base : base + TOOTH, face = side > 0 ? base + TOOTH : base;
        const tip = side > 0 ? face - 1 : face + 1;
        const h = TOOTH_H * k * (0.85 + 0.15 * Math.sin(this.time * 53 + n * 2.3));
        for (const [x, up] of (side > 0 ? [[back, 0], [tip, h], [face, 0]] : [[face, 0], [tip, h], [back, 0]]) as [number, number][]) {
          const cx = clamp(x, x0, x1);
          pts.push(cx, line.sample(cx) - side * (cx === x ? up : 0));
        }
      }
      if (pts.length < 4) continue;
      neon.glow(polyPath(pts), COLORS.line, 0.8, 1);
      neon.glow(polyPath(pts), color, 0.7 + 0.5 * burst, 1.2 + 1.2 * burst + (flash ? 0.4 : 0));
    }
  }
}
