// The numbers that make the game hard: how fast the end of the line crumbles in, how
// often and how fast enemies come, and how all that ramps up level by level. The
// difficulty editor (difficulty.html) changes them while the game runs and saves them
// into difficulty.json; the game reads them live from DIFF.
//
// A ramp is three knobs: its value at level 1 (`x`), what each level adds (`xPer`,
// negative to go down) and the limit it stops at (`xCap`). Read it with at('x', level).

import saved from './difficulty.json';

interface Knob { group: string; label: string; min: number; max: number; step: number; def: number }

const knob = (group: string, label: string, def: number, min: number, max: number, step: number): Knob =>
  ({ group, label, def, min, max, step });

export const DIFF_KNOBS = {
  endSpeed: knob('End of the line', 'Crumble speed at level 1 (u/s)', 78, 0, 200, 1),
  endSpeedPer: knob('End of the line', '… added per level', 4, 0, 30, 0.5),
  endSpeedCap: knob('End of the line', '… at most', 96, 0, 300, 1),
  endLead: knob('End of the line', 'Most lead he can build up (u)', 240, 40, 600, 5),
  endGrace: knob('End of the line', 'Pause after (re)spawning (s)', 1.6, 0, 6, 0.1),

  soloUntil: knob('One at a time', 'One threat at a time up to level', 3, 0, 30, 1),
  soloGap: knob('One at a time', 'Clear line between threats (s)', 1, 0, 6, 0.1),
  threatMax: knob('One at a time', 'After that, threats at once at level 1 (rounded down)', 2, 1, 10, 1),
  threatMaxPer: knob('One at a time', '… added per level', 0.1, 0, 2, 0.05),
  threatMaxCap: knob('One at a time', '… at most', 4, 1, 10, 1),
  spawnGap: knob('One at a time', 'Least time between two threats coming in (s)', 0.8, 0, 4, 0.05),

  sineSpeed: knob('Sinepede', 'Speed at level 1 (u/s)', 90, 20, 250, 1),
  sineSpeedPer: knob('Sinepede', '… added per level', 0, 0, 30, 0.5),
  sineSpeedCap: knob('Sinepede', '… at most', 250, 20, 400, 1),
  sineEvery: knob('Sinepede', 'One every (s) at level 1', 4.25, 0.5, 15, 0.05),
  sineEveryPer: knob('Sinepede', '… change per level', -0.35, -2, 2, 0.05),
  sineEveryCap: knob('Sinepede', '… limit', 1.8, 0.3, 15, 0.05),
  sineFirst: knob('Sinepede', 'First one after (s)', 1.75, 0, 15, 0.05),
  sineLevel: knob('Sinepede', 'Comes from level', 2, 1, 30, 1),
  sineIdle: knob('Sinepede', 'Clock rate when not walking on', 0.4, 0, 1, 0.05),
  sineSegs: knob('Sinepede', 'Segments at level 1', 1, 1, 8, 1),
  sineSegsPer: knob('Sinepede', '… added per level (rounded down)', 0.5, 0, 3, 0.25),
  sineSegsCap: knob('Sinepede', '… at most', 6, 1, 12, 1),
  sineSetBack: knob('Sinepede', 'Right attack: what is left of it is set back (knockback)', 150, 0, 1000, 10),
  sineMaxSegs: knob('Sinepede', 'Most it can grow to with wrong attacks', 8, 1, 16, 1),

  urchinEvery: knob('Disturchin', 'One every (s) at level 1', 7, 1, 30, 0.25),
  urchinEveryPer: knob('Disturchin', '… change per level', -0.4, -3, 3, 0.05),
  urchinEveryCap: knob('Disturchin', '… limit', 3.5, 0.5, 30, 0.25),
  urchinWarn: knob('Disturchin', 'Warning: the line vibrates (s) at level 1', 1.6, 0.1, 3, 0.05),
  urchinWarnPer: knob('Disturchin', '… change per level', -0.1, -0.5, 0.5, 0.01),
  urchinWarnCap: knob('Disturchin', '… limit', 0.8, 0.1, 3, 0.05),
  urchinAhead: knob('Disturchin', 'Comes up this far ahead of him (u) at level 1', 185, 40, 300, 1),
  urchinAheadPer: knob('Disturchin', '… change per level', -8, -40, 40, 1),
  urchinAheadCap: knob('Disturchin', '… limit', 110, 40, 300, 1),
  urchinHold: knob('Disturchin', 'Spikes stay out (s)', 1, 0.1, 4, 0.05),
  urchinFrom: knob('Disturchin', 'First after (s of play)', 14, 0, 120, 1),
  urchinKnock: knob('Disturchin', 'Wiped: knockback', 250, 0, 1000, 10),
  urchinBounce: knob('Disturchin', 'Walked into: throws him back (knockback)', 300, 0, 1000, 10),
  urchinRenew: knob('Disturchin', 'Wiped: spikes stay out this much longer (s)', 0.5, 0, 3, 0.05),

  wormSpeed: knob('Worm', 'Speed at level 1 (u/s)', 70, 10, 200, 1),
  wormSpeedPer: knob('Worm', '… added per level', 0, 0, 30, 0.5),
  wormSpeedCap: knob('Worm', '… at most', 200, 10, 400, 1),
  wormEvery: knob('Worm', 'One every (s) at level 1', 6.6, 0.5, 20, 0.05),
  wormEveryPer: knob('Worm', '… change per level', -0.4, -2, 2, 0.05),
  wormEveryCap: knob('Worm', '… limit', 2.6, 0.3, 20, 0.05),
  wormFrom: knob('Worm', 'First after (s of play)', 10, 0, 60, 0.5),
  wormUnder: knob('Worm', 'Clock rate while he is under', 1.6, 0.2, 4, 0.05),

  bubbleEvery: knob('Bubble Burst', 'One every (s) at level 1', 5.15, 0.5, 20, 0.05),
  bubbleEveryPer: knob('Bubble Burst', '… change per level', -0.35, -2, 2, 0.05),
  bubbleEveryCap: knob('Bubble Burst', '… limit', 2.4, 0.3, 20, 0.05),
  bubbleGrow: knob('Bubble Burst', 'Time to burst (s) at level 1', 1.74, 0.3, 5, 0.02),
  bubbleGrowPer: knob('Bubble Burst', '… change per level', -0.06, -1, 1, 0.01),
  bubbleGrowCap: knob('Bubble Burst', '… limit', 1.1, 0.2, 5, 0.02),
  bubbleFrom: knob('Bubble Burst', 'First after (s of play)', 6, 0, 60, 0.5),
  bubbleOwnSide: knob('Bubble Burst', 'Chance it is on his side', 0.65, 0, 1, 0.05),
  bubbleFlyLevel: knob('Bubble Burst', 'Some float off the line from level', 6, 1, 30, 1),
  bubbleFlyChance: knob('Bubble Burst', 'Chance one floats off', 0.5, 0, 1, 0.05),
  bubbleFlyTime: knob('Bubble Burst', 'Time in the air before it bursts (s)', 1.6, 0.3, 5, 0.05),

  backChance: knob('Whiplash', 'Chance per roll at level 1', 0.35, 0, 1, 0.01),
  backChancePer: knob('Whiplash', '… added per level', 0.05, -0.5, 0.5, 0.01),
  backChanceCap: knob('Whiplash', '… at most', 1, 0, 1, 0.01),
  backCheck: knob('Whiplash', 'Rolled every (s)', 4, 0.5, 20, 0.25),
  backLevel: knob('Whiplash', 'Comes from level', 3, 1, 30, 1),
  backFrom: knob('Whiplash', 'First after (s of play)', 22, 0, 120, 1),
  backAmp: knob('Whiplash', 'Height (u)', 22, 4, 60, 1),
  backSpeed: knob('Whiplash', 'Speed (u/s)', 180, 60, 500, 5),
  backGrow: knob('Whiplash', 'Grows on its way (share of its height per s)', 0.15, 0, 1, 0.01),
  backEarn: knob('Whiplash', 'Wiped back: the end of the line stops for (s)', 2, 0, 10, 0.25),

  refluxChance: knob('Reflux', 'Chance per roll at level 1', 0.29, 0, 1, 0.01),
  refluxChancePer: knob('Reflux', '… added per level', 0.04, -0.5, 0.5, 0.01),
  refluxChanceCap: knob('Reflux', '… at most', 1, 0, 1, 0.01),
  refluxCheck: knob('Reflux', 'Rolled every (s)', 3, 0.5, 20, 0.25),
  refluxFrom: knob('Reflux', 'First after (s of play)', 5, 0, 120, 1),
  refluxSpeed: knob('Reflux', 'Speed (u/s)', 175, 40, 500, 5),

  quakeLevel: knob('Quake', 'Once a level, from level', 6, 1, 30, 1),
  quakeTwice: knob('Quake', 'Twice a level, from level', 8, 1, 30, 1),
  quakeAfter: knob('Quake', 'The first comes this far into the level (s)', 20, 0, 120, 1),
  quakeGap: knob('Quake', 'The second at least this long after the first (s)', 25, 0, 120, 1),
  quakeWarn: knob('Quake', 'The fuzz takes this long to close in on him from the edges (s)', 2.2, 0.2, 5, 0.05),
  quakeHold: knob('Quake', 'The saw stays out for (s)', 1.8, 0.3, 8, 0.1),

  knock: knob('Fighting', 'Wrong attack, or a Sinepede touching him: its knockback', 650, 0, 2000, 10),
  bounce: knob('Fighting', 'A Sinepede touching him: his knockback', 300, 0, 1000, 10),
  maxSize: knob('Fighting', 'Most sizes a creature can grow', 3, 0, 8, 1),

  sparksPerSize: knob('Growing', 'Sparkles for each size', 10, 1, 50, 1),
  growGlow: knob('Growing', 'His aura after growing (s)', 1.5, 0, 5, 0.1),
  growMax: knob('Growing', 'Most times he can grow', 3, 0, 6, 1),
  growScale: knob('Growing', 'Bigger per size', 0.2, 0, 1, 0.01),
  growWalk: knob('Growing', 'Faster walking per size', 0.08, 0, 0.5, 0.01),
  growBubble: knob('Growing', 'Longer in the bubble per size', 0.35, 0, 2, 0.05),
  growSafe: knob('Growing', 'Safe after losing a size (s)', 1.2, 0, 5, 0.1),
  sizePoints: knob('Growing', 'Points multiplier added per size', 0.5, 0, 3, 0.25),

  rageLevel: knob('Rage', 'One knot a level, from level', 4, 1, 10, 1),
  rageAfter: knob('Rage', 'It comes this far into the level (s)', 10, 0, 120, 1),
  rageStay: knob('Rage', 'A knot stays for (s)', 12, 2, 60, 1),
  rageSpeed: knob('Rage', 'Its waves run at (u/s)', 130, 40, 600, 10),
  ragePoints: knob('Rage', 'Points for each creature it clears', 5, 0, 50, 1),
  powerGap: knob('Rage', 'A knot and the Killerwave come at least this far apart (s)', 15, 0, 120, 1),
  orcaLevel: knob('Killerwave', 'Comes from level', 2, 1, 10, 1),
  orcaEvery: knob('Killerwave', 'One every (s)', 35, 5, 300, 1),
  orcaRoom: knob('Killerwave', 'Needs this much line behind Wavell (u)', 220, 140, 400, 5),
  orcaChase: knob('Killerwave', 'Its fin chases him at (× his walking speed)', 1.15, 0.5, 3, 0.05),
  orcaStalk: knob('Killerwave', 'Its fin chases him for at most (s)', 4, 0.5, 15, 0.5),
  orcaRise: knob('Killerwave', 'Then its body comes up in (s)', 1.2, 0.2, 5, 0.1),
  orcaSpeed: knob('Killerwave', 'Charges at (u/s)', 240, 60, 600, 10),
  orcaRideSpeed: knob('Killerwave', 'Ridden at (u/s)', 340, 60, 800, 10),
  orcaRide: knob('Killerwave', 'A ride lasts (s)', 4, 1, 10, 0.5),
  orcaPoints: knob('Killerwave', 'Points for each creature it clears', 5, 0, 50, 1),
  orcaBounce: knob('Killerwave', 'Hitting him: his knockback', 400, 0, 1000, 10),
  sparkleKill: knob('Sparkles', 'Left by each enemy killed (a Sinepede: by each segment flattened)', 2, 0, 10, 1),
  sparkleEvery: knob('Sparkles', 'One on its own every (s, roughly)', 3, 0.5, 20, 0.1),
  sparkleMax: knob('Sparkles', 'Most at once, of those on their own', 6, 0, 20, 1),
  sparkleGold: knob('Sparkles', 'Chance of a gold one', 0.12, 0, 1, 0.01),
  chainTime: knob('Sparkles', 'Chain window (s)', 2.2, 0.3, 6, 0.1),

  bossEnd: knob('Boss', 'Crumble speed during the fight (u/s)', 60, 0, 200, 1),
  bossHits: knob('Boss', 'Hits to flatten him (his sizes)', 3, 1, 8, 1),
  bossAhead: knob('Boss', 'How far ahead of Wavell he stands (u, at most the edge of the view)', 150, 60, 200, 1),
  bossSpeed: knob('Boss', 'His walk to the right (u/s)', 60, 0, 200, 1),
  bossRun: knob('Boss', 'Fastest he gets away when closed in on (u/s)', 170, 20, 400, 5),
  bossFirst: knob('Boss', 'Wait before his first power, after his glare (s)', 1, 0, 10, 0.1),
  bossRest: knob('Boss', 'Rest between powers in phase 1 (s)', 2.4, 0.2, 8, 0.05),
  bossRestStep: knob('Boss', '… shorter each phase (s)', 0.45, 0, 2, 0.05),
  bossDouble: knob('Boss', 'Last phase: chance of a power straight after another', 0.3, 0, 1, 0.05),
  bossWaveAmp: knob('Boss', 'Tidal wave height (u)', 30, 4, 80, 1),
  bossWaveSpeed: knob('Boss', 'Tidal wave speed (u/s)', 120, 30, 400, 5),
  bossWaveBack: knob('Boss', 'Tidal wave sent back: speed (u/s)', 260, 60, 600, 5),
  bossSawSpeed: knob('Boss', 'Saw rolling speed (u/s)', 150, 30, 500, 5),
  bossSparkles: knob('Boss', 'Most sparkles at once during the fight', 3, 0, 20, 1),
  bossHitPoints: knob('Boss', 'Points for each hit', 50, 0, 1000, 5),
  bossWinPoints: knob('Boss', 'Points for flattening him', 250, 0, 5000, 10),
  loopBoost: knob('Boss', 'After the boss: levels harder per loop', 2, 0, 9, 1),
  visitLevel: knob('Boss', 'He visits once a loop, in level (0: never)', 6, 0, 30, 1),
  visitLevelTo: knob('Boss', '… or, picked at random, any level up to', 7, 0, 30, 1),
  visitAt: knob('Boss', 'The visit comes this far through the level (by score)', 0.8, 0, 0.95, 0.05),
  visitBubbles: knob('Boss', 'On a visit, the toad’s bubbles come for (s)', 1.5, 0.3, 6, 0.1),

  lives: knob('Progress', 'Lives at the start', 1, 1, 20, 1),
  levelScore: knob('Progress', 'Points for level 2; each level after costs this much more', 50, 10, 1000, 5),
  levelScoreFrom: knob('Progress', 'Past this level, levels get steeper', 2, 0, 30, 1),
  levelScoreUp: knob('Progress', '… each costing this much more again on top', 75, 0, 1000, 5),
  lastLevel: knob('Progress', 'Last level (the boss fight)', 10, 1, 30, 1),
  lifeEvery: knob('Progress', 'Extra life every N levels (0: never)', 0, 0, 20, 1),
  startLevel: knob('Progress', 'Start at level', 1, 1, 30, 1),

  beatOn: knob('Beat', 'On (1) or off (0)', 1, 0, 1, 1),
  bpm: knob('Beat', 'Tempo at level 1 (BPM)', 75, 40, 200, 1),
  bpmPer: knob('Beat', '… added per level', 2, 0, 20, 1),
  bpmCap: knob('Beat', '… at most', 120, 40, 300, 1),
  bpmLoopStep: knob('Beat', '… added per level after the boss, rising on from where it got to', 1, 0, 20, 1),
  cueTwoFrom: knob('Beat', 'Enemies on beats 2 and 4 from level (before: only 4)', 6, 1, 30, 1),
};

