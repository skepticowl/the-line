// The Sinepede and the Disturchin, played through the real game with scripted keys.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIFF, at, levelStart } from '../src/data/difficulty';
import { TUNE } from '../src/data/tune';
import { SEG_W, Sinepede } from '../src/game/actors/sinepede';
import { BubbleBurst } from '../src/game/actors/bubble';
import { Urchin } from '../src/game/actors/urchin';
import { Worm } from '../src/game/actors/worm';
import { KNOT_HALF, RageKnot, UNTIE, rageWaves } from '../src/game/actors/rage';
import { DIVE_BODY, DIVE_FIN, Orca, STALK_LEAD } from '../src/game/actors/orca';
import { whiplash, reflux } from '../src/game/game';
import { Quake } from '../src/game/actors/quake';
import { IDLE, headlessGame, seeded } from './helpers';
import { sfx } from '../src/core/sfx';
import { WHIP_CRACK_AT } from '../src/core/cues';

vi.mock('../src/core/sfx', () => ({ sfx: { inflate() {}, deflate() {}, lash() {}, flip() {}, wipe() {}, blub() {}, crawl() {}, static() { return () => {}; }, twinkle() {}, caught() {}, unlock() {}, play() {}, toggleMute() {}, restartMusic() {}, setNostalgia() {}, preview() {}, endPreview() {}, ready: true, cycleStyle() {}, beat() {}, call() {}, cancelled() {}, fed() {}, grew() {}, shrank() {}, hum: vi.fn(), rumble() { return () => {}; }, sawWobble() { return () => {}; }, tideRise() { return () => {}; }, tideCrash() {}, crunch() {}, slam() {}, sentBack() {}, bossHit() {}, meow() {}, whirr() {}, croak() {}, quake() { return () => {}; }, glare() {}, orcaCall() {}, has() { return false; }, muted: true } }));

// These script each enemy to the second; test/beat.test.ts covers them on the beat.
DIFF.beatOn = 0;

const STEPS_PER_SECOND = 120;
const PULL = { ...IDLE, pullPressed: true };
const WIPE = { ...IDLE, dragPressed: true };

/** Wavell on the line and ready, with nothing else going on. */
function ready() {
  const g = headlessGame();
  g.quiet = true;
  g.start();
  g.wavell.state = 'ground';
  return g;
}
function flipUnder(g: ReturnType<typeof ready>) {
  g.wavell.side = -1;
  g.wavell.flip = 1;
}
function run(g: ReturnType<typeof ready>, seconds: number, k = IDLE) {
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) g.tick(k);
}

// For every test in this file: the browser APIs the game touches while it plays, and the
// same random numbers every run, so no test passes or fails on the luck of the draw.
const fileRandom = Math.random;
beforeEach(() => {
  Math.random = seeded(1);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} arc() {} closePath() {} rect() {} });
});
afterEach(() => {
  Math.random = fileRandom;
  vi.unstubAllGlobals();
});

describe('enemies on the line', () => {
  const nativeRandom = Math.random;
  beforeEach(() => {
    Math.random = seeded(21);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} arc() {} closePath() {} });
  });
  afterEach(() => {
    Math.random = nativeRandom;
    vi.unstubAllGlobals();
  });

  const spans = (g: ReturnType<typeof ready>) => [
    ...g.sinepedes.filter((s) => s.harmful).map((s) => [s.x, s.back]),
    ...g.worms.filter((w) => w.harmful).map((w) => [w.x, w.back]),
    ...g.urchins.filter((u) => u.standing).map((u) => [u.x - u.reach, u.x + u.reach]),
    ...g.bubbles.filter((b) => b.harmful && !b.airborne).map((b) => [b.x - b.r, b.x + b.r]),
  ].sort((a, b) => a[0] - b[0]);
  const overlap = (g: ReturnType<typeof ready>) => spans(g).some((s, i, all) => i > 0 && s[0] < all[i - 1][1]);

  it('a crawler queues behind a Disturchin pulling its spikes back in, not through it', () => {
    const g = ready();
    const u = new Urchin(g.wavell.x + 90, 0.01, 0.01), sine = new Sinepede(g.wavell.x + 130, 100, 1);
    g.urchins.push(u);
    g.sinepedes.push(sine);
    for (let i = 0; i < STEPS_PER_SECOND && u.state !== 'close'; i++) g.tick(IDLE);
    expect(u.state).toBe('close');
    while (u.state === 'close') {
      g.tick(IDLE);
      if (u.state === 'close') expect(sine.x).toBeGreaterThanOrEqual(u.x + u.reach);
    }
  });

  it('a faster one queues behind a slower one', () => {
    const g = ready();
    const worm = new Worm(g.wavell.x + 80, 40), sine = new Sinepede(g.wavell.x + 130, 100, 1);
    worm.state = 'move';
    g.worms.push(worm);
    g.sinepedes.push(sine);
    run(g, 1);
    expect(sine.x).toBeGreaterThanOrEqual(worm.back);
    expect(sine.x - worm.back).toBeLessThan(10);
  });

  it('one waits behind a Disturchin, then carries on', () => {
    const g = ready();
    const u = new Urchin(g.wavell.x + 90, 0.5, 0.5), sine = new Sinepede(u.x + 40, 100, 1);
    g.urchins.push(u);
    g.sinepedes.push(sine);
    run(g, 0.8);
    expect(sine.x).toBeGreaterThanOrEqual(u.x + u.reach);
    run(g, 1);
    expect(u.standing).toBe(false);
    expect(sine.x).toBeLessThan(u.x);
  });

  it('one thrown back stops at the next, or shoves it along', () => {
    const g = ready();
    const u = new Urchin(g.wavell.x + 90, 5, 5), a = new Sinepede(g.wavell.x + 30, 0, 1);
    g.urchins.push(u);
    g.sinepedes.push(a);
    a.knock(2000);
    run(g, 0.5);
    expect(a.back).toBeLessThanOrEqual(u.x - u.reach);

    const h = ready();
    const front = new Sinepede(h.wavell.x + 60, 0, 1), behind = new Sinepede(h.wavell.x + 100, 0, 1);
    h.sinepedes.push(front, behind);
    front.knock(1000);
    run(h, 0.5);
    expect(behind.x).toBeGreaterThanOrEqual(front.back);
  });

  it.each([1, 3, 5, 9])('never overlap in a long, messy game at level %i', (level) => {
    const g = ready();
    g.quiet = false;
    let seen = 0, most = 0;
    for (let i = 0; i < 40000; i++) {
      g.level = level;
      g.lives = 9;
      g.wavell.safe = 9;
      const r = Math.random();
      g.tick({ ...IDLE, right: i % 900 < 700, left: i % 900 >= 800, dragPressed: r < 0.01, pullPressed: r > 0.99 });
      const n = spans(g).length;
      seen += n;
      most = Math.max(most, n);
      expect(overlap(g)).toBe(false);
    }
    expect(seen).toBeGreaterThan(1000);
    if (level >= 5) expect(most).toBeGreaterThan(1);
  });
});

describe('the Whiplash', () => {
  const coming = (g: ReturnType<typeof ready>, x: number) => {
    const b = whiplash(x, 0);
    g.whiplashes.push(b);
    return b;
  };
  const holding = (g: ReturnType<typeof ready>, attack: typeof WIPE, facing: 1 | -1 = -1) => {
    g.wavell.facing = facing;
    g.tick(attack);
    while (!g.wavell.holding) g.tick(IDLE);
  };

  it('does not shrink on its way, and grows a little', () => {
    const g = ready();
    const b = whiplash(g.neon.camX - 10, 0.01);
    g.whiplashes.push(b);
    run(g, 0.1);
    const first = -g.line.sample(b.x);
    expect(first).toBeGreaterThan(DIFF.backAmp * 0.9);
    while (b.x < g.wavell.x - 30) g.tick(IDLE);
    const last = -g.line.sample(b.x);
    expect(last).toBeGreaterThan(first);
    expect(last).toBeLessThan(first * 1.3);
  });

  it.each([[2, 0], [3, 1]])('at level %i, %i comes once it is due', (level, count) => {
    const g = ready();
    g.quiet = false;
    g.level = level;
    g.playTime = DIFF.backFrom + 1;
    const clocks = g as unknown as { backClock: number; refluxClock: number; sineClock: number; urchinClock: number; wormClock: number; bubbleClock: number };
    let seen = 0;
    for (let i = 0; i < STEPS_PER_SECOND * 2 && !seen; i++) {
      clocks.backClock = 99;
      clocks.refluxClock = clocks.sineClock = clocks.urchinClock = clocks.wormClock = clocks.bubbleClock = -99;
      g.tick(IDLE);
      seen = g.whiplashes.length;
    }
    expect(Math.min(seen, 1)).toBe(count);
  });

  it('comes slower than the line\'s own waves', () => {
    const g = ready();
    const b = coming(g, g.wavell.x - 280);
    run(g, 0.5);
    expect(DIFF.backSpeed).toBeLessThan(g.line.c);
    expect(b.x).toBeCloseTo(g.wavell.x - 280 + DIFF.backSpeed * 0.5, 0);
  });

  it('is a real ripple: another wave runs through it and comes out whole', () => {
    const after = (withWave: boolean) => {
      const g = ready();
      if (withWave) g.whiplashes.push(whiplash(g.neon.camX - 10, 0.01));
      run(g, 0.05);
      const from = g.wavell.x - 35;
      g.line.pulse(from, 10, 11, -1);
      run(g, 0.4);
      const x = from - g.line.c * 0.4;
      return { other: g.line.sample(x), crest: withWave ? -g.line.sample(g.whiplashes[0].x) : 0, apart: withWave ? g.whiplashes[0].x - x : 0 };
    };
    const alone = after(false), crossed = after(true);
    expect(crossed.apart).toBeGreaterThan(50);
    expect(alone.other).toBeGreaterThan(2);
    expect(Math.abs(crossed.other - alone.other)).toBeLessThan(0.3 * alone.other);
    expect(crossed.crest).toBeGreaterThan(DIFF.backAmp * 0.9);
  });

  it('is not sent back by a wipe facing away from it', () => {
    const g = ready();
    holding(g, WIPE, 1);
    const b = coming(g, g.wavell.x - 16);
    run(g, 0.2);
    expect(b.dir).toBe(1);
    expect(g.wavell.alive).toBe(false);
    expect(g.score).toBe(0);
  });

  it('is sent back by a wipe, keeps its height, and earns him time', () => {
    const g = ready();
    holding(g, WIPE);
    const b = coming(g, g.wavell.x - 90);
    run(g, 0.1);
    expect(b.dir).toBe(-1);
    expect(g.wavell.alive).toBe(true);
    expect(g.score).toBe(10);
    const height = b.amp;
    while (g.whiplashes.length && b.x > g.neon.camX + 40) {
      g.tick(IDLE);
      if (b.x < g.wavell.x - 60) expect(-g.line.sample(b.x)).toBeGreaterThan(height * 0.8);
    }
    while (g.whiplashes.length) g.tick(IDLE);
    const end = g.endX;
    run(g, DIFF.backEarn - 0.1);
    expect(g.endX).toBe(end);
    run(g, 0.3);
    expect(g.endX).toBeGreaterThan(end);
  });

  it('is sent back from afar by a wipe thrown at it', () => {
    const g = ready();
    g.wavell.facing = -1;
    g.tick(WIPE);
    while (!g.pulses.length) g.tick(IDLE);
    const b = coming(g, g.pulses[0].x - 150);
    run(g, 0.4);
    expect(b.dir).toBe(-1);
    expect(b.x).toBeLessThan(g.wavell.x - 60);
  });

  it('carries the end of the line back to the left of the screen when wiped', () => {
    const g = ready();
    g.endX = g.neon.camX + 50;
    holding(g, WIPE);
    const b = coming(g, g.wavell.x - 90);
    run(g, 0.1);
    expect(b.dir).toBe(-1);
    const end = g.endX;
    for (let i = 0; i < STEPS_PER_SECOND * 2 && g.whiplashes.length; i++) {
      g.tick(IDLE);
      if (g.whiplashes.length) expect(g.endX).toBeLessThan(b.x);
    }
    expect(g.whiplashes.length).toBe(0);
    expect(g.endX).toBeLessThan(end);
    expect(g.endX).toBeLessThanOrEqual(g.neon.camX);
    expect(g.wavell.alive).toBe(true);
  });

  it.each([['standing', 0], ['walking back left', -1]] as const)('keeps the end off the screen for its pause after a wipe, %s', (_name, walk) => {
    const g = ready();
    g.endX = g.wavell.x - 160;
    holding(g, WIPE);
    const b = coming(g, g.wavell.x - 90);
    run(g, 0.1);
    expect(b.dir).toBe(-1);
    for (let i = 0; i < STEPS_PER_SECOND * 2 && g.whiplashes.length; i++) g.tick(IDLE);
    expect(g.whiplashes.length).toBe(0);
    const k = { ...IDLE, left: walk < 0 };
    for (let i = 0; i < (DIFF.backEarn - 0.1) * STEPS_PER_SECOND; i++) {
      g.tick(k);
      expect(g.endX).toBeLessThanOrEqual(g.neon.camX);
      // The gauge fills up for the pause.
      if (i > STEPS_PER_SECOND * 0.6) expect(g.lead).toBeGreaterThan(0.97);
    }
    expect(g.wavell.alive).toBe(true);
    // Then it crumbles in again as usual.
    const end = g.endX;
    run(g, 0.5, k);
    expect(g.endX).toBeGreaterThan(end);
  });

  it('carries the end all the way to the left on a screen wider than his lead', () => {
    const g = ready();
    // Wide enough that the left of the screen is further back than the 240 u lead.
    (g.neon as { viewW: number }).viewW = 1000;
    run(g, 1);
    expect(g.wavell.x - g.neon.camX).toBeGreaterThan(DIFF.endLead + 60);
    g.endX = g.wavell.x - 150;
    holding(g, WIPE);
    const b = coming(g, g.wavell.x - 90);
    run(g, 0.1);
    expect(b.dir).toBe(-1);
    for (let i = 0; i < STEPS_PER_SECOND * 4 && g.whiplashes.length; i++) g.tick(IDLE);
    expect(g.whiplashes.length).toBe(0);
    // And it stays there: nothing pulls it back in afterwards.
    run(g, 0.5);
    expect(g.endX).toBeLessThanOrEqual(g.neon.camX);
  });

  it('is cancelled by a pull facing it, with no time earned', () => {
    const g = ready();
    g.wavell.facing = -1;
    const b = whiplash(g.neon.camX - 10, 0.01);
    g.whiplashes.push(b);
    const grace = () => (g as unknown as { endGrace: number }).endGrace;
    run(g, 0.05);
    g.tick(PULL);
    for (let i = 0; i < STEPS_PER_SECOND && g.whiplashes.length; i++) g.tick(IDLE);
    expect(g.whiplashes.length).toBe(0);
    expect(g.wavell.alive).toBe(true);
    expect(g.score).toBe(10);
    expect(Math.abs(g.line.sample(b.x))).toBeLessThan(DIFF.backAmp * 0.4);
    expect(grace()).toBeLessThan(DIFF.backEarn);
    const end = g.endX;
    run(g, 0.5);
    expect(g.endX).toBeGreaterThanOrEqual(end);
  });

  it('starts on the line when the end of the line is in view, never left of it', () => {
    const g = ready();
    g.endX = g.neon.camX + 30;
    const b = whiplash(g.neon.camX - 10, 0.01);
    g.whiplashes.push(b);
    run(g, 0.03);
    expect(b.warn).toBeLessThanOrEqual(0);
    expect(b.x - 11 * 2).toBeGreaterThan(g.endX);
    for (let i = 0; i < 12; i++) { g.tick(IDLE); expect(b.x).toBeGreaterThan(g.endX); }
  });

  it('does not come when there is too little line left behind him', () => {
    const g = ready();
    g.endX = g.wavell.x - 40;
    const b = whiplash(g.neon.camX - 10, 0.01);
    g.whiplashes.push(b);
    run(g, 0.2);
    expect(g.whiplashes.length).toBe(0);
    expect(g.wavell.alive).toBe(true);
  });

  it('is not stopped by a pull facing away from it', () => {
    const g = ready();
    holding(g, PULL, 1);
    const b = coming(g, g.wavell.x - 16);
    run(g, 0.1);
    expect(b.dir).toBe(1);
    expect(g.wavell.alive).toBe(false);
  });
});

