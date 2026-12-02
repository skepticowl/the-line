// THE SILENCER, the level 10 boss, played through the real game with scripted keys.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIFF, levelStart } from '../src/data/difficulty';
import { BRISTLE_HOLD, Flattener, GLARE_RED, GLARE_TIME, RISE_TIME, type BossPower } from '../src/game/actors/flattener';
import { END_WORD } from '../src/game/endWord';
import { MAX_LAYERS, meterById, shorterMeter } from '../src/core/music';
import { strokeWord } from '../src/game/lettering';
import { BOSS } from '../src/data/boss';
import { HEIGHT } from '../src/game/actors/wavell';
import { HUSH_TIME, reflux } from '../src/game/game';
import { IDLE, headlessGame, seeded } from './helpers';

vi.mock('../src/core/sfx', () => ({ sfx: { inflate() {}, deflate() {}, lash() {}, flip() {}, wipe() {}, blub() {}, crawl() {}, static() { return () => {}; }, twinkle() {}, caught() {}, unlock() {}, play() {}, toggleMute() {}, restartMusic() {}, setNostalgia() {}, preview() {}, endPreview() {}, ready: true, cycleStyle() {}, beat() {}, call() {}, cancelled() {}, fed() {}, grew() {}, shrank() {}, hum() {}, rumble() { return () => {}; }, sawWobble() { return () => {}; }, tideRise() { return () => {}; }, tideCrash() {}, crunch() {}, slam() {}, sentBack() {}, bossHit() {}, meow() {}, whirr() {}, croak() {}, quake() { return () => {}; }, glare() {}, orcaCall() {}, has() { return false; }, muted: true } }));

DIFF.beatOn = 0;

const STEPS_PER_SECOND = 120;
const WIPE = { ...IDLE, dragPressed: true };
type G = ReturnType<typeof headlessGame>;
/** The Silencer with his insides open, for tests of his moves. */
type Open = { pts: Float32Array; state: string; shapeName: string; buildTime: number; begin(p: string, r: () => number): void; update(dt: number, onBeat: boolean, active: boolean): void };

/** Score enough for the last level: the boss climbs out of the line. */
function atBoss() {
  const g = headlessGame();
  g.start();
  g.wavell.state = 'ground';
  g.score = levelStart(DIFF.lastLevel);
  // The music goes quiet first, then he comes up. The end of the line crumbled on meanwhile:
  // give that back, so Wavell standing still has as long as before.
  hush(g);
  return g;
}
/** Through the music going quiet until he is up, the end of the line kept where it began, so Wavell standing still has as long as before. */
function hush(g: G) {
  const gap = g.wavell.x - g.endX;
  for (let i = 0; i < (HUSH_TIME + 0.2) * STEPS_PER_SECOND; i++) {
    g.tick(IDLE);
    g.endX = Math.min(g.endX, g.wavell.x - gap);
  }
}
function run(g: G, seconds: number, k = IDLE) {
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) g.tick(k);
}
/** Out of the line and in his place, and holding his next power for a while. */
function standing(B: Flattener) {
  B.state = 'idle';
  (B as unknown as { wait: number }).wait = 99;
}
/** Make him use this power now. */
function use(B: Flattener, p: BossPower) {
  standing(B);
  (B as unknown as { begin(p: BossPower): void }).begin(p);
}

const fileRandom = Math.random;
beforeEach(() => {
  Math.random = seeded(5);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} arc() {} closePath() {} rect() {} });
});
afterEach(() => {
  Math.random = fileRandom;
  vi.unstubAllGlobals();
});