export type DiffKey = keyof typeof DIFF_KNOBS;

/** What difficulty.json says, falling back on the defaults above for anything it leaves out. */
export function savedValues(file: Partial<Record<string, number>> = saved): Record<DiffKey, number> {
  return Object.fromEntries(Object.entries(DIFF_KNOBS).map(([k, v]) => [k, typeof file[k] === 'number' ? file[k] : v.def])) as Record<DiffKey, number>;
}

/** The live values. */
export const DIFF = savedValues();

/** The ramps: every key that has a Per and a Cap. */
export type RampKey = { [K in DiffKey]: `${K}Per` extends DiffKey ? (`${K}Cap` extends DiffKey ? K : never) : never }[DiffKey];
export const RAMPS = (Object.keys(DIFF_KNOBS) as DiffKey[]).filter((k) => `${k}Per` in DIFF_KNOBS && `${k}Cap` in DIFF_KNOBS) as RampKey[];

/** A ramp's value at a level: it moves by Per every level and stops at Cap. */
export function at(k: RampKey, level: number) {
  const v = DIFF[k] + DIFF[`${k}Per` as DiffKey] * (level - 1), cap = DIFF[`${k}Cap` as DiffKey];
  return DIFF[`${k}Per` as DiffKey] < 0 ? Math.max(cap, v) : Math.min(cap, v);
}