describe('the game', () => {
  const nativeRandom = Math.random;
  beforeEach(() => {
    Math.random = seeded(5);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} arc() {} closePath() {} });
  });
  afterEach(() => {
    Math.random = nativeRandom;
    vi.unstubAllGlobals();
  });

  describe('the early levels', () => {
    /** Plays a walking game without attacks, and reports the most threats out at once. */
    function mostAtOnce(level: number, seconds: number) {
      const saved = { soloUntil: DIFF.soloUntil, startLevel: DIFF.startLevel, lives: DIFF.lives, levelScore: DIFF.levelScore };
      Object.assign(DIFF, { startLevel: level, lives: 99, levelScore: 1e6 });
      const g = headlessGame();
      g.start();
      let most = 0;
      for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
        g.tick({ ...IDLE, right: true });
        const out = g.sinepedes.filter((s) => s.harmful).length + g.worms.filter((w) => w.harmful).length
          + g.bubbles.filter((b) => b.harmful).length + g.urchins.filter((u) => u.state === 'warn' || u.state === 'spikes').length
          + g.whiplashes.length + g.refluxes.length;
        most = Math.max(most, out);
      }
      Object.assign(DIFF, saved);
      return most;
    }

    it('send one threat at a time', () => {
      expect(mostAtOnce(1, 180)).toBe(1);
    });

    it('send several at once after that', () => {
      expect(mostAtOnce(DIFF.soloUntil + 1, 180)).toBeGreaterThan(1);
    });
  });

  describe('walking into an enemy', () => {
    const SIDES = [['over the line', false], ['under the line', true]] as const;

    /** A Sinepede he walks into, the near segment on the given side of the line. */
    function bump(under: boolean, side: 1 | -1, count = 2, size = 0) {
      const g = ready();
      g.wavell.size = size;
      if (under) flipUnder(g);
      const s = new Sinepede(g.wavell.x + 30, 0, count, side);
      g.sinepedes.push(s);
      let i = 0;
      while (s.count === count && !s.recoiling && i++ < 120) g.tick({ ...IDLE, right: true });
      return { g, s, hitAt: g.wavell.x, sAt: s.x };
    }

    it.each(SIDES)('on the other side, it is pressed flat as it comes, and he keeps his shape %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      const W = g.wavell;
      const height = () => {
        const o = W.stroke(g.line)!;
        let h = 0;
        for (let i = 0; i < o.length; i += 2) h = Math.max(h, Math.abs(o[i + 1] - g.line.sample(o[i])));
        return h;
      };
      const standing = height();
      const s = new Sinepede(W.x + 120, 60, 2, under ? 1 : -1);
      g.sinepedes.push(s);
      let press = 1;
      for (let i = 0; i < STEPS_PER_SECOND * 3 && !s.recoiling && W.alive; i++) {
        g.tick(IDLE);
        press = Math.min(press, s.front(W.x)?.press ?? 1);
        expect(height()).toBeGreaterThan(standing * 0.85);
      }
      expect(press).toBeLessThan(0.5);
    });

    it.each(SIDES)('on his side, it throws them apart and grows %s', (_name, under) => {
      const { g, s, hitAt, sAt } = bump(under, under ? -1 : 1);
      expect(s.count).toBe(3);
      run(g, 0.5);
      expect(g.wavell.alive).toBe(true);
      expect(g.wavell.x).toBeLessThan(hitAt - 30);
      expect(s.x).toBeGreaterThan(sAt + 50);
      expect(s.count).toBe(3);
    });

    it.each(SIDES)('on the other side, it throws them apart, loses a segment and costs him a size %s', (_name, under) => {
      const { g, s, hitAt, sAt } = bump(under, under ? 1 : -1, 2, 1);
      expect(s.count).toBe(1);
      expect(g.wavell.size).toBe(0);
      run(g, 0.5);
      expect(g.wavell.alive).toBe(true);
      expect(g.wavell.x).toBeLessThan(hitAt - 30);
      expect(s.x).toBeGreaterThan(sAt + 50);
    });

    it.each(SIDES)('on the other side, at his smallest, it costs him his life %s', (_name, under) => {
      const { g, s } = bump(under, under ? 1 : -1);
      expect(g.wavell.alive).toBe(false);
      expect(g.wavell.death).toBe('flatten');
      expect(g.wavell.sinking).toBe(true);
      expect(s.count).toBe(1);
    });

    it.each(SIDES)('on the other side, a last segment flattens %s', (_name, under) => {
      const { g, s, sAt } = bump(under, under ? 1 : -1, 1, 1);
      expect(s.harmful).toBe(false);
      expect(g.wavell.size).toBe(0);
      expect(g.wavell.alive).toBe(true);
      // It melts where it is, with no throw back.
      expect(s.recoiling).toBe(false);
      run(g, 0.05);
      expect(Math.abs(s.x - sAt)).toBeLessThan(1);
      run(g, 1);
      expect(s.state).toBe('done');
    });

    it('costs him no size on his own side', () => {
      const g = ready();
      g.wavell.size = 1;
      g.sinepedes.push(new Sinepede(g.wavell.x + 2, 0, 1, 1));
      run(g, 0.2);
      expect(g.wavell.size).toBe(1);
    });

    it('can push him into the end of the line', () => {
      const g = ready();
      g.endX = g.wavell.x - 30;
      g.sinepedes.push(new Sinepede(g.wavell.x + 2, 0, 1, 1));
      run(g, 0.5);
      expect(g.wavell.death).toBe('fall');
    });

    /** A Worm he walks into, from behind it or from ahead. */
    function intoWorm(g: ReturnType<typeof ready>, dir: 1 | -1) {
      const w = new Worm(g.wavell.x + (dir > 0 ? 30 : -40), 0);
      w.state = 'move';
      g.worms.push(w);
      run(g, 1, { ...IDLE, right: dir > 0, left: dir < 0 });
      return w;
    }

    it.each([['from ahead', 1], ['from behind', -1]] as const)('a Worm kills him over it, the opposite side: %s', (_name, dir) => {
      const g = ready();
      intoWorm(g, dir);
      expect(g.wavell.alive).toBe(false);
    });

    it.each([['from ahead', 1], ['from behind', -1]] as const)('a Worm leaves him dizzy under the line, its own side: %s', (_name, dir) => {
      const g = ready();
      flipUnder(g);
      const w = intoWorm(g, dir);
      expect(g.wavell.alive).toBe(true);
      expect(g.wavell.dizzy).toBeGreaterThan(0);
      expect(w.harmful).toBe(false);
      expect(g.lives).toBe(DIFF.lives);
    });

    it.each([
      ['over the line, a bubble on top', false, 1, true],
      ['over the line, a bubble below', false, -1, false],
      ['under the line, a bubble on top', true, 1, false],
      ['under the line, a bubble below', true, -1, true],
    ] as const)('a Bubble Burst on his side pops and leaves him dizzy, on the other he walks by: %s', (_name, under, side, pops) => {
      const g = ready();
      if (under) flipUnder(g);
      const b = new BubbleBurst(g.wavell.x + 20, side, 5);
      g.bubbles.push(b);
      run(g, 0.3, { ...IDLE, right: true });
      expect(b.harmful).toBe(!pops);
      expect(g.wavell.alive).toBe(true);
      if (pops) expect(g.wavell.dizzy).toBeGreaterThan(0);
      else expect(g.wavell.dizzy).toBe(0);
    });
  });

  describe('the Bubble Burst', () => {
    it.each([
      ['on his side, pulled', 1, PULL, true],
      ['on his side, wiped', 1, WIPE, false],
      ['on the other side, wiped', -1, WIPE, true],
      ['on the other side, pulled', -1, PULL, false],
    ] as const)('takes the right attack and is fed by the wrong one: %s', (_name, side, attack, pops) => {
      const g = ready();
      const b = new BubbleBurst(g.wavell.x + 60, side, 3);
      g.bubbles.push(b);
      g.tick(attack);
      run(g, 0.8);
      if (pops) expect(b.harmful).toBe(false);
      else {
        expect(b.state).toBe('grow');
        expect(b.ripeness).toBeGreaterThan(0.4 + 0.8 / 3);
      }
    });

    /** Sparkles close to x. */
    const sparklesNear = (g: ReturnType<typeof ready>, x: number) => g.sparkles.filter((s) => Math.abs(s.x - x) < 30).length;

    it('leaves its sparkles when popped by an attack', () => {
      const g = ready();
      const b = new BubbleBurst(g.wavell.x + 60, 1, 3);
      g.bubbles.push(b);
      const before = sparklesNear(g, b.x);
      g.tick(PULL);
      run(g, 0.3);
      expect(b.harmful).toBe(false);
      expect(sparklesNear(g, b.x)).toBe(before + DIFF.sparkleKill);
    });

    it('walked into on his side: popped, he is dizzy, and it leaves no sparkles', () => {
      const g = ready();
      const b = new BubbleBurst(g.wavell.x + 20, 1, 5);
      g.bubbles.push(b);
      const before = sparklesNear(g, b.x);
      run(g, 1, { ...IDLE, right: true });
      expect(b.harmful).toBe(false);
      expect(g.wavell.dizzy).toBeGreaterThan(0);
      expect(sparklesNear(g, b.x)).toBe(before);
    });

    it('walked by on the other side of the line: never dizzy, and it stays', () => {
      const g = ready();
      const b = new BubbleBurst(g.wavell.x + 20, -1, 5);
      g.bubbles.push(b);
      const x0 = g.wavell.x;
      for (let i = 0; i < STEPS_PER_SECOND; i++) {
        g.tick({ ...IDLE, right: true });
        expect(g.wavell.dizzy).toBe(0);
      }
      expect(g.wavell.x).toBeGreaterThan(x0 + 30);
      expect(b.harmful).toBe(true);
    });

    it('is fed by the wrong attack without the Snawave sound', () => {
      const g = ready();
      const play = vi.spyOn(sfx, 'play');
      g.bubbles.push(new BubbleBurst(g.wavell.x + 60, 1, 3));
      g.tick(WIPE);
      run(g, 0.5);
      expect(play.mock.calls.some(([name]) => name === 'grow')).toBe(false);
      play.mockRestore();
    });

    it('is bigger and bursts sooner for being wiped', () => {
      const line = headlessGame().line;
      const plain = new BubbleBurst(0, 1, 2), fed = new BubbleBurst(0, 1, 2);
      fed.feed();
      plain.t = fed.t = 0;
      const secondsToBurst = (b: BubbleBurst) => {
        let t = 0;
        while (b.state === 'grow') { b.update(1 / STEPS_PER_SECOND, line); t += 1 / STEPS_PER_SECOND; }
        return t;
      };
      fed.feed();
      expect(fed.r).toBeGreaterThan(plain.r);
      expect(secondsToBurst(fed)).toBeLessThan(secondsToBurst(plain));
    });

    it('stays on the line unless it is one that floats off', () => {
      const g = ready();
      const b = new BubbleBurst(g.wavell.x + 150, 1, 1);
      g.bubbles.push(b);
      run(g, 0.9);
      expect(b.airborne).toBe(false);
    });

    /** One that has already let go, right over where he stands. */
    function floating(g: ReturnType<typeof ready>, dx = 0) {
      const b = new BubbleBurst(g.wavell.x + dx, 1, 0.1, 0.6);
      g.bubbles.push(b);
      return b;
    }

    it('floats off the line, out of reach of attacks, and bursts in the air', () => {
      const g = ready();
      const b = floating(g, 60);
      run(g, 0.15);
      expect(b.state).toBe('fly');
      const y = b.centre(g.line)[1];
      g.tick(PULL);
      run(g, 0.3);
      expect(b.state).toBe('fly');
      expect(b.centre(g.line)[1]).toBeLessThan(y - 4);
      run(g, 0.4);
      expect(b.harmful).toBe(false);
      expect(g.drops.length).toBeGreaterThan(0);
    });

    it('does not float off once it has been wiped', () => {
      const g = ready();
      const b = new BubbleBurst(g.wavell.x + 60, 1, 3, 1);
      g.bubbles.push(b);
      g.tick(WIPE);
      run(g, 0.8);
      expect(b.airborne).toBe(false);
    });

    it('leaves him dizzy on the line when it bursts over him', () => {
      const g = ready();
      floating(g);
      run(g, 1.6);
      expect(g.wavell.alive).toBe(true);
      expect(g.wavell.dizzy).toBeGreaterThan(0);
    });

    it('pops his bubble when it bursts near it', () => {
      const g = ready();
      g.tick({ ...IDLE, upPressed: true });
      run(g, TUNE.takeoff + 0.05);
      const b = floating(g, 28);
      expect(g.wavell.flying).toBe(true);
      run(g, 1.2);
      expect(b.harmful).toBe(false);
      expect(g.wavell.alive).toBe(false);
    });

    it('sprays only once', () => {
      const g = ready();
      g.bubbles.push(new BubbleBurst(g.wavell.x + 150, 1, 0.1));
      let most = 0;
      for (let i = 0; i < 40; i++) { g.tick(IDLE); most = Math.max(most, g.drops.length); }
      expect(most).toBeLessThanOrEqual(48);
      expect(most).toBeGreaterThan(0);
    });
  });

  describe('his size', () => {
    /** Hits him with a stationary crest, on his side of the line. */
    const hit = (g: ReturnType<typeof ready>) => {
      g.wavell.hurt('zap');
      g.tick(IDLE);
    };
    const grown = (size: number) => {
      const g = ready();
      g.wavell.size = size;
      return g;
    };

    /** A sparkle right on him, at this offset from the line (negative is above it). */
    const sparkle = (g: ReturnType<typeof ready>, off = -15) => {
      const x = g.wavell.x + 2;
      g.sparkles.push({ x, y: g.line.sample(x) + off, vx: 0, vy: 0, life: 5, max: 5, gold: false, p: 0 });
      g.tick(IDLE);
    };

    it('grows a size every ten sparkles, at most three times', () => {
      const g = ready();
      expect(DIFF.sparksPerSize).toBe(10);
      expect(DIFF.growMax).toBe(3);
      for (let i = 0; i < 9; i++) sparkle(g);
      expect(g.wavell.size).toBe(0);
      sparkle(g);
      expect(g.wavell.size).toBe(1);
      expect(g.wavell.sparks).toBe(0);
      for (let i = 0; i < 35; i++) sparkle(g);
      expect(g.wavell.size).toBe(3);
      expect(g.wavell.sparks).toBe(0);
    });

    it('only catches a sparkle on his own side of the line', () => {
      const g = ready();
      sparkle(g, 15);
      expect(g.wavell.sparks).toBe(0);
      expect(g.sparkles.length).toBe(1);
    });

    it('sends sparkles to both sides of the line in equal numbers', () => {
      const random = Math.random;
      Math.random = seeded(5);
      try {
        let above = 0, trials = 0;
        for (let i = 0; i < 600; i++) {
          const g = ready();
          g.quiet = false;
          g.playTime = 2.5;
          g.tick(IDLE);
          // One that starts off screen is gone at once, whichever side it was on.
          const s = g.sparkles[0];
          if (!s) continue;
          trials++;
          if (s.y < g.line.sample(s.x)) above++;
        }
        expect(trials).toBeGreaterThan(200);
        expect(above / trials).toBeGreaterThan(0.42);
        expect(above / trials).toBeLessThan(0.58);
      } finally {
        Math.random = random;
      }
    });

    it('draws him bigger and walks him faster', () => {
      const walked = (size: number) => {
        const g = grown(size), x = g.wavell.x;
        run(g, 1, { ...IDLE, right: true });
        return { far: g.wavell.x - x, scale: g.wavell.scale };
      };
      const [small, big, biggest] = [walked(0), walked(1), walked(2)];
      expect(big.far).toBeGreaterThan(small.far);
      expect(biggest.far).toBeGreaterThan(big.far);
      expect(big.scale).toBeGreaterThan(small.scale);
      expect(biggest.scale).toBeGreaterThan(big.scale);
    });

    it('takes a hit instead of a life, and is safe for a moment', () => {
      const g = grown(2);
      hit(g);
      expect(g.wavell.size).toBe(1);
      expect(g.wavell.alive).toBe(true);
      expect(g.lives).toBe(DIFF.lives);
      hit(g);
      expect(g.wavell.size).toBe(1);
      run(g, DIFF.growSafe + 0.1);
      hit(g);
      expect(g.wavell.size).toBe(0);
      run(g, DIFF.growSafe + 0.1);
      hit(g);
      expect(g.wavell.alive).toBe(false);
    });

    it('takes a hit from every enemy that would have killed him', () => {
      const cases: ((g: ReturnType<typeof ready>) => void)[] = [
        (g) => { const u = new Urchin(g.wavell.x + 2, 0.01, 2); g.urchins.push(u); },
        (g) => { const w = new Worm(g.wavell.x - 5, 0); w.state = 'move'; g.worms.push(w); },
        (g) => { g.whiplashes.push(whiplash(g.wavell.x - 1, 0)); },
      ];
      for (const make of cases) {
        const g = grown(1);
        make(g);
        run(g, 0.2);
        expect(g.wavell.size).toBe(0);
        expect(g.wavell.alive).toBe(true);
      }
    });

    it('does not save him from the end of the line', () => {
      const g = grown(2);
      g.endX = g.wavell.x - 4;
      g.tick(IDLE);
      expect(g.wavell.alive).toBe(false);
      expect(g.wavell.death).toBe('fall');
    });

    it('makes a bigger bubble that lasts longer, and popping it ends the game', () => {
      const flight = (size: number) => {
        const g = grown(size);
        run(g, 0.5);
        g.tick({ ...IDLE, upPressed: true });
        g.tick(IDLE);
        const r = g.wavell.bubbleR;
        let seconds = 0;
        while (g.wavell.alive) { g.tick({ ...IDLE, up: true }); seconds += 1 / STEPS_PER_SECOND; }
        return { g, r, seconds };
      };
      const small = flight(0), big = flight(2);
      expect(big.r).toBeGreaterThan(small.r);
      expect(big.seconds).toBeGreaterThan(small.seconds);
      expect(big.g.lives).toBe(0);
    });

    it('does not save the bubble from an enemy', () => {
      const g = grown(2);
      g.tick({ ...IDLE, upPressed: true });
      run(g, TUNE.takeoff + 0.05);
      g.sinepedes.push(new Sinepede(g.wavell.x + 2, 0, 1, 1));
      g.wavell.by = g.line.sample(g.wavell.x) - 20;
      run(g, 0.6);
      expect(g.wavell.alive).toBe(false);
    });

    it('is over at a hit with no size left, or at the end of the line or a pop at any size', () => {
      const over = (size: number, end: (g: ReturnType<typeof ready>) => void) => {
        const g = grown(size);
        end(g);
        run(g, 2);
        return g.mode;
      };
      expect(over(0, (g) => g.wavell.hurt('zap'))).toBe('over');
      expect(over(3, (g) => { g.endX = g.wavell.x - 4; })).toBe('over');
      expect(over(3, (g) => { g.wavell.state = 'fly'; g.wavell.hurt('pop'); })).toBe('over');
    });

    it('keeps the sparkles towards the next size when a hit takes one', () => {
      const g = grown(2);
      g.wavell.sparks = 4;
      hit(g);
      expect(g.wavell.size).toBe(1);
      expect(g.wavell.sparks).toBe(4);
    });

    it('goes back to the smallest with a lost life, when there are lives to spare', () => {
      const g = grown(2);
      g.lives = 2;
      g.endX = g.wavell.x - 4;
      run(g, 2);
      expect(g.wavell.alive).toBe(true);
      expect(g.wavell.size).toBe(0);
      expect(g.wavell.scale).toBe(1);
    });
  });

  describe('his bubble below the line', () => {
    const DOWN = { ...IDLE, downPressed: true }, UP = { ...IDLE, upPressed: true };
    const under = () => {
      const g = ready();
      g.tick(DOWN);
      run(g, 1);
      expect(g.wavell.under).toBe(true);
      expect(g.wavell.state).toBe('ground');
      return g;
    };
    const floating = () => {
      const g = under();
      g.tick(DOWN);
      run(g, TUNE.takeoff + 0.05);
      expect(g.wavell.flying).toBe(true);
      return g;
    };

    it('floats off with down, staying below the line', () => {
      const g = floating();
      expect(g.wavell.by).toBeGreaterThan(g.line.sample(g.wavell.x));
      const y = g.wavell.by;
      run(g, 0.2, { ...IDLE, down: true });
      expect(g.wavell.by).toBeGreaterThan(y);
    });

    it('still goes back through the line with up', () => {
      const g = under();
      g.tick(UP);
      run(g, 1);
      expect(g.wavell.under).toBe(false);
      expect(g.wavell.flying).toBe(false);
    });

    it('on top, down still goes through the line and up still floats', () => {
      const g = ready();
      g.tick(UP);
      run(g, 0.4);
      expect(g.wavell.flying).toBe(true);
      expect(g.wavell.by).toBeLessThan(g.line.sample(g.wavell.x));
    });

    it('lands with up, still under the line', () => {
      const g = floating();
      run(g, 1, { ...IDLE, up: true });
      expect(g.wavell.flying).toBe(false);
      expect(g.wavell.alive).toBe(true);
      run(g, 0.5);
      expect(g.wavell.state).toBe('ground');
      expect(g.wavell.under).toBe(true);
    });

    it('comes out of the line on his own side as he lands', () => {
      const g = floating();
      while (g.wavell.flying) g.tick({ ...IDLE, up: true });
      expect(g.wavell.state).toBe('land');
      let frames = 0;
      while (g.wavell.state === 'land') {
        g.tick(IDLE);
        const W = g.wavell, pts = W.stroke(g.line) ?? [], ground = g.line.sample(W.x);
        // Never more than a ripple of the line above it.
        for (let i = 1; i < pts.length; i += 2) expect(pts[i]).toBeGreaterThan(ground - 4);
        frames++;
      }
      expect(frames).toBeGreaterThan(0);
    });

    it('stops at the bottom of the view', () => {
      const g = floating();
      for (let i = 0; i < 2 * STEPS_PER_SECOND && g.wavell.flying; i++) g.tick({ ...IDLE, down: true });
      expect(g.wavell.by + g.wavell.bubbleR).toBeLessThanOrEqual(g.neon.viewBottom);
    });

    it('is popped by a Worm down there, but not over it on top', () => {
      const worm = (g: ReturnType<typeof ready>) => {
        const w = new Worm(g.wavell.x - 10, 0);
        w.state = 'move';
        g.worms.push(w);
      };
      const below = floating();
      worm(below);
      below.wavell.by = below.line.sample(below.wavell.x) + below.wavell.bubbleR;
      run(below, 0.1);
      expect(below.wavell.alive).toBe(false);
      const above = ready();
      above.tick(UP);
      run(above, 0.4);
      worm(above);
      run(above, 0.1);
      expect(above.wavell.alive).toBe(true);
    });
  });

  describe('sparkles from a kill', () => {
    /** Plants an enemy ahead, pulls once, and says what it left behind, above and below the line. */
    const killed = (plant: (g: ReturnType<typeof ready>) => void) => {
      const g = ready();
      plant(g);
      run(g, 0.3);
      g.tick(PULL);
      run(g, 0.8);
      const above = g.sparkles.filter((s) => s.y < g.line.sample(s.x)).length;
      return { above, below: g.sparkles.length - above };
    };

    it.each<[string, (g: ReturnType<typeof ready>) => void]>([
      ['a Sinepede', (g) => { g.sinepedes.push(new Sinepede(g.wavell.x + 60, 0, 1, 1)); }],
      ['a Worm', (g) => { const w = new Worm(g.wavell.x + 60, 0); w.state = 'move'; g.worms.push(w); }],
      ['a Disturchin', (g) => { g.urchins.push(new Urchin(g.wavell.x + 60, 0.01, 5)); }],
      ['a Bubble Burst', (g) => { g.bubbles.push(new BubbleBurst(g.wavell.x + 60, 1, 5)); }],
    ])('%s leaves one on each side of the line', (_name, plant) => {
      expect(DIFF.sparkleKill).toBe(2);
      expect(killed(plant)).toEqual({ above: 1, below: 1 });
    });

    it('a Sinepede leaves them for each segment as it is flattened, not only for the last', () => {
      expect(killed((g) => { g.sinepedes.push(new Sinepede(g.wavell.x + 60, 0, 2, 1)); })).toEqual({ above: 1, below: 1 });
    });

    it('a Whiplash pulled flat leaves them too', () => {
      const g = ready();
      g.wavell.facing = -1;
      g.whiplashes.push(whiplash(g.neon.camX + 40, 0.01));
      run(g, 0.05);
      g.tick(PULL);
      run(g, 0.8);
      expect(g.whiplashes.length).toBe(0);
      expect(g.sparkles.length).toBe(2);
    });

    it('comes on top of a full screen of them', () => {
      const g = ready();
      g.sinepedes.push(new Sinepede(g.wavell.x + 60, 0, 1, 1));
      run(g, 0.3);
      for (let i = 0; i < DIFF.sparkleMax; i++) g.sparkles.push({ x: g.wavell.x - 60, y: g.line.sample(g.wavell.x - 60) - 30, vx: 0, vy: 0, life: 4, max: 4, gold: false, p: 0 });
      g.tick(PULL);
      run(g, 0.8);
      expect(g.sparkles.length).toBe(DIFF.sparkleMax + 2);
    });

    it('makes him glow for a second and a half when he grows', () => {
      const g = ready();
      expect(g.wavell.glowing).toBe(0);
      g.wavell.sparks = DIFF.sparksPerSize - 1;
      g.wavell.collect();
      expect(g.wavell.glowing).toBe(1.5);
      run(g, 1.4);
      expect(g.wavell.glowing).toBeGreaterThan(0);
      run(g, 0.2);
      expect(g.wavell.glowing).toBe(0);
    });
  });

  describe('the Sinepede', () => {
    it.each([1, 2, 3, 5])('hums with how many segments it has left (%i)', async (count) => {
      const { sfx } = await import('../src/core/sfx');
      const hum = vi.mocked(sfx.hum);
      const g = ready(), s = new Sinepede(g.wavell.x + 100, 0, count, 1);
      g.sinepedes.push(s);
      for (let i = 0; i < 600 && !s.harmful; i++) g.tick(IDLE);
      expect(s.harmful).toBe(true);
      hum.mockClear();
      // The hum is set once a frame, not in every step tick() runs.
      (g as unknown as { hum(): void }).hum();
      expect(hum).toHaveBeenLastCalledWith(count, expect.any(Number));
      expect(hum.mock.lastCall![1]).toBeGreaterThan(0);
    });

    it('is one unbroken stroke that leaves the flat line level at both ends', () => {
      const g = headlessGame();
      const s = new Sinepede(200, 0, 3, 1);
      s.update(10);
      const o = s.outline(g.line), n = o.length / 2;
      for (let i = 1; i < n; i++) expect(Math.hypot(o[i * 2] - o[i * 2 - 2], o[i * 2 + 1] - o[i * 2 - 1])).toBeLessThan(12);
      const slope = (a: number, b: number) => Math.abs((o[b * 2 + 1] - o[a * 2 + 1]) / (o[b * 2] - o[a * 2]));
      expect(o[1]).toBeCloseTo(g.line.sample(o[0]));
      expect(o[n * 2 - 1]).toBeCloseTo(g.line.sample(o[n * 2 - 2]));
      expect(slope(0, 1)).toBeLessThan(0.2);
      expect(slope(n - 2, n - 1)).toBeLessThan(0.2);
    });

    it('draws its shoulders back to leave room for what is next to it', () => {
      const g = headlessGame();
      const s = new Sinepede(200, 0, 1, 1);
      s.update(10);
      expect(s.outline(g.line, [0, 4])[0]).toBe(200);
      expect(s.outline(g.line, [0, 4]).at(-2)).toBe(s.back + 4);
    });

    it('only hurts where the wave is: the spikes reach no further', () => {
      const g = headlessGame();
      const s = new Sinepede(200, 0, 1, 1);
      s.update(10);
      const top = Math.min(...s.outline(g.line).filter((_, i) => i % 2 === 1));
      expect(top).toBeLessThan(-26);
      expect(s.touches(g.line, s.centre, top, 0)).toBe(false);
      expect(s.touches(g.line, s.centre, -24, 0)).toBe(true);
    });

    it('is one segment at level 1 and gets longer with the level, up to its limit', () => {
      expect(Math.floor(at('sineSegs', 1))).toBe(1);
      expect([1, 5, 6, 9, 11].map((l) => Math.floor(at('sineSegs', l)))).toEqual([1, 1, 2, 2, 3]);
      expect(Math.floor(at('sineSegs', 500))).toBe(4);
    });

    it.each([[1, 0], [2, 1]])('at level %i, %i comes once it is due', (level, count) => {
      DIFF.beatOn = 0;
      const g = ready();
      g.quiet = false;
      g.level = level;
      let seen = 0;
      for (let i = 0; i < STEPS_PER_SECOND * 6 && !seen; i++) { g.wavell.safe = 9; g.tick({ ...IDLE, right: true }); seen = g.sinepedes.length; }
      expect(Math.min(seen, 1)).toBe(count);
    });

    it('is set back a little by each right attack, so a long one can be worn down', () => {
      const g = ready();
      const s = new Sinepede(g.wavell.x + 60, 0, 3, 1);
      g.sinepedes.push(s);
      run(g, 0.3);
      const from = s.x;
      g.tick(PULL);
      for (let i = 0; i < STEPS_PER_SECOND && s.count === 3; i++) g.tick(IDLE);
      expect(s.count).toBe(2);
      run(g, 1);
      // Past the faded segment, and further on still.
      expect(s.x).toBeGreaterThan(from + SEG_W + 10);
    });

    it.each([4, 6])('a perfect player wears down %i segments at level 9', (count) => {
      const g = ready();
      g.level = 9;
      const W = g.wavell, s = new Sinepede(W.x + 200, at('sineSpeed', 9), count, 1);
      g.sinepedes.push(s);
      for (let i = 0; i < STEPS_PER_SECOND * 8 && s.harmful && W.alive; i++) {
        const f = s.front(W.x), near = f && s.frontCentre(W.x) - W.x < 90;
        // He walks on to meet it, rather than wait for it while the end of the line comes.
        const k = { ...IDLE, right: !near };
        if (near && f && W.state === 'ground') { if (f.side === W.side) k.pullPressed = true; else k.dragPressed = true; }
        g.tick(k);
        expect(s.count).toBeLessThanOrEqual(count);
      }
      expect(s.harmful).toBe(false);
      expect(W.alive).toBe(true);
      expect(W.size).toBe(0);
    });

    it('alternates crests and troughs', () => {
      expect(new Sinepede(0, 0, 4, 1).sides).toEqual([1, -1, 1, -1]);
      expect(new Sinepede(0, 0, 3, -1).sides).toEqual([-1, 1, -1]);
    });

    it.each([
      ['a crest, pulled', 1, PULL],
      ['a trough, wiped', -1, WIPE],
    ] as const)('cancels with the right attack: %s', (_name, side, attack) => {
      const g = ready();
      const s = new Sinepede(g.wavell.x + 60, 0, 1, side);
      g.sinepedes.push(s);
      run(g, 0.3);
      const score = g.score;
      g.tick(attack);
      run(g, 1);
      expect(s.state).toBe('done');
      expect(g.score).toBeGreaterThan(score);
      expect(g.wavell.alive).toBe(true);
    });

    it.each([
      ['a crest, wiped', 1, WIPE],
      ['a trough, pulled', -1, PULL],
    ] as const)('is pushed back and grows a segment with the wrong attack: %s', (_name, side, attack) => {
      const g = ready();
      const s = new Sinepede(g.wavell.x + 60, 0, 1, side);
      g.sinepedes.push(s);
      run(g, 0.3);
      const x = s.x;
      g.tick(attack);
      run(g, 1);
      expect(s.count).toBe(2);
      expect(s.sides).toEqual([side, -side]);
      expect(s.x).toBeGreaterThan(x + SEG_W);
    });

    it('is worked through one segment at a time, alternating attacks', () => {
      const g = ready();
      const s = new Sinepede(g.wavell.x + 50, 0, 3, 1);
      g.sinepedes.push(s);
      run(g, 0.3);
      for (const [attack, left] of [[PULL, 2], [WIPE, 1], [PULL, 0]] as const) {
        g.tick(attack);
        run(g, 1);
        expect(s.count).toBe(left);
      }
      expect(s.state).toBe('done');
    });

  });

  describe('the Worm', () => {
    const worm = (g: ReturnType<typeof ready>) => {
      const w = new Worm(g.wavell.x + 60, 0);
      w.state = 'move';
      g.worms.push(w);
      return w;
    };

    it.each([['from on top', false], ['from under the line', true]])('is flattened by a pull, %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      const w = worm(g);
      g.tick(PULL);
      run(g, 0.8);
      expect(w.dead).toBe(true);
      expect(g.score).toBeGreaterThan(0);
    });

    it.each([['from on top', false], ['from under the line', true]])('grows and is pushed back by a wipe, %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      const w = worm(g), from = w.x;
      g.tick(WIPE);
      run(g, 1.2);
      expect(w.dead).toBe(false);
      expect(w.size).toBe(1);
      expect(w.x).toBeGreaterThan(from + 50);
    });
  });

  describe('the Disturchin', () => {
    it('throws him back out of its spikes when he walks into them, as well as taking a size', () => {
      const g = ready();
      const W = g.wavell;
      W.size = 2;
      const u = new Urchin(W.x + 40, 0.01, 3);
      g.urchins.push(u);
      for (let i = 0; i < STEPS_PER_SECOND && !u.harmful; i++) g.tick(IDLE);
      expect(u.harmful).toBe(true);
      let hitAt = -1;
      for (let i = 0; i < STEPS_PER_SECOND * 2 && hitAt < 0; i++) { g.tick({ ...IDLE, right: true }); if (W.size < 2) hitAt = W.x; }
      expect(W.size).toBe(1);
      run(g, 0.4);
      expect(W.alive).toBe(true);
      expect(W.size).toBe(1);
      // Back out of reach, on the side he came from.
      expect(W.x).toBeLessThan(u.x - u.reach);
      expect(W.x).toBeLessThan(hitAt - 10);
    });

    /** Ticks until the wipe has landed on it, or gives up: a wipe that misses must fail, not hang. */
    const wipeLands = (g: ReturnType<typeof ready>, u: Urchin) => {
      const { size, hold } = u;
      g.tick(WIPE);
      for (let i = 0; i < STEPS_PER_SECOND * 2 && u.size === size && u.hold === hold && !u.moving; i++) g.tick(IDLE);
      expect(u.moving).toBe(true);
    };

    it('comes up ahead of him even when he has turned round, away from the end of the line', () => {
      const g = ready();
      g.quiet = false;
      g.playTime = DIFF.urchinFrom + 1;
      g.wavell.facing = -1;
      const clocks = g as unknown as { urchinClock: number; sineClock: number; wormClock: number; bubbleClock: number };
      clocks.urchinClock = 99;
      clocks.sineClock = clocks.wormClock = clocks.bubbleClock = -99;
      for (let i = 0; i < STEPS_PER_SECOND && !g.urchins.length; i++) { g.wavell.facing = -1; g.tick(IDLE); }
      expect(g.urchins.length).toBe(1);
      expect(g.urchins[0].x).toBeGreaterThan(g.wavell.x + 60);
    });

    /** The first Disturchin to come up at this level: how far ahead of him, and its warning. */
    function firstAt(level: number) {
      const g = ready();
      g.quiet = false;
      g.score = levelStart(level);
      for (let i = 0; i < 50 && g.level < level; i++) g.tick(IDLE);
      expect(g.level).toBe(level);
      g.playTime = DIFF.urchinFrom + 1;
      const clocks = g as unknown as { urchinClock: number; sineClock: number; wormClock: number; bubbleClock: number; backClock: number; refluxClock: number };
      clocks.urchinClock = 99;
      for (let i = 0; i < STEPS_PER_SECOND * 3 && !g.urchins.length; i++) {
        clocks.sineClock = clocks.wormClock = clocks.bubbleClock = clocks.backClock = clocks.refluxClock = -99;
        g.tick(IDLE);
      }
      expect(g.urchins.length).toBe(1);
      const u = g.urchins[0];
      return { ahead: u.x - g.wavell.x, warn: u.warn, edge: g.neon.camX + g.neon.viewW - u.x };
    }

    it('comes up far ahead with a long warning at level 1, closer and quicker later, always on the screen', () => {
      const first = firstAt(1), late = firstAt(9);
      expect(first.warn).toBeGreaterThan(late.warn);
      expect(first.ahead).toBeGreaterThan(late.ahead + 30);
      // He can always stop in time.
      for (const u of [first, late]) {
        expect(u.ahead).toBeGreaterThan(u.warn * TUNE.walkSpeed);
        expect(u.edge).toBeGreaterThanOrEqual(19.9);
      }
    });

    it('starts its time over, and lasts longer, when wiped', () => {
      const g = ready();
      const u = new Urchin(g.wavell.x + 60, 0.1, 2);
      g.urchins.push(u);
      run(g, 0.7);
      expect(u.state).toBe('spikes');
      const before = u.t;
      wipeLands(g, u);
      expect(u.size).toBe(1);
      expect(u.hold).toBeCloseTo(2 + DIFF.urchinRenew);
      expect(u.t).toBeLessThan(before);
      expect(u.harmful).toBe(true);
      run(g, 2 + DIFF.urchinRenew - 0.2);
      expect(u.state).toBe('spikes');
      run(g, 0.4);
      expect(u.standing).toBe(false);
    });

    it('sounds bigger once wiped: its crunch goes on at its new size', () => {
      const g = ready();
      const crunch = vi.spyOn(sfx, 'crunch');
      const u = new Urchin(g.wavell.x + 60, 0.1, 2);
      g.urchins.push(u);
      run(g, 0.7);
      expect(crunch).toHaveBeenCalledWith(expect.any(Number), 1, 0);
      wipeLands(g, u);
      expect(crunch).toHaveBeenCalledWith(expect.any(Number), 1, 1);
      expect(crunch).toHaveBeenCalledWith(0.16, 1.5, 1);
      vi.restoreAllMocks();
    });

    it('stops getting longer once it can not grow, but still starts over', () => {
      const g = ready();
      const u = new Urchin(g.wavell.x + 60, 0.1, 2);
      u.size = DIFF.maxSize;
      g.urchins.push(u);
      run(g, 0.7);
      const before = u.t;
      wipeLands(g, u);
      expect(u.hold).toBe(2);
      expect(u.t).toBeLessThan(before);
      expect(u.state).toBe('spikes');
    });

    it.each([['from on top', false], ['from under the line', true]])('is bounced back a little by a wipe, %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      const u = new Urchin(g.wavell.x + 60, 5, 5), from = u.x;
      g.urchins.push(u);
      g.tick(WIPE);
      run(g, 1.5);
      expect(u.size).toBe(1);
      expect(u.moving).toBe(false);
      const moved = u.x - from;
      expect(moved).toBeGreaterThan(DIFF.urchinKnock / 5 * 0.9);
      expect(moved).toBeLessThan(DIFF.urchinKnock / 5 * 1.1);
    });

    it('is not moved by a pull', () => {
      const g = ready();
      const u = new Urchin(g.wavell.x + 60, 5, 5);
      u.size = 2;
      const from = u.x;
      g.urchins.push(u);
      g.tick(PULL);
      run(g, 1);
      expect(u.size).toBe(1);
      expect(u.x).toBe(from);
    });

    it('warns, keeps its spikes out for the time given, then is gone', () => {
      const u = new Urchin(0, 0.5, 1);
      const line = headlessGame().line;
      expect(u.harmful).toBe(false);
      let spiked = 0, opened = 0;
      for (let i = 0; i < 3 * STEPS_PER_SECOND; i++) {
        u.update(1 / STEPS_PER_SECOND);
        if (u.justOpened) opened++;
        if (u.state === 'spikes') spiked++;
        for (const v of u.outline(line)) expect(Number.isFinite(v)).toBe(true);
      }
      expect(opened).toBe(1);
      expect(spiked / STEPS_PER_SECOND).toBeCloseTo(1, 1);
      expect(u.state).toBe('done');
    });

    it('does nothing during the warning', () => {
      const g = ready();
      g.urchins.push(new Urchin(g.wavell.x, 1, 1));
      run(g, 0.5);
      expect(g.wavell.alive).toBe(true);
    });

    it.each([
      ['over the line', false],
      ['under the line', true],
    ])('kills him while its spikes are out: %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      g.urchins.push(new Urchin(g.wavell.x, 0.2, 1));
      run(g, 0.5);
      expect(g.wavell.alive).toBe(false);
    });

    it.each([
      ['over the line', false],
      ['under the line', true],
    ])('dies to a pull: %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      const u = new Urchin(g.wavell.x + 60, 5, 1);
      g.urchins.push(u);
      const score = g.score;
      g.tick(PULL);
      run(g, 1);
      expect(u.state).toBe('done');
      expect(g.score).toBeGreaterThan(score);
    });

    it.each([
      ['over the line', false],
      ['under the line', true],
    ])('grows from a wipe: %s', (_name, under) => {
      const g = ready();
      if (under) flipUnder(g);
      const u = new Urchin(g.wavell.x + 60, 5, 1);
      g.urchins.push(u);
      const reach = u.reach;
      g.tick(WIPE);
      run(g, 1);
      expect(u.state).toBe('warn');
      expect(u.size).toBe(1);
      expect(u.reach).toBeGreaterThan(reach);
    });

    it('starts as a fuzz through the line, to both sides, that spreads and gets stronger', () => {
      const line = headlessGame().line;
      const u = new Urchin(0, 1, 1);
      const measure = () => {
        const o = u.outline(line), ys = o.filter((_, i) => i % 2 === 1), xs = o.filter((_, i) => i % 2 === 0);
        return { up: Math.min(...ys), down: Math.max(...ys), wide: Math.max(...xs) - Math.min(...xs) };
      };
      for (let i = 0; i < 24; i++) u.update(1 / STEPS_PER_SECOND);
      const early = measure();
      for (let i = 0; i < 84; i++) u.update(1 / STEPS_PER_SECOND);
      const late = measure();
      expect(u.state).toBe('warn');
      for (const m of [early, late]) {
        expect(m.up).toBeLessThan(0);
        expect(m.down).toBeGreaterThan(0);
      }
      expect(late.down).toBeGreaterThan(early.down);
      expect(late.wide).toBeGreaterThan(early.wide);
      // Still a vibration on the line, nothing like the spikes to come.
      expect(late.down).toBeLessThan(8);
    });

    it('has spikes that reach just as far on both sides', () => {
      const line = headlessGame().line;
      const u = new Urchin(0, 0.1, 1);
      for (let i = 0; i < 40; i++) u.update(1 / STEPS_PER_SECOND);
      expect(u.harmful).toBe(true);
      expect(u.touches(line, 0, -20, 1)).toBe(true);
      expect(u.touches(line, 0, 20, 1)).toBe(true);
    });

    it('takes one more pull for each size it grew', () => {
      const g = ready();
      const u = new Urchin(g.wavell.x + 60, 20, 1);
      g.urchins.push(u);
      g.tick(WIPE);
      run(g, 1);
      g.tick(WIPE);
      run(g, 1);
      expect(u.size).toBe(2);
      for (const left of [1, 0]) {
        g.tick(PULL);
        run(g, 1);
        expect(u.size).toBe(left);
        expect(u.standing).toBe(true);
      }
      g.tick(PULL);
      run(g, 1);
      expect(u.state).toBe('done');
    });

    it('stops grow at the size limit', () => {
      const u = new Urchin(0);
      for (let i = 0; i < DIFF.maxSize + 3; i++) u.grow();
      expect(u.size).toBe(DIFF.maxSize);
    });

    it('cuts off its sound when it goes early', () => {
      const u = new Urchin(0);
      const hush = vi.fn();
      u.hush = hush;
      u.sink();
      expect(hush).toHaveBeenCalledOnce();
    });
  });
});