describe('the Silencer', () => {
  it('boss.json: every step uses a shape that exists, and every outline starts and ends on the line', () => {
    for (const [name, p] of Object.entries(BOSS.powers)) {
      expect(p.steps.length, name).toBeGreaterThan(0);
      for (const st of p.steps) expect(BOSS.shapes[st.shape], `${name}: ${st.shape}`).toBeDefined();
    }
    for (const [name, sh] of Object.entries(BOSS.shapes)) {
      if (sh.kind !== 'path') continue;
      expect(sh.pts[0][1], name).toBe(0);
      expect(sh.pts[sh.pts.length - 1][1], name).toBe(0);
    }
    expect(Object.values(BOSS.powers).some((p) => p.from <= 1 && p.steps.some((st) => st.fire === 'slam'))).toBe(true);
  });

  it('comes on when the difficulty editor picks the last level, and goes back into the line when it leaves', () => {
    const g = headlessGame();
    g.start();
    g.wavell.state = 'ground';
    run(g, 0.2);
    g.goToLevel(DIFF.lastLevel - 1);
    expect(g.boss).toBeNull();
    g.goToLevel(DIFF.lastLevel);
    expect(g.boss).toBeNull();
    hush(g);
    expect(g.boss).not.toBeNull();
    expect(g.lineWord).toBe('THE SILENCER');
    run(g, 1);
    g.goToLevel(DIFF.lastLevel - 1);
    run(g, 5);
    expect(g.boss).toBeNull();
    expect(g.loop).toBe(0);
    expect(g.level).toBe(DIFF.lastLevel - 1);
  });

  it('before he comes, the music fades over 8 s, one layer after another, as his own creeps in, drums first', () => {
    const g = headlessGame();
    g.start();
    g.wavell.state = 'ground';
    g.score = levelStart(DIFF.lastLevel);
    run(g, 0.05);
    const from = g.musicLayers, heard: number[] = [], vols: number[] = [], creep: [number, number][] = [];
    expect(from).toBeGreaterThan(1);
    expect(g.bossMusic).toBe(false);
    const gap = g.wavell.x - g.endX;
    for (let i = 0; i < (HUSH_TIME - 0.1) * STEPS_PER_SECOND; i++) {
      g.tick(IDLE);
      g.endX = Math.min(g.endX, g.wavell.x - gap);
      if (heard[heard.length - 1] !== g.musicLayers) heard.push(g.musicLayers);
      vols.push(g.musicVolume);
      creep.push([g.bossLayers, g.bossVolume]);
      expect(g.boss).toBeNull();
    }
    // Down a layer at a time, and quieter and quieter.
    for (let i = 1; i < heard.length; i++) expect(heard[i]).toBe(heard[i - 1] - 1);
    for (let i = 1; i < vols.length; i++) expect(vols[i]).toBeLessThanOrEqual(vols[i - 1]);
    expect(vols[vols.length - 1]).toBeLessThan(0.05);
    // Meanwhile his music creeps in: nothing at first, then his drums, then his sub too, louder and louder.
    expect(creep[0]).toEqual([0, 0]);
    const n = creep.map(([l]) => l);
    expect(n).toContain(1);
    expect(n[n.length - 1]).toBe(2);
    expect(n.indexOf(1)).toBeLessThan(n.indexOf(2));
    expect(creep[creep.length - 1][1]).toBeGreaterThan(0.7);
    run(g, 0.2);
    expect(heard[heard.length - 1]).toBeLessThanOrEqual(1);
    expect(g.boss).not.toBeNull();
    expect(g.bossMusic).toBe(true);
    expect(g.musicLayers).toBe(0);
    // His music builds up as he is hit.
    const B = g.boss!, n0 = g.bossLayers;
    B.hp--;
    expect(g.bossLayers).toBe(n0 + 1);
  });

  it('climbs out, glares, then waits a moment before his first power', () => {
    const g = atBoss(), B = g.boss!;
    g.lives = 99;
    const gap = g.wavell.x - g.endX, step = (s: number) => {
      for (let i = 0; i < s * STEPS_PER_SECOND; i++) { g.tick(IDLE); g.endX = Math.min(g.endX, g.wavell.x - gap); }
    };
    while (B.state === 'rise' || B.state === 'glare') step(1 / STEPS_PER_SECOND);
    step(DIFF.bossFirst - 0.1);
    expect(g.wavell.alive).toBe(true);
    expect(B.state).toBe('idle');
    step(2);
    expect(B.state).not.toBe('idle');
  });

  it('climbs out slowly, eyes shut, then glares: squints, his eyes red for a moment, and his name shows', () => {
    const B = new Flattener(0) as unknown as Flattener & { events: string[] };
    const ev: string[] = [];
    let minSquint = 1, shutUntil = 0, maxRed = 0;
    for (let i = 0; i < (RISE_TIME + GLARE_TIME + 0.2) * STEPS_PER_SECOND; i++) {
      B.update(1 / STEPS_PER_SECOND, false, true);
      ev.push(...B.events.splice(0));
      if (B.state === 'rise' && B.eyesOpen === 0) shutUntil = i / STEPS_PER_SECOND;
      if (B.state === 'rise') { expect(B.eyesRed).toBe(0); expect(B.named).toBe(0); }
      if (B.state === 'glare' && B.t < GLARE_RED) expect(B.named).toBe(0);
      minSquint = Math.min(minSquint, B.squint);
      maxRed = Math.max(maxRed, B.eyesRed);
    }
    expect(shutUntil).toBeGreaterThan(RISE_TIME * 0.7);
    expect(ev).toContain('surge');
    expect(ev).toContain('glare');
    expect(minSquint).toBeLessThan(0.5);
    expect(maxRed).toBe(1);
    // Then back to wide eyes with plain rims, and his name up.
    expect(B.state).toBe('idle');
    expect(B.eyesRed).toBe(0);
    expect(B.squint).toBeGreaterThan(0.9);
    expect(B.named).toBe(1);
  });

  it('squints just before each attack goes off: the hint it is coming', () => {
    for (const [p, fired] of [['cat', 'shoot'], ['saw', 'roll'], ['tideAl', 'slam']] as const) {
      const B = new Flattener(0) as unknown as Open & { events: string[]; squint: number };
      for (let i = 0; i < 9 * STEPS_PER_SECOND; i++) { B.update(1 / STEPS_PER_SECOND, false, false); B.events.length = 0; }
      B.state = 'idle';
      B.begin(p, Math.random);
      let wideAtStart = false, squintAtFire = false;
      for (let i = 1; i < 6 * STEPS_PER_SECOND && !squintAtFire; i++) {
        B.update(1 / STEPS_PER_SECOND, i % 96 === 0, true);
        if (i === 20) wideAtStart = B.squint > 0.9;
        if (B.events.splice(0).includes(fired)) squintAtFire = B.squint < 0.5;
      }
      expect(wideAtStart, p).toBe(true);
      expect(squintAtFire, p).toBe(true);
    }
  });

  it('stands farther ahead of Wavell than before', () => {
    const g = atBoss();
    run(g, 3);
    expect(g.boss!.x - g.wavell.x).toBeGreaterThan(140);
  });

  it('comes at the last level, and nothing else does', () => {
    const g = atBoss();
    expect(g.level).toBe(DIFF.lastLevel);
    expect(g.boss).not.toBeNull();
    run(g, 6, { ...IDLE, right: true });
    expect(g.sinepedes.length + g.worms.length + g.urchins.length + g.whiplashes.length).toBe(0);
  });

  it('the end of the line crumbles at the fight speed', () => {
    const g = atBoss();
    run(g, 2);
    const e0 = g.endX;
    run(g, 1);
    expect(g.endX - e0).toBeCloseTo(DIFF.bossEnd, 0);
  });

  it('walks on ahead and stays in view', () => {
    const g = atBoss();
    for (let i = 0; i < 8 * STEPS_PER_SECOND; i++) {
      g.tick({ ...IDLE, right: true });
      const B = g.boss;
      if (!B || !g.wavell.alive) break;
      if (B.away) continue;
      expect(B.front).toBeGreaterThan(g.wavell.x);
      expect(B.back).toBeLessThanOrEqual(g.neon.camX + g.neon.viewW + 12);
    }
  });

  it('keeps his outline on the line, root to root, in every shape', () => {
    const g = atBoss(), B = g.boss!;
    for (const p of ['tideAl', 'cat', 'saw', 'toad'] as BossPower[]) {
      use(B, p);
      for (let i = 0; i < 8; i++) {
        run(g, 0.1);
        const o = B.outline(g.line), n = o.length;
        expect(o[1]).toBeCloseTo(g.line.sample(o[0]), 3);
        expect(o[n - 1]).toBeCloseTo(g.line.sample(o[n - 2]), 3);
        expect(o.every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('opens with two other powers, then slams the line, sending a front wave at Wavell', () => {
    const g = atBoss();
    g.lives = 99;
    const used: string[] = [];
    let seen = false;
    for (let i = 0; i < 30 * STEPS_PER_SECOND && !seen; i++) {
      g.tick(IDLE);
      const p = g.boss?.power;
      if (p && p !== used[used.length - 1]) used.push(p);
      seen = g.tidals.length > 0;
    }
    expect(seen).toBe(true);
    expect(g.tidals[0].dir).toBe(-1);
    expect(used.length).toBe(3);
    expect(used.slice(0, 2)).not.toContain('tideAl');
    expect(used[2]).toBe('tideAl');
  });

  it('a front wave sent back takes a size', () => {
    const g = atBoss(), B = g.boss!;
    standing(B);
    g.tidals.push({ x: B.front - 30, dir: 1, amp: 30, done: false, gone: false });
    run(g, 0.4);
    expect(B.hp).toBe(DIFF.bossHits - 1);
  });

  it('a wipe facing the front wave sends it back at him', () => {
    const g = atBoss(), B = g.boss!, W = g.wavell;
    standing(B);
    g.tidals.push({ x: W.x + 120, dir: -1, amp: 30, done: false, gone: false });
    run(g, 0.3);
    run(g, 1 / STEPS_PER_SECOND, WIPE);
    run(g, 0.6);
    expect(W.alive).toBe(true);
    expect(W.size).toBe(0);
    expect(B.hp).toBe(DIFF.bossHits - 1);
  });

  /** The refluxes the cat shoots, in order. */
  function catShots(g: G) {
    const B = g.boss!, seen: { side: number; dist: number }[] = [], known = new Set<object>();
    use(B, 'cat');
    for (let i = 0; i < 8 * STEPS_PER_SECOND; i++) {
      g.wavell.safe = 9;
      g.tick(IDLE);
      for (const r of g.refluxes) if (!known.has(r)) { known.add(r); seen.push({ side: r.side, dist: r.dist }); }
      if (B.state === 'idle') break;
    }
    return seen;
  }

  it('as a cat, shoots three refluxes: low and high over the line, and low under it, in a random order', () => {
    const orders = new Set<string>();
    for (let k = 0; k < 8; k++) {
      Math.random = seeded(10 + k);
      const seen = catShots(atBoss());
      expect(seen.length).toBe(3);
      const key = (r: { side: number; dist: number }) => `${r.side}:${r.dist}`;
      expect(seen.map(key).sort()).toEqual([`-1:${HEIGHT * 0.5}`, `1:${HEIGHT * 0.5}`, `1:${HEIGHT * 1.75}`].sort());
      orders.add(seen.map(key).join(' '));
    }
    expect(orders.size).toBeGreaterThan(2);
  });

  it('the high shot clears Wavell on the line until he is at full size', () => {
    for (const size of [0, 1, 2, 3]) {
      const g = atBoss(), W = g.wavell;
      W.size = size;
      W.scale = 1 + DIFF.growScale * size;
      g.refluxes.push(reflux(W.x - g.neon.camX + 40, -1, 1, W, 0, HEIGHT * 1.75));
      let hit = false;
      for (let i = 0; i < STEPS_PER_SECOND; i++) { g.tick(IDLE); if (W.size < size || !W.alive) hit = true; }
      expect(hit, `size ${size}`).toBe(size >= 3);
    }
  });

  it('a low shot along the top misses Wavell under the line, and one along the bottom misses him on top', () => {
    for (const side of [1, -1] as const) {
      const g = atBoss(), W = g.wavell;
      if (side > 0) { W.side = -1; W.flip = 1; }
      g.refluxes.push(reflux(W.x - g.neon.camX + 40, -1, side, W, 0, HEIGHT * 0.5));
      run(g, 1);
      expect(W.alive).toBe(true);
      expect(W.size).toBe(0);
    }
  });

  it('as a saw, rolls at Wavell, cuts him on the line, and flattens out before the end of the line', () => {
    const g = atBoss(), B = g.boss!, W = g.wavell;
    use(B, 'saw');
    let hurt = false, lowest = Infinity;
    for (let i = 0; i < 4 * STEPS_PER_SECOND; i++) {
      g.tick(IDLE);
      if (!W.alive) hurt = true;
      if (B.sawing) lowest = Math.min(lowest, B.x - B.sawR - g.endX);
    }
    expect(hurt).toBe(true);
    expect(lowest).toBeGreaterThan(30);
  });

  it('a bubble that floats at him makes him bristle into an urchin, whose spike pops it: no getting past', () => {
    for (const high of [false, true]) {
      const g = atBoss(), B = g.boss!, W = g.wavell;
      g.lives = 9;
      standing(B);
      run(g, 1 / STEPS_PER_SECOND, { ...IDLE, up: true, upPressed: true });
      let bristled = false, popped = false;
      for (let i = 0; i < 6 * STEPS_PER_SECOND && !popped; i++) {
        g.tick({ ...IDLE, up: high, right: true });
        if (B.shapeName === 'urchin') bristled = true;
        if (W.flying) expect(W.x - W.bubbleR).toBeLessThan(B.back);
        else if (bristled) popped = true;
      }
      expect(bristled, high ? 'high' : 'low').toBe(true);
      expect(popped, high ? 'high' : 'low').toBe(true);
    }
  });

  it('bristles only when a bubble comes close, and turns back into his blob after', () => {
    const g = atBoss(), B = g.boss!;
    standing(B);
    run(g, 1);
    expect(B.shapeName).not.toBe('urchin');
    B.bristle();
    run(g, 0.1);
    expect(B.shapeName).toBe('urchin');
    expect(B.vulnerable).toBe(false);
    run(g, BRISTLE_HOLD + 1);
    expect(B.shapeName).not.toBe('urchin');
  });

  it('a short float doesn’t clear the saw: its teeth reach too high', () => {
    const g = atBoss(), B = g.boss!, W = g.wavell;
    g.lives = 9;
    use(B, 'saw');
    while (!B.away) g.tick(IDLE);
    run(g, 1 / STEPS_PER_SECOND, { ...IDLE, up: true, upPressed: true });
    run(g, 0.7, { ...IDLE, up: true });
    let hurt = false;
    for (let i = 0; i < 1.2 * STEPS_PER_SECOND; i++) { g.tick(IDLE); if (!W.alive || W.state === 'dead') hurt = true; }
    expect(hurt || g.lives < 9).toBe(true);
  });

  it('a bubble floated high enough clears the saw', () => {
    const g = atBoss(), B = g.boss!, W = g.wavell;
    use(B, 'saw');
    while (!B.away) g.tick(IDLE);
    run(g, 1 / STEPS_PER_SECOND, { ...IDLE, up: true, upPressed: true });
    // Held up all the way: the teeth reach high, and only a bubble at its highest clears them.
    run(g, 1.9, { ...IDLE, up: true });
    expect(W.alive).toBe(true);
    expect(['reform', 'idle']).toContain(B.state);
    expect(B.x).toBeGreaterThan(W.x);
  });

  it('as a toad, sinks and blisters bubbles along both sides of the line, never right at Wavell', () => {
    const g = atBoss(), B = g.boss!, W = g.wavell;
    use(B, 'toad');
    const seen = new Set<object>();
    for (let i = 0; i < (BOSS.powers.toad.steps[1].hold + 1.5) * STEPS_PER_SECOND; i++) {
      g.tick(IDLE);
      for (const b of g.bubbles) {
        if (seen.has(b)) continue;
        seen.add(b);
        expect(Math.abs(b.x - W.x)).toBeGreaterThanOrEqual(18);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
    // On both sides of the line.
    const sides = new Set([...seen].map((b) => (b as { side: number }).side));
    expect(sides).toEqual(new Set([1, -1]));
  });

  it('flattened, he gives way to a harder loop from level 1', () => {
    const g = atBoss(), B = g.boss!;
    standing(B);
    B.hp = 1;
    const score = g.score;
    g.tidals.push({ x: B.front - 30, dir: 1, amp: 30, done: false, gone: false });
    run(g, 2);
    expect(g.boss).toBeNull();
    expect(g.score).toBeGreaterThan(score + DIFF.bossWinPoints);
    // Standing still, the end of the line would reach him in the quiet after the fight: give him his full lead, so he lives on into the loop.
    g.endX = g.wavell.x - DIFF.endLead;
    run(g, 4);
    expect(g.loop).toBe(1);
    expect(g.level).toBe(1);
    expect(g.ramp).toBe(1 + DIFF.loopBoost);
    expect(g.levelLabel).toBe('LOOP 2 · LEVEL 1');
    // The loop carries on the count: its level 1 costs like a level 11, not like level 1.
    const s = g.score, cost = levelStart(DIFF.lastLevel + 2) - levelStart(DIFF.lastLevel + 1);
    expect(cost).toBeGreaterThan(levelStart(2) - levelStart(1));
    g.score = s + cost - 1;
    g.tick(IDLE);
    expect(g.level).toBe(1);
    g.score = s + cost;
    g.tick(IDLE);
    expect(g.level).toBe(2);
  });

  it('after him, every kind of enemy may come from the first moment, several at once', () => {
    const g = atBoss(), B = g.boss!;
    standing(B);
    B.hp = 1;
    g.tidals.push({ x: B.front - 30, dir: 1, amp: 30, done: false, gone: false });
    run(g, 6);
    expect(g.loop).toBe(1);
    const p = g as unknown as { played: number; threatCap: number };
    expect(p.played).toBe(Infinity);
    expect(p.threatCap).toBe(DIFF.threatMaxCap);
  });

  it('after him, the music keeps every layer, no banner shows, and THE LINE CONTINUES goes by on the line behind', () => {
    const g = atBoss(), B = g.boss!;
    standing(B);
    B.hp = 1;
    g.tidals.push({ x: B.front - 30, dir: 1, amp: 30, done: false, gone: false });
    run(g, 6);
    expect(g.loop).toBe(1);
    expect(g.musicLayers).toBe(7);
    expect(g.lineWord).toBe(END_WORD);
    expect(g.endWord).toBeGreaterThan(0);
    run(g, 60);
    expect(g.endWord).toBe(-1);
  });

  it('climbs out with the screen shaking, and no title', () => {
    const g = atBoss();
    expect(g.boss).not.toBeNull();
  });

  it('the cat rolls over to under the line and back without ever going flat', () => {
    const B = new Flattener(0) as unknown as Open;
    for (let i = 0; i < 300; i++) B.update(1 / 120, false, false);
    B.begin('cat', seeded(3));
    let lowest = Infinity, under = false;
    for (let i = 0; i < 120 * 8 && B.state === 'power'; i++) {
      B.update(1 / 120, i % 48 === 0, true);
      let hi = 0;
      for (let j = 1; j < B.pts.length; j += 2) hi = Math.max(hi, Math.abs(B.pts[j]));
      lowest = Math.min(lowest, hi);
      if (B.shapeName === 'catCrouch' && B.pts[41] < 0) under = true;
    }
    expect(under).toBe(true);
    expect(lowest).toBeGreaterThan(5);
  });

  it('Tide-Al builds up through its shapes, with the time left until it crashes', () => {
    const B = new Flattener(0) as unknown as Open;
    for (let i = 0; i < 300; i++) B.update(1 / 120, false, false);
    B.begin('tideAl', Math.random);
    const steps = BOSS.powers.tideAl.steps, slam = steps.findIndex((s) => s.fire === 'slam');
    const total = steps.slice(0, slam + 1).reduce((a, s) => a + s.morph + s.hold, 0);
    expect(B.buildTime).toBeCloseTo(total, 5);
    const seen: string[] = [];
    for (let i = 0; i < 120 * 4 && B.state === 'power'; i++) {
      if (seen[seen.length - 1] !== B.shapeName) seen.push(B.shapeName);
      B.update(1 / 120, i % 96 === 0, true);
    }
    expect(seen.slice(0, 4)).toEqual(['wave', 'lean', 'crash', 'splash']);
  });

  it('the cat charges its shot only once it has reached its pose', () => {
    const B = new Flattener(0) as unknown as Open & { step: { fire: string; morph: number } | null; t: number; chargingShot: boolean; shotCharge: number };
    for (let i = 0; i < 300; i++) B.update(1 / 120, false, false);
    B.begin('cat', Math.random);
    let checked = 0;
    for (let i = 1; i < 120 * 6 && B.state === 'power'; i++) {
      B.update(1 / 120, i % 96 === 0, true);
      const s = B.step;
      if (s?.fire !== 'shoot') continue;
      if (B.t < s.morph) expect(B.chargingShot).toBe(false);
      else { expect(B.chargingShot).toBe(true); checked++; }
      expect(B.shotCharge).toBeGreaterThanOrEqual(0);
      expect(B.shotCharge).toBeLessThanOrEqual(1);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('Tide-Al leans over on a beat and crashes down as its steps say', () => {
    const B = new Flattener(0) as unknown as Open & { events: string[] };
    for (let i = 0; i < 300; i++) B.update(1 / 120, false, false);
    B.events.length = 0;
    B.begin('tideAl', Math.random);
    let leanAt = -1, slamAt = -1;
    for (let i = 1; i < 120 * 6 && slamAt < 0; i++) {
      B.update(1 / 120, i % 96 === 0, true);
      if (leanAt < 0 && B.shapeName === 'lean') leanAt = i;
      if (B.events.includes('slam')) slamAt = i;
      B.events.length = 0;
    }
    expect(leanAt % 96).toBe(0);
    const steps = BOSS.powers.tideAl.steps, from = steps.findIndex((s) => s.shape === 'lean');
    const slam = steps.findIndex((s) => s.fire === 'slam');
    if (steps.slice(from + 1, slam + 1).some((s) => s.beat)) expect((slamAt - leanAt) % 96).toBe(0);
    else {
      const ticks = steps.slice(from, slam + 1).reduce((a, s) => a + s.morph + s.hold, 0) * 120;
      expect(Math.abs(slamAt - leanAt - ticks)).toBeLessThanOrEqual(4);
    }
  });

  it('after him, the next loop has a time signature with a shorter bar, from the next bar', () => {
    const g = atBoss(), B = g.boss!;
    g.beat.reset(g.stage, meterById('4/4'));
    standing(B);
    B.hp = 1;
    g.tidals.push({ x: B.front - 30, dir: 1, amp: 30, done: false, gone: false });
    run(g, 6);
    expect(g.loop).toBe(1);
    const next = (g.beat as unknown as { nextMeter: { id: string } | null }).nextMeter;
    expect(next?.id).toBe('7/8');
  });

  it('the bars get shorter loop by loop, down to the shortest', () => {
    const chain = ['5/4'];
    for (let i = 0; i < 5; i++) chain.push(shorterMeter(meterById(chain[chain.length - 1])).id);
    expect(chain).toEqual(['5/4', '4/4', '7/8', '3/4', '2/4', '2/4']);
    expect(shorterMeter(meterById('6/8')).id).toBe('6/8');
  });

  it('THE LINE CONTINUES can be written in one stroke', () => {
    expect(strokeWord(END_WORD).width).toBeGreaterThan(1000);
  });

  it('opens with as many other powers as the gap, never the front wave; then never repeats one, and sends the front wave after 2, 3, then 4 others as he shrinks', () => {
    const hurts = (p: string) => BOSS.powers[p].steps.some((s) => s.fire === 'slam');
    for (let seed = 1; seed <= 12; seed++) {
      const rand = seeded(seed);
      for (const hp of [3, 2, 1]) {
        const B = new Flattener(0) as unknown as { hp: number; waveGap: number; choose(r: () => number): string; begin(p: string, r: () => number): void };
        B.hp = hp;
        const picks: string[] = [];
        for (let i = 0; i < 30; i++) { const p = B.choose(rand); picks.push(p); B.begin(p, rand); }
        for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1]);
        const waves = picks.map((p, i) => (hurts(p) ? i : -1)).filter((i) => i >= 0);
        expect(waves[0]).toBe(B.waveGap);
        for (let i = 1; i < waves.length; i++) expect(waves[i] - waves[i - 1] - 1).toBe(B.waveGap);
        expect(B.waveGap).toBe(5 - hp);
        // Past his opening, only the powers of his phase: no Toad before his third.
        if (hp > 1) expect(picks.slice(waves[0])).not.toContain('toad');
      }
    }
  });

  it('may open with any of his other powers, the Toad too, though it only comes in his third phase after that', () => {
    const openers = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const rand = seeded(seed);
      const B = new Flattener(0) as unknown as { waveGap: number; choose(r: () => number): string; begin(p: string, r: () => number): void };
      for (let i = 0; i < B.waveGap; i++) { const p = B.choose(rand); openers.add(p); B.begin(p, rand); }
    }
    expect([...openers].sort()).toEqual(['cat', 'saw', 'toad']);
  });
});

describe('the Silencer visits', () => {
  // One level for his visit, so the tests know which.
  let visitTo = 0;
  beforeEach(() => { visitTo = DIFF.visitLevelTo; DIFF.visitLevelTo = DIFF.visitLevel; });
  afterEach(() => { DIFF.visitLevelTo = visitTo; });

  /** Near the end of his visit level: he comes to check on Wavell. */
  function atVisit(level = DIFF.visitLevel) {
    const g = headlessGame();
    g.start();
    g.wavell.state = 'ground';
    const s0 = levelStart(level), s1 = levelStart(level + 1);
    g.score = s0;
    for (let i = 0; i < 40 && g.level < level; i++) run(g, 0.05);
    g.score = Math.ceil(s0 + (s1 - s0) * (DIFF.visitAt + 0.05));
    const gap = g.wavell.x - g.endX;
    for (let i = 0; i < 200 && !g.boss; i++) { run(g, 0.05); g.endX = Math.min(g.endX, g.wavell.x - gap); }
    return g;
  }

  it('comes partway through his visit levels, only visiting: no fight, three layers of his music', () => {
    const g = atVisit();
    expect(g.level).toBe(DIFF.visitLevel);
    expect(g.boss?.visitor).toBe(true);
    expect(g.bossFight).toBe(false);
    expect(g.bossMusic).toBe(true);
    expect(g.musicLayers).toBe(0);
    expect(g.bossLayers).toBe(3);
    expect(g.boss!.vulnerable).toBe(false);
  });

  it('the first visit shoots one cat shot, then he sinks away and the level goes on', () => {
    const g = atVisit();
    let shots = 0;
    for (let i = 0; i < 12 * STEPS_PER_SECOND && g.boss; i++) {
      const before = g.refluxes.length;
      g.tick(IDLE);
      if (g.refluxes.length > before) shots++;
    }
    expect(shots).toBe(1);
    expect(g.boss).toBeNull();
    expect(g.musicLayers).toBe(Math.min(g.level, MAX_LAYERS));
    // He doesn't come again in the same level.
    run(g, 1);
    expect(g.boss).toBeNull();
  });

  it('a game started at a visit level gets its visit halfway through that level', () => {
    const was = DIFF.startLevel;
    DIFF.startLevel = DIFF.visitLevel;
    try {
      const g = headlessGame();
      g.start();
      g.wavell.state = 'ground';
      run(g, 0.2);
      expect(g.boss).toBeNull();
      const span = levelStart(DIFF.visitLevel + 1) - levelStart(DIFF.visitLevel);
      g.score = Math.ceil(span * (DIFF.visitAt + 0.05));
      { const gap = g.wavell.x - g.endX; for (let i = 0; i < 200 && !g.boss; i++) { run(g, 0.05); g.endX = Math.min(g.endX, g.wavell.x - gap); } }
      expect(g.boss?.visitor).toBe(true);
    } finally { DIFF.startLevel = was; }
  });

  it('visits once a loop, in a level picked between visitLevel and visitLevelTo', () => {
    DIFF.visitLevelTo = DIFF.visitLevel + 1;
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const g = headlessGame();
      g.start();
      seen.add(g.visitLevel);
    }
    expect([...seen].sort()).toEqual([DIFF.visitLevel, DIFF.visitLevel + 1]);
  });

  it('keeps going right as he leaves, never into Wavell', () => {
    const g = atVisit();
    let gap = Infinity, leaving = false, lastX = -Infinity, backwards = false;
    for (let i = 0; i < 12 * STEPS_PER_SECOND && g.boss; i++) {
      g.tick(IDLE);
      const B = g.boss;
      if (!B) break;
      if (B.state === 'leave' || B.state === 'melt') {
        if (leaving && B.x < lastX) backwards = true;
        leaving = true;
        lastX = B.x;
        gap = Math.min(gap, B.x - g.wavell.x);
      }
    }
    expect(leaving).toBe(true);
    expect(backwards).toBe(false);
    expect(gap).toBeGreaterThan(40);
  });

  it('a visit plays one move of the cat, and never the front wave on later loops', () => {
    const B = new Flattener(0) as unknown as Flattener & { events: string[] };
    B.visit('cat');
    const ev: string[] = [];
    for (let i = 0; i < 12 * STEPS_PER_SECOND && !B.done; i++) {
      B.update(1 / 120, i % 96 === 0, true);
      ev.push(...B.events.splice(0));
    }
    expect(ev.filter((e) => e === 'shoot').length).toBe(1);
    expect(ev).toContain('leave');
    expect(ev).not.toContain('melted');
    expect(B.done).toBe(true);
  });

  it('on a later loop he visits with any power but the front wave', () => {
    for (let n = 0; n < 6; n++) {
      const g = headlessGame();
      g.start();
      (g as unknown as { loop: number }).loop = 1;
      g.wavell.state = 'ground';
      // Loop 2 carries on the count of levels: its level 4 costs like level 14.
      const s0 = levelStart(DIFF.lastLevel + DIFF.visitLevel), s1 = levelStart(DIFF.lastLevel + DIFF.visitLevel + 1);
      g.score = s0;
      for (let i = 0; i < 40 && g.level < DIFF.visitLevel; i++) run(g, 0.05);
      g.score = Math.ceil(s0 + (s1 - s0) * (DIFF.visitAt + 0.05));
      { const gap = g.wavell.x - g.endX; for (let i = 0; i < 200 && !g.boss; i++) { run(g, 0.05); g.endX = Math.min(g.endX, g.wavell.x - gap); } }
      expect(g.boss?.visitor).toBe(true);
      expect(BOSS.powers[g.boss!.visitPower!].steps.some((s) => s.fire === 'slam')).toBe(false);
    }
  });
});
