// THE SILENCER, the boss of the last level. He is a stretch of the line that can take
// any shape, and each shape is one of his powers. He stands ahead of Wavell, on top of
// the line, and walks on to the right as Wavell runs after him, while the end of the
// line keeps crumbling in behind.
//
// His shapes and powers are data (src/data/boss.json, edited in the lab's "Edit boss"):
// a power is a list of steps, each flowing into a shape, holding it, and firing.
//
// - Idle: a wobbly blob that never holds its shape, with eyes floating in it, staring.
// - Wave: he rears up into a curling breaker and crashes down, sending a wave rolling
//   at Wavell. A wipe facing it sends it back at him: the only way to hurt him.
// - Cat: crouched low, it shoots a line reflux at Wavell's height along the top of the
//   line; rises and shoots one higher; then rolls on its back, over to under the line,
//   and shoots along the bottom.
// - Saw: a sawblade through the line. It spins up, then rolls at Wavell and flattens
//   out before the end of the line. Float over it.
// - Toad: he squats into a toad and sinks into the line, leaving two bulging eyes.
//   Bubbles blister up along the line and float off to burst. Keep clear.
//
// A bubble that comes close, or tries to float past him, makes him bristle at once into a
// big urchin, spiky on both sides of the line, and turn a spike at it that shoots out and
// pops it: there is no getting past him.
//
// Every shape is the same stroke: changing shape, his outline flows from one to the
// next. His sizes are his armour, as Wavell's are: each hit takes one and makes him
// angrier, and with each phase he has more powers.
//
// Before the last level he visits: smaller, he rises quietly ahead of Wavell, uses one
// power once (the cat a single shot), stares a moment and sinks back into the line. He
// can't be hurt on a visit.

import type { SpringLine } from '../line';
import { DIFF } from '../../data/difficulty';
import { BOSS, type EyeDef, type ShapeDef, type Step } from '../../data/boss';
import { COLORS, Neon, clamp, lerp, smooth, smoothPath } from '../../core/neon';

/** A power's name in boss.json. */
export type BossPower = string;
/** What happened on this step, for the game to answer with sound, waves and enemies. */
export type BossEvent = 'windup' | 'slam' | 'meow' | 'shoot' | 'whirr' | 'roll' | 'flatten' | 'croak' | 'bubble' | 'hit' | 'melted' | 'leave' | 'bristle' | 'surge' | 'glare';
type State = 'rise' | 'glare' | 'idle' | 'power' | 'roll' | 'reform' | 'hurt' | 'leave' | 'melt' | 'done' | 'bristle';
interface Eye { dx: number; h: number; r: number }
/** The shape he is flowing into: a shape's name, the side of the line, and how far he has reared up. */
interface Form { shape: string; side: 1 | -1; grow: [number, number] }

/** Points in his outline, whatever the shape: every shape is resampled to this many, so one can flow into another. */
const N = 180;
/**
 * Climbing out for the fight (s): the line swells into a low mound with his eyes shut
 * (to RISE_SWELL), quivers there, surges up into his blob (from RISE_SURGE), and his eyes
 * open at the end (from RISE_EYES).
 */
export const RISE_TIME = 4.5;
const RISE_SWELL = 1.5, RISE_SURGE = 2.2, RISE_EYES = 3.7;
/**
 * Then he glares at Wavell (s): his eyes wide, then (at GLARE_RED) they snap to a squint and
 * turn red, with a flare, for GLARE_HOLD, then open again, and he gets going.
 */
export const GLARE_TIME = 2.2;
export const GLARE_RED = 0.6;
const GLARE_HOLD = 1;
/** How narrow his eyes are squinting. */
const SQUINT_MIN = 0.35;
/** He squints this long (s) before an attack goes off, and for a moment after: the player's hint that it is coming. */
export const TELL_TIME = 0.3;
const TELL_AFTER = 0.2;