describe('the Rage knot', () => {
  /** A knot this far ahead of him, waiting. */
  const knotted = (d = 30) => {
    const g = ready();
    g.knot = new RageKnot(g.wavell.x + d, DIFF.rageStay);
    return g;
  };
  /** Walks him into it and waits until it is untied. */
  const untie = (g: ReturnType<typeof ready>) => {
    for (let i = 0; i < 3 * STEPS_PER_SECOND && g.knot?.waiting; i++) g.tick({ ...IDLE, right: true });
    expect(g.knot?.waiting).toBe(false);
    run(g, UNTIE + 0.05);
    expect(g.knot).toBeNull();
  };

  /** At this level, `left` seconds before its knot is due. */
  const into = (g: ReturnType<typeof ready>, level: number, left: number) => {
    g.level = level;
    g.tick(IDLE);
    Object.assign(g, { rageClock: DIFF.rageAfter - left });
  };

  it('turns up a while into a level, ahead of him, from level rageLevel on', () => {
    const g = ready();
    g.quiet = false;
    into(g, DIFF.rageLevel, 0.3);
    run(g, 0.2);
    expect(g.knot).toBeNull();
    run(g, 0.2);
    expect(g.knot).not.toBeNull();
    expect(g.knot!.x).toBeGreaterThan(g.wavell.x + 50);
  });

  it('never comes before level rageLevel', () => {
    const g = ready();
    g.quiet = false;
    into(g, DIFF.rageLevel - 1, -5);
    run(g, 0.5);
    expect(g.knot).toBeNull();
  });

  it('comes once a level at most', () => {
    const g = ready();
    g.quiet = false;
    into(g, DIFF.rageLevel, 0.1);
    run(g, 0.2);
    expect(g.knot).not.toBeNull();
    g.knot = null;
    Object.assign(g, { rageClock: DIFF.rageAfter + 20, sincePower: Infinity });
    run(g, 0.5);
    expect(g.knot).toBeNull();
    into(g, DIFF.rageLevel + 1, 0.1);
    run(g, 0.2);
    expect(g.knot).not.toBeNull();
  });

  it('has him beat the line up and down in both hands, a wave at each stroke, until they are gone', () => {
    const g = knotted();
    untie(g);
    expect(g.wavell.powered).toBe(true);
    const W = g.wavell, L = g.line;
    // Arms up: the first waves go, crests, and the line in his hands is up with them.
    const [w1, w2] = rageWaves();
    expect([w1.side, w2.side]).toEqual([1, -1]);
    run(g, w1.t - 0.05);
    let [bx, by, fx, fy] = W.hands(L);
    const ground = L.sample(W.x);
    expect(Math.abs(fx - bx)).toBeGreaterThan(20);
    expect(ground - by).toBeGreaterThan(15);
    expect(ground - fy).toBeGreaterThan(15);
    expect(ground - L.sample(fx)).toBeGreaterThan(10);
    expect(ground - L.sample(bx)).toBeGreaterThan(10);
    expect(g.rageWaves.filter((r) => r.delay <= 0).length).toBe(2);
    // Arms down: the next ones go, troughs, his hands at the line.
    run(g, w2.t - w1.t);
    [bx, by, fx, fy] = W.hands(L);
    expect(ground - by).toBeLessThan(4);
    expect(ground - fy).toBeLessThan(4);
    expect(g.rageWaves.filter((r) => r.delay <= 0).length).toBe(4);
    expect(L.sample(W.x)).toBeCloseTo(ground, 3);
    run(g, 6);
    expect(g.rageWaves.length).toBe(0);
    expect(g.wavell.powered).toBe(false);
    expect(g.wavell.rageT).toBe(-1);
  });

  it('holds him still and safe while he unties it, then sends three waves each way', () => {
    const g = knotted();
    for (let i = 0; i < 3 * STEPS_PER_SECOND && g.knot?.waiting; i++) g.tick({ ...IDLE, right: true });
    const x = g.wavell.x;
    g.wavell.hurt('zap');
    run(g, UNTIE * 0.8, { ...IDLE, right: true });
    expect(g.wavell.x).toBe(x);
    expect(g.wavell.alive).toBe(true);
    run(g, UNTIE);
    expect(g.rageWaves.filter((r) => r.dir < 0).length).toBe(3);
    expect(g.rageWaves.filter((r) => r.dir > 0).length).toBe(3);
  });

  it('keeps him still, safe and level until the last wave is gone', () => {
    const g = knotted();
    untie(g);
    const x = g.wavell.x;
    let most = 0;
    while (g.raging) {
      expect(g.wavell.shielded).toBe(true);
      g.tick({ ...IDLE, right: true });
      most = Math.max(most, Math.abs(g.line.sample(g.wavell.x)));
    }
    expect(g.wavell.x).toBe(x);
    expect(most).toBeLessThan(1);
    expect(g.wavell.shielded).toBe(false);
    run(g, 0.3, { ...IDLE, right: true });
    expect(g.wavell.x).toBeGreaterThan(x);
  });

  it('clears every creature on both sides, off the screen too, leaving their sparkles', () => {
    const g = knotted();
    const n = g.neon;
    const ahead = new Sinepede(n.camX + n.viewW + 120, 0, 3, 1);
    const behind = new Worm(g.wavell.x - 80, 0);
    behind.state = 'move';
    const urchin = new Urchin(g.wavell.x + 120, 0.01, 9);
    g.sinepedes.push(ahead);
    g.worms.push(behind);
    g.urchins.push(urchin);
    const score = g.score;
    untie(g);
    run(g, 4);
    expect(ahead.count).toBe(0);
    expect(behind.harmful).toBe(false);
    expect(urchin.standing).toBe(false);
    expect(g.score).toBeGreaterThanOrEqual(score + 3 * DIFF.ragePoints);
    expect(g.rageWaves.length).toBe(0);
  });

  it('carries the end of the line back off the screen and holds it there', () => {
    const g = knotted();
    g.endX = g.wavell.x - 60;
    untie(g);
    run(g, 3);
    expect(g.endX).toBeLessThanOrEqual(g.neon.camX);
    run(g, 0.3);
    expect(g.lead).toBeGreaterThan(0.9);
  });

  it('draws every sparkle in to him, spiralling, from both sides of the line', () => {
    const g = knotted();
    g.quiet = true;
    const W = g.wavell, n = g.neon;
    // Grabbing it: the knot is still being untied, but the pull has already begun.
    for (let i = 0; i < 3 * STEPS_PER_SECOND && g.knot?.waiting; i++) g.tick({ ...IDLE, right: true });
    const spots = [[-120, -40], [-60, 35], [90, -50], [140, 30], [40, 55]];
    for (const [dx, dy] of spots) {
      const x = Math.min(W.x + dx, n.camX + n.viewW - 10);
      g.sparkles.push({ x, y: g.line.sample(x) + dy, vx: 0, vy: 0, life: 5, max: 5, gold: false, p: 0 });
    }
    const had = W.sparks + W.size * DIFF.sparksPerSize;
    run(g, 2);
    expect(g.sparkles.length).toBe(0);
    expect(W.sparks + W.size * DIFF.sparksPerSize).toBe(had + spots.length);
  });

  it('leaves the sparkles drifting when there is no Rage', () => {
    const g = ready();
    g.quiet = true;
    const x = g.wavell.x + 100;
    g.sparkles.push({ x, y: g.line.sample(x) - 30, vx: 0, vy: 0, life: 5, max: 5, gold: false, p: 0 });
    run(g, 1);
    expect(g.sparkles.length).toBe(1);
  });

  it('is picked from under the line, and by his bubble', () => {
    const under = knotted();
    under.wavell.side = -1;
    under.wavell.flip = 1;
    untie(under);
    const bubble = knotted(60);
    bubble.tick({ ...IDLE, upPressed: true });
    for (let i = 0; i < 4 * STEPS_PER_SECOND && bubble.knot?.waiting; i++) bubble.tick({ ...IDLE, right: true, down: true });
    expect(bubble.knot?.waiting).toBe(false);
  });

  it('touched by his bubble, he goes back down, ties into the line and only then unties it, and lives', () => {
    const g = knotted(60);
    const W = g.wavell;
    g.tick({ ...IDLE, upPressed: true });
    // Up high, flying right: no help getting down.
    for (let i = 0; i < 4 * STEPS_PER_SECOND && !g.knot?.claimed && g.knot?.waiting; i++) g.tick({ ...IDLE, right: true });
    expect(g.knot?.claimed).toBe(true);
    expect(W.state).toBe('fly');
    expect(W.shielded).toBe(true);
    // It comes down on its own and he grows back out of the line, keys or no keys.
    for (let i = 0; i < 3 * STEPS_PER_SECOND && g.knot?.waiting; i++) {
      g.tick({ ...IDLE, up: true });
      if (g.knot?.waiting) expect(W.rageT).toBe(-1);
    }
    expect(g.knot?.waiting).toBe(false);
    expect(W.state).toBe('ground');
    run(g, 5);
    expect(W.alive).toBe(true);
    expect(W.state).toBe('ground');
    expect(g.rageWaves.length).toBe(0);
  });

  it('goes after a while if nobody takes it, or when the end of the line reaches it', () => {
    const g = knotted(150);
    g.endGrace = 99;
    run(g, DIFF.rageStay + 0.1);
    expect(g.knot).toBeNull();
    const eaten = knotted(150);
    eaten.endX = eaten.knot!.x;
    eaten.tick(IDLE);
    expect(eaten.knot).toBeNull();
  });
});

