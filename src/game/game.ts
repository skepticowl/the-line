// The game's rules and simulation: the line, Wavell, Sinepedes, Worms, Disturchins, Bubble Bursts, Whiplashes,
// line refluxes, sparkles and the end of the line crumbling in from the left. Timings and speeds follow the
// original's events (see docs/original-events.txt) where there is one. Drawing is in
// render.ts and hud.ts.
//
// The rule: every threat is something the line does, and every answer is something
// Wavell does to the line. He has two attacks: a wipe sends a crest along the line on
// his side, a pull hauls the line ahead in taut. A creature is a bulge of the line:
// a pull flattens one on his side, a wipe one on the other side. The wrong attack
// feeds it: it grows, is thrown back, and takes one more right attack per size.
// The Disturchin and the Worm have a simpler rule, from either side: a pull is right.
// Meeting one from the other side of the line, the two cancel and both go flat.
//
// His size is his armour: enough sparkles make him bigger and faster, and an enemy's hit
// takes a size instead of a life. Not in the bubble, and not at the end of the line.
//
// Time is the other half: the end of the line crumbles towards him, faster every
// level, so every stop costs ground. Sparkles are the bait: they drift about on both
// sides of the line, often behind him, and catching them means giving ground.
//
// Level 10 is the boss fight: THE SILENCER (actors/flattener.ts) walks on ahead,
// changing shape for each power, and can only be hurt by his own wave sent back at him. Beating him starts the levels
// over on a harder loop: the line continues.

import { AudioMenu } from './audioMenu';
import { BEAT_SECONDS, BeatClock } from './beat';
import { Crumble, type Shape } from './crumble';
import { Fx } from './fx';
import { canFullscreen, canInstall, promptInstall, toggleFullscreen } from '../core/app';
import { loadBindings } from '../core/controls';
import { Input, usesTouch, type Controls } from '../core/input';
import { SpringLine } from './line';
import { COLORS, Neon, clamp, rand, smooth } from '../core/neon';
import { audioPrefs } from '../core/audioPrefs';
import { LAYERS, MAX_LAYERS, meterById, shorterMeter } from '../core/music';
import { sfx } from '../core/sfx';
import { WHIP_CRACK_AT } from '../core/cues';
import { DIFF, at, levelStart } from '../data/difficulty';
import { BOSS } from '../data/boss';
import { TUNE } from '../data/tune';
import { mark } from '../data/anim';
import { SEG_W, Sinepede, type Side } from './actors/sinepede';
import { Urchin } from './actors/urchin';
import { Quake, SAW_OPEN, SAW_CLOSE } from './actors/quake';
import { BUBBLE_GREEN, BubbleBurst } from './actors/bubble';
import { Wavell, type Attack, HEIGHT as WAVELL_HEIGHT } from './actors/wavell';
import { WORM_W, Worm } from './actors/worm';
import { RISE_TIME, Flattener } from './actors/flattener';
import { KNOT_HALF, RageKnot, rageWaves, wildHue } from './actors/rage';
import { Orca, orcaLength } from './actors/orca';
import { type Corner, cornerMove, devLinkAt, fullscreenButton, inDevMenu, inInstallButton, inVersion, audioButton, nostalgiaButton } from './hud';
import { SPARKLE_IN, drawGame, sparkleColor } from './render';
import { MENU_FOCUS, Menu, pressFor } from './menu';
import { MORPH_TIME, TitleDust } from './title';
import { END_WORD, endWordGone, levelWord } from './endWord';
import { ScoreEntry } from './scoreEntry';
import { boardOnline } from '../core/scoreboard';

type Mode = 'title' | 'play' | 'over';

/** A spark running along one side of the line, always the same distance from it. y follows from those. */
export interface Reflux { sx: number; y: number; side: 1 | -1; dist: number; dir: 1 | -1; warn: number; passed: boolean }
/** A wipe's crest running along the line; spent on the first creature it reaches. */
export interface Pulse { x: number; dir: number; side: number; kind: Attack; spent: boolean }
/** A big wave rolling in from behind. Wavell floats over it, or bounces it back by holding the line as it hits. */
export interface Whiplash { x: number; dir: 1 | -1; warn: number; done: boolean; amp: number; gone?: boolean; heard?: boolean; hush?: () => void }
/** The longest frame the game catches up on in full (s): it keeps real time down to 10 fps, as on a slow TV. */
const MAX_FRAME = 0.1;
/** One about to roll in from x, after warn seconds. */
const WHIPLASH_WIDTH = 11;
/** It starts this far along from the end of the line, all of it on the line (u). */
const WHIPLASH_MARGIN = WHIPLASH_WIDTH * 2.5;
/** It needs this much line between where it starts and Wavell, or it doesn't come (u). */
const WHIPLASH_ROOM = 60;
/** How far off the left of the screen a wave sent back goes, taking the end of the line with it (u). */
const WHIPLASH_OFF = 20;
/** The clear line kept between two enemies (u). */
const ENEMY_GAP = 4;
/** Room a new enemy that stays put needs on each side, leaving it space to grow (u). */
const URCHIN_ROOM = 40;
const BUBBLE_ROOM = 22;
type EnemyKind = 'sine' | 'urchin' | 'worm' | 'bubble' | 'back' | 'reflux';
/** An enemy's stretch of the line. Those that crawl can be moved; the rest can only be ended. */
interface Span { x0: number; x1: number; shift?: (d: number) => void; end: () => void }
/** One of Rage's huge waves, running out from where he untied the knot. side: 1 a crest above the line, -1 below. */
export interface RageWave { x: number; from: number; dir: 1 | -1; side: 1 | -1; delay: number; age: number }
/** Rage's waves: how many each way, the beat between them (s), their height and width (u). */
const RAGE_AMP = 50, RAGE_WIDTH = 15;
/** The pointer this close to his middle (u, at his smallest: about his body's width) stops him walking. */
const MOUSE_HALF = 8;
/**
 * How fast Rage draws the sparkles in to him (u/s), and the small, fast loops they spin in
 * on the way: how fast they go round (u/s) and how quickly (radians/s). About 8 u across,
 * three and a half a second; going round faster than they come in, so they really loop.
 */
const RAGE_PULL = 110, RAGE_LOOP = 170, RAGE_SPIN = 22;
/** Past his hands, how far the line he holds takes to come back down to rest (u, at size 0). */
const GRIP_FALL = 17;
/** The Killerwave comes up with its head at most this far behind him (u). */
const ORCA_BACK = 140;
/** The stretch of line he stands on, held flat while Rage goes on (u, each side, at size 0). */
const RAGE_HOLD = 12;
/** A Disturchin comes up anywhere in this much further than its distance ahead (u). */
const URCHIN_SPREAD = 20;
/** It always comes up at least this far inside the right of the screen (u). */
const URCHIN_EDGE = 20;
/** How far off the edge of the screen they go before they are done (u). */
const RAGE_OFF = 60;
/** The Silencer's front wave: it rolls at Wavell (dir -1), or back at him once wiped (dir 1). Its crest stands on top of the line. */
export interface Tidal { x: number; dir: 1 | -1; amp: number; done: boolean; gone: boolean }
/** Half the boss's width in his widest shape (u): the room kept for him in view. */
const BOSS_HALF = 46;
/** Before the Silencer comes up, the music goes quiet over this long (s), one layer after another. */
export const HUSH_TIME = 8;
/** How far through the hush (0..1) his drums creep in under the fading music, and then his sub bass. */
const HUSH_CREEP = 0.3, HUSH_SUB = 0.65;
/** Before the fight, the line starts to quake this long (s) before he comes up, harder and harder. */
const QUAKE_LEAD = 5;
/** How many layers of his own music play: on a visit, and in the fight before he is hit (one more for each hit). */
const VISIT_LAYERS = 3, FIGHT_LAYERS = 4;
/** How close to the Silencer's front (u) a bubble can float before he bristles into the urchin. */
export const BOSS_GUARD = 14;
/** How close in front of Wavell a held wipe catches a tidal wave (u). */
const CATCH = 80;
export const whiplash = (x: number, warn: number): Whiplash => ({ x, dir: 1, warn, done: false, amp: DIFF.backAmp });
/** A sparkle drifting about; `caught` once Wavell has it, so it goes without the puff of one running out. */
export interface Sparkle { x: number; y: number; vx: number; vy: number; life: number; max: number; gold: boolean; p: number; caught?: boolean }
/** air: it came from a bubble bursting in the air, and pops his bubble too. */
export interface Drop { x: number; y: number; vx: number; vy: number; side: number; life: number; air: boolean }

const STEP = 1 / 120;
/** A Sinepede is heard this many steps (2 beats) before it comes in: its hum starts on the beat it is called. */
export const HERALD_STEPS = Math.round((2 * BEAT_SECONDS) / STEP);
/** Where a Sinepede comes in, past the right of the view (u). */
const SINE_ENTRY = 30;
const STORE = 'the-line-best';
const NOSTALGIA_STORE = 'the-line-nostalgia';
/** How many drops a bursting bubble sprays, on the line and in the air. */
const SPRAY = 48;
const AIR_SPRAY = 28;
const NO_INPUT: Controls = { left: false, right: false, up: false, down: false, upPressed: false, downPressed: false, dragPressed: false, pullPressed: false };

/** A reflux at half his height from the line (or dist u from it), on the given side (1: above it). */
export function reflux(sx: number, dir: 1 | -1, side: 1 | -1, W: Wavell, warn = 0, dist = W.height / 2): Reflux {
  return { sx, y: 0, side, dist, dir, warn, passed: false };
}

/** Two taps on the version this close together (s) show or hide the DEV box. */
const DOUBLE_TAP = 0.5;