/**
 * The tempo at a stage: how many levels have been played, counting every loop (loop 2's
 * level 1 is stage 11). Up to the boss it follows the bpm ramp. After him it does not
 * start over: it carries on from one step past the boss, rising by bpmLoopStep a level.
 */
export function tempo(stage: number) {
  const last = DIFF.lastLevel;
  if (stage <= last) return at('bpm', stage);
  return Math.min(DIFF.bpmCap, at('bpm', last + 1) + (stage - last - 1) * DIFF.bpmLoopStep);
}

// Saving difficulty.json from the editor updates a running game instead of reloading it.
if (import.meta.hot) import.meta.hot.accept('./difficulty.json', (m) => { if (m) Object.assign(DIFF, savedValues(m.default)); });

/**
 * The score a level starts at. Each level costs levelScore more than the one before, and
 * past levelScoreFrom levelScoreUp more again: at 50, 2 and 75, level 2 starts at 50,
 * level 3 at 150, level 4 at 375, level 5 at 725 and level 10 at 4350.
 * Later loops go on counting (pass the stage): loop 2's level 1 costs like a level 11.
 */
export function levelStart(level: number) {
  const steep = Math.max(0, level - 1 - DIFF.levelScoreFrom);
  return DIFF.levelScore * (level - 1) * level / 2 + DIFF.levelScoreUp * steep * (steep + 1) / 2;
}