describe('the pull', () => {
  const bubbleAt = (g: ReturnType<typeof ready>, x: number) => {
    const b = new BubbleBurst(x, 1, 3);
    g.bubbles.push(b);
    g.tick(PULL);
    run(g, 0.3);
    return b;
  };

  it('reaches a creature near the far edge of the view', () => {
    const g = ready();
    const b = bubbleAt(g, g.neon.camX + g.neon.viewW - 15);
    expect(b.harmful).toBe(false);
  });

  it('does not reach one past the edge of the view', () => {
    const g = ready();
    const b = bubbleAt(g, g.neon.camX + g.neon.viewW + 15);
    expect(b.harmful).toBe(true);
  });

  it('does not reach one behind him', () => {
    const g = ready();
    const b = bubbleAt(g, g.wavell.x - 60);
    expect(b.harmful).toBe(true);
  });
});

describe('a reflux', () => {
  const coming = (side: 1 | -1, under: boolean, size = 1) => {
    const g = ready();
    g.wavell.size = size;
    if (under) flipUnder(g);
    run(g, 0.3);
    g.refluxes.push(reflux(g.wavell.x - g.neon.camX + 60, -1, side, g.wavell));
    return g;
  };

  it.each([['above him', 1, false], ['below him', -1, true]] as const)('%s, it hits him', (_name, side, under) => {
    const g = coming(side, under);
    run(g, 0.6);
    expect(g.wavell.size).toBe(0);
  });

  it.each([['above', 1, true], ['below', -1, false]] as const)('%s the line, it passes him on the other side', (_name, side, under) => {
    const g = coming(side, under);
    run(g, 0.6);
    expect(g.wavell.size).toBe(1);
    expect(g.score).toBeGreaterThan(0);
  });

  it('runs half his height from the line, wherever the line goes', () => {
    const g = coming(1, false);
    const r = g.refluxes[0];
    expect(r.dist).toBeCloseTo(g.wavell.height / 2, 5);
    g.line.impulse(g.neon.camX + r.sx - 30, 150, 12);
    for (let i = 0; i < 20; i++) {
      g.tick(IDLE);
      expect(g.line.sample(g.neon.camX + r.sx) - r.y).toBeCloseTo(r.dist, 0);
    }
  });
});

