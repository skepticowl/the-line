// What the online scoreboard accepts: shared by the game (to check initials before sending)
// and the server in server/ (to check what arrives). No browser or server code here.
//
// The game runs in the player's browser, so nothing proves a score is real. These checks
// keep out what can't have been played: a score sent with too little time behind it is
// still stored, but hidden from the board, so it can be looked at by hand.

/** Three letters or digits, arcade style. */
export const INITIALS_LENGTH = 3;
export const INITIALS_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** Initials the board won't show. */
const BLOCKED = new Set(['ASS', 'CUM', 'DIK', 'FAG', 'FCK', 'FUC', 'FUK', 'KKK', 'NGR', 'NIG', 'SEX', 'TIT', 'VAG']);

/** The highest score taken at all, and the longest run (s): anything past these is a made-up request. */
export const MAX_SCORE = 10_000_000;
export const MAX_DURATION = 24 * 3600;
/**
 * The most a run can plausibly score: a burst (the boss beaten at full size is 625 points at
 * once, a rage clearing the screen a few hundred) plus a steady rate per second played.
 * Level 10 starts at 4,350 points, reached after many minutes of play, so the rate is
 * several times what a good player makes. Hidden scores in the database show if it's too tight.
 */
export const BURST_POINTS = 3000, POINTS_PER_SECOND = 40;
/** The most levels a loop has, and the most loops a run is believed to reach. */
export const MAX_LEVEL = 30, MAX_LOOP = 50;

export type Submission = {
  initials: string;
  score: number;
  level: number;
  loop: number;
  /** Seconds of play the score took. */
  duration: number;
  /** The game's version, from package.json. */
  version: string;
};

export type Checked =
  | { ok: true; value: Submission; hidden: boolean; reason: string }
  | { ok: false; error: string };

/** Whether these initials can go on the board. */
export function initialsOk(s: string) {
  if (s.length !== INITIALS_LENGTH) return false;
  for (const ch of s) if (!INITIALS_CHARS.includes(ch)) return false;
  return !BLOCKED.has(s);
}

const whole = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Checks a submission as it arrives: malformed is refused, implausible is kept but hidden. */
export function checkSubmission(x: unknown): Checked {
  if (!x || typeof x !== 'object') return { ok: false, error: 'not an object' };
  const o = x as Record<string, unknown>;
  if (typeof o.initials !== 'string' || !initialsOk(o.initials)) return { ok: false, error: 'bad initials' };
  if (!whole(o.score, 1, MAX_SCORE)) return { ok: false, error: 'bad score' };
  if (!whole(o.level, 1, MAX_LEVEL)) return { ok: false, error: 'bad level' };
  if (!whole(o.loop, 0, MAX_LOOP)) return { ok: false, error: 'bad loop' };
  if (typeof o.duration !== 'number' || !(o.duration > 0) || o.duration > MAX_DURATION) return { ok: false, error: 'bad duration' };
  const version = typeof o.version === 'string' ? o.version.slice(0, 20) : '';
  const value: Submission = { initials: o.initials, score: o.score, level: o.level, loop: o.loop, duration: Math.round(o.duration * 10) / 10, version };
  const most = BURST_POINTS + POINTS_PER_SECOND * value.duration;
  if (value.score > most) return { ok: true, value, hidden: true, reason: 'too fast' };
  return { ok: true, value, hidden: false, reason: '' };
}