/** Between two colours (#rrggbb), t from 0 to 1. */
function mix(a: string, b: string, t: number) {
  const ca = parseInt(a.slice(1), 16), cb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(lerp((ca >> s) & 255, (cb >> s) & 255, clamp(t, 0, 1)));
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
const HURT_TIME = 1.1;
const MELT_TIME = 1.4;
const REFORM_TIME = 0.8;
/** A visit: how long he takes to rise, waits before his power, and stares before he sinks away (s). */
const VISIT_RISE = 1.5, VISIT_WAIT = 0.4, VISIT_STARE = 0.8;
/** Each size left makes him this much bigger. */
const GROW = 0.08;
/** Rolling over to the other side of the line: how long the way back to his idle shape takes (s), and how high his body stands mid-roll, of his tallest. */
const ROLL_TIME = 0.6, ROLL_DEPTH = 0.45;
/** Bristling: how fast he turns into the urchin, and how long he stays one once the bubble is no longer close (s). */
export const BRISTLE_TIME = 0.15, BRISTLE_HOLD = 1;
/** How fast the spike turned at a bubble shoots out, and draws back (u/s, of his shapes' own units). */
const LUNGE_OUT = 420, LUNGE_BACK = 160;
/** How fast the urchin turns a spike to face the bubble (radians/s). */
const BRISTLE_TURN = 14;
const FLAT: ShapeDef = { kind: 'path', pts: [[-20, 0], [20, 0]], eyes: [], strokes: [] };
const SHUT: Eye[] = [{ dx: -6, h: 0, r: 0 }, { dx: 6, h: 0, r: 0 }];
const SOUND_EVENT: Record<string, BossEvent | null> = { none: null, rumble: 'windup', meow: 'meow', whirr: 'whirr', croak: 'croak' };

/** n points evenly spaced along a polyline (flat [x, y, ...]). */
function resample(p: number[], n = N): Float32Array {
  const out = new Float32Array(n * 2), m = p.length / 2, acc = [0];
  for (let i = 1; i < m; i++) acc.push(acc[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  const total = acc[m - 1] || 1;
  let j = 0;
  for (let i = 0; i < n; i++) {
    const d = (i / (n - 1)) * total;
    while (j < m - 2 && acc[j + 1] < d) j++;
    const f = acc[j + 1] > acc[j] ? (d - acc[j]) / (acc[j + 1] - acc[j]) : 0;
    out[i * 2] = lerp(p[j * 2], p[j * 2 + 2], f);
    out[i * 2 + 1] = lerp(p[j * 2 + 1], p[j * 2 + 3], f);
  }
  return out;
}

/**
 * n points along a polyline (flat [x, y, ...]), spread evenly by its points rather than by
 * length: the same point of two shapes with the same number of points lands on the same
 * place in each, so one flows into the other point for point (a mouth stays a mouth).
 */
function resampleByPoint(p: number[], n = N): Float32Array {
  const out = new Float32Array(n * 2), m = p.length / 2;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (m - 1), j = Math.min(m - 2, Math.floor(t)), f = t - j;
    out[i * 2] = lerp(p[j * 2], p[j * 2 + 2], f);
    out[i * 2 + 1] = lerp(p[j * 2 + 1], p[j * 2 + 3], f);
  }
  return out;
}

/** A shape by name, or the flat line if there is no such shape. */
export function shapeOf(name: string): ShapeDef { return BOSS.shapes[name] ?? FLAT; }

/**
 * The saw's rim from angle a0 to a1 (radians), its teeth turned by spin. spiky: each tooth a
 * narrow spike instead (the urchin), and the one numbered lunge[0] longer by lunge[1].
 */
function rim(R: number, teeth: number, tooth: number, spin: number, a0: number, a1: number, n: number, spiky = false, lunge: [number, number] = [-1, 0]): number[] {
  const out: number[] = [];
  for (let j = 0; j <= n; j++) {
    const a = lerp(a0, a1, j / n);
    const v = ((a + spin) / (Math.PI * 2)) * teeth, u = ((v % 1) + 1) % 1;
    let r = R + tooth * u;
    if (spiky) {
      const k = ((Math.floor(v) % teeth) + teeth) % teeth;
      r = R + (tooth + (k === lunge[0] ? lunge[1] : 0)) * Math.max(0, 1 - Math.abs(u - 0.5) / 0.32);
    }
    out.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return out;
}

/**
 * The order to play a power's steps in: as listed, or, shuffled, with each run of steps
 * sharing a group (1 and up) moved as one, to the places of the other groups.
 */
export function playOrder(steps: { group?: number }[], shuffle: boolean, rand: () => number = Math.random): number[] {
  const runs: number[][] = [];
  steps.forEach((s, i) => {
    const prev = runs[runs.length - 1], g = s.group ?? 0;
    if (prev && g > 0 && (steps[prev[0]].group ?? 0) === g) prev.push(i);
    else runs.push([i]);
  });
  if (shuffle) {
    const slots = runs.map((r, i) => ((steps[r[0]].group ?? 0) > 0 ? i : -1)).filter((i) => i >= 0);
    const moved = slots.map((i) => runs[i]);
    for (let i = moved.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [moved[i], moved[j]] = [moved[j], moved[i]]; }
    slots.forEach((s, k) => (runs[s] = moved[k]));
  }
  return runs.flat();
}

export class Flattener {
  state: State = 'rise';
  t = 0;
  private time = 0;
  /** Sizes left. At none, the next hit flattens him. */
  hp = DIFF.bossHits;
  /** The urchin: which way the bubble is (radians, from along the line ahead), the spike turned at it, and how far it has shot out and is to (his shapes' units). */
  private aimA = Math.PI / 2;
  private lungeK = -1;
  private lungeLen = 0;
  private lungeTo = 0;
  /** How narrow his eyes are now (1 wide open), easing to what he is doing; and how long he keeps squinting after an attack goes off. */
  private sq = 1;
  private tellAfter = 0;
  readonly events: BossEvent[] = [];
  /** The power he is using, and the step of it he is at. */
  power: BossPower | null = null;
  /** The step he is at, as its place in the power's list in boss.json. */
  stepIndex = 0;
  /** The order he plays the power's steps in this time (shuffled powers change it each time). */
  private order: number[] = [];
  private at_ = 0;
  /** The last reflux shot: which side of the line, and how far from it in Wavell's heights. */
  shot = { side: 1 as 1 | -1, height: 0.5 };
  /** Seconds before he picks his next power. */
  private wait = DIFF.bossFirst;
  private last: BossPower | null = null;
  /** Powers in a row since the last one that can hurt him. */
  private dry = 0;
  /** He has sent a front wave at least once. */
  private waved = false;
  private kick = 0;
  /** Drawn size, easing towards his sizes left. */
  private shown = 1 + GROW * DIFF.bossHits;
  /** Hit: he flashes white. */
  flash = 0;
  /** Sinking out quietly (back to the title): no win. */
  private quiet = false;
  /** In the editor: he holds the shape he is shown in, and picks no powers. */
  posing = false;
  /** Visiting before the last level: the one power he uses, then he goes. Null in the fight. */
  visitPower: BossPower | null = null;

  private form: Form = { shape: 'blob', side: 1, grow: [1, 1] };
  /** The shape he is flowing out of, for its strokes to fade. */
  private prevForm: Form = { shape: 'blob', side: 1, grow: [1, 1] };
  /** Changing side of the line, he rolls over rather than squashing flat: 0, or the side he rolls from. */
  private rolling: 0 | 1 | -1 = 0;
  /** How high his body stands seen end-on, mid-roll. */
  private rollDepth = 0;
  /** Ease into the flow, and out of it. A step that goes straight on to the next doesn't stop in between. */
  private easeIn = true;
  private easeOut = true;
  private from = resample([-20, 0, 20, 0]);
  private fromEyes: Eye[] = SHUT.map((e) => ({ ...e }));
  private morphT = 0;
  private morphTime = RISE_TIME;
  /** His outline now, from his centre: [across, up, ...]. */
  private pts = new Float32Array(N * 2);
  private eyes: Eye[] = SHUT.map((e) => ({ ...e }));
  private left = -20;
  private right = 20;
  /** The saw's turn (radians), the roll's stage, and when the next bubble is due. */
  private spin = 0;
  private stage = 0;
  private nextBubble = 0;

  constructor(public x: number) { this.shape(); }

  /** 1 to 3: every hit makes him angrier. */
  get phase() { return clamp(DIFF.bossHits - this.hp + 1, 1, 3); }
  /** How many other powers come between two front waves: 2 at full health, one more for each size he has lost. */
  get waveGap() { return 1 + this.phase; }
  /** His left end, facing Wavell, and his right end. */
  get front() { return this.x + this.left; }
  get back() { return this.x + this.right; }
  get half() { return (this.right - this.left) / 2; }
  /** The step he is at, using a power. */
  get step(): Step | null { return this.state === 'power' && this.power ? BOSS.powers[this.power]?.steps[this.stepIndex] ?? null : null; }
  /** Seconds the step he is at lasts before it fires. */
  get stepTime() { const s = this.step; return s ? s.morph + this.holdOf(s) : 0; }
  /** How long a step holds: on a visit, his bubbles come for a shorter while. */
  private holdOf(s: Step) { return this.visitor && s.bubbles > 0 ? Math.min(s.hold, DIFF.visitBubbles) : s.hold; }
  /** How open his eyes are, 0..1: shut as he climbs out for the fight, until the end of it. */
  get eyesOpen() { return this.state === 'rise' && !this.visitor ? smooth(clamp((this.t - RISE_EYES) / (RISE_TIME - RISE_EYES), 0, 1)) : 1; }
  /** How narrowed his eyes are, 1 wide open: he squints at Wavell as he glares, and keeps a narrower look after. */
  get squint() { return this.sq; }
  /** How narrow his eyes should be now: squinting through his glare, and just before (and after) an attack goes off. */
  private get squintTo() {
    const t = this.t;
    if (this.state === 'glare') return t >= GLARE_RED && t < GLARE_RED + GLARE_HOLD ? SQUINT_MIN : 1;
    const f = this.fireIn;
    return this.tellAfter > 0 || (f !== null && f <= TELL_TIME) ? SQUINT_MIN : 1;
  }
  /** How red the rims of his eyes are, 0..1: only for the moment he glares. Their middles are always red. */
  get eyesRed() {
    if (this.state !== 'glare') return 0;
    const t = this.t - GLARE_RED;
    return t < 0 ? 0 : t < GLARE_HOLD ? smooth(clamp(t / 0.12, 0, 1)) : 1 - smooth(clamp((t - GLARE_HOLD) / 0.3, 0, 1));
  }
  /** Seconds until the step that sends an attack (a shot, the wave crashing, the saw rolling) goes off, the beat it waits for not counted; null if none is coming. */
  get fireIn(): number | null {
    if (this.state !== 'power' || !this.power) return null;
    const steps = BOSS.powers[this.power]?.steps ?? [];
    let t = Math.max(0, this.stepTime - this.t);
    for (let n = this.at_; n < this.order.length; n++) {
      const s = steps[this.order[n]];
      if (!s) break;
      if (n > this.at_) t += s.morph + this.holdOf(s);
      if (s.fire !== 'none') return t;
    }
    return null;
  }
  /** His name shows at the top, 0..1: in the fight, once he is up and glares at Wavell. */
  get named() {
    if (this.visitor || this.state === 'rise') return 0;
    return this.state === 'glare' ? smooth(clamp((this.t - GLARE_RED) / 0.4, 0, 1)) : 1;
  }
  /** Where his eyes are on the screen, open ones only. */
  eyePoints(line: SpringLine): [number, number][] { return this.eyes.filter((e) => e.r >= 0.6).map((e) => this.at(line, e.dx, e.h)); }
  /** Out of the line and in his place: what is sent back at him can hit him. */
  get vulnerable() { return !this.visitor && (this.state === 'idle' || this.state === 'power'); }
  /** He can bristle into the urchin now: up, and in his place. */
  get canBristle() { const s = this.state; return s === 'idle' || s === 'power' || s === 'hurt' || s === 'bristle' || s === 'glare' || (s === 'rise' && !this.visitor); }
  /** He is the urchin, spikes out (halfway into it on). */
  get bristling() { return this.state === 'bristle' && this.morphT >= this.morphTime * 0.5; }
  /** How far the urchin's spikes reach from its middle, on the screen (u). */
  get spikeR() { const s = shapeOf('urchin'); return (s.kind === 'saw' ? s.radius + s.tooth : 30) * this.shown; }
  /** How far the spike turned at the bubble has shot out beyond the others, on the screen (u). */
  get lunge() { return this.lungeLen * this.shown; }
  /** Only visiting: one power, and he goes. */
  get visitor() { return this.visitPower !== null; }
  /** Walking into him hurts (the saw has its own rule, and the eyes in the line are harmless). */
  get solid() {
    const s = this.state;
    return s === 'idle' || s === 'hurt' || s === 'bristle' || s === 'glare' || (s === 'power' && !!this.step?.touch && !this.sawing);
  }
  /** The saw is out and spinning: it cuts through the line, both sides. */
  get sawing() {
    if (this.state === 'roll') return this.stage === 0;
    return this.state === 'power' && shapeOf(this.form.shape).kind === 'saw' && this.morphT >= this.morphTime * 0.6;
  }
  /** The saw is rolling at Wavell: he isn't in his place. */
  get away() { return this.state === 'roll' || this.state === 'reform'; }
  /** How far the saw reaches from its middle, to the tips of its teeth, on the screen (u). */
  get sawR() { const s = shapeOf('saw'); return (s.kind === 'saw' ? s.radius + s.tooth : 16) * this.shown; }
  /** The saw's blade without its teeth (u). */
  private get sawHub() { const s = shapeOf('saw'); return (s.kind === 'saw' ? s.radius : 16) * this.shown; }
  get done() { return this.state === 'done'; }
  /** How much bigger than his shapes' own units he is drawn (his sizes left). */
  get scale() { return this.shown; }
  /** The shape he is in, and the side of the line. */
  get shapeName() { return this.form.shape; }
  /** How far through charging up the step he is at is, 0..1. */
  get charge() { const T = this.stepTime; return T > 0 ? clamp(this.t / T, 0, 1) : 0; }
  /** Charging up to fire: he glows with danger. */
  get charging() { const s = this.step; return !!s && s.glow && s.fire !== 'none'; }
  /** Charging up a shot: only once he has reached his pose, through its hold. */
  get chargingShot() { const s = this.step; return this.charging && s?.fire === 'shoot' && this.t >= s.morph; }
  /** How full the shot's charge is, 0..1, from reaching the pose to the end of its hold. */
  get shotCharge() {
    const s = this.step;
    if (!this.chargingShot || !s) return 0;
    const hold = this.holdOf(s);
    return hold > 0 ? clamp((this.t - s.morph) / hold, 0, 1) : 1;
  }
  /** How far through flowing into his shape he is, 0..1, eased. */
  get flow() {
    if (this.state === 'rise' && !this.visitor) {
      // A low swell, a quiver, then the surge up.
      const t = this.t;
      return t < RISE_SURGE ? 0.25 * smooth(clamp(t / RISE_SWELL, 0, 1)) + 0.02 * Math.sin(t * 40) * clamp((t - RISE_SWELL) * 3, 0, 1)
        : 0.25 + 0.75 * smooth(clamp((t - RISE_SURGE) / (RISE_EYES - RISE_SURGE), 0, 1));
    }
    const u = clamp(this.morphT / this.morphTime, 0, 1);
    if (this.easeIn && this.easeOut) return smooth(u);
    if (this.easeIn) return u * u;
    if (this.easeOut) return 1 - (1 - u) * (1 - u);
    return u;
  }
  /** Seconds until the next step that crashes a wave goes off (the beat it waits for not counted), or 0 if none is coming. */
  get buildTime() {
    if (this.state !== 'power' || !this.power) return 0;
    const steps = BOSS.powers[this.power]?.steps ?? [];
    let t = Math.max(0, this.stepTime - this.t);
    for (let n = this.at_; n < this.order.length; n++) {
      const s = steps[this.order[n]];
      if (!s) break;
      if (n > this.at_) t += s.morph + this.holdOf(s);
      if (s.fire === 'slam') return t;
    }
    return 0;
  }
  /** The top of him, on the screen: a wave's crest. */
  crest(line: SpringLine): [number, number] {
    let best = 0;
    const up = this.form.side;
    for (let i = 1; i < N; i++) if (this.pts[i * 2 + 1] * up > this.pts[best * 2 + 1] * up) best = i;
    return this.at(line, this.pts[best * 2], this.pts[best * 2 + 1]);
  }

  /** Hit by his own wave. Returns true if that flattened him. */
  hit(): boolean {
    if (!this.vulnerable) return false;
    this.hp--;
    this.flash = 1;
    this.kick = 220;
    this.go(this.hp <= 0 ? 'melt' : 'hurt');
    this.morph(this.hp <= 0 ? 'flat' : 'blob', this.hp <= 0 ? MELT_TIME : 0.25);
    this.events.push('hit');
    return this.hp <= 0;
  }

  /**
   * Make this a visit: he rises smaller and quicker, uses this power once (one move of a
   * shuffled power, such as a single shot of the cat's), and sinks away.
   */
  visit(p: BossPower) {
    this.visitPower = p;
    this.hp = 1;
    this.shown = 1 + GROW;
    this.morphTime = VISIT_RISE;
    this.wait = VISIT_WAIT;
  }

  /**
   * A bubble is close, or trying to get past: he drops whatever he is doing and bristles
   * into the urchin, and stays one while it stays close and BRISTLE_HOLD after.
   */
  bristle() {
    if (!this.canBristle) return;
    if (this.state === 'bristle') { this.t = 0; return; }
    this.go('bristle');
    this.power = null;
    this.morph('urchin', BRISTLE_TIME);
    this.events.push('bristle');
  }

  /** Turn a spike at the bubble, dx right and dh up from his middle (u), and shoot it out by `reach` (u) beyond the others. */
  aim(dx: number, dh: number, reach: number) {
    this.aimA = Math.atan2(dh, dx);
    this.lungeTo = reach / this.shown;
  }

  /** Back to the title: he sinks into the line, and it doesn't count. */
  sink() {
    if (this.state === 'done' || this.state === 'melt') return;
    this.quiet = true;
    this.go('melt');
    this.morph('flat', MELT_TIME);
  }

  /** The rolling saw has come far enough: it flattens out into the line. */
  stopSaw() { if (this.state === 'roll' && this.stage === 0) { this.stage = 1; this.t = 0; this.morph('flat', 0.3); } }

  /** Back in his place after the saw, at x: he grows out of the line again. */
  reform(x: number) {
    this.x = x;
    this.go('reform');
    this.from = resample([-20, 0, 20, 0]);
    this.fromEyes = SHUT.map((e) => ({ ...e }));
    this.form = { shape: 'blob', side: 1, grow: [1, 1] };
    this.morphT = 0;
    this.morphTime = REFORM_TIME;
  }

  /** Where a shot comes out (the cat's rear), on the screen. */
  butt(line: SpringLine): [number, number] {
    const s = shapeOf(this.form.shape), k = this.shown;
    const e = s.kind === 'path' && s.emit ? s.emit : [this.left / k, 2];
    return this.at(line, e[0] * k, e[1] * k * this.form.side * this.rear());
  }

  /** In the editor: show this shape at once, still. */
  pose(shape: string, side: 1 | -1 = 1, grow: [number, number] = [1, 1]) {
    this.posing = true;
    this.state = 'idle';
    this.power = null;
    this.form = { shape, side, grow };
    this.morphT = this.morphTime = 1;
    this.from = this.target(this.form);
    this.fromEyes = this.eyesOf(this.form);
    this.shape();
  }

  /** In the editor: play this power once, from the blob, then back to the blob. */
  play(p: BossPower) {
    this.posing = false;
    this.state = 'idle';
    this.events.length = 0;
    this.begin(p);
  }

  /** active: Wavell is there to fight, so he picks powers. Powers go off on the beat. */
  update(dt: number, onBeat: boolean, active: boolean, rand = Math.random) {
    this.time += dt;
    this.t += dt;
    this.morphT += dt;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.kick) { this.x += this.kick * dt; this.kick *= Math.exp(-4 * dt); if (this.kick < 3) this.kick = 0; }
    this.shown += (1 + GROW * Math.max(0, this.hp) - this.shown) * Math.min(1, dt * 4);
    const def = shapeOf(this.form.shape), saw = def.kind === 'saw';
    if (def.kind === 'saw' && def.spiky) {
      // The urchin turns so a spike faces the bubble, and shoots it out.
      const step = (Math.PI * 2) / Math.max(1, def.teeth);
      const want = Math.round((this.aimA + this.spin) / step - 0.5) * step + step / 2 - this.aimA;
      this.spin += clamp(want - this.spin, -BRISTLE_TURN * dt, BRISTLE_TURN * dt);
      this.lungeK = ((Math.floor((this.aimA + this.spin) / step) % def.teeth) + def.teeth) % def.teeth;
    } else this.spin -= dt * (this.state === 'roll' ? 16 : saw ? 4 + 12 * this.charge : 2);
    this.tellAfter = Math.max(0, this.tellAfter - dt);
    this.sq += (this.squintTo - this.sq) * Math.min(1, dt * 18);
    this.lungeLen += clamp(this.lungeTo - this.lungeLen, -LUNGE_BACK * dt, LUNGE_OUT * dt);
    this.lungeTo = 0;
    const t = this.t;
    switch (this.state) {
      case 'rise':
        if (!this.visitor && t >= RISE_SURGE && t - dt < RISE_SURGE) this.events.push('surge');
        if (t >= (this.visitor ? VISIT_RISE : RISE_TIME)) this.go(this.visitor ? 'idle' : 'glare');
        break;
      case 'glare':
        if (t >= GLARE_RED && t - dt < GLARE_RED) this.events.push('glare');
        if (t >= GLARE_TIME) this.go('idle');
        break;
      case 'idle':
        if (this.posing) break;
        if (active) this.wait -= dt;
        if (this.wait <= 0 && onBeat && active) this.begin(this.visitPower ?? this.choose(rand), rand);
        break;
      case 'power': {
        const s = this.step;
        if (!s) { this.rest(rand); break; }
        if (s.bubbles > 0 && t >= s.morph && t >= this.nextBubble) { this.events.push('bubble'); this.nextBubble = Math.max(t, this.nextBubble) + s.bubbles; }
        if (t >= s.morph + this.holdOf(s) && (!s.beat || onBeat)) this.fire(s, rand);
        break;
      }
      case 'roll':
        if (this.stage === 0) this.x -= DIFF.bossSawSpeed * dt;
        else if (this.stage === 1 && t >= 0.3) { this.stage = 2; this.events.push('flatten'); }
        break;
      case 'reform':
        if (t >= REFORM_TIME) this.rest(rand);
        break;
      case 'bristle':
        if (t >= BRISTLE_HOLD) this.rest(rand);
        break;
      case 'leave':
        // His visit is over: a last stare, then he sinks back into the line.
        if (t >= VISIT_STARE) { this.events.push('leave'); this.sink(); }
        break;
      case 'hurt':
        if (t >= HURT_TIME) { this.go('idle'); this.wait = 0.8; }
        break;
      case 'melt':
        if (t >= MELT_TIME) { this.go('done'); if (!this.quiet) this.events.push('melted'); }
        break;
    }
    this.shape();
  }

  private go(s: State) { this.state = s; this.t = 0; this.stage = 0; }

  /** Start flowing into another shape, from wherever he is now. */
  private morph(shape: string, time: number, side: 1 | -1 = 1, grow: [number, number] = [1, 1], easeIn = true, easeOut = true) {
    this.from = this.pts.slice();
    this.fromEyes = this.eyes.map((e) => ({ ...e }));
    this.prevForm = this.form;
    // Over to the other side of the line: a roll, over his back.
    this.rolling = side !== this.form.side && this.state !== 'melt' && this.state !== 'reform' ? this.form.side : 0;
    this.form = { shape, side, grow };
    this.morphT = 0;
    this.morphTime = Math.max(0.01, time);
    this.easeIn = easeIn;
    this.easeOut = easeOut;
    if (this.rolling) {
      let hi = 0;
      const to = this.target(this.form);
      for (let i = 0; i < N; i++) hi = Math.max(hi, Math.abs(this.from[i * 2 + 1]), Math.abs(to[i * 2 + 1]));
      this.rollDepth = hi * ROLL_DEPTH;
    }
  }

  private begin(p: BossPower, rand: () => number = Math.random) {
    this.go('power');
    this.power = p;
    this.last = p;
    this.dry = this.hurts(p) ? 0 : this.dry + 1;
    if (this.hurts(p)) this.waved = true;
    const steps = BOSS.powers[p]?.steps ?? [];
    this.order = playOrder(steps, !!BOSS.powers[p]?.shuffle, rand);
    // A visit plays one move of a power made of moves (the first, after the shuffle).
    const g = steps[this.order[0]]?.group ?? 0;
    if (this.visitor && g > 0) this.order = this.order.filter((i) => (steps[i].group ?? 0) === g);
    this.startStep(0);
  }

  /** The n-th step of this time's order. */
  private startStep(n: number) {
    this.at_ = n;
    this.stepIndex = this.order[n] ?? n;
    this.t = 0;
    const s = this.step;
    if (!s) return;
    this.nextBubble = s.morph;
    // A step with no hold, wait or action runs straight into the next, without slowing in between.
    const steps = BOSS.powers[this.power!]?.steps ?? [];
    const through = (x: Step | undefined) => !!x && x.hold <= 0 && !x.beat && x.fire === 'none';
    const prev = n > 0 ? steps[this.order[n - 1]] : undefined, next = steps[this.order[n + 1]];
    // A step that crashes a wave comes down at full speed: it doesn't slow at the end.
    this.morph(s.shape, s.morph, s.side, s.grow, !through(prev), !(through(s) && next) && s.fire !== 'slam');
    const e = SOUND_EVENT[s.sound];
    if (e) this.events.push(e);
  }

  /** The end of a step's hold: it goes off, and on to the next step. */
  private fire(s: Step, rand: () => number) {
    if (s.fire !== 'none') this.tellAfter = TELL_AFTER;
    if (s.fire === 'slam') this.events.push('slam');
    else if (s.fire === 'shoot') { this.shot = { side: s.side, height: s.height }; this.events.push('shoot'); }
    else if (s.fire === 'roll') { this.events.push('roll'); this.go('roll'); return; }
    if (this.at_ + 1 < this.order.length) this.startStep(this.at_ + 1);
    else if (this.posing) { this.state = 'idle'; this.power = null; }
    else this.rest(rand);
  }

  private rest(rand: () => number) {
    this.go(this.visitor ? 'leave' : 'idle');
    this.power = null;
    if (this.form.shape !== 'blob' || this.form.side !== 1) this.morph('blob', this.form.side !== 1 ? ROLL_TIME : 0.4);
    this.wait = Math.max(0.2, DIFF.bossRest - DIFF.bossRestStep * (this.phase - 1));
    if (this.phase >= 3 && rand() < DIFF.bossDouble) this.wait = 0;
  }

  /** A power that sends something he can be hit with. */
  private hurts(p: BossPower) { return !!BOSS.powers[p]?.steps.some((s) => s.fire === 'slam'); }

  /**
   * His next power, never the one he just used. He never opens with one that can be sent
   * back at him (the front wave): first come waveGap others, picked from all of them, those
   * of later phases too (so he may open with the Toad), and only then the front wave. After
   * it come exactly waveGap others, from his phase, then it again.
   */
  private choose(rand: () => number): BossPower {
    const all = Object.entries(BOSS.powers).filter(([k, d]) => (d.from <= this.phase || (!this.waved && !this.hurts(k))) && d.weight > 0 && d.steps.length);
    const fresh = all.filter(([k]) => k !== this.last);
    const hurt = fresh.filter(([k]) => this.hurts(k)), other = fresh.filter(([k]) => !this.hurts(k));
    const due = this.last !== null && this.dry >= this.waveGap;
    let pool = due ? hurt : other;
    if (!pool.length) pool = due ? other : hurt;
    if (!pool.length) pool = all;
    if (!pool.length) return 'tideAl';
    let r = rand() * pool.reduce((a, [, d]) => a + d.weight, 0);
    for (const [k, d] of pool) { r -= d.weight; if (r <= 0) return k; }
    return pool[pool.length - 1][0];
  }

  /** How far he has reared up, through the step that grows him. */
  private rear() {
    const g = this.form.grow, s = this.step;
    return lerp(g[0], g[1], smooth(s && s.shape === this.form.shape ? this.charge : 1));
  }

  /** A shape's outline, root to root, at his size and on his side of the line. */
  private target(f: Form): Float32Array {
    const k = this.shown, tm = this.time, def = shapeOf(f.shape), g = this.rear() * f.side;
    let p: number[];
    if (def.kind === 'blob') {
      // A dome that never holds still.
      const R = def.radius;
      p = [];
      for (let j = 0; j <= 48; j++) {
        const a = Math.PI - (j / 48) * Math.PI;
        const r = R * (1 + 0.1 * Math.sin(3 * a + tm * 2.1) + 0.07 * Math.sin(5 * a - tm * 3.3) + 0.06 * Math.sin(2 * a + tm * 1.3));
        // Pinched in at the roots, so it bulges out of the line rather than sitting on it.
        p.push(Math.cos(a) * r * (0.85 + 0.25 * Math.sin(a)), Math.sin(a) * r * 1.1 * f.side);
      }
    } else if (def.kind === 'saw') {
      // The rim over the line, from root to root: the line under him is not drawn, and the
      // rim under the line is a stroke of its own.
      const R = def.radius;
      const out = def.spiky ? R + def.tooth + 4 : R + 8;
      p = [-out, 0, ...rim(R, def.teeth, def.tooth, this.spin, Math.PI, 0, def.spiky ? 160 : 60, def.spiky, [this.lungeK, this.lungeLen]), out, 0];
    } else {
      // The charge makes it tremble, more and more (not at the roots).
      const c = this.shotCharge, n = def.pts.length;
      p = def.pts.flatMap(([x, h], i) => [x, h * g + (i > 0 && i < n - 1 ? c * 0.5 * Math.sin(tm * 50 + i) : 0)]);
    }
    if (p.length < 4) p = [-20, 0, 20, 0];
    return def.kind === 'path' && p.length >= 6 ? resampleByPoint(p.map((v) => v * k)) : resample(p.map((v) => v * k));
  }

  /** His two eyes in a shape (a shape with one has the other shut). */
  private eyesOf(f: Form): Eye[] {
    const tm = this.time, k = this.shown, def = shapeOf(f.shape), g = this.rear() * f.side;
    const list: EyeDef[] = def.eyes.slice(0, 2);
    let e: Eye[] = list.map(([dx, h, r]) => ({ dx, h: h * g, r }));
    if (def.kind === 'blob') {
      const d = def.drift;
      e = e.map((v, i) => ({ dx: v.dx + d * Math.sin(tm * (0.9 - 0.1 * i) + 2 * i), h: v.h + 0.75 * d * Math.sin(tm * (1.3 - 0.2 * i) + i), r: v.r }));
    }
    while (e.length < 2) e.push(e.length ? { ...e[0], r: 0 } : { ...SHUT[e.length] });
    return e.map((v) => ({ dx: v.dx * k, h: v.h * k, r: v.r * k }));
  }

  /** Flow towards the shape he is taking, with the line's wobble on top. */
  private shape() {
    const to = this.target(this.form), m = this.flow, a = this.from, def = shapeOf(this.form.shape);
    let lo = Infinity, hi = -Infinity;
    const wob = def.kind === 'blob' ? def.wobble : 0.6;
    for (let i = 0; i < N; i++) {
      const x = lerp(a[i * 2], to[i * 2], m);
      const env = Math.sin((Math.PI * i) / (N - 1));
      this.pts[i * 2] = x;
      this.pts[i * 2 + 1] = this.rollH(a[i * 2 + 1], to[i * 2 + 1], m, this.rollDepth * Math.pow(env, 0.7)) + wob * env * Math.sin(i * 0.11 + this.time * 5);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    this.left = lo;
    this.right = hi;
    const eyes = this.eyesOf(this.form);
    // Mid-roll, his eyes turn away, edge-on.
    const turn = this.rolling ? 0.35 + 0.65 * Math.abs(Math.cos(Math.PI * m)) : 1;
    this.eyes = eyes.map((e, i) => ({
      dx: lerp(this.fromEyes[i].dx, e.dx, m),
      h: this.rollH(this.fromEyes[i].h, e.h, m, this.rollDepth * 0.8),
      r: lerp(this.fromEyes[i].r, e.r, m) * turn * this.eyesOpen,
    }));
  }

  /**
   * A height flowing from a to b. Rolling, he turns over around the line like a barrel:
   * the first side's heights shrink as the second's grow, and his body, seen end-on,
   * stays up on the side he rolls from until it tips over. Otherwise a plain blend.
   */
  private rollH(a: number, b: number, m: number, depth: number) {
    if (!this.rolling) return lerp(a, b, m);
    const th = Math.PI * m, c = Math.cos(th);
    return a * Math.max(0, c) + b * Math.max(0, -c) + this.rolling * depth * Math.sin(th);
  }

  /** A point of him on the screen, from [across, up] from his centre. */
  private at(line: SpringLine, dx: number, h: number): [number, number] {
    const x = this.x + dx;
    return [x, line.sample(x) - h];
  }

  /** His outline, from root to root, spliced into the line's stroke. */
  outline(line: SpringLine): number[] {
    const out: number[] = [];
    for (let i = 0; i < N; i++) out.push(...this.at(line, this.pts[i * 2], this.pts[i * 2 + 1]));
    return out;
  }

  /** The strokes drawn over the shape he is in: legs, a fang, the saw's rim under the line. */
  private strokes(f: Form = this.form, g = this.rear() * f.side): number[][] {
    const def = shapeOf(f.shape);
    if (def.kind === 'saw') return [rim(def.radius, def.teeth, def.tooth, this.spin, 0, -Math.PI, def.spiky ? 160 : 60, def.spiky, [this.lungeK, this.lungeLen])];
    if (def.kind === 'path') return def.strokes.map((s) => s.flatMap(([x, h]) => [x, h * g]));
    return [];
  }

  /** His eyes on Wavell, what each shape adds to the line, and white when he is hit. */
  drawFeatures(neon: Neon, line: SpringLine, wx: number) {
    if (this.state === 'done') return;
    const m = this.flow, k = this.shown, def = shapeOf(this.form.shape);
    // Rolling, the legs show only once he is over; the old shape's fade as he leaves it.
    const show = this.rolling ? clamp((m - 0.8) * 5, 0, 1) : clamp((m - 0.5) * 2, 0, 1);
    const fade = this.state === 'melt' || this.prevForm.shape === this.form.shape && !this.rolling ? 0 : clamp(1 - m * (this.rolling ? 3 : 2.5), 0, 1);
    const strokeAt = (s: number[], squash: number, alpha: number) => {
      const p: number[] = [];
      for (let i = 0; i < s.length; i += 2) p.push(...this.at(line, s[i] * k, s[i + 1] * k * squash));
      neon.glow(smoothPath(p), COLORS.line, 0.9, alpha);
    };
    // Strokes that match point for point (the same monster in another pose) flow from one
    // shape into the next, like the outline. Others fade out, and the new ones in.
    const before = this.strokes(this.prevForm, this.prevForm.side), after = this.strokes();
    const flows = !this.rolling && this.state !== 'melt' && before.length > 0 && before.length === after.length && before.every((b, i) => b.length === after[i].length);
    if (flows) {
      for (let i = 0; i < after.length; i++) strokeAt(after[i].map((v, j) => lerp(before[i][j], v, m)), 1, 1);
    } else if (fade > 0) {
      const squash = this.rolling ? Math.max(0, Math.cos(Math.PI * m)) : 1;
      for (const s of before) strokeAt(s, squash, fade);
    }
    if (show > 0 && this.state !== 'melt') {
      if (!flows) for (const s of after) strokeAt(s, 1, show);
      // The shot's way out, and the charge glowing in it.
      if (def.kind === 'path' && def.emit) {
        const [bx, by] = this.butt(line), x = new Path2D();
        x.moveTo(bx - 2, by - 2); x.lineTo(bx + 2, by + 2); x.moveTo(bx + 2, by - 2); x.lineTo(bx - 2, by + 2);
        neon.glow(x, COLORS.line, 0.8, show);
        if (this.chargingShot) {
          const c = this.shotCharge, ball = new Path2D();
          ball.arc(bx, by, 0.5 + c * 4 + Math.sin(this.time * 40) * 0.4 * c, 0, Math.PI * 2);
          neon.glow(ball, COLORS.danger, 1, 0.4 + c);
        }
      }
      if (def.kind === 'path' && def.nose) {
        const [nx, ny] = this.at(line, def.nose[0] * k, def.nose[1] * k * this.form.side * this.rear()), nose = new Path2D();
        nose.arc(nx, ny, 1.1 * k, 0, Math.PI * 2);
        neon.glow(nose, COLORS.eye, 0.8, 1.2 * show);
      }
    }
    // The saw's hub.
    if (def.kind === 'saw' && !def.spiky && m > 0.3 && this.state !== 'melt') {
      const [cx, cy] = this.at(line, 0, 0), hub = new Path2D();
      hub.arc(cx, cy, this.sawHub * 0.35, 0, Math.PI * 2);
      neon.glow(hub, COLORS.danger, 0.7, 0.6 + this.charge);
    }
    const look = clamp((wx - this.x) / 120, -1, 1);
    // He squints as he glares, the rims turning red with a flare, and before each attack.
    const sq = this.squint, red = this.eyesRed, flare = this.state === 'glare' ? clamp(1 - Math.abs(this.t - GLARE_RED - 0.15) / 0.4, 0, 1) : 0;
    const pupilColor = COLORS.eye, rimColor = mix(COLORS.line, COLORS.eye, red * 0.85);
    for (let i = 0; i < this.eyes.length; i++) {
      const e = this.eyes[i];
      if (e.r < 0.6) continue;
      const [ex, ey] = this.at(line, e.dx, e.h);
      const eye = new Path2D();
      eye.ellipse(ex, ey, e.r, e.r * sq, 0, 0, Math.PI * 2);
      neon.glow(eye, rimColor, 0.7, 1.2 + flare);
      const pupil = new Path2D();
      // Which way up the eye is: it turns over with him as he rolls.
      const side = e.h >= 0 ? 1 : -1;
      pupil.ellipse(ex + look * e.r * 0.4, ey + e.r * 0.1 * side * sq, e.r * 0.38, e.r * 0.38 * Math.min(1, sq * 1.3), 0, 0, Math.PI * 2);
      neon.glow(pupil, pupilColor, 0.8, 1.4 + 2 * flare);
      if (flare > 0) {
        const halo = new Path2D();
        halo.arc(ex, ey, e.r * (1.3 + flare), 0, Math.PI * 2);
        neon.glow(halo, COLORS.eye, 0.5, flare);
      }
      // A heavy lid slanting down to the middle: he means it. It comes down with the squint.
      const lid = new Path2D(), d = i === 0 ? 1 : -1;
      lid.moveTo(ex - e.r * 1.1 * d, ey - e.r * (0.25 + sq) * side);
      lid.lineTo(ex + e.r * 0.9 * d, ey - e.r * (sq - 0.45) * side);
      neon.glow(lid, COLORS.danger, 0.7, 0.9);
    }
    const pts = this.outline(line);
    if (this.step?.fire === 'shoot') { if (this.chargingShot) neon.glow(smoothPath(pts), COLORS.danger, 1, 0.2 + this.shotCharge); }
    else if (this.charging) neon.glow(smoothPath(pts), COLORS.danger, 1, 0.2 + this.charge);
    if (this.sawing) neon.glow(smoothPath(pts), COLORS.danger, 0.9, 0.5 + 0.5 * this.charge);
    if (this.flash > 0) neon.glow(smoothPath(pts), '#ffffff', 1.2, this.flash * 1.5);
  }
}