describe('reaching the end of the line', () => {
  /** An enemy put right at the end, one step on. */
  function caught(put: (g: ReturnType<typeof ready>) => void) {
    const g = ready();
    g.endX = g.wavell.x - 100;
    put(g);
    g.tick(IDLE);
    return g;
  }
  const ENEMIES: [string, (g: ReturnType<typeof ready>) => void][] = [
    ['Sinepede', (g) => { g.sinepedes.push(new Sinepede(g.endX + 1, 0, 2, 1)); }],
    ['Worm', (g) => { const w = new Worm(g.endX + 1, 0); w.state = 'move'; g.worms.push(w); }],
    ['fuzzing Urchin', (g) => { g.urchins.push(new Urchin(g.endX + 1, 5, 5)); }],
    ['spiked Urchin', (g) => { const u = new Urchin(g.endX + 1, 0, 5); u.state = 'spikes'; u.t = 0.1; g.urchins.push(u); }],
  ];

  it.each(ENEMIES)('a %s burns along its contour as fast as the line, which crumbles on right after it', (_name, put) => {
    const g = caught(put);
    expect(g.sinepedes.length + g.urchins.length + g.worms.length).toBe(0);
    expect(g.crumbles.length).toBe(1);
    const c = g.crumbles[0];
    // The end of the line does not jump: it crumbles on through the creature at its own speed.
    g.endGrace = 0;
    const step = (g as unknown as { endSpeed: number }).endSpeed / STEPS_PER_SECOND;
    // A small one can be caught when the end has already reached its far side: then it goes at once.
    const past = Math.max(0, g.endX + 7 - c.right);
    let last = g.endX, frames = 0;
    while (g.crumbles.length && frames++ < 10 * STEPS_PER_SECOND) {
      g.tick(IDLE);
      expect(g.endX - last).toBeCloseTo(step, 6);
      last = g.endX;
      // The break is where the end of the line has got to.
      if (g.crumbles.length) expect(c.front).toBeCloseTo(g.endX + 7 - step, 6);
    }
    expect(g.crumbles.length).toBe(0);
    // Burnt away just as the end of the line reached its far side.
    expect(g.endX + 7).toBeGreaterThanOrEqual(c.right);
    expect(g.endX + 7 - c.right).toBeLessThanOrEqual(Math.max(step * 2, past + step * 2));
  });

  it('never takes him with it', () => {
    const g = ready();
    g.endX = g.wavell.x - 30;
    g.wavell.safe = 5;
    g.sinepedes.push(new Sinepede(g.endX + 1, 0, 3, 1));
    run(g, 0.1);
    expect(g.crumbles.length).toBe(1);
    expect(g.endX).toBeLessThan(g.wavell.x - 5);
    expect(g.wavell.alive).toBe(true);
  });

  it('leaves sparks going every way, none of them falling', () => {
    const g = caught(ENEMIES[0][1]);
    run(g, 0.3);
    const fan = (g.fx as unknown as { sparks: { vx: number; vy: number; grav: number; drag: number }[] }).sparks.filter((s) => s.drag === 0);
    expect(fan.every((s) => s.grav === 0)).toBe(true);
    expect(fan.some((s) => s.vx > 0)).toBe(true);
    expect(fan.some((s) => s.vy > 0)).toBe(true);
    expect(fan.some((s) => s.vy < 0)).toBe(true);
  });

  it('does not bother him', () => {
    const g = caught(ENEMIES[0][1]);
    run(g, 2);
    expect(g.wavell.alive).toBe(true);
  });
});