export class Game {
  readonly line = new SpringLine();
  readonly fx = new Fx();
  crumbles: Crumble[] = [];
  readonly wavell = new Wavell();
  readonly beat = new BeatClock();
  /** A beat falls on this step, so what was waiting for one can go. Always, with the beat off. */
  private onBeat = true;
  /** An enemy may come in on this step: one to a beat, and only on the beats the level allows. */
  private cue = true;
  /** Whose turn this beat is, with the beat on: the kind most overdue. */
  private cueKind: EnemyKind | null = null;
  sinepedes: Sinepede[] = [];
  /**
   * A Sinepede called and heard coming, before it comes in. steps: about how long until it
   * does. beats: with the beat on, how many beats until the cue beat it takes; due once there.
   */
  herald: { steps: number; beats: number | null; due: boolean; count: number; speed: number; side: Side } | null = null;
  urchins: Urchin[] = [];
  /** The Quake running along the line, if one is. */
  quake: Quake | null = null;
  /** The level (loop * 100 + level) the quake count is for, how many have come in it, and the seconds of it played. */
  private quakeLv = -1;
  private quakes = 0;
  private quakeClock = 0;
  worms: Worm[] = [];
  whiplashes: Whiplash[] = [];
  bubbles: BubbleBurst[] = [];
  drops: Drop[] = [];
  sparkles: Sparkle[] = [];
  refluxes: Reflux[] = [];
  pulses: Pulse[] = [];
  tidals: Tidal[] = [];
  /** The Rage knot waiting on the line, or being untied. */
  knot: RageKnot | null = null;
  rageWaves: RageWave[] = [];
  /** Seconds into the level the clock is for (loop * 100 + level), and the level the last knot came in. */
  private rageClock = 0;
  /** The Killerwave, rising, charging or ridden. */
  orca: Orca | null = null;
  private orcaClock = 0;
  /** Seconds since the last Rage knot or Killerwave was gone: the next one waits DIFF.powerGap. */
  private sincePower = Infinity;
  private rageLv = -1;
  private rageDropped = -1;
  /** What Rage's waves have already cleared, so each creature goes once. */
  private raged = new WeakSet<object>();
  /** The boss, while he is on the line. */
  boss: Flattener | null = null;
  /** Seconds left of the pause after the boss is flattened, before the levels start over. */
  private winT = 0;
  /** Seconds the nearest line behind has been writing lineWord, going by (-1: it isn't). */
  endWord = -1;
  /** What it writes: LEVEL n as a level starts, THE LINE CONTINUES after the boss. */
  lineWord = END_WORD;
  /** Times the boss has been beaten this game: each loop starts the levels harder. */
  loop = 0;
  /** Where the score counts levels from: each loop carries on the count, so its levels cost like levels 11, 12 and on. */
  private loopBase = 0;
  private bossHush: (() => void) | null = null;
  /** The rolling saw has gone past Wavell. */
  private sawPassed = false;
  mode: Mode = 'title';
  score = 0;
  lives = 3;
  level = 1;
  best = 0;
  endX = -1000;
  private acc = 0;
  time = 0;
  playTime = 0;
  /** Seconds of play this game, all loops together: sent with the score. */
  runTime = 0;
  /** Started with ?level or ?size: its score doesn't go on the online board. */
  cheated = false;
  /** After game over: the initials for the online board, while they are picked and sent. */
  entry: ScoreEntry | null = null;
  private sineClock = 0;
  private urchinClock = 0;
  /** Seconds of clear line still owed before the next threat, on the early levels. */
  private calm = 0;
  /** A cheat (?size=N): he starts every game this many sizes up. */
  startSize = 0;
  /** Seconds since a threat last came in, and how many were out there when last asked (from soloUntil on). */
  private sinceSpawn = 99;
  private threatsSeen = 0;
  private wormClock = 0;
  private backClock = 0;
  private bubbleClock = 0;
  private sparkleClock = 0;
  private chain = 0;
  private chainT = 0;
  /** Seconds before the end of the line starts crumbling again after a spawn. */
  endGrace = 0;
  /** A wiped Whiplash has carried the end of the line further back than the lead he can build up. */
  private endCarried = false;
  /** Once a wiped Whiplash is gone: the end stays off the left of the screen for its pause, even if he walks back. */
  private endHeld = false;
  /** The time he has, as the HUD shows it (0..1): full while the end is held off the screen. */
  lead = 1;
  hint = '';
  hintT = 0;
  private taught = new Set<string>();
  /** The levels of this loop the boss has visited. */
  private visited = new Set<number>();
  /** The level of this loop he visits in (0: none), picked at random each loop between visitLevel and visitLevelTo. */
  visitLevel = 0;
  /**
   * The music hushing for the Silencer: once it is quiet he comes up. visit: the power he
   * brings to a visit, or null for the fight. t: seconds left. from: the layers playing when it began.
   */
  private summons: { visit: string | null; t: number; from: number; quaking?: boolean } | null = null;
  /** The toad's bubbles so far: he croaks every few. */
  private blubs = 0;
  /** The score when this level began: a visit comes partway through the level from there. */
  private levelFrom = 0;
  private refluxClock = 0;
  private tremor = 0;
  overT = 0;
  paused = false;
  /** Seconds since FLATLINED began turning back into the title. */
  morphT = MORPH_TIME;
  /** The title coming apart, for a moment after a game starts from the start screen. */
  titleDust: TitleDust | null = null;
  readonly menu = new Menu(this);
  /** The audio menu, over everything else when it is open. */
  readonly audio = new AudioMenu(this);
  /** The audio menu paused the game, so closing it lets the game go on. */
  private audioPaused = false;
  readonly morphEnd = MORPH_TIME;
  /** The view jumps into place if the first step is on the title, and eases from then on. */
  private viewSet = false;
  /** Asked for by a key since the last frame. */
  private menuAsked = false;
  /** The TV remote's Back, this frame: it pauses a game rather than ending it. */
  private backAsked = false;
  /** The music is playing on the start screen. */
  private titleMusic = false;
  private deathHandled = false;
  /** The time until which the start screen explains how to install by hand. */
  installNote = -1;
  /** The start screen's DEV box: hidden until the version is tapped twice, and hidden again the same way. */
  devShown = false;
  /** The button at the top right a joypad or the arrow keys are on, from the start screen; null on the line. */
  corner: Corner | null = null;
  /** When the version was last tapped (s of game time), for telling a double tap. */
  private versionTap = -Infinity;
  /** When the start screen's hints began, once he had climbed out of the line; -1 until then. */
  hintsFrom = -1;
  stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.04, 0.3), s: rand(0.6, 1.8), p: rand(0, 6) }));

  constructor(readonly neon: Neon, readonly input: Input) {
    try { this.best = Number(localStorage.getItem(STORE)) || 0; } catch { /* storage blocked */ }
    input.onKey.set('KeyM', () => sfx.toggleMute());
    // The mouse steers from where Wavell stands, on screen, while there is a game to play.
    input.anchor = () => {
      const W = this.wavell, n = this.neon;
      if (this.mode !== 'play' || this.paused || this.audio.open || !W.alive) return null;
      // Where the camera holds him, not where he is drawn: the camera trails him a little as he
      // walks, which would carry him onto a pointer near him and stop him, over and over.
      // The line at rest, not where it is now: his weight dents it, which would carry it past a
      // pointer just across it and send him back through, over and over.
      const x = n.ox + n.viewW * n.focus * n.unit, y = n.oy + n.toScreen(W.x, 0)[1];
      const bubble = W.flying ? n.oy + n.toScreen(W.x, W.by)[1] : NaN;
      return [x, y, MOUSE_HALF * W.scale * n.unit, bubble];
    };
    input.onKey.set('Escape', () => { this.menuAsked = true; });
    input.onKey.set('BrowserBack', () => { this.backAsked = true; });
    input.onKey.set('KeyF', () => { void toggleFullscreen(); });
    input.onKey.set('KeyN', () => this.setNostalgia(!this.neon.retro));
    input.onGesture = () => sfx.unlock();
    input.uiTap = (cx, cy) => {
      const n = this.neon, x = cx - n.ox, y = cy - n.oy;
      if (this.audio.open) return this.audio.tapAt(x, y);
      const on = ([bx, by, r]: [number, number, number]) => Math.hypot(x - bx, y - by) <= Math.max(r * 1.25, 22);
      // The dev menu and the install button are only there on the start screen, once it has settled.
      const title = this.mode === 'title' && this.morphT >= MORPH_TIME && this.menu.page === 'main';
      if (title && inVersion(n, x, y)) {
        return () => {
          if (this.time - this.versionTap < DOUBLE_TAP) { this.devShown = !this.devShown; this.versionTap = -Infinity; }
          else this.versionTap = this.time;
        };
      }
      if (title && this.devShown && inDevMenu(n, x, y)) {
        const page = devLinkAt(n, x, y);
        return () => { if (page) location.href = page; };
      }
      if (title && canInstall() && inInstallButton(n, x, y)) return () => { void this.install(); };
      // The buttons sit close together, so a tap within reach of two goes to the nearer one.
      const buttons: [[number, number, number], () => void][] = [
        [audioButton(n), () => this.openAudio()],
        [nostalgiaButton(n), () => this.setNostalgia(!n.retro)],
      ];
      if (on(fullscreenButton(n)) && canFullscreen()) buttons.push([fullscreenButton(n), () => { void toggleFullscreen(); }]);
      const near = buttons.filter(([b]) => on(b)).sort(([a], [b]) => Math.hypot(x - a[0], y - a[1]) - Math.hypot(x - b[0], y - b[1]))[0];
      return near ? near[1] : null;
    };
    this.wavell.rise(0);
    this.neon.camX = -this.neon.viewW * this.neon.focus;
  }

  /** Nostalgia mode: the game looks low resolution. It stays as it was left, from one visit to the next. */
  setNostalgia(on: boolean) {
    this.neon.retro = on;
    this.neon.resize();
    sfx.setNostalgia(on);
    try { localStorage.setItem(NOSTALGIA_STORE, on ? '1' : '0'); } catch { /* storage blocked */ }
  }

  /** Back to how the player left it last time. */
  loadNostalgia() {
    try { if (localStorage.getItem(NOSTALGIA_STORE) === '1') this.setNostalgia(true); } catch { /* storage blocked */ }
  }

  /** The keys and buttons the player left last time. */
  loadControls() { this.input.setBindings(loadBindings()); }

  /** The start of a game, from the menu: the title comes apart as it starts. */
  startFromMenu() {
    this.start();
    this.titleDust = new TitleDust();
  }

  /** Offer to install the game, or say how where the browser can't ask by itself. */
  private async install() {
    if (!(await promptInstall())) this.installNote = this.time + 6;
  }

  start() {
    sfx.unlock();
    // A key stuck down from before (its release lost) must not carry into a new game.
    this.input.letGo();
    // On the title he has already risen out of the line, or is doing it now.
    if (this.mode === 'title' && this.wavell.alive) this.wavell.hurry();
    else this.wavell.spawn(this.wavell.x);
    this.wavell.size = Math.min(this.startSize, DIFF.growMax);
    this.morphT = MORPH_TIME;
    this.titleDust = null;
    this.mode = 'play';
    this.score = 0;
    this.lives = DIFF.lives;
    this.level = DIFF.startLevel;
    this.playTime = 0;
    this.runTime = 0;
    this.entry = null;
    this.sineClock = at('sineEvery', this.ramp) - DIFF.sineFirst;
    this.urchinClock = 0;
    this.calm = 0;
    this.sinceSpawn = 99;
    this.threatsSeen = 0;
    this.refluxClock = 0;
    this.sinepedes = [];
    this.herald = null;
    this.urchins = [];
    this.worms = [];
    this.whiplashes = [];
    this.wormClock = 0;
    this.backClock = 0;
    this.bubbles = [];
    this.drops = [];
    this.sparkles = [];
    this.bubbleClock = 0;
    this.sparkleClock = 0;
    this.chain = 0;
    this.refluxes = [];
    this.pulses = [];
    this.tidals = [];
    this.knot = null;
    this.quake?.end();
    this.quake = null;
    this.rageWaves = [];
    this.orca = null;
    this.orcaClock = 0;
    this.sincePower = Infinity;
    this.rageClock = 0;
    this.rageLv = -1;
    this.rageDropped = -1;
    this.quakeLv = -1;
    this.boss = null;
    this.summons = null;
    this.visited.clear();
    this.visitLevel = this.pickVisit();
    this.levelFrom = 0;
    this.winT = 0;
    this.endWord = -1;
    this.loop = 0;
    // Started at a later level (?level=N), the score still starts at 0 but counts from that level's start.
    this.loopBase = -levelStart(DIFF.startLevel);
    this.fx.clear();
    this.crumbles = [];
    // The start screen's music carries on, on the same beat and bar, and thins out to
    // level 1's one instrument. Without it, the game's music starts from the first bar.
    if (!this.titleMusic) {
      this.beat.reset(this.stage, meterById(audioPrefs.meter));
      sfx.restartMusic();
    }
    this.titleMusic = false;
    this.endX = this.wavell.x - DIFF.endLead;
    this.endGrace = DIFF.endGrace;
    this.endHeld = false;
    this.lead = 1;
    this.deathHandled = false;
    if (this.level >= DIFF.lastLevel) this.startBoss();
  }

  /**
   * Back to the start screen. What is on the line sinks into it, and so does he, and he
   * rises again once the line is clear. `morph`: FLATLINED turns into the title first.
   */
  backToTitle(morph: boolean) {
    const W = this.wavell;
    this.setPaused(false);
    this.keepBest();
    this.entry = null;
    this.mode = 'title';
    this.titleDust = null;
    this.menu.reset();
    this.morphT = morph ? 0 : MORPH_TIME;
    this.hintsFrom = -1;
    for (const s of this.sinepedes) s.sink();
    for (const u of this.urchins) u.sink();
    for (const w of this.worms) w.sink();
    this.bubbles = [];
    this.drops = [];
    this.sparkles = [];
    this.whiplashes = [];
    this.refluxes = [];
    this.pulses = [];
    this.tidals = [];
    this.knot = null;
    this.quake?.end();
    this.quake = null;
    this.rageWaves = [];
    this.orca = null;
    this.orcaClock = 0;
    this.boss?.sink();
    this.bossHush?.();
    this.winT = 0;
    this.endWord = -1;
    this.hintT = 0;
    this.tremor = 0;
    W.kill('zap');
  }

  /** The audio menu opens over whatever is going on. A game waits for it, and the music plays on its own. */
  openAudio() {
    if (this.audio.open) return;
    this.audio.show();
    if (this.mode === 'play' && !this.paused) { this.setPaused(true); this.audioPaused = true; }
    // The start screen goes on under the menu, so its own music plays: started now if it
    // hadn't yet. Anywhere else the game waits, and the music plays on its own clock.
    if (this.mode === 'title' && DIFF.beatOn) { sfx.unlock(); this.startTitleMusic(); return; }
    const bpm = this.mode === 'play' ? this.beat.bpm : at('bpm', DIFF.startLevel);
    sfx.preview(bpm, () => meterById(audioPrefs.meter), this.mode === 'play' ? this.musicLayers : LAYERS);
  }

  /**
   * The buttons at the top right, for a joypad or the arrow keys, on the start screen and in the
   * pause: right reaches them, the d-pad moves between them, and A (or Enter) presses the one lit.
   * Left from the last one or Back leaves them. True if the input was theirs.
   */
  private handleCorner() {
    const inp = this.input;
    // A tap or a click goes where it lands, and leaves the buttons.
    if (inp.tap) this.corner = null;
    const paused = this.mode === 'play' && this.paused;
    if (!paused && (this.menu.page !== 'main' || this.menu.pulling || !this.menu.settled)) { this.corner = null; return false; }
    // Start carries on from the pause, wherever the ring is. Enter is the pause key too, and on a button it presses it.
    if (paused && this.corner && inp.pausePressed && !inp.confirm) { this.corner = null; return false; }
    const from = this.corner, fs = canFullscreen();
    let to = from;
    if (inp.menuRight) to = cornerMove(to, 'right', fs);
    if (inp.menuLeft) to = cornerMove(to, 'left', fs);
    if (from !== null && inp.menuUp) to = cornerMove(to, 'up', fs);
    if (from !== null && inp.menuDown) to = cornerMove(to, 'down', fs);
    if (from === null && to === null) return false;
    this.corner = to;
    if (from === null) return true;
    if (this.menuAsked || inp.backPressed) this.corner = null;
    else if (to && inp.confirm) {
      if (to === 'audio') this.openAudio();
      else if (to === 'nostalgia') this.setNostalgia(!this.neon.retro);
      else void toggleFullscreen();
    }
    return true;
  }

  closeAudio() {
    if (!this.audio.open) return;
    this.audio.hide();
    sfx.endPreview();
    if (this.audioPaused) this.setPaused(false);
    else if (this.paused) sfx.pause(true);
    this.audioPaused = false;
  }

  /** The start screen's music, on the game's beat clock from the first bar, if it isn't playing yet. */
  private startTitleMusic() {
    if (this.titleMusic) return;
    this.titleMusic = true;
    this.beat.reset(DIFF.startLevel, meterById(audioPrefs.meter));
    sfx.restartMusic();
  }

  /**
   * How many layers of the music play: one instrument more for each level, up to level 5,
   * and all of them once the boss has been beaten. Before the Silencer comes, they drop out
   * one after another until it is quiet; then his own music plays (see bossMusic).
   */
  get musicLayers() {
    const s = this.summons;
    if (s) return Math.ceil((s.from * Math.max(0, s.t)) / HUSH_TIME);
    if (this.boss) return 0;
    return this.loop > 0 ? MAX_LAYERS : clamp(this.level, 1, MAX_LAYERS);
  }
  /** How far through the music going quiet for him it is, 0..1, or null if it isn't. */
  private get hushed() { const s = this.summons; return s ? clamp(1 - s.t / HUSH_TIME, 0, 1) : null; }
  /**
   * How many layers of the Silencer's own music play: as the game's music fades, his creeps
   * in, his drums first, then his sub bass; once he is up, three on a visit, and in the fight
   * four, one more each time he is hit.
   */
  get bossLayers() {
    const p = this.hushed, B = this.boss;
    if (p !== null) return p < HUSH_CREEP ? 0 : p < HUSH_SUB ? 1 : 2;
    if (!B) return 0;
    return B.visitor ? VISIT_LAYERS : Math.min(MAX_LAYERS, FIGHT_LAYERS + DIFF.bossHits - B.hp);
  }
  /** How loud the game's music plays: it fades away as the music goes quiet for him, and is silent while he is here. */
  get musicVolume() { const p = this.hushed; return p !== null ? 1 - smooth(p) : this.boss ? 0 : 1; }
  /** How loud his music plays: creeping in as the game's fades. */
  get bossVolume() { const p = this.hushed; return p !== null ? 0.85 * smooth(clamp((p - HUSH_CREEP) / (1 - HUSH_CREEP), 0, 1)) : this.boss ? 1 : 0; }
  /** The Silencer is here: his own music plays, and the game's doesn't. */
  get bossMusic() { return this.boss !== null && !this.summons; }

  /** The level the difficulty ramps read: each loop after beating the boss counts some levels harder. */
  get ramp() { return this.level + this.loop * DIFF.loopBoost; }

  /** How many levels have been played, counting every loop: loop 2's level 1 is stage 11. The tempo and the points a level costs go by it. */
  get stage() { return this.level + this.loop * DIFF.lastLevel; }

  /** The boss is here, or has just been beaten: nothing else comes, and the end of the line crumbles at its own speed. */
  get bossTime() { return this.boss !== null || this.winT > 0 || this.summons !== null; }
  /** The boss fight itself (not a visit), coming, or just beaten. */
  get bossFight() { return (this.boss !== null && !this.boss.visitor) || this.winT > 0 || this.summons?.visit === null; }
  /** The boss is only visiting: nothing new comes, and his music plays, lighter than in the fight. */
  get visiting() { return !!this.boss?.visitor; }

  /** What the HUD calls this level. */
  get levelLabel() {
    return (this.loop > 0 ? 'LOOP ' + (this.loop + 1) + ' · ' : '') + (this.level >= DIFF.lastLevel ? 'FINAL LEVEL ' : 'LEVEL ') + this.level;
  }

  setPaused(on: boolean) {
    if (on === this.paused) return;
    this.paused = on;
    sfx.pause(on);
  }

  private keepBest() {
    if (this.score <= this.best) return;
    this.best = this.score;
    try { localStorage.setItem(STORE, String(this.best)); } catch { /* storage blocked */ }
  }

  /** No enemies, sparkles or hints turn up by themselves (the animation lab places its own). */
  quiet = false;

  /** One fixed simulation step with these controls, and a render: how the animation lab drives the game. */
  tick(k: Controls) { this.step(STEP, k); }
  draw(dt: number) { drawGame(this, dt); }

  frame(dt: number) {
    // A longer frame is a hitch, and catching up all of it would jump. Below 10 fps the game slows down.
    dt = clamp(dt, 0, MAX_FRAME);
    this.input.poll();
    const ready = this.mode === 'over' && this.overT > 0.8;
    // Back on the TV remote: a game pauses first, and goes to the menu only from the pause.
    // Anywhere else it is Esc. OK is the remote's pause, so it carries on too. With a joypad
    // in the Android TV app (B is Back), Start pauses and carries on, and B only leaves the pause.
    if (this.backAsked && this.mode === 'play' && !this.audio.open) {
      if (this.paused) this.menuAsked = true; else if (!this.input.padOnly) this.setPaused(true);
    } else if (this.backAsked) this.menuAsked = true;
    this.backAsked = false;
    if (this.audio.open) {
      if (this.menuAsked || this.input.backPressed) this.closeAudio();
      else this.audio.handle(this.input);
    } else if (this.mode === 'play' && this.paused && this.handleCorner()) { /* the buttons had it */ }
    else if (this.menuAsked && this.mode === 'play') this.backToTitle(false);
    else if (this.input.pausePressed && this.mode === 'play') this.setPaused(!this.paused);
    // The initials for the online board come first: until they are sent or skipped, the keys are theirs.
    else if (ready && this.entry && !this.entry.finished) this.entry.handle(this.input, this.neon, this.menuAsked || this.input.backPressed);
    // OK pauses, so it isn't "any key" in a game; here it carries on all the same.
    else if (ready && (this.menuAsked || this.input.anyPressed || this.input.confirm)) this.backToTitle(true);
    else if (this.mode === 'title' && this.morphT >= MORPH_TIME) {
      if (!this.handleCorner()) {
        if (this.menuAsked || this.input.backPressed) this.menu.back();
        else this.menu.handle(this.input);
      }
    } else if (!this.paused) this.corner = null;
    this.menuAsked = false;
    this.entry?.step(dt);
    if (this.paused) { drawGame(this, dt); return; }
    this.titleDust?.update(dt, this.neon, this.time);
    if (this.titleDust?.done) this.titleDust = null;
    let controls: Controls = this.mode === 'play' ? { ...this.input } : NO_INPUT;
    if (this.mode === 'play' && this.input.mouseOn) controls = this.mouseControls(controls);
    // The world keeps the beat's tempo, on the start screen too once its music plays.
    this.acc += dt * (DIFF.beatOn && (this.mode !== 'title' || this.titleMusic) ? this.beat.speed : 1);
    while (this.acc >= STEP) {
      this.step(STEP, controls);
      controls = { ...controls, upPressed: false, downPressed: false, dragPressed: false, pullPressed: false };
      this.acc -= STEP;
    }
    this.hum();
    this.crawl();
    drawGame(this, dt);
  }

  /**
   * Playing with the mouse: the pointer on the other side of the line from him sends him
   * through it, and the wheel turned away from the line floats him off it. Turned towards
   * the line it does nothing on the line: the pointer says which side he is on. In the
   * bubble, the pointer (and the wheel's hold) steers it, and pushing it into the line lands
   * it: with the pointer past the line, he goes straight on through it once he is down.
   */
  private mouseControls(c: Controls): Controls {
    const W = this.wavell, inp = this.input, out = { ...c };
    if (W.flying) return out;
    const wheel = inp.wheelPressed, side = inp.pointerSide;
    if (wheel && wheel === -W.side) {
      if (wheel < 0) out.upPressed = true;
      else out.downPressed = true;
    } else if (side && side !== W.side && W.state !== 'flip') {
      if (W.side > 0) out.downPressed = true;
      else out.upPressed = true;
    }
    return out;
  }

  /** The nearest Worm is heard crawling from when it appears: its drone swells as it gets close. */
  private crawl() {
    const W = this.wavell, n = this.neon;
    let best = Infinity, at = 0, size = 0;
    if (this.mode === 'play' && W.alive) {
      for (const w of this.worms) {
        const d = Math.abs(w.centre - W.x);
        if (w.harmful && d < best) { best = d; at = w.centre - W.x; size = w.size; }
      }
    }
    if (best === Infinity) sfx.crawl(0);
    else sfx.crawl(Math.max(0.001, clamp(1 - best / n.viewW, 0, 1)), at / (n.viewW / 2), size);
  }

  /** The nearest Sinepede is heard as well as seen: its pure tone swells as it gets close. */
  private hum() {
    const W = this.wavell;
    let near: Sinepede | undefined, best = Infinity;
    if (this.mode === 'play' && W.alive) {
      for (const s of this.sinepedes) {
        const d = Math.abs(s.frontCentre(W.x) - W.x);
        if (s.harmful && d < best) { best = d; near = s; }
      }
    }
    // Its pitch goes with its length: 220 Hz for one segment, 110 Hz more for each one after.
    const f = near?.front(W.x), h = this.herald, n = this.neon;
    if (f) sfx.hum(near!.count, clamp(1 - best / n.viewW, 0, 1));
    else if (h && this.mode === 'play' && W.alive) {
      // Called but not in yet: the hum fades in over the two beats, up to how it sounds as it comes in.
      const entry = clamp(1 - (n.camX + n.viewW + SINE_ENTRY + SEG_W / 2 - W.x) / n.viewW, 0, 1);
      sfx.hum(h.count, entry * Math.sqrt(clamp(1 - h.steps / HERALD_STEPS, 0, 1)));
    } else sfx.hum(0, 0);
  }

  // ---------------------------------------------------------------- simulation

  private step(dt: number, k: Controls) {
    const W = this.wavell, L = this.line, n = this.neon;
    this.time += dt;
    // From untying the Rage knot until its waves are gone, he holds still.
    W.update(dt, this.mode === 'title' ? this.menu.controls(k) : this.raging || W.state === 'ride' ? NO_INPUT : k, L, this.endX < W.x - 10, n.viewTop, n.viewBottom, this.viewAhead);
    if (W.eyePop) {
      for (let i = 0; i < W.eyePop.length; i += 2) this.fx.burst(W.eyePop[i], W.eyePop[i + 1], 12, 55, COLORS.danger, 40, 0.5);
      sfx.play('pop', 0.6);
      W.eyePop = null;
    }
    // On the title he stands to the left of the menu's word.
    const target = W.x - n.viewW * (this.mode === 'title' ? MENU_FOCUS : n.focus);
    n.camX = !this.viewSet && this.mode === 'title' ? target : n.camX + (target - n.camX) * Math.min(1, dt * 12);
    this.viewSet = true;
    const pad = this.mode === 'title' ? this.menu.linePad : 0;
    L.cover(n.camX - 70 - pad, n.camX + n.viewW + 70 + pad);
    L.step(dt / 2);
    L.step(dt / 2);
    // Meanwhile the line under him is held flat, so the waves don't toss him about.
    if (this.raging && W.onLine) this.holdLine();
    this.fx.update(dt);
    // A creature caught by the end of the line burns as far as the end has crumbled in. Once he
    // is gone and the end stops, what is left of it goes on burning at the same speed.
    const front = this.mode === 'play' && W.alive ? this.endX + 7 : null;
    for (const c of this.crumbles) c.update(front ?? c.front + this.endSpeed * dt, L, this.fx);
    this.crumbles = this.crumbles.filter((c) => !c.done);
    this.onBeat = this.cue = !DIFF.beatOn;
    this.cueKind = null;
    if (this.mode !== 'play') this.onBeat = true;

    if (this.tremor > 0) {
      this.tremor -= dt;
      if (Math.random() < 0.3) L.impulse(n.camX + Math.random() * n.viewW, rand(-90, 90), 6);
    }
    if (this.mode === 'title') {
      this.morphT += dt;
      this.crumbles = [];
      // Coming back from a game: the line grows back from the left, what was on it finishes sinking, and he rises again.
      this.endX = Math.max(W.x - 1000, this.endX - dt * 600);
      this.updateSinepedes(dt);
      this.updateUrchins(dt);
      this.updateWorms(dt);
      this.idleBoss(dt);
      if (W.state === 'dead' && W.t > W.linger + 0.3 && !this.menu.holdsHimDown) W.rise(W.x);
      // The hints wait for him to have climbed out, and then start from the first.
      if (this.hintsFrom < 0 && W.state === 'ground') this.hintsFrom = this.time;
      // The line lies flat until he has risen out of it, or while the names run along it.
      if ((W.state === 'ground' || this.menu.page === 'credits') && Math.random() < dt * 1.5) L.impulse(n.camX + Math.random() * n.viewW, rand(-50, 50), 5);
      this.menu.step(dt);
      // START was picked (he pulled the word in): the game has taken over, music included.
      if (this.mode !== 'title') return;
      // The music starts once the title has formed and he has risen out of the line, and
      // as soon as the browser lets sound play. It keeps the game's own beat, all five layers.
      const settled = this.morphT >= MORPH_TIME && W.alive && W.state !== 'appear';
      if (settled && sfx.ready && DIFF.beatOn) this.startTitleMusic();
      if (this.titleMusic && this.beat.step(DIFF.startLevel)) sfx.beat(this.beat.seconds, this.beat.beatOfBar, this.beat.meter, LAYERS);
      return;
    }
    // The word on the line behind goes on by, a game over or not.
    if (this.endWord >= 0) {
      this.endWord += dt;
      if (endWordGone(this.neon.viewW, this.endWord, this.lineWord)) this.endWord = -1;
    }
    if (this.mode === 'over') { this.overT += dt; this.updateSinepedes(dt); this.updateUrchins(dt); this.updateQuake(dt); this.idleBoss(dt); this.keepApart(); return; }

    this.playTime += dt;
    if (this.mode === 'play') this.runTime += dt;
    if (DIFF.beatOn) this.stepBeat();
    for (const e of W.events.splice(0)) {
      if (e === 'appear') sfx.play('appear');
      else if (e === 'drag') { if (W.attack === 'wipe') sfx.wipe(W.facing, this.heard(mark('wipe', 'release'))); else sfx.play('drag', 0.7); }
      else if (e === 'release' && W.attack === 'wipe') this.pulses.push({ x: W.x + W.facing * 8, dir: W.facing, side: W.side, kind: 'wipe', spent: false });
      else if (e === 'haul') this.haul();
      else if (e === 'flipDown') sfx.flip(false);
      else if (e === 'flipUp') sfx.flip(true);
      else if (e === 'inflate') sfx.inflate(this.heard(TUNE.takeoff));
      else if (e === 'fly') this.fx.burst(W.x, L.sample(W.x), 20, 45, COLORS.wavell, 0, 0.35);
      else if (e === 'land') { sfx.deflate(this.heard(TUNE.landTime)); this.fx.burst(W.x, L.sample(W.x), 14, 50, COLORS.wavell, 60, 0.4); }
      else if (e === 'dizzy') sfx.play('offline', 0.6);
      else if (e === 'grow') {
        sfx.grew(W.size);
        this.fx.burst(W.x, L.sample(W.x) - W.side * 14, 24, 60, COLORS.wavell, 0, 0.45);
        n.shake = Math.max(n.shake, 0.4);
        if (DIFF.sizePoints > 0) this.teach('multiplier', `BIGGER IS RICHER: every point now counts ×${this.multiplier}`, `BIGGER IS RICHER: every point now counts ×${this.multiplier}`);
      } else if (e === 'shrink') {
        sfx.shrank(W.size);
        this.fx.burst(W.x, L.sample(W.x) - W.side * 14, 26, 70, COLORS.danger, 60, 0.5);
        n.shake = Math.max(n.shake, 1);
        this.teach('shrink', 'THAT HIT TOOK A CIRCLE: with none left it is game over', 'THAT HIT TOOK A CIRCLE: with none left it is game over');
      }
    }

    // The end of the line crumbles in, faster every level, and
    // a lead can only be built up so far. Stopping for anything costs ground.
    if (this.endGrace > 0) this.endGrace -= dt;
    // It keeps going through a burning creature: the burn is the end of the line.
    else if (W.alive && W.state !== 'appear') this.endX += this.endSpeed * dt;
    // Carried back by a wiped Whiplash: the usual limit on his lead waits until the wave is gone
    // and the end has crumbled back within it, or it would pull the end straight back in.
    if (W.x - this.endX <= DIFF.endLead && !this.whiplashes.some((b) => b.dir < 0) && !this.rageWaves.some((r) => r.dir < 0)) this.endCarried = false;
    this.endX = Math.max(this.endX, this.endCarried ? n.camX - WHIPLASH_OFF : W.x - DIFF.endLead);
    // He had to turn left to wipe it, so he is often still walking left: the camera follows him,
    // and the end must not slide into view and meet him before its pause is over.
    if (this.endGrace <= 0) this.endHeld = false;
    if (this.endHeld) this.endX = Math.min(this.endX, n.camX - WHIPLASH_OFF);
    // The HUD bar: the line left behind him, or full while the end is held. It eases, not jumps.
    const lead = this.endHeld ? 1 : clamp((W.x - this.endX) / DIFF.endLead, 0, 1);
    this.lead += (lead - this.lead) * Math.min(1, dt * 8);
    // Sparks come off the break; the line trembles near it. While he burns,
    // he is the end of the line, so the break itself keeps still.
    const crumbling = (W.state === 'dead' && W.death === 'fall') || this.crumbles.length > 0;
    // Just grown: a few motes of light lift off him.
    if (W.alive && W.glowing > 0 && Math.random() < dt * 22) {
      const a = W.auraPoints(L), i = Math.floor(Math.random() * (a.length / 2)) * 2;
      if (a.length) this.fx.spark(a[i], a[i + 1], rand(-8, 8), -W.side * rand(14, 32), rand(0.5, 0.9), '#ffe680', 0, 0);
    }
    // The line being eaten: sparks fan out evenly to the left and fade where they are.
    if (!crumbling && Math.random() < dt * 40) {
      this.fx.disperse(this.endX, L.sample(this.endX), COLORS.line, Math.PI / 2, Math.PI * 1.5);
    }
    if (!crumbling && Math.random() < dt * 8) L.impulse(this.endX + rand(8, 30), rand(-30, 30), 3);
    if (W.alive && (W.onLine || W.state === 'appear') && this.endX >= W.x - 5) W.kill('fall');

    if (this.threatsAround()) this.calm = DIFF.soloGap;
    else this.calm = Math.max(0, this.calm - dt);
    this.sinceSpawn += dt;
    this.spawnSinepedes(dt);
    this.spawnUrchins(dt);
    this.spawnWorms(dt);
    this.updateBubbles(dt);
    this.updateSparkles(dt);
    // Sparks riding Wavell's waves (the waves themselves are in the line).
    // Sparks ride a wipe's crest.
    for (const p of this.pulses) {
      p.x += p.dir * L.c * dt;
      if (Math.random() < 0.6) this.fx.spark(p.x, L.sample(p.x), rand(-20, 20), -p.side * rand(10, 40), 0.4, '#fff3a0', 60 * p.side);
      if (this.mode === 'play') this.strike(p);
    }
    this.pulses = this.pulses.filter((p) => !p.spent && p.x < n.camX + n.viewW + 60 && p.x > n.camX - 60);
    this.updateSinepedes(dt);
    this.updateUrchins(dt);
    this.updateWorms(dt);
    this.keepApart();
    this.updateWhiplashes(dt);
    this.updateSummons(dt);
    this.updateBoss(dt);
    this.updateTidals(dt);
    this.updateRefluxes(dt);
    this.updateRage(dt);
    this.updateQuake(dt);
    this.updateOrca(dt);
    if (this.hintT > 0) this.hintT -= dt;
    this.handleDeath();

    // Beaten, the boss leaves a moment of quiet, then the levels start over, harder: the line continues.
    if (this.winT > 0) {
      this.winT -= dt;
      if (this.winT <= 0) {
        this.loop++;
        this.visited.clear();
        this.visitLevel = this.pickVisit();
        this.levelFrom = this.score;
        this.level = 1;
        this.loopBase = this.score - levelStart(this.stage);
        this.playTime = 0;
        // Every enemy is due at once: from the first moment of a new loop they all come, together.
        this.sineClock = at('sineEvery', this.ramp);
        this.urchinClock = at('urchinEvery', this.ramp);
        this.wormClock = at('wormEvery', this.ramp);
        this.bubbleClock = at('bubbleEvery', this.ramp);
        this.backClock = DIFF.backCheck;
        this.refluxClock = DIFF.refluxCheck;
        // No banner: THE LINE CONTINUES is written along the nearest line behind, right to left.
        this.tremor = 1.2;
        this.neon.shake = 1.5;
        sfx.play('level');
        this.write(END_WORD);
        // A time signature with a shorter bar, so the enemies' cues come closer: it comes in on the next bar.
        this.beat.setMeter(shorterMeter(this.beat.meter));
      }
    }
    // Level 10 is the last: the boss fight.
    if (!this.bossTime && this.level < DIFF.lastLevel && this.score - this.loopBase >= levelStart(this.stage + 1)) {
      this.level++;
      this.levelFrom = this.score;
      this.levelUp();
      if (DIFF.lifeEvery > 0 && this.level % DIFF.lifeEvery === 0) this.lives++;
      if (this.level >= DIFF.lastLevel) this.startBoss();
    }
    this.maybeVisit();
  }

  /** The level he visits in this loop: visitLevel, or any up to visitLevelTo, at random (0: none). */
  private pickVisit() {
    const a = DIFF.visitLevel, b = Math.max(a, DIFF.visitLevelTo);
    if (a <= 0) return 0;
    return a + Math.floor(Math.random() * (b - a + 1));
  }

  /**
   * Near the end of his visit level, once the line is quiet, the boss comes to check on
   * Wavell: one power, and he goes. The first loop he shows the cat; after that any power
   * but the front wave, kept for the fight.
   */
  private maybeVisit() {
    const W = this.wavell, k = this.visitLevel > 0 && this.level === this.visitLevel && this.level < DIFF.lastLevel;
    if (!k || this.visited.has(this.level) || this.bossTime || this.mode !== 'play' || this.quiet) return;
    // Partway through it (counted from when it began, so a game started at a later level,
    // or jumped to one, gets a visit too), but not with the next level already due.
    // A level's length goes by the stage: on later loops levels cost more, as levels 11, 12...
    const span = levelStart(this.stage + 1) - levelStart(this.stage);
    if (this.score - this.levelFrom < DIFF.visitAt * span || this.score - this.loopBase >= levelStart(this.stage + 1)) return;
    if (!W.alive || !W.onLine || W.state === 'appear' || this.whiplashes.length || this.refluxes.length || this.tidals.length || this.knot || this.raging || this.orca) return;
    this.visited.add(this.level);
    const others = Object.keys(BOSS.powers).filter((p) => !BOSS.powers[p].steps.some((s) => s.fire === 'slam') && BOSS.powers[p].steps.length);
    const pick = this.loop === 0 ? 'cat' : others[Math.floor(Math.random() * others.length)];
    this.summon(BOSS.powers[pick] ? pick : others[0]);
  }

  /** The music starts going quiet: once it is, the Silencer comes up (visit: the power he brings, or null for the fight). */
  private summon(visit: string | null) {
    this.summons = { visit, t: HUSH_TIME, from: this.musicLayers };
  }

  /** The music hushing: when it is quiet, he comes up. */
  private updateSummons(dt: number) {
    const s = this.summons;
    if (!s) return;
    s.t -= dt;
    // Before the fight the line quakes where he will come up, harder and harder, with a deep rumble.
    if (!s.visit && s.t <= QUAKE_LEAD && s.t > 0) {
      const L = this.line, q = 1 - s.t / QUAKE_LEAD, x0 = this.wavell.x + this.bossAhead;
      if (!s.quaking) {
        s.quaking = true;
        this.bossHush?.();
        this.bossHush = sfx.quake(this.heard(s.t + RISE_TIME));
      }
      if (Math.random() < 0.15 + 0.6 * q) L.impulse(x0 + rand(-50, 50) * (0.4 + q), rand(-1, 1) * (12 + 50 * q), 4 + 4 * q);
      if (Math.random() < 0.04 + 0.3 * q) this.fx.spark(x0 + rand(-30, 30), L.sample(x0) - 1, rand(-20, 20), rand(-80, -30) * (0.5 + q), rand(0.3, 0.6), Math.random() < 0.5 ? '#ffffff' : COLORS.line, 160);
      this.neon.shake = Math.max(this.neon.shake, 0.5 * q * q);
    }
    if (s.t > 0) return;
    this.summons = null;
    if (s.visit) this.visitArrives(s.visit);
    else this.bossArrives();
  }

  private visitArrives(power: string) {
    const W = this.wavell;
    this.boss = new Flattener(W.x + this.bossAhead);
    this.boss.visit(power);
    // No shake: he comes up quietly, with a low tremble.
    this.bossHush = sfx.rumble(this.heard(1.5));
  }

  /** The nearest line behind starts writing a word, coming in at the right: a word still going by gives way. */
  private write(word: string) {
    this.lineWord = word;
    this.endWord = 0;
  }

  private levelUp() {
    // No banner: the level is written along the nearest line behind, right to left.
    this.write(levelWord(this.level, this.level >= DIFF.lastLevel));
    this.tremor = 1.2;
    this.neon.shake = 1.5;
    sfx.play('level');
  }

  // ---------------------------------------------------------------- the boss

  /**
   * For the difficulty editor: jump to a level. The last one brings the boss on at once,
   * and leaving it sends him back into the line.
   */
  goToLevel(level: number) {
    this.level = Math.max(1, level);
    this.levelFrom = this.score;
    if (this.mode !== 'play') return;
    if (this.level === DIFF.lastLevel) {
      if ((!this.boss || this.boss.visitor) && this.winT <= 0 && this.summons?.visit !== null) { this.levelUp(); this.startBoss(); }
    } else if (this.level < DIFF.lastLevel && this.summons) this.summons = null;
    else if (this.level < DIFF.lastLevel && this.boss) {
      this.boss.sink();
      this.bossHush?.();
      this.bossHush = null;
      this.tidals = [];
    }
  }

  /** For the lab: the fight from its start, the music going quiet first, or (now) with him coming straight up. */
  summonBoss(now = false) {
    this.startBoss();
    if (!now) return;
    this.summons = null;
    this.bossArrives();
  }

  /** The line clears and the music goes quiet, then THE SILENCER climbs out of it ahead of Wavell. */
  private startBoss() {
    this.quake?.end();
    this.quake = null;
    for (const s of this.sinepedes) s.sink();
    for (const u of this.urchins) u.sink();
    for (const w of this.worms) w.sink();
    for (const b of this.bubbles) b.pop();
    this.whiplashes = [];
    this.refluxes = [];
    this.summon(null);
  }

  private bossArrives() {
    const W = this.wavell;
    this.boss = new Flattener(W.x + this.bossAhead);
    // No title: the screen shakes as he climbs out. The quake's rumble carries on through it.
    this.tremor = RISE_TIME;
    this.neon.shake = 1.4;
    this.bossHush ??= sfx.rumble(this.heard(RISE_TIME));
    this.teach('boss', 'THE SILENCER: nothing you do hurts him. Only his own wave sent back can!', 'THE SILENCER: nothing you do hurts him. Only his own wave sent back can!');
  }

  /** How far ahead of Wavell the boss can be and still be all in view, in his widest shape. */
  private get bossReach() {
    const n = this.neon;
    return n.viewW * (1 - n.focus) - BOSS_HALF - 6;
  }
  /** Where he stands, ahead of Wavell: as far as he is told, but all in view. */
  private get bossAhead() { return Math.min(DIFF.bossAhead, this.bossReach); }

  /** Off the play screen (the title, game over), he only finishes what he is doing. */
  private idleBoss(dt: number) {
    const B = this.boss;
    if (!B) return;
    B.update(dt, true, false);
    B.events.length = 0;
    if (B.done) this.boss = null;
  }

  private updateBoss(dt: number) {
    const B = this.boss, W = this.wavell, L = this.line, n = this.neon;
    if (!B) return;
    const active = W.alive && W.state !== 'appear';
    B.update(dt, this.onBeat, active);
    // He walks on to the right, keeping out of reach, and gets away faster when closed in on.
    if (B.visitor && (B.state === 'leave' || B.state === 'melt')) {
      // Leaving after a visit, he keeps going right as he sinks, so Wavell never walks into him.
      const ahead = B.x - W.x;
      B.x += clamp(DIFF.bossSpeed * 2 + (this.bossAhead - ahead) * 2.5, DIFF.bossSpeed * 2, DIFF.bossRun * 1.5) * dt;
    } else if (B.state !== 'melt' && B.state !== 'done' && !B.away && active) {
      const reach = this.bossReach, ahead = B.x - W.x;
      B.x += clamp(DIFF.bossSpeed + (this.bossAhead - ahead) * 2.5, 0, DIFF.bossRun) * dt;
      B.x = Math.min(B.x, W.x + reach);
    }
    if ((B.state === 'rise' || B.state === 'reform') && Math.random() < 0.6) L.impulse(B.x + rand(-20, 20), rand(-30, 30), 4);
    // Climbing out for the fight, bits of the line fly off him.
    if (B.state === 'rise' && !B.visitor && Math.random() < 0.5) {
      const x = B.x + rand(-1, 1) * Math.max(10, B.half);
      this.fx.spark(x, L.sample(x) - 2, rand(-40, 40), rand(-110, -40), rand(0.3, 0.7), Math.random() < 0.6 ? COLORS.line : '#ffffff', 200);
    }
    this.guard(B);
    // Walking into him hurts, and throws Wavell back.
    if (B.solid && W.alive && W.onLine && W.safe <= 0 && W.x + 6 > B.front && W.x < B.back) {
      W.hurt('zap');
      W.bounce(-DIFF.bounce);
    }
    this.updateSaw(B);
    this.bossSparks(B);
    for (const e of B.events.splice(0)) {
      if (e === 'surge') {
        // Out of the low mound he surges up.
        L.impulse(B.x, 140, 24);
        n.shake = Math.max(n.shake, 2.4);
        this.fx.burst(B.x, L.sample(B.x), 30, 90, COLORS.line, 0, 0.6);
      } else if (e === 'glare') {
        // His eyes turn red, with a flare, and a sting.
        for (const [ex, ey] of B.eyePoints(L)) this.fx.burst(ex, ey, 12, 50, COLORS.eye, 0, 0.4);
        n.shake = Math.max(n.shake, 0.9);
        sfx.glare();
      } else if (e === 'bristle') {
        // Whatever he was doing stops: its sound too.
        this.bossHush?.();
        this.bossHush = sfx.crunch(this.heard(0.5), 0.7, 3);
        n.shake = Math.max(n.shake, 0.8);
        L.impulse(B.x, 60, 10);
        this.teach('bossGuard', 'NO GETTING PAST THE SILENCER: he bristles at a bubble that comes close', 'NO GETTING PAST THE SILENCER: he bristles at a bubble that comes close');
      } else if (e === 'windup') {
        // Tide-Al builds up: a deep sound rising until it crashes (or, with no crash coming, for the step).
        this.bossHush = sfx.tideRise(this.heard(B.buildTime || B.stepTime || 2 * BEAT_SECONDS), this.heard(2 * BEAT_SECONDS));
        this.teach('tidal', 'TIDE-AL IS BUILDING UP: SWIPE ↕ facing the wave to send it back at him', 'TIDE-AL IS BUILDING UP: {drag} facing the wave sends it back at him');
      } else if (e === 'slam') {
        const x = B.front - 6;
        L.pulse(x, -DIFF.bossWaveAmp, TUNE.tidalWidth, -1, DIFF.bossWaveSpeed);
        L.impulse(B.x, 120, 16);
        this.tidals.push({ x, dir: -1, amp: DIFF.bossWaveAmp, done: false, gone: false });
        this.bossHush?.();
        this.bossHush = null;
        this.fx.burst(x, L.sample(x), 24, 70, COLORS.danger, 0, 0.5);
        // It bursts into a splash where it comes down, all along it.
        this.fx.splash(B.front, B.front + (B.back - B.front) * 0.6, (sx) => L.sample(sx), COLORS.line, B.scale);
        for (let i = 0; i < 14; i++) this.fx.spark(x + rand(-10, 14), L.sample(x) - rand(0, 6), rand(-90, 30), rand(-120, -30), rand(0.4, 0.9), '#ffffff', 220);
        n.shake = Math.max(n.shake, 1.8);
        this.tremor = Math.max(this.tremor, 0.5);
        sfx.tideCrash();
      } else if (e === 'meow') {
        sfx.meow();
        this.teach('bossCat', 'THE CAT SHOOTS ALONG THE LINE: be on the other side of it', 'THE CAT SHOOTS ALONG THE LINE: {down} or {up} to be on the other side of it');
      } else if (e === 'shoot') {
        const [bx, by] = B.butt(L);
        // Shot heights are in Wavell's heights at his smallest: a high one clears him unless he has grown.
        this.refluxes.push(reflux(bx - n.camX - 2, -1, B.shot.side, W, 0, B.shot.height * WAVELL_HEIGHT));
        this.fx.burst(bx, by, 16, 50, COLORS.danger, 0, 0.35);
        sfx.play('reflux');
      } else if (e === 'whirr') {
        this.bossHush = sfx.whirr(this.heard(B.stepTime + 2.5));
        this.sawPassed = false;
        this.teach('bossSaw', 'THE SAW CUTS THROUGH BOTH SIDES OF THE LINE: float over it', 'THE SAW CUTS THROUGH BOTH SIDES OF THE LINE: float over it ({up})');
      } else if (e === 'roll') n.shake = Math.max(n.shake, 0.6);
      else if (e === 'flatten') {
        this.bossHush?.();
        L.impulse(B.x, 60, 10);
        B.reform(W.x + this.bossAhead);
      } else if (e === 'croak') {
        sfx.croak();
        this.teach('bossToad', 'THE TOAD\'S BUBBLES RISE ON BOTH SIDES OF THE LINE AND BURST: keep clear of them', 'THE TOAD\'S BUBBLES RISE ON BOTH SIDES OF THE LINE AND BURST: keep clear of them');
      } else if (e === 'bubble') {
        this.toadBubble(B);
        if (++this.blubs % 3 === 0) sfx.croak();
      }
      else if (e === 'melted') this.bossBeaten(B);
      else if (e === 'leave') {
        // His visit is over: he sinks back into the line, and a small hump rolls away.
        L.pulse(B.x, -12, 18, 1);
        sfx.rumble(this.heard(1));
      }
    }
    // Sent back into the line (the difficulty editor leaving level 10), he is gone once melted.
    if (this.boss === B && B.done) this.boss = null;
  }

  /**
   * What his charging throws off. Tide-Al building up: spray off the crest, more as it
   * grows. The cat charging a shot: sparks drawn in to its rear, faster as it fills.
   */
  private bossSparks(B: Flattener) {
    const L = this.line, s = B.step;
    if (!s || !B.charging) return;
    if (s.fire === 'shoot') {
      if (!B.chargingShot) return;
      const c = B.shotCharge, [bx, by] = B.butt(L);
      for (let i = 0; i < 3; i++) {
        if (Math.random() > 0.25 + 0.75 * c) continue;
        const a = rand(0, Math.PI * 2), r = rand(8, 16) * (1.2 - 0.5 * c), life = rand(0.18, 0.3);
        this.fx.spark(bx + Math.cos(a) * r, by + Math.sin(a) * r, (-Math.cos(a) * r) / life, (-Math.sin(a) * r) / life, life, Math.random() < 0.4 ? '#fff1b0' : COLORS.danger, 0, 0);
      }
    } else if (B.buildTime > 0 && Math.random() < 0.3 + 0.6 * B.charge) {
      const [cx, cy] = B.crest(L);
      this.fx.spark(cx + rand(-6, 6), cy - rand(0, 3), rand(-70, 10), rand(-60, -10), rand(0.3, 0.6), Math.random() < 0.6 ? '#ffffff' : '#bfe8ff', 160);
    }
  }

  /**
   * A bubble that floats close to the Silencer, or tries to get past him, makes him bristle
   * into the urchin. Its spikes pop a bubble that touches them, and the one turned at the
   * bubble shoots out until it does.
   */
  private guard(B: Flattener) {
    const W = this.wavell, L = this.line;
    if (!W.alive || W.state === 'appear' || this.mode !== 'play') return;
    if (W.flying && W.x + W.bubbleR > B.front - BOSS_GUARD) B.bristle();
    if (!B.bristling || !W.flying) return;
    const dx = W.x - B.x, dh = L.sample(B.x) - W.by, d = Math.hypot(dx, dh);
    const reach = Math.max(0, d - B.spikeR - W.bubbleR * 0.5);
    B.aim(dx, dh, reach + 4);
    if (W.safe <= 0 && (d < B.spikeR + W.bubbleR || B.lunge >= reach)) W.hurt('pop');
  }

  /** The saw cuts through the line, both sides: only a bubble high enough clears it. It flattens out before the end of the line. */
  private updateSaw(B: Flattener) {
    const W = this.wavell, L = this.line, n = this.neon;
    if (!B.sawing) return;
    const cx = B.x, cy = L.sample(cx), R = B.sawR + 2;
    if (B.away && Math.random() < 0.7) this.fx.spark(cx + rand(-3, 3), cy, rand(30, 90), rand(-50, 50), 0.3, '#fff3a0', 0);
    if (W.alive && W.state !== 'appear' && W.safe <= 0) {
      if (W.onLine && Math.abs(W.x - cx) < R + 4) W.hurt('zap');
      else if (W.flying && Math.hypot(W.x - cx, W.by - cy) < R + W.bubbleR) W.hurt('pop');
    }
    if (B.away && !this.sawPassed && cx < W.x - R) {
      this.sawPassed = true;
      if (W.flying) this.addScore(6, W.x, W.by - 18);
    }
    if (B.away && cx - R < Math.max(this.endX + 40, n.camX + 16)) B.stopSaw();
  }

  /** Sunk as a toad, he blisters bubbles anywhere along the line in view, on either side of it, that float off and burst. */
  private toadBubble(B: Flattener) {
    const W = this.wavell, n = this.neon;
    for (let tries = 0; tries < 5; tries++) {
      const x = rand(n.camX + 20, n.camX + n.viewW - 20);
      if (Math.abs(x - W.x) < 18 || (x > B.front - 10 && x < B.back + 10) || this.clash(x, BUBBLE_ROOM)) continue;
      this.bubbles.push(new BubbleBurst(x, Math.random() < 0.5 ? 1 : -1, this.inBeats(0.8), this.inBeats(DIFF.bubbleFlyTime)));
      sfx.blub(0.8);
      return;
    }
  }

  /** Hit by his own wave: he loses a size, and gets angrier. */
  private bossHit(x: number) {
    const B = this.boss, L = this.line, n = this.neon;
    if (!B || !B.vulnerable) return;
    B.hit();
    const y = L.sample(x) - B.half;
    this.bossHush?.();
    this.addScore(DIFF.bossHitPoints, x, y - 20);
    this.fx.burst(x, y, 30, 90, '#ffffff', 0, 0.6);
    this.fx.burst(x, y, 20, 60, COLORS.danger, 0, 0.6);
    L.impulse(B.x, 140, 18);
    n.shake = Math.max(n.shake, 1.8);
    this.tremor = Math.max(this.tremor, 0.6);
    this.dropSparkles(B.front - 12);
    sfx.bossHit();
  }

  /** Flattened: he melts into one huge hump that rolls away, and the line goes on. */
  private bossBeaten(B: Flattener) {
    const L = this.line;
    L.pulse(B.x, -26, 22, 1);
    this.addScore(DIFF.bossWinPoints, B.x, L.sample(B.x) - 40);
    for (let i = 0; i < 3; i++) this.dropSparkles(B.x - 40 + i * 30);
    this.boss = null;
    this.tidals = [];
    this.winT = 3.5;
    this.tremor = 1.5;
    this.neon.shake = 2;
    sfx.play('level');
    sfx.grew(DIFF.growMax);
  }

  /** A front wave's speed, signed the way it rolls. */
  private tidalVel(t: Tidal) { return t.dir * (t.dir > 0 ? DIFF.bossWaveBack : DIFF.bossWaveSpeed); }

  /**
   * His front wave rolls in at Wavell. He wipes it back facing it, which sends it at
   * the boss, or pulls it flat facing it, or floats over it.
   */
  private updateTidals(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon, B = this.boss;
    for (const t of this.tidals) {
      const vel = this.tidalVel(t);
      t.x += vel * dt;
      const short = Math.max(0, t.amp + L.sample(t.x));
      L.carry(t.x, -t.amp, TUNE.tidalWidth, vel, -short * TUNE.tidalSwell);
      // It spills as it rolls: the crash's jets and drops, thrown off its crest forward and
      // down the way it goes (bottom left coming in), one jet to five drops as in the crash,
      // sized to its height. Short-lived: they are gone before they reach far.
      for (let k = TUNE.tidalSpray * dt; k > 0; k--) {
        if (k < 1 && Math.random() >= k) break;
        const sx = t.x + t.dir * rand(0, TUNE.tidalWidth * 0.6), size = TUNE.tidalSpraySize * t.amp / 50, color = t.dir < 0 ? COLORS.line : '#ffffff';
        // Faster than the wave itself, so the water runs out ahead of its crest.
        this.fx.spill(sx, L.sample(sx), vel * TUNE.tidalSprayAhead, color, size, TUNE.tidalSprayLife, L.sample(sx + t.dir * TUNE.tidalWidth * 2.5));
      }
      // Spray blown off its crest as it rolls.
      if (Math.random() < 0.5) this.fx.spark(t.x + t.dir * rand(0, 6), L.sample(t.x) - rand(0, 3), t.dir * rand(20, 70), rand(-50, -10), rand(0.25, 0.5), t.dir < 0 ? '#ffd0c0' : '#ffffff', 160);
      if (t.dir > 0) {
        if (!B || B.away || t.x < B.front + 4) continue;
        t.gone = true;
        L.calm(t.x, 26);
        if (B.vulnerable) this.bossHit(t.x);
        else this.fx.burst(t.x, L.sample(t.x), 14, 40, '#ffffff', 0, 0.35);
        continue;
      }
      if (t.done || !W.alive || W.state === 'appear') continue;
      // A wipe facing it sends it back: its crest, or the line held up as it comes.
      const thrown = this.pulses.find((p) => p.kind === 'wipe' && p.dir > 0 && p.x >= t.x - 4);
      if (thrown) thrown.spent = true;
      if (thrown || (W.holding && W.attack === 'wipe' && W.facing > 0 && t.x <= W.x + CATCH && t.x > W.x - 4)) {
        t.dir = 1;
        L.calm(t.x, 22);
        L.pulse(t.x, -t.amp, TUNE.tidalWidth, 1, DIFF.bossWaveBack);
        this.addScore(10, W.x, L.sample(W.x) - 30 * W.side);
        n.shake = Math.max(n.shake, 0.8);
        sfx.sentBack();
        continue;
      }
      if (t.x <= W.x) {
        t.done = true;
        if (W.flying) this.addScore(6, W.x, W.by - 18);
        else if (W.onLine) W.hurt('zap');
      }
    }
    this.tidals = this.tidals.filter((t) => !t.gone && t.x > n.camX - 30 && t.x < n.camX + n.viewW + 60);
  }

  /** Pulled flat by a pull facing it. */
  private cancelTidal(t: Tidal) {
    const L = this.line, W = this.wavell;
    L.calm(t.x, TUNE.tidalWidth * 2);
    t.gone = true;
    this.addScore(10, W.x, L.sample(W.x) - 30 * W.side);
    this.fx.burst(t.x, L.sample(t.x), 16, 45, COLORS.danger, 0, 0.35);
    this.neon.shake = Math.max(this.neon.shake, 0.6);
    sfx.play('kill', 0.5);
  }


  /** On each beat: the music's next beat. */
  private stepBeat() {
    // After the boss, enemies come in on two beats a bar from the start.
    const hit = this.beat.step(this.loop > 0 ? Math.max(this.ramp, DIFF.cueTwoFrom) : this.ramp, this.stage);
    if (!hit) return;
    this.onBeat = true;
    this.cue = this.beat.cueBeats;
    if (this.cue) this.cueKind = this.mostOverdue();
    const h = this.herald, b = this.beat;
    if (h && h.beats !== null && --h.beats <= 0) {
      // The cue beat a Sinepede was called for: it takes it, as if it had come in on it.
      h.due = true;
      this.cue = false;
    } else if (b.cueAt((b.beatOfBar + b.heraldBeats) % b.beats, this.ramp) && this.sineDue() && this.mostOverdue() === 'sine') {
      // Two quarters before a cue beat it would take (six eighths in 6/8, four in 7/8), the
      // Sinepede is called, so it is heard coming.
      this.callSine(b.heraldBeats);
    }
    sfx.beat(this.beat.seconds, this.beat.beatOfBar, this.beat.meter, this.musicLayers, this.bossLayers, this.musicVolume, this.bossVolume);
  }

  /**
   * Every enemy on the line, from the left. One on its way out (fading, sinking, melting,
   * spikes going back in) still takes up its room until it has gone, so nothing comes in
   * or crawls through on top of it. One in the air takes up none.
   */
  private spans(): Span[] {
    const out: Span[] = [];
    for (const s of this.sinepedes) if (s.state !== 'done' && s.segs.length) out.push({ x0: s.x, x1: s.back, shift: (d) => { s.x += d; }, end: () => s.sink() });
    for (const w of this.worms) if (w.state !== 'done') out.push({ x0: w.x, x1: w.back, shift: w.harmful && w.state !== 'bite' ? (d) => { w.x += d; } : undefined, end: () => w.sink() });
    for (const u of this.urchins) if (u.state !== 'done') out.push({ x0: u.x - u.reach, x1: u.x + u.reach, shift: u.moving ? (d) => { u.x += d; } : undefined, end: () => u.sink() });
    for (const b of this.bubbles) if (b.harmful && !b.airborne) out.push({ x0: b.x - b.r - 3, x1: b.x + b.r + 3, end: () => b.pop() });
    return out.sort((a, b) => a.x0 - b.x0);
  }

  /** Would something new at x, with this much room on each side, touch an enemy? */
  private clash(x: number, room: number) {
    return this.spans().some((s) => x + room + ENEMY_GAP > s.x0 && x - room - ENEMY_GAP < s.x1);
  }

  /**
   * Enemies never overlap. Those that crawl queue up behind what is ahead of them, and
   * one thrown back or grown into another shoves it along, or is stopped by it if it
   * stays put. Two that stay put can only meet if one grew: the later one goes.
   */
  private keepApart() {
    const s = this.spans();
    const move = (a: Span, d: number) => { a.shift?.(d); a.x0 += d; a.x1 += d; };
    for (let i = 1; i < s.length; i++) {
      const over = s[i - 1].x1 + ENEMY_GAP - s[i].x0;
      if (over > 0 && s[i].shift) move(s[i], over);
    }
    for (let i = s.length - 2; i >= 0; i--) {
      const over = s[i].x1 + ENEMY_GAP - s[i + 1].x0;
      if (over <= 0) continue;
      if (s[i].shift) move(s[i], -over);
      else if (s[i + 1].shift) move(s[i + 1], over);
      else s[i + 1].end();
    }
  }

  /** Is anything out there that he has to deal with? */
  private threatsAround() {
    return this.herald !== null || this.sinepedes.some((s) => s.harmful) || this.worms.some((w) => w.harmful) || this.bubbles.some((b) => b.harmful)
      || this.urchins.some((u) => u.standing) || this.whiplashes.length > 0 || this.refluxes.length > 0 || (this.orca?.harmful ?? false);
  }

  /** How many things out there he has to deal with, a Sinepede still on its way included. */
  private threatCount() {
    let n = this.herald !== null ? 1 : 0;
    for (const s of this.sinepedes) if (s.harmful) n++;
    for (const w of this.worms) if (w.harmful) n++;
    for (const b of this.bubbles) if (b.harmful) n++;
    for (const u of this.urchins) if (u.standing) n++;
    return n + this.whiplashes.length + this.refluxes.length + (this.orca?.harmful ? 1 : 0);
  }

  /**
   * On the early levels threats come one at a time, with a moment of clear line between
   * them. After that only a few at once (threatMax, rising slowly with the level), and
   * never two coming in closer together than spawnGap. Their clocks wait meanwhile, so
   * each kind still gets its turn.
   */
  private canSpawn() {
    if (this.bossTime || this.quake || this.rageWaves.length > 0 || (this.knot !== null && !this.knot.waiting)) return false;
    if (this.loop === 0 && this.ramp <= DIFF.soloUntil) return this.calm <= 0 && !this.threatsAround();
    // One more out there than last asked: something just came in, and the gap starts over.
    const n = this.threatCount();
    if (n > this.threatsSeen) this.sinceSpawn = 0;
    this.threatsSeen = n;
    return this.sinceSpawn >= DIFF.spawnGap && n < this.threatCap;
  }

  /**
   * With few beats to come in on, the kind that comes most often would take them all.
   * So they take turns: the one furthest past its time goes next.
   */
  private mostOverdue(): EnemyKind | null {
    const W = this.wavell, t = this.played, l = this.ramp;
    const free = this.whiplashes.length === 0 && this.refluxes.length === 0;
    const late: [EnemyKind, number][] = [];
    if (l >= DIFF.sineLevel) late.push(['sine', this.sineClock / at('sineEvery', l)]);
    if (t >= DIFF.urchinFrom) late.push(['urchin', this.urchinClock / at('urchinEvery', l)]);
    if (t >= DIFF.wormFrom) late.push(['worm', this.wormClock / at('wormEvery', l)]);
    if (t > DIFF.bubbleFrom) late.push(['bubble', this.bubbleClock / at('bubbleEvery', l)]);
    if (this.ramp >= DIFF.backLevel && t > DIFF.backFrom && free && this.whiplashStart < W.x - WHIPLASH_ROOM) late.push(['back', this.backClock / DIFF.backCheck]);
    if (t > DIFF.refluxFrom && free) late.push(['reflux', this.refluxClock / DIFF.refluxCheck]);
    const due = late.filter((k) => k[1] >= 1).sort((a, b) => b[1] - a[1]);
    return due.length ? due[0][0] : null;
  }

  /** Seconds into the level, as the enemies' first-after times read it: after the boss, every kind may come from the start. */
  private get played() { return this.loop > 0 ? Infinity : this.playTime; }
  /** How many threats may be out at once: after the boss, as many as ever (threatMaxCap) from the start. */
  private get threatCap() { return Math.floor(this.loop > 0 ? DIFF.threatMaxCap : at('threatMax', this.ramp)); }

  /** May this kind come in now? */
  private takes(kind: EnemyKind) {
    return this.cue && (this.cueKind === null || this.cueKind === kind);
  }

  /** A warning or a fuse, in whole beats with the beat on, so what comes after it falls on one. */
  private inBeats(seconds: number, least = 1) {
    return DIFF.beatOn ? Math.max(least, Math.round(seconds / BEAT_SECONDS)) * BEAT_SECONDS : seconds;
  }

  /** How long a sound lasting this much game time lasts: the world runs at the tempo. */
  private heard(seconds: number) {
    return DIFF.beatOn ? seconds / this.beat.speed : seconds;
  }

  /** A countdown to something that makes a sound: at the end it waits for the beat. */
  private countDown(warn: number, dt: number) {
    const left = warn - dt;
    return left > 0 || this.onBeat ? left : 1e-6;
  }

  private spawnSinepedes(dt: number) {
    const W = this.wavell, n = this.neon;
    if (!W.alive || W.state === 'appear') return;
    if (this.bossTime) { this.herald = null; return; }
    // Called two beats ago, it comes in now, as its hum has been saying. With the beat on,
    // stepBeat() says when: on the cue beat it was called for.
    const h = this.herald;
    if (h) h.steps--;
    if (h && (h.due || (h.beats === null && h.steps <= 0))) {
      this.herald = null;
      const s = new Sinepede(n.camX + n.viewW + SINE_ENTRY, h.speed, h.count, h.side);
      this.sinepedes.push(s);
      sfx.call(s.sides);
      this.teach('sinepede', 'SINEPEDE: a crest on your side: SWIPE ↔. A trough on the other: SWIPE ↕', 'SINEPEDE: a crest on your side: {pull}. A trough on the other: {drag}');
    }
    // The original only counts while you walk right; standing still is punished by the end of the line.
    // None on the first level: its clock only starts on the level they come from.
    if (this.quiet || !this.canSpawn() || this.ramp < DIFF.sineLevel) return;
    this.sineClock += dt * (W.vel > 0 ? 1 : DIFF.sineIdle);
    // With the beat off it is called whenever it is due, and comes in two beats' time later.
    if (!DIFF.beatOn && this.sineDue() && this.takes('sine')) {
      this.cue = false;
      this.callSine(null);
    }
  }

  /** Is it a Sinepede's time, and could one come? */
  private sineDue() {
    const W = this.wavell;
    return !this.herald && this.mode === 'play' && W.alive && W.state !== 'appear' && !this.quiet && !this.bossTime && this.canSpawn()
      && this.ramp >= DIFF.sineLevel && this.sineClock >= at('sineEvery', this.ramp);
  }

  /**
   * A Sinepede is called: its hum starts now and it comes in two beats later. Half start on
   * a crest (a sine), half on a trough (a cosine). Longer every few levels.
   */
  private callSine(beats: number | null) {
    this.sineClock = 0;
    this.herald = { steps: HERALD_STEPS, beats, due: false, speed: at('sineSpeed', this.ramp), count: Math.floor(at('sineSegs', this.ramp)), side: Math.random() < 0.5 ? 1 : -1 };
  }

  private spawnUrchins(dt: number) {
    const W = this.wavell;
    if (!this.canSpawn()) return;
    this.urchinClock += dt;
    if (!W.alive || W.state === 'appear' || this.quiet || this.played < DIFF.urchinFrom) return;
    if (this.urchinClock < at('urchinEvery', this.ramp) || !this.takes('urchin')) return;
    // Far ahead at first, closer every level, and always further than he can walk in the
    // warning, so he can stop. Always ahead, even when he has turned round: behind him is
    // where the end of the line is coming. Never off the screen, where he couldn't see it.
    const warn = this.inBeats(at('urchinWarn', this.ramp));
    const ahead = Math.max(at('urchinAhead', this.ramp), warn * TUNE.walkSpeed + 10) + rand(0, URCHIN_SPREAD);
    const x = Math.min(W.x + ahead, this.neon.camX + this.neon.viewW - URCHIN_EDGE);
    // No room there, or a Rage knot in the way: it tries again on a later beat.
    const k = this.knot;
    if (this.clash(x, URCHIN_ROOM) || (k && Math.abs(k.x - x) < KNOT_HALF + URCHIN_ROOM + ENEMY_GAP)) return;
    this.urchinClock = rand(-1, 0);
    const u = new Urchin(x, warn, DIFF.urchinHold);
    const rumble = sfx.rumble(this.heard(warn)), crackle = sfx.static(this.heard(warn));
    u.hush = () => { rumble(); crackle(); };
    this.urchins.push(u);
    this.cue = false;
    this.teach('urchin', 'DISTURCHIN: where the line fuzzes, spikes come out. SWIPE ↔ to pull it flat', 'DISTURCHIN: where the line fuzzes, spikes come out. {pull} pulls it flat');
  }

  private spawnWorms(dt: number) {
    const W = this.wavell, n = this.neon;
    if (!W.alive || W.state === 'appear' || this.played < DIFF.wormFrom) return;
    // Worms come faster for players who hide under the line.
    if (this.quiet || !this.canSpawn()) return;
    this.wormClock += dt * (W.under ? DIFF.wormUnder : 1);
    const every = at('wormEvery', this.ramp);
    if (this.wormClock >= every && this.takes('worm')) {
      this.cue = false;
      this.wormClock = rand(-1, 0);
      this.worms.push(new Worm(n.camX + n.viewW + 20, at('wormSpeed', this.ramp)));
      this.teach('worm', 'WORM: SWIPE ↔ to pull it flat', 'WORM: {pull} pulls it flat');
    }
  }

  /**
   * Caught by the end of the line, a creature burns along its contour as the end crumbles
   * through it, and nothing runs under it meanwhile.
   */
  private crumble(shape: Shape) {
    this.crumbles.push(new Crumble(shape, this.line));
  }

  /** How fast the end of the line crumbles in (u/s). */
  private get endSpeed() { return this.bossFight ? DIFF.bossEnd : at('endSpeed', this.ramp); }

  private updateSinepedes(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    const wSide = W.under ? -1 : 1;
    for (const s of this.sinepedes) {
      s.update(dt);
      if (this.mode !== 'play' || !s.harmful) continue;
      // The segment closest to him presses down, and is pressed, if it is on the other side.
      for (const seg of s.segs) seg.press = 1;
      const f = s.front(W.x);
      if (f) f.press = this.interfere(s.frontCentre(W.x), f.side !== wSide);
      if (W.alive && W.onLine && W.safe <= 0 && !s.recoiling) {
        const met = s.segAt(W.x + 8) ?? s.segAt(W.x - 8);
        if (met) this.bump(s, met.side);
      }
      if (W.flying && s.touches(L, W.x, W.by, W.bubbleR)) W.hurt('pop');
      if (s.x < this.endX + 2) {
        this.crumble(s.parts(L));
        L.impulse(s.x + SEG_W / 2, 80, 9);
        s.vanish();
      }
    }
    this.sinepedes = this.sinepedes.filter((s) => s.state !== 'done' && s.back > n.camX - 90);
  }

  private updateUrchins(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    for (const u of this.urchins) {
      u.update(dt, this.onBeat);
      // The fuzz is in its outline. Here the line just shivers a little around it.
      if (u.state === 'warn' && Math.random() < 0.5) L.impulse(u.x + rand(-9, 9), rand(-14, 14), 3);
      if (u.justOpened) { u.hush = sfx.crunch(this.heard(u.hold), 1, u.size); n.shake = Math.max(n.shake, 0.4); }
      if (u.standing && u.x - u.reach < this.endX + 2) {
        this.crumble(u.parts(L));
        u.vanish();
        continue;
      }
      if (this.mode !== 'play' || !u.harmful) continue;
      if (W.alive && W.onLine && Math.abs(W.x - u.x) < u.reach) {
        // Walking into its spikes hurts, and throws him back out of them.
        W.hurt('zap');
        if (W.alive) W.bounce(-(Math.sign(u.x - W.x) || W.facing) * DIFF.urchinBounce);
      }
      if (W.flying && u.touches(L, W.x, W.by, W.bubbleR)) W.hurt('pop');
    }
    this.urchins = this.urchins.filter((u) => u.state !== 'done' && u.x > n.camX - 60);
  }

  private updateWorms(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    for (const w of this.worms) {
      w.update(dt);
      // Its weight sags the line: you can see it coming from above.
      if (w.harmful) L.push(w.x + WORM_W / 2, 350, 5);
      if (this.mode !== 'play') continue;
      if (w.harmful) w.squash = this.interfere(w.x + WORM_W / 2, !W.under);
      // It hangs under the line, so only a bubble down there can run into it.
      if (W.flying && W.side < 0 && w.touches(L, W.x, W.by, W.bubbleR)) W.hurt('pop');
      // On his own side it bites, which leaves him dizzy, and that is the end of it.
      const crawling = (w.state === 'move' || w.state === 'rise') && W.alive && W.onLine && W.safe <= 0;
      if (crawling && W.under && w.x < W.x + 14 && w.back > W.x - 6) {
        w.bite();
        sfx.play('eaten');
        if (W.stun()) this.teach('dizzy', 'DIZZY: slow for a moment, and the line keeps coming', 'DIZZY: slow for a moment, and the line keeps coming');
      }
      // From the other side, the two opposite waves cancel. That costs him.
      if (crawling && !W.under && w.x < W.x + 8 && w.back > W.x - 2) {
        this.cancel((w.x + w.back) / 2);
        w.kill();
        this.dropSparkles((w.x + w.back) / 2);
      }
      if (w.harmful && w.state !== 'bite' && w.x < this.endX + 2) {
        this.crumble(w.parts(L));
        L.impulse(w.x + 13, -80, 9);
        w.vanish();
      }
    }
    this.worms = this.worms.filter((w) => w.state !== 'done' && w.back > n.camX - 90);
  }

  private updateWhiplashes(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    if (this.canSpawn()) this.backClock += dt;
    if (!this.quiet && this.takes('back') && this.canSpawn() && this.backClock > DIFF.backCheck && this.ramp >= DIFF.backLevel && this.played > DIFF.backFrom && W.alive && W.state !== 'appear' && this.whiplashes.length === 0 && this.refluxes.length === 0 && this.whiplashStart < W.x - WHIPLASH_ROOM) {
      this.backClock = 0;
      if (Math.random() < at('backChance', this.ramp)) {
        this.whiplashes.push(whiplash(this.whiplashStart, this.inBeats(1.1)));
        this.cue = false;
        this.teach('whiplash', 'WHIPLASH: float over it, or face it: SWIPE ↕ sends it back, SWIPE ↔ cancels it', 'WHIPLASH: float over it ({up}), or face it ({left}): {drag} sends it back, {pull} cancels it');
      }
    }
    // Where a wave sent back is gone: just off the screen.
    const backTo = n.camX - WHIPLASH_OFF;
    for (const b of this.whiplashes) {
      if (b.warn > 0) {
        b.warn = this.countDown(b.warn, dt);
        // Its whip winds up before it comes, so the crack lands as it sets off.
        if (!b.heard && this.heard(b.warn) <= WHIP_CRACK_AT) { b.heard = true; b.hush = sfx.lash(this.heard(Math.max(0, b.warn))); }
        // The line trembles behind you before it comes.
        const start = this.whiplashStart;
        if (Math.random() < 0.5) L.impulse(start + 10 + rand(0, 20), rand(-40, 40), 3);
        if (b.warn <= 0) {
          // The end of the line has crumbled in too far meanwhile: there is no line left for it.
          if (start >= W.x - WHIPLASH_ROOM) { b.gone = true; b.hush?.(); continue; }
          b.x = start;
          L.pulse(b.x, -b.amp, WHIPLASH_WIDTH, 1, DIFF.backSpeed);
        }
        continue;
      }
      b.x += b.dir * DIFF.backSpeed * dt;
      if (b.dir < 0) {
        this.carryWhiplash(b);
        // It carries the end of the line back with it, all the way to the left of the screen.
        this.endX = Math.max(backTo, Math.min(this.endX, b.x - WHIPLASH_MARGIN));
        // He has earned some time: there the end of the line stops for a moment.
        if (b.x < backTo) { this.endGrace = Math.max(this.endGrace, DIFF.backEarn); this.endHeld = this.endGrace > 0; L.calm(b.x, 16); }
        continue;
      }
      // Past him it is on its own: a ripple running out along the line.
      if (b.done) continue;
      b.amp += DIFF.backAmp * DIFF.backGrow * dt;
      this.carryWhiplash(b);
      if (!W.alive || W.state === 'appear') continue;
      // Only a wipe towards it sends it back: he has to face it. Wiping the other way does nothing.
      const thrown = this.pulses.find((p) => p.kind === 'wipe' && p.dir < 0 && p.x <= b.x);
      if (thrown) thrown.spent = true;
      if (thrown || (W.holding && W.attack === 'wipe' && W.facing < 0 && b.x >= W.x - 80)) {
        b.dir = -1;
        b.done = true;
        this.endCarried = true;
        L.calm(b.x, 22);
        L.pulse(b.x, -b.amp, WHIPLASH_WIDTH, -1, DIFF.backSpeed);
        this.addScore(10, W.x, L.sample(W.x) - 30 * W.side);
        this.dropSparkles(b.x);
        n.shake = Math.max(n.shake, 0.8);
        sfx.play('bonus');
        continue;
      }
      if (b.x >= W.x) {
        b.done = true;
        if (W.flying) this.addScore(6, W.x, W.by - 18);
        else if (W.onLine) W.hurt('zap');
      }
    }
    this.whiplashes = this.whiplashes.filter((b) => !b.gone && (b.warn > 0 || (b.dir > 0 ? b.x < n.camX + n.viewW + 40 : b.x >= backTo)));
  }

  /** Where a Whiplash starts: just off the screen, or at the end of the line if that is in view. */
  private get whiplashStart() {
    return Math.max(this.neon.camX - 10, this.endX + WHIPLASH_MARGIN);
  }

  /** Pulled flat by a pull facing it: it is simply gone, and no time is earned. */
  private cancelWhiplash(b: Whiplash) {
    const L = this.line, W = this.wavell;
    L.calm(b.x, WHIPLASH_WIDTH * 2);
    b.gone = true;
    this.addScore(10, W.x, L.sample(W.x) - 30 * W.side);
    this.dropSparkles(b.x);
    this.fx.burst(b.x, L.sample(b.x), 14, 45, COLORS.danger, 0, 0.35);
    this.neon.shake = Math.max(this.neon.shake, 0.5);
    sfx.play('kill', 0.5);
  }

  /** It stays a wave in the line, kept going at its own speed and up to its height. */
  private carryWhiplash(b: Whiplash) {
    const short = Math.max(0, b.amp + this.line.sample(b.x));
    this.line.carry(b.x, -b.amp, WHIPLASH_WIDTH, b.dir * DIFF.backSpeed, -short * 0.05);
  }

  private updateBubbles(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    if (this.canSpawn()) this.bubbleClock += dt;
    const every = at('bubbleEvery', this.ramp);
    if (!this.quiet && this.takes('bubble') && this.canSpawn() && W.alive && W.state !== 'appear' && this.played > DIFF.bubbleFrom && this.bubbleClock > every) {
      const x = W.x + rand(60, 170);
      if (!this.clash(x, BUBBLE_ROOM)) {
        this.bubbleClock = rand(-1, 0);
        // Mostly on his side, so it is in his way.
        const side = (Math.random() < DIFF.bubbleOwnSide ? W.side : -W.side) as 1 | -1;
        const flies = this.ramp >= DIFF.bubbleFlyLevel && Math.random() < DIFF.bubbleFlyChance;
        // One that floats off needs a beat on the line and a beat to let go.
        this.bubbles.push(new BubbleBurst(x, side, this.inBeats(at('bubbleGrow', this.ramp), flies ? 2 : 1), flies ? this.inBeats(DIFF.bubbleFlyTime) : 0));
        this.cue = false;
        sfx.blub();
        this.teach('bubble', 'BUBBLE BURST: SWIPE ↔ on your side, SWIPE ↕ on the other, or keep away', 'BUBBLE BURST: {pull} on your side, {drag} on the other, or keep away');
      }
    }
    for (const b of this.bubbles) {
      b.update(dt, L, this.onBeat);
      if (b.justDetached) {
        // It lets go of the line, the way his own bubble does.
        L.impulse(b.x, b.side * 70, 6);
        this.fx.burst(b.x, L.sample(b.x), 10, 35, BUBBLE_GREEN, 0, 0.3);
        sfx.play('pop', 0.3);
        this.teach('bubbleFly', 'A BUBBLE IN THE AIR: its spray pops your bubble and leaves you dizzy on the line', 'A BUBBLE IN THE AIR: its spray pops your bubble and leaves you dizzy on the line');
      }
      if (b.state === 'fly' && W.alive) {
        // Touching one in the air sets it off, right there.
        const [cx, cy] = b.centre(L);
        if (W.flying ? Math.hypot(cx - W.x, cy - W.by) < b.r + W.bubbleR : this.onBody(cx, cy, b.side, b.r)) b.burst();
      }
      // Walking into one on his side of the line pops it and leaves him dizzy, and no sparkles. On the other side he walks by.
      if (b.harmful && !b.airborne && W.alive && W.onLine && (W.under ? -1 : 1) === b.side && Math.abs(b.x - W.x) < 6) {
        b.pop();
        const [cx, cy] = b.centre(L);
        this.fx.shatter(b.outline(L), BUBBLE_GREEN, 30, 0);
        this.fx.burst(cx, cy, 10, 30, '#ffffff', 0, 0.3);
        L.calm(b.x, 10);
        sfx.play('pop', 0.6);
        if (W.stun()) this.teach('dizzy', 'DIZZY: slow for a moment, and the line keeps coming', 'DIZZY: slow for a moment, and the line keeps coming');
      }
      if (b.justBurst) {
        const [cx, cy] = b.centre(L);
        if (b.airborne) {
          // In the air the spray flies out all round, evenly, so nothing close slips through.
          for (let i = 0; i < AIR_SPRAY; i++) {
            const a = ((i + rand(-0.3, 0.3)) / AIR_SPRAY) * Math.PI * 2, sp = rand(45, 85);
            this.drops.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, side: b.side, life: 0.8, air: true });
          }
        } else {
          // On the line it flies out on its own side and falls back to the line.
          for (let i = 0; i < SPRAY; i++) {
            const a = rand(0.15, Math.PI - 0.15), sp = rand(55, 120);
            this.drops.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: -b.side * Math.sin(a) * sp, side: b.side, life: 1.1, air: false });
          }
          L.impulse(b.x, b.side * 90, 6);
        }
        this.fx.burst(cx, cy, 18, 60, BUBBLE_GREEN, 0, 0.4);
        sfx.play('pop');
      }
      if (b.harmful && b.x < this.endX + 4) b.pop();
    }
    this.bubbles = this.bubbles.filter((b) => b.state !== 'done' && b.x > n.camX - 60 && b.x < n.camX + n.viewW + 60);
    for (const d of this.drops) {
      d.vy += d.side * 200 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;
      // Back into the line on its own side.
      if (d.side * (d.y - L.sample(d.x)) > 0 && d.side * d.vy > 0) d.life = 0;
      if (d.life > 0 && d.air && W.flying && Math.hypot(d.x - W.x, d.y - W.by) < W.bubbleR + 1) {
        d.life = 0;
        W.hurt('pop');
      }
      if (d.life > 0 && this.onBody(d.x, d.y, d.side, 0)) {
        d.life = 0;
        if (W.stun()) this.teach('dizzy', 'DIZZY: slow for a moment, and the line keeps coming', 'DIZZY: slow for a moment, and the line keeps coming');
      }
    }
    this.drops = this.drops.filter((d) => d.life > 0);
  }

  /** Does something at (x, y), with this margin, on this side of the line, touch his body? */
  private onBody(x: number, y: number, side: number, margin: number) {
    const W = this.wavell;
    if (!W.onLine || (W.under ? -1 : 1) !== side) return false;
    const h = side * (this.line.sample(W.x) - y);
    return Math.abs(x - W.x) < 6 * W.scale + margin && h > -2 - margin && h < 28 * W.scale + margin;
  }

  /**
   * A sparkle over this point of the line, above it or below. Gold ones are the hard ones
   * to reach: far off the line, for the bubble.
   */
  private addSparkle(x: number, below: boolean) {
    const gold = Math.random() < DIFF.sparkleGold;
    const off = (below ? 1 : -1) * (gold ? rand(45, 65) : rand(6, 40));
    const life = rand(3, 4.5), y = this.line.sample(x) + off;
    this.sparkles.push({ x, y, vx: rand(-20, 20), vy: rand(-10, 10), life, max: life, gold, p: rand(0, 6) });
    sfx.twinkle(1);
    // Motes of light gather to where it twinkles in.
    for (let i = 0; i < (gold ? 9 : 6); i++) {
      const a = (i / (gold ? 9 : 6)) * Math.PI * 2 + rand(-0.3, 0.3), d = rand(9, 14);
      this.fx.spark(x + Math.cos(a) * d, y + Math.sin(a) * d, (-Math.cos(a) * d) / SPARKLE_IN, (-Math.sin(a) * d) / SPARKLE_IN, SPARKLE_IN, sparkleColor(gold), 0, 0);
    }
  }

  /** An enemy is dead: what it leaves behind, as many on each side of the line, however many are about already. */
  private dropSparkles(x: number) {
    const first = Math.random() < 0.5;
    for (let i = 0; i < DIFF.sparkleKill; i++) this.addSparkle(x + rand(-16, 16), first === (i % 2 === 0));
  }

  private updateSparkles(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    this.sparkleClock -= dt;
    if (!this.quiet && W.alive && W.state !== 'appear' && this.playTime > 2 && this.sparkleClock <= 0 && this.sparkles.length < (this.bossTime ? DIFF.bossSparkles : DIFF.sparkleMax)) {
      this.sparkleClock = DIFF.sparkleEvery * rand(0.6, 1.4);
      // Anywhere around him, behind too.
      this.addSparkle(W.x + rand(-130, 150), Math.random() < 0.5);
    }
    // Rage draws every sparkle to him, through the line too, spinning in small fast loops.
    const pull = this.raging && W.alive && W.onLine;
    const px = W.x, py = L.sample(W.x) - (W.under ? -1 : 1) * 12 * W.scale;
    for (const s of this.sparkles) {
      if (pull) {
        const dx = px - s.x, dy = py - s.y, d = Math.hypot(dx, dy) || 1;
        // Straight in towards him, plus a turning push that runs it round in little circles
        // (each its own way round, from its own start). The loops shrink close in, so each one lands.
        const a = this.time * RAGE_SPIN * (s.p < 3 ? 1 : -1) + s.p, loop = Math.min(RAGE_LOOP, d * 6);
        s.vx = (dx / d) * RAGE_PULL + Math.cos(a) * loop;
        s.vy = (dy / d) * RAGE_PULL + Math.sin(a) * loop;
        // Never overshooting him.
        const step = Math.min(1, d / Math.max(1e-6, Math.hypot(s.vx, s.vy) * dt));
        s.vx *= step; s.vy *= step;
        s.life = Math.max(s.life, 0.5);
      } else {
        // A restless random drift, kept off the line itself.
        s.vx += rand(-90, 90) * dt;
        s.vy += rand(-90, 90) * dt;
        s.vx = clamp(s.vx, -35, 35);
        s.vy = clamp(s.vy, -25, 25);
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      // A faint trail of glints behind it, more the faster it goes.
      if (Math.random() < dt * (10 + Math.hypot(s.vx, s.vy) * 0.8)) {
        this.fx.spark(s.x + rand(-1, 1), s.y + rand(-1, 1), -s.vx * 0.3 + rand(-5, 5), -s.vy * 0.3 + rand(-5, 5) + 6, rand(0.45, 0.8), sparkleColor(s.gold), 0, 2);
      }
      const g = L.sample(s.x), above = s.y < g;
      if (!pull && Math.abs(s.y - g) < 4) { s.y = g + (above ? -4 : 4); s.vy *= -0.5; }
      s.life -= dt;
      if (s.x < this.endX + 4) s.life = Math.min(s.life, 0.15);
      if (!W.alive) continue;
      let hit: boolean;
      if (W.flying) hit = Math.hypot(s.x - W.x, s.y - W.by) < W.bubbleR + 3;
      else {
        // Along his body, on his side of the line.
        const gw = L.sample(W.x), side = W.under ? -1 : 1, h = side * (gw - s.y);
        hit = W.onLine && Math.abs(s.x - W.x) < 7 * W.scale && h > -3 && h < 30 * W.scale;
      }
      if (hit) {
        s.life = 0;
        s.caught = true;
        this.chain = Math.min(this.chain + 1, 8);
        this.chainT = DIFF.chainTime;
        const pts = this.chain * (s.gold ? 5 : 1);
        this.addScore(pts, s.x, s.y - 8);
        this.fx.burst(s.x, s.y, s.gold ? 20 : 10, 40, s.gold ? '#ffffff' : '#fff3a0', 0, 0.35);
        sfx.caught(this.chain, s.gold);
        W.collect();
        const grow = `${DIFF.sparksPerSize} SPARKLES FILL A CIRCLE: a hit takes a circle, with none left it's game over`;
        this.teach('growth', grow, grow);
      }
    }
    // Run out (not caught): it goes in a little puff as it shrinks away.
    for (const s of this.sparkles) if (s.life <= 0 && !s.caught) { this.fx.burst(s.x, s.y, s.gold ? 8 : 5, 28, sparkleColor(s.gold), 0, 0.4); sfx.twinkle(-1); }
    this.sparkles = this.sparkles.filter((s) => s.life > 0 && s.x > n.camX - 40 && s.x < n.camX + n.viewW + 40);
  }

  /** Explain an enemy the first time it shows up, in the words of the controls in use. Not again once the levels start over after the boss. */
  private teach(key: string, touch: string, keys: string) {
    if (this.quiet || this.loop > 0 || this.taught.has(key)) return;
    this.taught.add(key);
    this.hint = usesTouch(this.input) ? touch : keys.replace(/\{(\w+)\}/g, (_, action) => pressFor(this.input, action));
    this.hintT = 3.5;
  }

  private updateRefluxes(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    if (this.canSpawn()) this.refluxClock += dt;
    // Every so often: maybe a reflux, unless a Sinepede is still coming in from the far right.
    if (!this.quiet && this.takes('reflux') && this.canSpawn() && this.refluxClock > DIFF.refluxCheck) {
      this.refluxClock = 0;
      const incoming = this.sinepedes.some((s) => s.x > n.camX + n.viewW * 0.9);
      if (W.alive && W.state !== 'appear' && this.played > DIFF.refluxFrom && this.refluxes.length === 0 && this.whiplashes.length === 0 && !incoming &&
          Math.random() < at('refluxChance', this.ramp)) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.refluxes.push(reflux(dir > 0 ? -12 : n.viewW + 12, dir, Math.random() < 0.5 ? 1 : -1, W, this.inBeats(0.9)));
        this.cue = false;
      }
    }
    for (const r of this.refluxes) {
      r.y = L.sample(n.camX + r.sx) - r.side * r.dist;
      if (r.warn > 0) {
        r.warn = this.countDown(r.warn, dt);
        if (r.warn <= 0) sfx.play('reflux');
        continue;
      }
      r.sx += r.dir * DIFF.refluxSpeed * dt;
      const x = n.camX + r.sx;
      r.y = L.sample(x) - r.side * r.dist;
      L.push(x, -r.side * 2600, 4);
      if (Math.random() < 0.8) this.fx.spark(x, r.y, -r.dir * rand(20, 60), rand(-15, 15), 0.35, COLORS.danger);
      if (!W.alive || W.state === 'appear') continue;
      if (Math.abs(x - W.x) < 5) {
        const hit = W.flying ? Math.hypot(x - W.x, r.y - W.by) < W.bubbleR + 3
          : W.onLine && W.under === (r.side < 0) && r.dist < W.height;
        if (hit) { W.hurt(W.flying ? 'pop' : 'zap'); r.passed = true; continue; }
      }
      if (!r.passed && (r.dir > 0 ? x > W.x + 5 : x < W.x - 5)) {
        r.passed = true;
        this.addScore(6, W.x, r.y - 8);
      }
    }
    this.refluxes = this.refluxes.filter((r) => r.sx > -40 && r.sx < n.viewW + 40);
  }

  /** How many Quakes a level brings: none before quakeLevel, one from it, two from quakeTwice (the boss's level has none). */
  quakesIn(ramp: number) { return ramp >= DIFF.quakeTwice ? 2 : ramp >= DIFF.quakeLevel ? 1 : 0; }

  /**
   * The Quake: once or twice a level from level 6, quakeAfter seconds into it and quakeGap
   * apart, on a beat, while the line is otherwise quiet: no boss, no power-up going, Wavell
   * on the line, and the end of the line off the screen. A fuzz closes in on him from both
   * edges of the screen; when it meets at him the whole line turns into a saw. On the line
   * he takes one hit, with no knockback; a bubble that touches the teeth bursts.
   */
  private updateQuake(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    const lv = this.loop * 100 + this.level;
    if (lv !== this.quakeLv) { this.quakeLv = lv; this.quakes = 0; this.quakeClock = 0; }
    if (W.alive && W.state !== 'appear' && !this.quake) this.quakeClock += dt;
    if (!this.quake && this.mode === 'play' && !this.quiet && !this.bossTime && this.level < DIFF.lastLevel && this.onBeat
      && this.quakes < this.quakesIn(this.ramp) && this.quakeClock >= (this.quakes ? DIFF.quakeGap : DIFF.quakeAfter)
      && this.endX < n.camX && !this.knot && !this.raging && !this.orca && W.alive && W.state === 'ground') this.startQuake();
    const q = this.quake;
    if (!q) return;
    q.update(dt, W.x);
    if (q.justCut) {
      // The fronts meet: the wobble stops dead, and the saw's buzz takes over, with a jolt.
      q.hush?.();
      q.hush = sfx.whirr(this.heard(q.hold + SAW_OPEN + SAW_CLOSE));
      n.shake = Math.max(n.shake, 0.9);
    }
    // The line trembles where the fuzz has reached, harder as it closes in, and all of it under the saw.
    const left = Math.max(this.endX, n.camX - 20), right = n.camX + n.viewW + 20;
    if (q.state === 'close') {
      const k = q.closing, [l, r] = q.fronts;
      for (const [a, b] of [[left, Math.min(l, right)], [Math.max(r, left), right]]) {
        if (b > a && Math.random() < 0.3 + 0.6 * k) L.impulse(rand(a, b), rand(-6, 6) * (0.4 + k), 3);
      }
      n.shake = Math.max(n.shake, 0.25 * k);
    } else {
      if (right > left) for (let i = 0; i < 3; i++) if (Math.random() < 0.4 * q.teeth) L.impulse(rand(left, right), rand(-6, 6), 3);
      n.shake = Math.max(n.shake, 0.35 * q.teeth);
    }
    if (this.mode === 'play' && W.alive && q.harmful) {
      // One hit on the line, as it cuts or as he lands on it; none after.
      if (W.onLine && !q.hit) { q.hit = true; W.hurt('zap'); }
      // A bubble that touches the teeth bursts.
      else if (W.flying && Math.abs(W.by - L.sample(W.x)) < W.bubbleR + q.reach) W.hurt('pop');
    }
    if (q.state === 'done') { q.hush?.(); this.quake = null; }
  }

  /** A Quake now: the fuzz starts at the edges of the screen (the end of the line, if that is on it). For the game, and the lab. */
  startQuake() {
    const W = this.wavell, n = this.neon;
    const left = W.x - Math.max(this.endX, n.camX), right = n.camX + n.viewW - W.x;
    this.quake = new Quake(W.x, Math.max(0, left), Math.max(0, right), this.inBeats(DIFF.quakeWarn), DIFF.quakeHold);
    this.quake.hush = sfx.sawWobble(this.heard(DIFF.quakeWarn));
    this.quakes++;
    this.quakeClock = 0;
    this.teach('quake', 'QUAKE: when the two ends meet you, the line turns into a saw. Float high before they do', 'QUAKE: when the two ends meet you, the line turns into a saw. Float ({up}) high before they do');
  }

  /**
   * The Rage knot: one comes now and then, tangled into the line ahead. Touched, from either
   * side or in the bubble, he unties it, holding still and safe; then he shouts and three
   * huge waves run out each way. They clear every creature they pass, and anything past the
   * edges of the screen once they get there, and the ones going left carry the end of the
   * line back off the screen, as a wiped Whiplash does.
   */
  private updateRage(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    // One knot a level at most, from level rageLevel on, rageAfter seconds into it.
    const lv = this.loop * 100 + this.level;
    if (lv !== this.rageLv) { this.rageLv = lv; this.rageClock = 0; }
    if (W.alive && W.state !== 'appear') this.rageClock += dt;
    // Never with the Killerwave out, nor soon after it.
    if (this.knot || this.raging || this.orca) this.sincePower = 0;
    else this.sincePower += dt;
    if (!this.quiet && !this.knot && !this.bossTime && !this.raging && !this.orca && this.sincePower >= DIFF.powerGap && W.alive && W.state !== 'appear'
      && this.level >= DIFF.rageLevel && this.rageDropped !== lv && this.rageClock >= DIFF.rageAfter) this.dropKnot(false);
    const k = this.knot;
    if (k) {
      k.update(dt);
      if (k.waiting) {
        // A few sparks fly off it, its own hot colour.
        if (Math.random() < dt * 12) this.fx.spark(k.x + rand(-KNOT_HALF, KNOT_HALF), L.sample(k.x) + rand(-8, 8), rand(-20, 20), rand(-20, 20), 0.4, wildHue(k.t, Math.random() * 5), 0);
        const ground = L.sample(k.x);
        const touched = W.flying ? k.touchesBubble(L, W.x, W.by, W.bubbleR)
          : W.onLine && W.state !== 'appear' && W.state !== 'land' && Math.abs(W.x - k.x) < KNOT_HALF * 0.8 + 4 * W.scale;
        if (W.alive && touched && this.mode === 'play' && W.flying) {
          // In the bubble, he goes back down and ties into the line first, safe all the while;
          // the knot waits for him.
          W.tieBack();
          W.shielded = true;
          k.claimed = true;
          this.endGrace = Math.max(this.endGrace, 1);
        } else if (W.alive && (k.claimed ? W.state === 'ground' : touched) && this.mode === 'play') {
          k.claimed = false;
          k.grab(W.x + W.facing * 2 * W.scale);
          W.shielded = true;
          W.rageT = 0;
          // Nor can the end of the line reach him while his hands are full.
          this.endGrace = Math.max(this.endGrace, 1);
          // It goes off in his hands: sparks of every colour.
          for (let i = 0; i < 6; i++) this.fx.burst(k.x, ground, 12, 50 + 25 * i, wildHue(k.t, i), 0, 0.5 + 0.08 * i);
          this.neon.shake = Math.max(this.neon.shake, 0.6);
          sfx.play('drag', 0.8);
        } else if (k.claimed) {
          this.endGrace = Math.max(this.endGrace, 1);
          // He died on the way down, after all: it is free again.
          if (!W.alive) { k.claimed = false; W.shielded = false; }
        } else if (k.x < this.endX + KNOT_HALF) {
          // The end of the line eats it: it bursts apart in all its colours, flying up and
          // out of the line, and its loops scatter as sparks along where it was.
          for (let i = 0; i < 5; i++) this.fx.burst(k.x, ground, 14, 40 + 22 * i, wildHue(k.t, i), 0, 0.55 + 0.1 * i);
          for (let i = 0; i < 24; i++) {
            const a = rand(0, Math.PI * 2), v = rand(30, 110);
            this.fx.spark(k.x + rand(-KNOT_HALF, KNOT_HALF), ground + rand(-6, 6), Math.cos(a) * v, Math.sin(a) * v - 30, rand(0.5, 0.9), wildHue(k.t, Math.random() * 5), 60);
          }
          this.neon.shake = Math.max(this.neon.shake, 0.4);
          this.knot = null;
        } else if (k.life <= 0) {
          this.fx.burst(k.x, ground, 16, 35, '#ff4f8b', 0, 0.5);
          this.knot = null;
        }
      } else if (k.untied) {
        this.knot = null;
        this.rage(W.x);
      } else if (Math.random() < dt * 40) {
        // Coming apart in his hands, it throws off sparks.
        const [hx, hy] = k.centre(L);
        this.fx.spark(hx, hy, rand(-60, 60), rand(-60, 60), 0.5, wildHue(k.t, Math.random() * 5), 0);
      }
    }
    // The waves.
    const left = n.camX - RAGE_OFF, right = n.camX + n.viewW + RAGE_OFF;
    for (const r of this.rageWaves) {
      if (r.delay > 0) {
        r.delay -= dt;
        if (r.delay <= 0) {
          L.pulse(r.x, -r.side * RAGE_AMP, RAGE_WIDTH, r.dir, DIFF.rageSpeed);
          // It comes out of his hand.
          const h = W.hands(L), i = (r.dir < 0) === (h[0] < h[2]) ? 0 : 2;
          this.fx.burst(h[i], h[i + 1], 14, 70, wildHue(this.time, i + r.side), 0, 0.4);
        }
        continue;
      }
      r.age += dt;
      r.x += r.dir * DIFF.rageSpeed * dt;
      L.carry(r.x, -r.side * RAGE_AMP, RAGE_WIDTH, r.dir * DIFF.rageSpeed);
      if (Math.random() < 0.7) this.fx.spark(r.x, L.sample(r.x), rand(-20, 20), -r.side * rand(20, 60), 0.4, '#ffd0e0', 60 * r.side);
      // Past the edge of the screen it reaches everything on that side.
      const reach = r.dir > 0 ? (r.x > right ? Infinity : r.x) : (r.x < left ? -Infinity : r.x);
      this.rageClear(r.from, reach);
      if (r.dir < 0) {
        this.endCarried = true;
        this.endX = Math.max(n.camX - WHIPLASH_OFF, Math.min(this.endX, r.x - WHIPLASH_MARGIN));
        if (r.x < n.camX - WHIPLASH_OFF) { this.endGrace = Math.max(this.endGrace, DIFF.backEarn); this.endHeld = this.endGrace > 0; L.calm(r.x, 16); }
      }
    }
    this.rageWaves = this.rageWaves.filter((r) => r.delay > 0 || (r.dir > 0 ? r.x < right : r.x > left));
    if (!this.raging && W.state !== 'ride' && !this.knot?.claimed) W.shielded = false;
    if (!this.raging) W.endRage();
  }

  /**
   * Rage: the line under his feet stays flat. Once he has it in his hands, out to each side
   * it rises to his hand and comes back down to rest past it, so it goes up and down with them.
   */
  private holdLine() {
    const W = this.wavell, L = this.line, s = W.scale;
    if (!W.gripping) { L.shape(W.x - RAGE_HOLD * s, W.x + RAGE_HOLD * s, () => 0); return; }
    const [d0, h0, d1, h1] = W.grips(), inner = 9 * s, fall = GRIP_FALL * s;
    const reach = Math.max(Math.abs(d0), Math.abs(d1)) + fall;
    L.shape(W.x - reach, W.x + reach, (x) => {
      const d = x - W.x, ad = Math.abs(d);
      const [a, h] = (d < 0) === (d0 < 0) ? [Math.abs(d0), h0] : [Math.abs(d1), h1];
      if (ad <= inner) return 0;
      if (ad <= a) return -h * smooth((ad - inner) / Math.max(1e-6, a - inner));
      return -h * (1 - smooth(Math.min(1, (ad - a) / fall)));
    });
  }

  /**
   * The Killerwave: now and then, with room enough behind him, it comes up out of the line
   * there, fin first, opens its jaws and charges off to the right. It hits him on the line;
   * it goes by under his bubble, clearing everything in its way; and if the bubble comes
   * down on the back of its fin, he rides it: dragged along at full speed for a while,
   * clearing everything, until it slows down and sinks and he is set down on the line.
   */
  private updateOrca(dt: number) {
    const W = this.wavell, L = this.line, n = this.neon;
    if (!this.orca) {
      if (W.alive && W.state !== 'appear' && !this.bossTime) this.orcaClock += dt;
      // Never with a Rage knot about, nor soon after one.
      if (!this.quiet && !this.bossTime && !this.raging && !this.knot && this.sincePower >= DIFF.powerGap && W.alive && W.onLine && W.state !== 'appear' && this.level >= DIFF.orcaLevel
        && this.orcaClock >= DIFF.orcaEvery && W.x - this.endX >= DIFF.orcaRoom) this.dropOrca();
      return;
    }
    const o = this.orca;
    const was = o.state;
    // Its fin comes after him a little faster than he walks.
    o.update(dt, W.x, TUNE.walkSpeed * W.speedMul * DIFF.orcaChase);
    // The end of the line waits while it comes.
    if (o.coming) this.endGrace = Math.max(this.endGrace, 0.3);
    if (o.state === 'charge' && was !== 'charge') sfx.orcaCall(1.35);
    // Caught on the line, he is hit, once, and thrown clear of it, away from its fin; and it
    // dives straight back in, so the two are never drawn over each other.
    if (!o.hit && W.alive && W.onLine && o.reaches(W.x)) {
      o.hit = true;
      W.hurt(W.side > 0 ? 'zap' : 'flatten');
      W.bounce((Math.sign(W.x - o.finTip(L)[0]) || 1) * DIFF.orcaBounce);
      o.dive();
      n.shake = Math.max(n.shake, 1);
    }
    // Come down on the back of its fin: he rides it.
    if (this.mode === 'play' && W.alive && W.flying && o.catches(L, W.x, W.by, W.bubbleR)) {
      const [tx, ty] = o.finTip(L);
      o.mount();
      W.mount(tx, ty);
      W.shielded = true;
      this.fx.burst(tx, ty, 24, 70, COLORS.wavell, 0, 0.5);
      n.shake = Math.max(n.shake, 0.8);
      sfx.play('yeehaa', 1);
      this.teach('orca', 'KILLERWAVE: ride it! Float, then come down behind its fin', 'KILLERWAVE: ride it! Float, then come down behind its fin');
    }
    // Charging or ridden, it clears everything along its body, and throws up a wake of spray behind its tail.
    if (o.surfaced || o.state === 'charge' || o.state === 'ride' || o.state === 'slow') {
      this.rageClear(o.x, o.head, DIFF.orcaPoints);
      if (Math.random() < 0.8) this.fx.spark(o.x, L.sample(o.x), -rand(10, 60), -rand(20, 70), 0.4, '#bfe9ff', 80);
    }
    if (o.ridden && W.state === 'ride') {
      const [tx, ty] = o.finTip(L);
      // Sinking, it sets him down once his feet reach the line.
      if (o.state === 'sink' && L.sample(tx) - ty <= W.hangReach) { W.dismount(); W.shielded = this.raging; }
      else W.ride(tx, ty, o.rush);
    }
    if (o.state === 'charge' && o.x > n.camX + n.viewW + 20) o.leave();
    if (o.done) {
      if (W.state === 'ride') { W.dismount(); W.shielded = this.raging; }
      this.orca = null;
    }
  }

  /** The Killerwave, now, coming up behind him. The difficulty editor calls it up on demand, making room if it must. */
  dropOrca() {
    const W = this.wavell;
    if (this.mode !== 'play' || this.orca || this.raging || this.bossTime || !W.alive) return;
    this.orcaClock = 0;
    // As far back as the line lets it, so its fin has a way to come.
    const len = orcaLength(), x = Math.max(Math.min(W.x - 30 * W.scale - len, this.endX + 15), W.x - len - ORCA_BACK);
    this.endX = Math.min(this.endX, x - 15);
    this.orca = new Orca(x);
    sfx.orcaCall(1);
    this.teach('orca', 'KILLERWAVE behind you! Float, then come down behind its fin to ride it', 'KILLERWAVE behind you! Float, then come down behind its fin to ride it');
  }

  /** From untying the Rage knot until the last of its waves is gone. */
  get raging() { return (this.knot !== null && !this.knot.waiting) || this.rageWaves.length > 0; }

  /**
   * A Rage knot on the line ahead of him, now. The difficulty editor drops one on demand.
   * Never on a Disturchin: in play it waits until it finds a clear spot; on demand it goes anyway.
   */
  dropKnot(force = true) {
    const W = this.wavell, n = this.neon;
    if (this.mode !== 'play' || this.raging) return;
    const x = Math.min(W.x + rand(100, 160), n.camX + n.viewW - KNOT_HALF - 10);
    if (!force && this.urchins.some((u) => u.state !== 'done' && Math.abs(u.x - x) < u.reach + KNOT_HALF + ENEMY_GAP)) return;
    this.rageDropped = this.loop * 100 + this.level;
    this.knot = new RageKnot(x, DIFF.rageStay);
    sfx.play('powerup', 0.8);
    this.teach('rage', 'RAGE KNOT: touch it to untie it and clear the line', 'RAGE KNOT: touch it to untie it and clear the line');
  }

  /** He has untied the knot: he throws his arms open and the waves go out of his hands. */
  private rage(x: number) {
    // They start just past the line he holds, each at the end of a stroke of his arms.
    const off = (13 + GRIP_FALL) * this.wavell.scale + RAGE_WIDTH;
    for (const w of rageWaves()) {
      for (const dir of [-1, 1] as const) this.rageWaves.push({ x: x + dir * off, from: x, dir, side: w.side, delay: w.t, age: 0 });
    }
    // Nothing more is on its way in either.
    this.herald = null;
    this.tremor = 1.4;
    this.neon.shake = Math.max(this.neon.shake, 2);
    for (let i = 0; i < 5; i++) this.fx.burst(x, this.line.sample(x) - 12 * this.wavell.scale, 12, 80 + 30 * i, wildHue(this.time, i), 0, 0.6);
    sfx.play('yeah', 1);
  }

  /** Every creature between `from` and `to` (either way) is gone, its sparkles left behind. */
  private rageClear(from: number, to: number, points = DIFF.ragePoints) {
    const L = this.line;
    const within = (x: number) => (to > from ? x >= from && x <= to : x <= from && x >= to);
    const end = (e: object, x: number, go: () => void) => {
      if (this.raged.has(e) || !within(x)) return;
      this.raged.add(e);
      go();
      this.addScore(points, x, L.sample(x) - 14);
      this.dropSparkles(x);
      this.fx.burst(x, L.sample(x), 14, 50, '#ffd0e0', 0, 0.4);
    };
    for (const s of this.sinepedes) if (s.state !== 'done' && s.count > 0) end(s, s.centre, () => s.sink());
    for (const w of this.worms) if (!w.dead) end(w, w.centre, () => w.kill(Math.sign(w.centre - from) || 1));
    for (const u of this.urchins) if (u.standing) end(u, u.x, () => u.sink());
    for (const b of this.bubbles) if (b.harmful) end(b, b.x, () => b.pop());
    for (const b of this.whiplashes) if (!b.gone && b.warn <= 0 && b.dir > 0) end(b, b.x, () => { b.gone = true; L.calm(b.x, WHIPLASH_WIDTH * 2); });
    for (const b of this.whiplashes) if (b.warn > 0) b.gone = true;
    for (const r of this.refluxes) {
      const x = this.neon.camX + r.sx;
      if (within(x) && !this.raged.has(r)) { this.raged.add(r); r.passed = true; this.fx.burst(x, r.y, 10, 40, '#ffd0e0', 0, 0.3); }
    }
    this.refluxes = this.refluxes.filter((r) => !this.raged.has(r));
    this.whiplashes = this.whiplashes.filter((b) => !b.gone);
    for (const d of this.drops) if (within(d.x)) d.life = 0;
  }

  private handleDeath() {
    const W = this.wavell, L = this.line, n = this.neon, fx = this.fx;
    if (W.alive) { this.deathHandled = false; return; }
    if (!this.deathHandled) {
      this.deathHandled = true;
      this.lives--;
      if (W.death === 'fall') { sfx.play('offline'); n.shake = 0.5; }
      else if (W.death === 'zap') { sfx.play('vanish'); n.shake = 1.2; }
      else if (W.death === 'flatten') sfx.play('kill');
      else if (W.death === 'pop') { sfx.play('pop'); fx.burst(W.x, W.by, 40, 90, '#ff4a3a', 120, 0.7); fx.burst(W.x, W.by, 16, 40, COLORS.wavell, 160, 0.8); }
    }
    // Caught by the end of the line: he crumbles along his own outline, piece by piece,
    // and the line under him goes with him.
    if (W.death === 'fall') {
      const c = W.crumbs;
      for (let i = 0; i < c.length; i += 4) {
        fx.disperse((c[i] + c[i + 2]) / 2, (c[i + 1] + c[i + 3]) / 2, COLORS.wavell);
        if (Math.random() < 0.12) fx.disperse(c[i], c[i + 1], COLORS.danger);
      }
      c.length = 0;
      if (W.ember && Math.random() < 0.3) fx.disperse(W.ember[0], W.ember[1], '#fff1b0');
      // The line starts where what is left of him ends, so it has one end: the ember.
      const left = W.stroke(L);
      if (left) this.endX = Math.max(this.endX, left[left.length - 2] - 7);
    }
    // Burnt through, the line twangs.
    if (W.death === 'fall' && W.t >= W.linger && W.t - STEP < W.linger) L.impulse(W.x + 8, 120, 8);
    if (W.t > 1.7) {
      if (this.lives > 0) {
        for (const s of this.sinepedes) s.sink();
        for (const u of this.urchins) u.sink();
        for (const w of this.worms) w.sink();
        for (const b of this.bubbles) b.pop();
        this.crumbles = [];
        this.drops = [];
        this.whiplashes = [];
        this.refluxes = [];
        this.pulses = [];
        this.tidals = [];
        W.spawn(W.x);
        this.endX = W.x - DIFF.endLead;
        this.endGrace = DIFF.endGrace;
        this.endHeld = false;
        this.lead = 1;
      } else {
        this.mode = 'over';
        this.overT = 0;
        this.keepBest();
        if (boardOnline() && this.score > 0 && !this.cheated && !this.quiet) {
          this.entry = new ScoreEntry({ score: this.score, level: this.level, loop: this.loop, duration: this.runTime, version: __VERSION__ });
        }
      }
    }
  }

  /** Creatures an attack can reach: their span on the line and the side they bulge to. */
  private targets() {
    const out: { e: Sinepede | Urchin | Worm | BubbleBurst; x0: number; x1: number; side: number }[] = [];
    for (const u of this.urchins) if (u.standing) out.push({ e: u, x0: u.x - u.reach, x1: u.x + u.reach, side: 1 });
    for (const s of this.sinepedes) if (s.harmful) out.push({ e: s, x0: s.x, x1: s.back, side: s.front(this.wavell.x)?.side ?? 1 });
    for (const w of this.worms) if (w.harmful && w.state !== 'bite') out.push({ e: w, x0: w.x, x1: w.back, side: -1 });
    // One that has floated off the line is out of reach of anything sent along the line.
    for (const b of this.bubbles) if (b.harmful && !b.airborne) out.push({ e: b, x0: b.x - 8, x1: b.x + 8, side: b.side });
    return out;
  }

  /** A wipe's crest is spent on the first creature it reaches. */
  private strike(p: Pulse) {
    const t = this.targets().find((t) => p.x > t.x0 - 4 && p.x < t.x1 + 4);
    if (!t) return;
    this.hit(t.e, t.side, 'wipe', p.side, p.dir);
    p.spent = true;
    this.line.calm(p.x, 10, 0.85);
  }

  /** How much of the view lies ahead of Wavell, the way he faces. */
  private get viewAhead() {
    const n = this.neon;
    return this.wavell.facing > 0 ? n.camX + n.viewW - this.wavell.x : this.wavell.x - n.camX;
  }

  /** A pull draws the line ahead in taut: the nearest creature in view ahead of him takes it. */
  private haul() {
    const W = this.wavell, f = W.facing, reach = this.viewAhead;
    const ahead = (t: { x0: number; x1: number }) => (f > 0 ? t.x0 - W.x : W.x - t.x1);
    const t = this.targets().filter((t) => ahead(t) > -6 && ahead(t) < reach).sort((a, b) => ahead(a) - ahead(b))[0];
    this.lineStreams();
    // Facing a Whiplash on its way, the pull takes that, if nothing is nearer.
    const wave = f < 0 ? this.whiplashes.find((b) => b.warn <= 0 && b.dir > 0 && !b.done && !b.gone && W.x - b.x > -6 && W.x - b.x < reach) : undefined;
    const tidal = f > 0 ? this.tidals.find((w) => w.dir < 0 && !w.done && !w.gone && w.x - W.x > -6 && w.x - W.x < reach) : undefined;
    if (wave && (!t || W.x - wave.x < ahead(t))) this.cancelWhiplash(wave);
    else if (tidal && (!t || tidal.x - W.x < ahead(t))) this.cancelTidal(tidal);
    else if (t) this.hit(t.e, t.side, 'pull', W.side, -f);
  }

  /** A pull: the line streams in towards his hands. */
  lineStreams() {
    const W = this.wavell, f = W.facing, reach = this.viewAhead;
    for (let i = 0; i < 14; i++) {
      const x = W.x + f * rand(14, reach);
      this.fx.spark(x, this.line.sample(x), -f * rand(120, 220), rand(-6, 6), 0.3, '#9fe8ff', 0);
    }
  }

  /**
   * The right attack flattens a creature (a pull for one on his side, a wipe for one
   * on the other), or shrinks it back a size if it had grown. The wrong one feeds it:
   * it grows and is thrown back. dir is the way a flattened one melts away.
   */
  private hit(e: Sinepede | Urchin | Worm | BubbleBurst, side: number, kind: Attack, from: number, dir: number) {
    const L = this.line, n = this.neon, W = this.wavell;
    // The Disturchin has its own rule, from either side: only a pull hurts it.
    if (e instanceof Urchin) {
      const y = L.sample(e.x) - 12 * W.side;
      if (kind === 'wipe') {
        const size = e.size;
        e.grow();
        // Its time starts over. Only growing makes it longer, so wipes can't keep it for ever.
        e.renew(e.size > size ? DIFF.urchinRenew : 0);
        if (e.state === 'spikes') { e.hush?.(); e.hush = sfx.crunch(this.heard(e.holdLeft), 1, e.size); }
        e.knock((Math.sign(e.x - W.x) || 1) * DIFF.urchinKnock);
        L.impulse(e.x, W.side * 40, 8);
        this.fx.burst(e.x, y, 12, 30, COLORS.danger, 0, 0.4);
        n.shake = Math.max(n.shake, 0.3);
        sfx.crunch(0.16, 1.5, e.size);
        this.teach('urchinGrow', 'A WIPE FEEDS THE DISTURCHIN! SWIPE ↔ to pull it', 'A WIPE FEEDS THE DISTURCHIN! {pull} pulls it');
      } else if (e.size > 0) {
        e.shrink();
        this.fx.burst(e.x, y, 10, 40, '#ffffff', 0, 0.3);
        sfx.crunch(0.1, 0.75, e.size);
      } else {
        e.sink();
        this.dropSparkles(e.x);
        L.calm(e.x, 12);
        this.addScore(4 + 3 * e.peak, e.x, y - 8 * W.side);
        this.fx.burst(e.x, y, 14, 45, COLORS.danger, 0, 0.35);
        n.shake = Math.max(n.shake, 0.5);
        sfx.crunch(0.18, 0.5);
      }
      return;
    }
    const right = (kind === 'pull') === (side === from);
    if (e instanceof BubbleBurst) {
      const [cx, cy] = e.centre(L);
      // Its own sound when it grows: a bubbling blub.
      if (!right) this.fed(cx, cy, () => e.feed(), BUBBLE_GREEN, undefined, () => sfx.play('reflux', 0.5));
      else {
        e.pop();
        this.dropSparkles(cx);
        this.fx.burst(cx, cy, 14, 40, '#ffffff', 0, 0.35);
        this.addScore(3, cx, cy - e.side * 12);
        sfx.play('pop', 0.6);
      }
      return;
    }
    if (e instanceof Sinepede) {
      const x = e.frontCentre(W.x), y = L.sample(x) - side * 24;
      if (right) {
        // The two waves cancel: that segment is gone, and a ripple rolls on the way it was hit.
        e.cancel(W.x);
        // and what is left of it is set back a little, so a long one can be worn down.
        if (e.count > 0) e.knock((Math.sign(x - W.x) || 1) * DIFF.sineSetBack);
        L.pulse(x, -side * 5, 10, dir);
        this.addScore(4, x, y - side * 6);
        this.fx.burst(x, y, 10, 40, COLORS.enemy, 0, 0.3);
        n.shake = Math.max(n.shake, 0.4);
        sfx.cancelled(side, e.count === 0);
        // Every segment flattened leaves its sparkles, there and then.
        this.dropSparkles(x);
      } else {
        e.grow(W.x);
        e.knock((Math.sign(x - W.x) || 1) * DIFF.knock);
        L.impulse(x, side * 60, 8);
        this.fx.burst(x, y, 12, 30, COLORS.enemy, 0, 0.4);
        n.shake = Math.max(n.shake, 0.3);
        sfx.fed(side);
        this.teach('grow', 'WRONG ATTACK, IT GREW! Your side: SWIPE ↔. Other side: SWIPE ↕', 'WRONG ATTACK, IT GREW! Your side: {pull}. Other side: {drag}');
      }
      return;
    }
    // The Worm's rule, from either side: a pull flattens it and a wipe feeds it.
    const x = e.centre, y = L.sample(x) + 14 * e.sc;
    if (kind === 'wipe') {
      this.fed(x, y, () => { e.grow(); e.knock((Math.sign(x - W.x) || 1) * DIFF.knock); }, COLORS.enemy, ['A WIPE FEEDS THE WORM! SWIPE ↔ to pull it flat', 'A WIPE FEEDS THE WORM! {pull} pulls it flat']);
      // Thrown back, it drags the line with it.
      L.impulse(x, side * 60, 8);
    } else if (e.size > 0) this.shrunk(x, y, () => e.shrink());
    else {
      // Flattened, it melts into the line and rolls on the way it was hit.
      e.kill(dir);
      this.dropSparkles(x);
      L.pulse(x, -side * 6 * e.sc, 10, dir);
      this.addScore(5 + 3 * e.peak, e.x + 12, y + 8);
      this.fx.burst(x, L.sample(x) - side * 8, 10, 40, COLORS.enemy, 0, 0.3);
      n.shake = Math.max(n.shake, 0.6);
      sfx.play('kill');
    }
  }

  /** The wrong wave: the creature takes it in and grows. */
  private fed(x: number, y: number, grow: () => void, color = COLORS.enemy, hint = ['WRONG ATTACK, IT GREW! Your side: SWIPE ↔. Other side: SWIPE ↕', 'WRONG ATTACK, IT GREW! Your side: {pull}. Other side: {drag}'], sound = () => sfx.play('grow', 0.5)) {
    grow();
    this.fx.burst(x, y, 12, 30, color, 0, 0.4);
    this.neon.shake = Math.max(this.neon.shake, 0.3);
    sound();
    this.teach('grow', hint[0], hint[1]);
  }

  /** The right wave on a grown creature: one size back. */
  private shrunk(x: number, y: number, shrink: () => void) {
    shrink();
    this.fx.burst(x, y, 10, 40, '#ffffff', 0, 0.3);
    sfx.play('kill', 0.5);
  }

  /**
   * An enemy centred at ex on the other side of the line from him (opposite) is the
   * opposite wave: as he closes in it is pressed flat. Returns its height factor. He
   * keeps his shape, as nothing has happened to him until they actually meet.
   */
  private interfere(ex: number, opposite: boolean): number {
    const W = this.wavell;
    if (!opposite || !W.alive || !W.onLine) return 1;
    return 1 - TUNE.cancelDepth * smooth(clamp((TUNE.cancelStart - Math.abs(ex - W.x)) / TUNE.cancelSpan, 0, 1));
  }

  /**
   * A Sinepede ran into him: they throw each other back, and he loses the ground. On
   * his side of the line it gains a segment. On the other, the two waves cancel: it
   * loses one, which flattens it if that was the last, and he loses a size or a life.
   */
  private bump(s: Sinepede, side: Side) {
    const W = this.wavell, L = this.line, x = s.frontCentre(W.x), y = L.sample(x) - side * 24;
    const away = Math.sign(s.centre - W.x) || 1;
    W.bounce(-away * DIFF.bounce);
    if (side === (W.under ? -1 : 1)) {
      s.knock(away * DIFF.knock);
      s.grow(W.x);
      L.impulse(x, side * 60, 8);
      this.fx.burst(x, y, 12, 30, COLORS.enemy, 0, 0.4);
      sfx.fed(side);
      this.teach('bumpGrow', 'ON YOUR SIDE IT THROWS YOU BACK AND GROWS: SWIPE ↔ to pull it', 'ON YOUR SIDE IT THROWS YOU BACK AND GROWS: {pull} pulls it');
      this.neon.shake = Math.max(this.neon.shake, 0.5);
    } else {
      this.cancel(x);
      s.cancel(W.x);
      // Flattened, it just melts where it is. Only what is left of it gets thrown back.
      if (s.count > 0) s.knock(away * DIFF.knock);
      L.pulse(x, -side * 5, 10, away);
      sfx.cancelled(side, s.count === 0);
      this.dropSparkles(x);
    }
  }

  /** They met: both melt flat into a still line. */
  private cancel(ex: number) {
    const W = this.wavell, L = this.line;
    this.fx.burst((ex + W.x) / 2, L.sample(W.x), 16, 50, '#ffffff', 0, 0.35);
    L.calm((ex + W.x) / 2, 16);
    W.hurt('flatten');
    this.neon.shake = Math.max(this.neon.shake, 0.7);
    this.teach('cancel', 'OPPOSITE WAVES CANCEL: the other side is no way round', 'OPPOSITE WAVES CANCEL: the other side is no way round');
  }

  /** Points count more the bigger he is: ×1.5 at the first size, ×2 at the second, ×2.5 at full size. */
  get multiplier() { return 1 + DIFF.sizePoints * this.wavell.size; }

  private addScore(points: number, x: number, y: number) {
    const m = this.multiplier, pts = Math.round(points * m);
    this.score += pts;
    this.fx.popup(x, y, '+' + pts);
  }
}