describe('the power-ups keep apart', () => {
  type Clocks = { rageClock: number; orcaClock: number; sincePower: number; urchinClock: number };
  /** At a level with both, the knot and the Killerwave both due, and room behind him. */
  const bothDue = () => {
    const g = ready();
    g.quiet = false;
    g.level = Math.max(DIFF.rageLevel, DIFF.orcaLevel);
    g.tick(IDLE);
    g.endX = g.wavell.x - DIFF.orcaRoom - 20;
    return g;
  };
  const due = (g: ReturnType<typeof ready>, c: Partial<Clocks>) => Object.assign(g, c);

  it('no Rage knot while the Killerwave is out, nor soon after it', () => {
    const g = bothDue();
    g.dropOrca();
    expect(g.orca).not.toBeNull();
    due(g, { rageClock: DIFF.rageAfter });
    run(g, 0.5);
    expect(g.knot).toBeNull();
    g.orca = null;
    run(g, 0.5);
    expect(g.knot).toBeNull();
    due(g, { sincePower: DIFF.powerGap - 0.3 });
    run(g, 0.2);
    expect(g.knot).toBeNull();
    run(g, 0.2);
    expect(g.knot).not.toBeNull();
  });

  it('no Killerwave while a Rage knot is on the line, nor soon after it', () => {
    const g = bothDue();
    g.knot = new RageKnot(g.wavell.x + 150, 60);
    due(g, { orcaClock: DIFF.orcaEvery, rageClock: -99 });
    run(g, 0.5);
    expect(g.orca).toBeNull();
    g.knot = null;
    run(g, 0.5);
    expect(g.orca).toBeNull();
    due(g, { sincePower: DIFF.powerGap - 0.3 });
    run(g, 0.2);
    expect(g.orca).toBeNull();
    run(g, 0.2);
    expect(g.orca).not.toBeNull();
  });

  it('no Rage knot on a Disturchin: it waits for a clear spot', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      seeded(seed);
      const g = bothDue();
      const u = new Urchin(g.wavell.x + 130, 0.01, 60);
      g.urchins.push(u);
      due(g, { rageClock: DIFF.rageAfter, orcaClock: -99, urchinClock: -99 });
      run(g, 0.5);
      if (g.knot) expect(Math.abs(g.knot.x - u.x)).toBeGreaterThan(u.reach + KNOT_HALF);
    }
  });

  it('no Disturchin on a Rage knot: it tries again later', () => {
    const g = ready();
    g.quiet = false;
    g.playTime = DIFF.urchinFrom + 1;
    const c = g as unknown as Clocks & { sineClock: number; wormClock: number; bubbleClock: number; backClock: number; refluxClock: number };
    const clear = () => { c.urchinClock = 99; c.sineClock = c.wormClock = c.bubbleClock = c.backClock = c.refluxClock = -99; };
    // A knot right where it would come up.
    g.knot = new RageKnot(Math.min(g.wavell.x + at('urchinAhead', 1) + 10, g.neon.camX + g.neon.viewW - 20), 60);
    for (let i = 0; i < 2 * STEPS_PER_SECOND; i++) { clear(); g.tick(IDLE); }
    expect(g.urchins.length).toBe(0);
    g.knot = null;
    for (let i = 0; i < 2 * STEPS_PER_SECOND && !g.urchins.length; i++) { clear(); g.tick(IDLE); }
    expect(g.urchins.length).toBe(1);
  });
});

describe('the Killerwave', () => {
  /** A game at its level, with room behind him, and the orca called up. */
  const called = () => {
    const g = ready();
    g.level = DIFF.orcaLevel;
    g.endX = g.wavell.x - DIFF.orcaRoom - 20;
    g.dropOrca();
    expect(g.orca).not.toBeNull();
    return g;
  };
  /** Up in the bubble, at (x, y). */
  const floatAt = (g: ReturnType<typeof ready>, x: number, y: number) => {
    const W = g.wavell;
    W.state = 'fly';
    W.t = TUNE.takeoff + 0.01;
    W.x = x;
    W.by = y;
  };

  it('comes up behind him when there is room, fin first', () => {
    const g = ready();
    g.quiet = false;
    g.level = DIFF.orcaLevel;
    g.endX = g.wavell.x - DIFF.orcaRoom - 20;
    Object.assign(g, { orcaClock: DIFF.orcaEvery });
    g.tick(IDLE);
    const o = g.orca!;
    expect(o).not.toBeNull();
    expect(o.head).toBeLessThan(g.wavell.x);
    expect(o.x).toBeGreaterThan(g.endX);
    // At first only the fin is out: the line is flat over its back and head.
    run(g, 0.5);
    expect(['rise', 'stalk']).toContain(o.state);
    const [fx, ty] = o.finTip(g.line), L = g.line;
    expect(L.sample(fx) - ty).toBeGreaterThan(5);
    expect(o.outline(L).filter((_, i) => i % 2 === 0).every((x) => x < o.x + 50)).toBe(true);
  });

  it('sends its fin after him, a little faster than he walks, then comes up close behind him', () => {
    const g = called();
    const W = g.wavell, o = g.orca!;
    run(g, 0.4);
    const gap = W.x - o.head, at = W.x;
    run(g, 0.5, { ...IDLE, right: true });
    expect(W.x - at).toBeGreaterThan(30);
    expect(W.x - o.head).toBeLessThan(gap - 3);
    // Standing still, it closes in fast, well within its longest chase.
    for (let i = 0; i < 6 * STEPS_PER_SECOND && (o.state === 'rise' || o.state === 'stalk'); i++) g.tick(IDLE);
    expect(o.state).toBe('emerge');
    expect(W.x - o.head).toBeLessThan(TUNE.walkSpeed * W.speedMul * DIFF.orcaChase * DIFF.orcaRise * STALK_LEAD + 3);
    expect(W.x - o.head).toBeGreaterThan(0);
  });

  it('does not come without room behind him, or before its level', () => {
    const g = ready();
    g.quiet = false;
    g.level = DIFF.orcaLevel;
    g.endX = g.wavell.x - DIFF.orcaRoom + 30;
    Object.assign(g, { orcaClock: DIFF.orcaEvery });
    run(g, 0.2);
    expect(g.orca).toBeNull();
    const h = ready();
    h.quiet = false;
    h.level = DIFF.orcaLevel - 1;
    h.endX = h.wavell.x - DIFF.orcaRoom - 20;
    Object.assign(h, { orcaClock: DIFF.orcaEvery });
    run(h, 0.2);
    expect(h.orca).toBeNull();
  });

  it('hits him if he stays on the line', () => {
    const g = called();
    g.wavell.size = 1;
    run(g, DIFF.orcaStalk + DIFF.orcaRise + 2);
    expect(g.wavell.size).toBe(0);
    expect(g.wavell.alive).toBe(true);
  });

  it('having hit him, throws him clear and dives straight back in: body, then fin', () => {
    const g = called();
    const W = g.wavell, o = g.orca!;
    W.size = 2;
    for (let i = 0; i < 10 * STEPS_PER_SECOND && !o.hit; i++) g.tick(IDLE);
    expect(o.hit).toBe(true);
    expect(o.state).toBe('dive');
    const at = W.x, x = o.x;
    run(g, DIVE_BODY);
    // Its body is back under, he is off its fin, and it has not moved on.
    expect(o.reaches(W.x)).toBe(false);
    expect(W.x - o.finTip(g.line)[0]).toBeGreaterThan(9);
    expect(o.x).toBe(x);
    run(g, DIVE_FIN + 0.05);
    expect(g.orca).toBeNull();
    expect(W.x - at).toBeGreaterThan(30);
    expect(W.size).toBe(1);
    expect(W.alive).toBe(true);
  });

  it('goes by under his bubble, clearing what is ahead, and leaves the screen', () => {
    const g = called();
    const W = g.wavell, n = g.neon;
    const urchin = new Urchin(W.x + 60, 0.01, 9);
    g.urchins.push(urchin);
    for (let i = 0; i < 10 * STEPS_PER_SECOND && g.orca!.state !== 'emerge'; i++) g.tick(IDLE);
    floatAt(g, W.x, g.line.sample(W.x) - 70);
    const score = g.score;
    for (let i = 0; i < 6 * STEPS_PER_SECOND && g.orca; i++) { g.tick(IDLE); W.by = g.line.sample(W.x) - 70; }
    expect(g.orca).toBeNull();
    expect(W.alive).toBe(true);
    expect(W.state).toBe('fly');
    expect(urchin.standing).toBe(false);
    expect(g.score).toBeGreaterThan(score);
    expect(n.camX + n.viewW).toBeGreaterThan(W.x);
  });

  it('caught while only its fin is out, it comes the rest of the way up with him on it', () => {
    const o = new Orca(0);
    while (o.state !== 'stalk') o.update(1 / 120, 1000, 100);
    o.mount();
    const L = { sample: () => 0 } as unknown as Parameters<Orca['outline']>[0];
    const top = () => Math.max(...o.outline(L).filter((_, i) => i % 2 === 1).map((y) => -y));
    const h0 = top();
    o.update(1 / 120, 1000, 100);
    expect(top()).toBeLessThan(h0 + 2);
    for (let i = 0; i < 3 * 120; i++) o.update(1 / 120, 1000, 100);
    expect(o.state).toBe('ride');
    expect(top()).toBeGreaterThan(h0 + 10);
  });

  it('is ridden when the bubble comes down behind its fin: fast, untouchable, deaf to the controls, then he is set down', () => {
    const g = called();
    const W = g.wavell, L = g.line;
    run(g, 1);
    const [tx, ty] = g.orca!.finTip(L);
    floatAt(g, tx - 4, ty - 4);
    g.tick(IDLE);
    expect(W.state).toBe('ride');
    expect(g.orca!.ridden).toBe(true);
    const x = W.x;
    // Way ahead, a creature in its path.
    const worm = new Worm(x + 600, 0);
    worm.state = 'move';
    g.worms.push(worm);
    W.hurt('zap');
    run(g, DIFF.orcaRide, { ...IDLE, left: true, upPressed: true });
    expect(W.state).toBe('ride');
    expect(W.alive).toBe(true);
    expect(W.x - x).toBeGreaterThan(DIFF.orcaRideSpeed * (DIFF.orcaRide - 0.5));
    expect(worm.harmful).toBe(false);
    // It slows, sinks, and sets him down on the line, his own again.
    for (let i = 0; i < 3 * STEPS_PER_SECOND && W.state === 'ride'; i++) g.tick(IDLE);
    expect(W.state).toBe('ground');
    expect(W.shielded).toBe(false);
    run(g, 1.5);
    expect(g.orca).toBeNull();
    const at = W.x;
    run(g, 0.3, { ...IDLE, right: true });
    expect(W.x).toBeGreaterThan(at);
  });

  it('is not ridden from in front of its fin', () => {
    const g = called();
    run(g, 1);
    const [tx, ty] = g.orca!.finTip(g.line);
    floatAt(g, tx + 14, ty + 4);
    g.tick(IDLE);
    expect(g.wavell.state).toBe('fly');
  });
});

describe('sounds that decorate the music', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fills his head as he floats up, over the takeoff, and empties it as he lands, over the landing', () => {
    const g = ready();
    const inflate = vi.spyOn(sfx, 'inflate'), deflate = vi.spyOn(sfx, 'deflate');
    g.tick({ ...IDLE, upPressed: true });
    expect(inflate).toHaveBeenCalledTimes(1);
    expect(inflate).toHaveBeenCalledWith(TUNE.takeoff);
    run(g, TUNE.takeoff + 0.05);
    expect(g.wavell.flying).toBe(true);
    expect(deflate).not.toHaveBeenCalled();
    for (let i = 0; i < STEPS_PER_SECOND * 8 && g.wavell.state !== 'land'; i++) g.tick({ ...IDLE, down: true });
    expect(g.wavell.state).toBe('land');
    expect(deflate).toHaveBeenCalledTimes(1);
    expect(deflate).toHaveBeenCalledWith(TUNE.landTime);
    expect(inflate).toHaveBeenCalledTimes(1);
  });

  it('starts the whip just before a Whiplash lashes out, so its crack lands as it sets off, and not with the reflux sound', () => {
    const g = ready();
    const lash = vi.spyOn(sfx, 'lash'), play = vi.spyOn(sfx, 'play');
    g.quiet = false;
    g.level = 3;
    g.playTime = DIFF.backFrom + 1;
    const clocks = g as unknown as { backClock: number; refluxClock: number; sineClock: number; urchinClock: number; wormClock: number; bubbleClock: number };
    for (let i = 0; i < STEPS_PER_SECOND * 2 && !g.whiplashes.length; i++) {
      clocks.backClock = 99;
      clocks.refluxClock = clocks.sineClock = clocks.urchinClock = clocks.wormClock = clocks.bubbleClock = -99;
      g.tick(IDLE);
    }
    const b = g.whiplashes[0];
    expect(b.warn).toBeGreaterThan(WHIP_CRACK_AT);
    expect(lash).not.toHaveBeenCalled();
    while (b.warn > WHIP_CRACK_AT) g.tick(IDLE);
    expect(lash).toHaveBeenCalledTimes(1);
    const until = lash.mock.calls[0][0]!;
    expect(until).toBeGreaterThan(0);
    expect(until).toBeLessThanOrEqual(WHIP_CRACK_AT);
    expect(until).toBeCloseTo(b.warn, 5);
    for (let i = 0; i < STEPS_PER_SECOND * 3 && b.warn > 0; i++) g.tick(IDLE);
    expect(lash).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalledWith('reflux');
  });

  it('wipes with its own swoosh, the way he faces, and pulls with the old sample', () => {
    const g = ready();
    const wipe = vi.spyOn(sfx, 'wipe'), play = vi.spyOn(sfx, 'play');
    g.tick(WIPE);
    expect(wipe).toHaveBeenCalledWith(g.wavell.facing, expect.any(Number));
    expect(play).not.toHaveBeenCalledWith('drag', expect.anything());
    run(g, 1.5);
    g.tick(PULL);
    expect(play).toHaveBeenCalledWith('drag', 0.7);
    expect(wipe).toHaveBeenCalledTimes(1);
  });

  it('flips him with its sweep, down and up', () => {
    const g = ready();
    const flip = vi.spyOn(sfx, 'flip'), play = vi.spyOn(sfx, 'play');
    g.tick({ ...IDLE, downPressed: true });
    run(g, 1);
    g.tick({ ...IDLE, upPressed: true });
    run(g, 1);
    expect(flip.mock.calls.map((c) => c[0])).toEqual([false, true]);
    expect(play).not.toHaveBeenCalledWith('flipDown');
    expect(play).not.toHaveBeenCalledWith('flipUp');
  });

  it('drones while a Worm crawls, from where it is, and stops when it is gone', () => {
    const g = ready();
    const crawl = vi.spyOn(sfx, 'crawl');
    const listen = () => (g as unknown as { crawl(): void }).crawl();
    g.quiet = false;
    g.level = 5;
    g.playTime = DIFF.wormFrom + 1;
    const clocks = g as unknown as { backClock: number; refluxClock: number; sineClock: number; urchinClock: number; wormClock: number; bubbleClock: number };
    for (let i = 0; i < STEPS_PER_SECOND * 2 && !g.worms.length; i++) {
      clocks.wormClock = 99;
      clocks.backClock = clocks.refluxClock = clocks.sineClock = clocks.urchinClock = clocks.bubbleClock = -99;
      g.tick(IDLE);
    }
    expect(g.worms).toHaveLength(1);
    listen();
    const [near, pan] = crawl.mock.calls.at(-1)!;
    expect(near).toBeGreaterThan(0);
    expect(pan).toBeGreaterThan(0);
    expect(crawl.mock.calls.at(-1)![2]).toBe(0);
    g.worms[0].grow();
    listen();
    expect(crawl.mock.calls.at(-1)![2]).toBe(1);
    g.worms[0].vanish();
    listen();
    expect(crawl).toHaveBeenLastCalledWith(0);
  });
});

describe('sparkle and Disturchin sounds', () => {
  afterEach(() => vi.restoreAllMocks());
  const near = (g: ReturnType<typeof ready>, life = 5) => {
    const x = g.wavell.x + 2;
    g.sparkles.push({ x, y: g.line.sample(x) - 15, vx: 0, vy: 0, life, max: life, gold: false, p: 0 });
  };

  it('rings each sparkle of a chain one step higher, and starts over once the chain breaks', () => {
    const g = ready();
    const caught = vi.spyOn(sfx, 'caught');
    for (let i = 0; i < 3; i++) { near(g); g.tick(IDLE); }
    expect(caught.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
    run(g, DIFF.chainTime + 0.1);
    near(g);
    g.tick(IDLE);
    expect(caught.mock.lastCall![0]).toBe(1);
  });

  it('plays each note of a chain higher on the scale than the one before', async () => {
    const { catchPitch } = await vi.importActual<typeof import('../src/core/sfx')>('../src/core/sfx');
    const notes = [1, 2, 3, 4, 5, 6, 7, 8].map((c) => catchPitch(c));
    expect(notes[0]).toBeCloseTo(880);
    for (let i = 1; i < notes.length; i++) expect(notes[i]).toBeGreaterThan(notes[i - 1]);
    // In the yo scale too, and the eighth is an octave and more over the first.
    const yo = [1, 2, 3, 4, 5, 6].map((c) => catchPitch(c, [0, 2, 5, 7, 9]));
    expect(yo[5]).toBeCloseTo(1760);
  });

  it('twinkles a sparkle in, and out again when it runs out uncaught', () => {
    const g = ready();
    const twinkle = vi.spyOn(sfx, 'twinkle');
    (g as unknown as { addSparkle(x: number, below: boolean): void }).addSparkle(g.wavell.x + 60, false);
    expect(twinkle).toHaveBeenLastCalledWith(1);
    twinkle.mockClear();
    const s = g.sparkles[0];
    run(g, s.life + 0.1);
    expect(g.sparkles).not.toContain(s);
    expect(twinkle).toHaveBeenCalledWith(-1);
  });

  it('crackles with static through a Disturchin\'s warning, cut off with its rumble', () => {
    const g = ready();
    const cut = vi.fn();
    const crackle = vi.spyOn(sfx, 'static').mockReturnValue(cut);
    g.quiet = false;
    g.playTime = DIFF.urchinFrom + 1;
    g.level = 5;
    const clocks = g as unknown as { backClock: number; refluxClock: number; sineClock: number; urchinClock: number; wormClock: number; bubbleClock: number };
    for (let i = 0; i < STEPS_PER_SECOND * 2 && !g.urchins.length; i++) {
      clocks.urchinClock = 99;
      clocks.backClock = clocks.refluxClock = clocks.sineClock = clocks.wormClock = clocks.bubbleClock = -99;
      g.tick(IDLE);
    }
    const u = g.urchins[0];
    expect(u).toBeDefined();
    expect(crackle).toHaveBeenCalledTimes(1);
    expect(crackle.mock.lastCall![0]).toBeCloseTo(u.warn, 1);
    u.hush!();
    expect(cut).toHaveBeenCalled();
  });
});

describe('the Quake', () => {
  /** At this level, `left` seconds before its first quake is due, with no knot or Orca to get in the way. */
  const into = (g: ReturnType<typeof ready>, level: number, left: number) => {
    g.level = level;
    g.tick(IDLE);
    Object.assign(g, { quakeClock: DIFF.quakeAfter - left, rageClock: -1e6, orcaClock: -1e6 });
  };

  it('comes once a level from quakeLevel, twice from quakeTwice, never before', () => {
    const g = ready();
    expect(g.quakesIn(DIFF.quakeLevel - 1)).toBe(0);
    expect(g.quakesIn(DIFF.quakeLevel)).toBe(1);
    expect(g.quakesIn(DIFF.quakeTwice - 1)).toBe(1);
    expect(g.quakesIn(DIFF.quakeTwice)).toBe(2);
  });

  it('starts a while into the level', () => {
    const g = ready();
    g.quiet = false;
    into(g, DIFF.quakeLevel, 0.3);
    run(g, 0.2);
    expect(g.quake).toBeNull();
    run(g, 0.2);
    expect(g.quake).not.toBeNull();
  });

  it('never comes before quakeLevel', () => {
    const g = ready();
    g.quiet = false;
    into(g, DIFF.quakeLevel - 1, -5);
    run(g, 0.5);
    expect(g.quake).toBeNull();
  });

  it('waits while the end of the line is on the screen', () => {
    const g = ready();
    g.quiet = false;
    into(g, DIFF.quakeLevel, 0.1);
    g.endX = g.neon.camX + 20;
    run(g, 0.3);
    expect(g.quake).toBeNull();
  });

  it('closes in on him from both edges, wherever he goes, then turns the whole line into a saw at once, then settles', () => {
    const q = new Quake(0, 200, 300, 2, 2);
    q.update(1, 0);
    expect(q.fronts).toEqual([-100, 150]);
    q.update(0.5, 40);
    expect(q.fronts).toEqual([40 - 50, 40 + 75]);
    expect(q.harmful).toBe(false);
    q.update(0.6, 40);
    expect(q.state).toBe('saw');
    q.update(0.1, 40);
    expect(q.harmful).toBe(true);
    q.update(1.7, 40);
    expect(q.harmful).toBe(true);
    q.update(0.6, 40);
    expect(q.state).toBe('done');
    expect(q.harmful).toBe(false);
  });

  it('cuts him on the line as the fronts meet: one hit, no knockback, never a second', () => {
    const g = ready();
    g.wavell.size = 2;
    const x = g.wavell.x;
    g.startQuake();
    run(g, DIFF.quakeWarn - 0.05);
    expect(g.wavell.size).toBe(2);
    run(g, DIFF.quakeHold + 0.6);
    expect(g.wavell.alive).toBe(true);
    expect(g.wavell.size).toBe(1);
    expect(g.wavell.x).toBeCloseTo(x, 0);
  });

  it('kills him with no size left', () => {
    const g = ready();
    g.startQuake();
    run(g, DIFF.quakeWarn + 0.3);
    expect(g.wavell.alive).toBe(false);
  });

  it('can be floated over, high enough, before the fronts meet; a bubble too low bursts on the teeth', () => {
    const float = (at: number) => {
      const g = ready();
      g.startQuake();
      run(g, at);
      g.tick({ ...IDLE, upPressed: true });
      // Down to land as soon as the saw has gone back in.
      let cut = false;
      for (let i = 0; i < 8 * STEPS_PER_SECOND && g.wavell.alive && (g.quake || g.wavell.flying); i++) {
        cut ||= !!g.quake?.harmful;
        const land = cut && !g.quake?.harmful;
        g.tick({ ...IDLE, downPressed: land, down: land });
      }
      return g.wavell;
    };
    expect(float(DIFF.quakeWarn - 1).alive).toBe(true);
    expect(float(DIFF.quakeWarn - 0.05).alive).toBe(true);
    // Brought down onto the saw, the bubble bursts.
    const g = ready();
    g.startQuake();
    run(g, DIFF.quakeWarn - 1);
    g.tick({ ...IDLE, upPressed: true });
    run(g, 1.2);
    for (let i = 0; i < 1.5 * STEPS_PER_SECOND && g.wavell.alive; i++) g.tick({ ...IDLE, down: true });
    expect(g.wavell.death).toBe('pop');
    expect(g.quake?.harmful).toBe(true);
  });

  it('holds back every other spawn while it runs', () => {
    const g = ready();
    g.startQuake();
    expect((g as unknown as { canSpawn(): boolean }).canSpawn()).toBe(false);
  });
});
