// The original samples, the synthesized tones and the music, through Web Audio. Browsers
// only allow sound after a tap or key press, so everything starts in unlock().
//
// Two buses meet at the master: the game's sounds, dressed by the music style (a
// lowpass and an echo timed to the beat), and the music. Muting turns the master down.

import { audioPrefs, saveAudioPrefs } from './audioPrefs';
import { GROWL, LAYERS, MAX_LAYERS, Music, noteRand, type Meter } from './music';
import { STYLES, styleById, type Style } from './styles';
import { WHIP_CRACK_AT, WHIP_RATE } from './cues';
import { AudioStrain } from './strain';
import { tvApp } from './app';

const SAMPLES = {
  appear: 'compare', vanish: 'sparisce', drag: 'colpisce', kill: 'snawave_sparisce',
  flipDown: 'rovescia_in_giu', flipUp: 'rovescia_in_su', offline: 'offline', eaten: 'eated',
  grow: 'snawave', level: 'levelpass', reflux: 'reflux', pop: 'bollapop', bonus: 'linesaver',
  powerup: 'bonus', yeah: 'yeah.mp3', yeehaa: 'yeehaa.mp3', whiplash: 'whiplash',
} as const;
export type Sample = keyof typeof SAMPLES;

/**
 * Beats are scheduled this far ahead (s), so a late frame can't make the click stumble.
 * On a slow device it is longer, a little more than its frames take, up to BEAT_AHEAD_MAX.
 */
const BEAT_AHEAD = 0.03, BEAT_AHEAD_MAX = 0.25;
/** Further than this (s) past how far ahead beats go, the click gives up and catches up. */
const BEAT_SLACK = 0.06;
/** How fast the frame time it allows for comes back down after slow frames, each frame. */
const FRAME_DECAY = 0.98;
/**
 * How far ahead a TV app's sound is made (s). Browsers make it 5 ms ahead by default, to answer
 * a key at once; on an Android TV box (a Shield) that ran dry many times a second whenever the
 * music was busy, and the sound cut out. 20 ms ahead it keeps up, and on a TV it can't be felt.
 */
const TV_LATENCY = 0.02;

/** How long the sound has run dry so far (s), where the browser tells (Chrome's playbackStats). */
function dryTime(ctx: AudioContext) {
  const stats = (ctx as AudioContext & { playbackStats?: { underrunDuration?: number } }).playbackStats;
  return stats?.underrunDuration ?? 0;
}

/** The fewest layers the music goes down to when the sound can't keep up: the beat and one more. */
const STRAIN_MIN_LAYERS = 2;

/** A Sinepede's notes (Hz): a crest is the higher one, a trough a fourth below. */
const sinePitch = (side: number) => (side > 0 ? 440 : 330);
/** The nearest Sinepede's hum (Hz): 220 for one segment, and 110 more for each segment after it. */
export const humPitch = (segments: number) => 220 + 110 * (Math.max(1, segments) - 1);
const HUM_VOLUME = 0.3;
/** How hard the hum is driven into its saturation: enough to warm it, not to buzz. */
const HUM_DRIVE = 1;
/** The hum's reverb: how long it rings (s) and how much of it is heard. */
const HUM_VERB_TIME = 1.2, HUM_VERB_WET = 0.25;
/**
 * The cheap room (Sfx.room): its echoes, [delay (s), how much comes back], how dark each time
 * round (Hz), and how much goes in, so it rings about as loud as the halls it stands in for.
 */
const ROOM_ECHOES = [[0.0297, 0.85], [0.0371, 0.84], [0.0411, 0.83], [0.0437, 0.82]] as const;
const ROOM_DARK = 3000, ROOM_INPUT = 0.15;

/** A soft, symmetric saturation curve: the sine rounds off at the top, gaining a few odd harmonics. */
const SATURATION = (() => {
  const curve = new Float32Array(1024), k = Math.tanh(HUM_DRIVE);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * HUM_DRIVE) / k;
  return curve;
})();

/** A small room for the reverb: stereo noise dying away. */
function roomImpulse(ctx: BaseAudioContext, seconds: number, rand = Math.random) {
  const len = Math.round(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * (1 - i / len) ** 3;
  }
  return buf;
}

/** White noise, for surf and crashes. */
function noise(ctx: BaseAudioContext, seconds: number) {
  const len = Math.round(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

/** Brighter waves sound louder at the same level: this evens them out. */
const WAVE_LOUDNESS: Partial<Record<OscillatorType, number>> = { square: 0.45, sawtooth: 0.5, triangle: 0.9 };

/** The nearest pitch to f whose note is in the scale (semitones above A, 0 to 11). Without a scale, f itself. */
export function onScale(f: number, scale?: readonly number[]) {
  if (!scale) return f;
  const n = 12 * Math.log2(f / 440), base = Math.round(n);
  for (const d of [0, 1, -1, 2, -2, 3, -3]) {
    if (scale.includes((((base + d) % 12) + 12) % 12)) return 440 * 2 ** ((base + d) / 12);
  }
  return f;
}

/** A hard clipping curve for the WaveShaper: sharp corners, like the urchin's outline. */
const DISTORTION = (() => {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 14);
  return curve;
})();

/**
 * How loud the sounds that decorate the music are: his head filling and emptying as he
 * floats, a Whiplash drawing back, a Worm's wriggle. They sit under the music.
 */
const FLOAT_VOLUME = 0.35, LASH_VOLUME = 1.5;
/** The Whiplash rings on in a long hall: how long (s), and how much of it is heard. */
const LASH_VERB_TIME = 2.5, LASH_WET = 0.5;
/** The wind-up and crack are kept under this (Hz), like the recording it is made after. */
const LASH_BODY = 1600;
/** Wavell flipping, a whoop: how loud, how long (s), and the low end of its glide (Hz); it goes an octave and a fifth over that. */
const FLIP_VOLUME = 0.25, FLIP_TIME = 0.4, FLIP_LOW = 293.7;
/** His wipe attack: the whoosh, and the soft snap it ends on. */
const WIPE_VOLUME = 2.2, WIPE_SNAP = 0.45;
/** How much of the wipe rings on in the hall (2.5 s, the Whiplash's). */
const WIPE_WET = 0.6;
/** The Worm's drone: how loud, how many humps a second (its ripple), and how low its filter shuts (Hz). */
const WORM_VOLUME = 0.3, WAH_RATE = 13 / (2 * Math.PI), WAH_LOW = 350;

/** A Bubble Burst forming on the line: two blubs. */
const BLUB_VOLUME = 0.8;
/** How loud a Sinepede's notes are as it comes in. */
const CALL_VOLUME = 0.45;
/** The Disturchin's static, under its rumble. */
const STATIC_VOLUME = 0.1;
/** Sparkles: twinkling in and out, quietly, and the bell of one caught. */
const TWINKLE_VOLUME = 0.08, CATCH_VOLUME = 0.3;
/** Sparkles twinkling in or out closer together than this (s) make one sound. */
const TWINKLE_GAP = 0.08;
/** The recorded whiplash (whiplash.mp3): how loud. It is a quiet recording, peaking at -10 dB. */
const WHIP_SAMPLE_VOLUME = 3.8;
/** It is played darker too, through a lowpass here (Hz), before the style's own. */
const WHIP_DARK = 1800;
/** Where a Whiplash comes from: behind him (left). -1 is all left. */
const WHIP_PAN = -0.6;
/** An enemy grown by the wrong attack sounds bigger: a major third lower for each size (an octave at 3), and louder. */
export const sizePitch = (size: number) => 2 ** (-size / 3);
export const sizeVolume = (size: number) => 1 + SIZE_LOUDER * size;
/** How much louder each size makes an enemy (0.4: about +3 dB at 1, +7 dB at 3). */
const SIZE_LOUDER = 0.4;
/** The scale the decorations keep to when the style has none: A minor, the key of the music. */
const A_MINOR = [0, 2, 3, 5, 7, 8, 10];

/** A caught sparkle's note (Hz): A 880 for the first of a chain, one step up the scale for each after it. */
export function catchPitch(chain: number, scale: readonly number[] = A_MINOR) {
  const steps = [...scale].sort((x, y) => x - y), k = Math.max(0, chain - 1);
  return 880 * 2 ** ((12 * Math.floor(k / steps.length) + steps[k % steps.length]) / 12);
}

/** How loud the sound effects are, under the music (MUSIC_VOLUME in music.ts). */
const SFX_VOLUME = 0.55;

class Sfx {
  private ctx: AudioContext | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private buffers = new Map<Sample, AudioBuffer>();
  private nextBeat = 0;
  /** The longest frame lately (s), slowly forgotten. */
  private frameGap = 0;
  /** When the latest beat sounds. It is placed just ahead, and what starts with it starts together. */
  private lastBeat = 0;
  muted = audioPrefs.muted;
  readonly music = new Music();
  /** The game's sounds go in here; the master is where they meet the music. */
  private out: GainNode | null = null;
  private master: GainNode | null = null;
  /** Sounds that must keep their edge go in here, past the style's lowpass: the whip's crack. */
  private direct: GainNode | null = null;
  private tint: { filter: BiquadFilterNode; delay: DelayNode; wet: GainNode } | null = null;
  private crushed = false;
  private previewing = false;

  constructor() {
    this.music.style = styleById(audioPrefs.style);
    this.strain.onStrain = (level) => this.strained(level);
  }

  get style(): Style { return this.music.style; }

  /** Holds every sound where it is, or lets them carry on. The audio menu's preview keeps playing. */
  pause(on: boolean) {
    if (on && !this.previewing) void this.ctx?.suspend();
    else void this.ctx?.resume();
  }

  /**
   * Starts the sound at once where the browser allows it without a tap or key (an installed
   * app often does), so the title music needn't wait for one. Elsewhere it waits as before.
   */
  autoplay() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const probe = new AudioContext(), allowed = probe.state === 'running';
    void probe.close();
    if (allowed) this.unlock();
  }

  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = this.ctx = new AudioContext({ latencyHint: tvApp() ? TV_LATENCY : 'interactive' });
    // A compressor last of all, so many sounds at once never clip.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.ratio.value = 6;
    limit.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(limit);
    this.out = ctx.createGain();
    this.out.gain.value = SFX_VOLUME;
    const filter = ctx.createBiquadFilter(), delay = ctx.createDelay(2), back = ctx.createGain(), wet = ctx.createGain();
    filter.type = 'lowpass';
    back.gain.value = 0.3;
    this.out.connect(filter).connect(this.master);
    this.direct = ctx.createGain();
    this.direct.gain.value = SFX_VOLUME;
    this.direct.connect(this.master);
    filter.connect(delay).connect(wet).connect(this.master);
    delay.connect(back).connect(delay);
    this.tint = { filter, delay, wet };
    this.music.init(ctx, this.master);
    this.music.setCrush(this.crushed);
    this.applyTint(60 / 75);
    for (const [key, file] of Object.entries(SAMPLES) as [Sample, string][]) {
      fetch(`assets/sounds/${file.includes('.') ? file : file + '.mp3'}`)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx!.decodeAudioData(b))
        .then((buf) => this.buffers.set(key, buf))
        .catch(() => {});
    }
  }

  play(name: Sample, volume = 1) {
    const ctx = this.ctx, buf = this.buffers.get(name);
    if (!ctx || !buf || this.muted) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.out!);
    src.start(this.now(ctx));
  }

  /** Has this sample loaded? (One may be missing, waiting for its recording.) */
  has(name: Sample) { return this.buffers.has(name); }

  /**
   * The Killerwave: an orca's whistle, a quick rise and a long falling squeal with a
   * shiver in it, and a few clicks under it. pitch raises it (it calls higher as it charges).
   */
  orcaCall(pitch = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx), len = 0.75;
    const osc = ctx.createOscillator(), vib = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(900 * pitch, at);
    osc.frequency.exponentialRampToValueAtTime(2100 * pitch, at + 0.12);
    osc.frequency.exponentialRampToValueAtTime(1500 * pitch, at + 0.3);
    osc.frequency.exponentialRampToValueAtTime(700 * pitch, at + len);
    vib.frequency.value = 11;
    depth.gain.value = 40 * pitch;
    vib.connect(depth).connect(osc.frequency);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.22, at + 0.04);
    g.gain.setValueAtTime(0.22, at + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(g).connect(this.out!);
    osc.start(at);
    vib.start(at);
    osc.stop(at + len + 0.05);
    vib.stop(at + len + 0.05);
    for (let i = 0; i < 5; i++) this.tone(2600 * pitch, 0.015, 0.12, 1800 * pitch, 0.05 + i * 0.045);
  }

  private now(ctx: AudioContext) { return Math.max(ctx.currentTime, this.lastBeat); }

  /**
   * One short tone. glide bends it to another pitch by the end; delay places it later.
   * styled: it takes the music style's wave. A Sinepede's never do: it is a sine, and sounds like one.
   */
  private tone(freq: number, seconds: number, volume: number, glide = freq, delay = 0, styled = false) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx) + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    if (styled) {
      osc.type = this.style.tint.wave;
      volume *= WAVE_LOUDNESS[osc.type] ?? 1;
      freq = onScale(freq, this.style.scale);
      glide = onScale(glide, this.style.scale);
    }
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(glide, at + seconds);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(g).connect(this.out!);
    osc.start(at);
    osc.stop(at + seconds + 0.02);
  }

  /** A Sinepede announces itself: one pure tone per segment, high for a crest, low for a trough. */
  call(sides: readonly number[]) {
    sides.forEach((side, i) => this.tone(sinePitch(side), 0.14, CALL_VOLUME, sinePitch(side), i * 0.11));
  }

  /** The right attack: that segment's own note, dropping away to nothing. */
  cancelled(side: number, last: boolean) {
    const f = sinePitch(side);
    this.tone(f * 2, 0.22, 0.35, f);
    if (last) this.tone(f * 3, 0.3, 0.2, f * 1.5, 0.06);
  }

  /** The wrong attack: the note bends upward, and the new segment joins in. */
  /** He grows: a bright run up a major chord, ringing on at the top, higher for each size. */
  grew(size: number) {
    const f = 330 + 55 * size;
    [1, 1.25, 1.5].forEach((n, i) => this.tone(f * n, 0.14, 0.3, f * n, i * 0.08, true));
    this.tone(f * 2, 0.55, 0.35, f * 2, 0.24, true);
    this.tone(f * 4, 0.4, 0.12, f * 4, 0.24, true);
  }
  /** He loses a size: the same glide, falling. */
  shrank(size: number) {
    const f = 660 + 110 * size;
    this.tone(f, 0.32, 0.35, f / 2, 0, true);
  }
  fed(side: number) {
    const f = sinePitch(side);
    this.tone(f, 0.2, 0.32, f * 1.5);
    this.tone(sinePitch(-side), 0.14, 0.25, sinePitch(-side), 0.16);
  }

  /** The Silencer slams the line: a deep thud falling away, with a clipped crack on top. */
  slam() {
    this.tone(95, 0.8, 0.7, 28);
    this.tone(190, 0.3, 0.3, 60);
    this.crunch(0.12, 0.6);
  }

  /**
   * Tide-Al building up: a deep bass swelling over `seconds`. A sub an octave under a
   * driven, detuned bass, both rising a fifth, the bass's filter opening as it comes, and
   * the whole of it throbbing faster and faster. It holds its peak up to `hold` more, until
   * the crash cuts it off. Returns how to cut it off.
   */
  tideRise(seconds: number, hold: number): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const at = this.now(ctx), peak = at + Math.max(0.3, seconds), end = peak + hold;
    const sub = ctx.createOscillator(), a = ctx.createOscillator(), b = ctx.createOscillator();
    sub.type = 'sine';
    a.type = b.type = 'sawtooth';
    for (const [o, f] of [[sub, 41], [a, 82], [b, 82.8]] as const) {
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 1.5, peak);
    }
    // The bass is driven into saturation, so its overtones carry on small speakers too.
    const drive = ctx.createWaveShaper(), tone = ctx.createBiquadFilter();
    drive.curve = SATURATION;
    tone.type = 'lowpass';
    tone.Q.value = 7;
    tone.frequency.setValueAtTime(320, at);
    tone.frequency.exponentialRampToValueAtTime(1800, peak);
    a.connect(drive);
    b.connect(drive);
    drive.connect(tone);
    // The throb: 3 a second at first, 16 at the peak.
    const throb = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    throb.gain.value = 0.65;
    depth.gain.value = 0.35;
    lfo.frequency.setValueAtTime(3, at);
    lfo.frequency.exponentialRampToValueAtTime(16, peak);
    lfo.connect(depth).connect(throb.gain);
    const env = ctx.createGain();
    // Heard at once (a ramp from silence stays inaudible for most of its length), then swelling.
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(0.2, at + 0.12);
    env.gain.exponentialRampToValueAtTime(0.55, peak);
    env.gain.setValueAtTime(0.55, end);
    env.gain.exponentialRampToValueAtTime(0.0001, end + 0.3);
    sub.connect(throb);
    tone.connect(throb);
    throb.connect(env).connect(this.out!);
    const all = [sub, a, b, lfo];
    for (const o of all) { o.start(at); o.stop(end + 0.35); }
    return () => {
      const now = ctx.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0, now, 0.02);
      for (const o of all) o.stop(now + 0.15);
    };
  }

  /**
   * Tide-Al crashes down: a crash cymbal (bright noise and a cluster of clashing square
   * waves, ringing out over 2 s), the slap of the water, and a deep boom under it.
   */
  tideCrash() {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx), ring = 2.2;
    this.tone(70, 1.1, 0.9, 28);
    this.tone(140, 0.35, 0.4, 45);
    // The cymbal's wash.
    const wash = noise(ctx, ring), hi = ctx.createBiquadFilter(), wg = ctx.createGain();
    hi.type = 'highpass';
    hi.frequency.value = 3500;
    wg.gain.setValueAtTime(0.0001, at);
    wg.gain.exponentialRampToValueAtTime(0.55, at + 0.005);
    wg.gain.exponentialRampToValueAtTime(0.0001, at + ring);
    wash.connect(hi).connect(wg).connect(this.out!);
    wash.start(at);
    wash.stop(at + ring);
    // Its metal: square waves at clashing pitches, as the old drum machines made a cymbal.
    const metal = ctx.createBiquadFilter(), mg = ctx.createGain();
    metal.type = 'highpass';
    metal.frequency.value = 6500;
    mg.gain.setValueAtTime(0.0001, at);
    mg.gain.exponentialRampToValueAtTime(0.22, at + 0.005);
    mg.gain.exponentialRampToValueAtTime(0.0001, at + ring * 0.7);
    metal.connect(mg).connect(this.out!);
    for (const f of [205.3, 304.4, 369.6, 522.7, 540, 800]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(metal);
      o.start(at);
      o.stop(at + ring);
    }
    // The water slapping down.
    const slap = noise(ctx, 0.7), lo = ctx.createBiquadFilter(), sg = ctx.createGain();
    lo.type = 'lowpass';
    lo.frequency.setValueAtTime(2400, at);
    lo.frequency.exponentialRampToValueAtTime(300, at + 0.6);
    sg.gain.setValueAtTime(0.0001, at);
    sg.gain.exponentialRampToValueAtTime(0.6, at + 0.01);
    sg.gain.exponentialRampToValueAtTime(0.0001, at + 0.65);
    slap.connect(lo).connect(sg).connect(this.out!);
    slap.start(at);
    slap.stop(at + 0.7);
  }

  /**
   * The ground quaking before the Silencer comes up: a deep, rough rumble swelling over
   * `seconds`, a driven sub and low noise, the filter opening as it grows. It fades out at
   * the end. Returns how to cut it off.
   */
  quake(seconds: number): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const at = this.now(ctx), end = at + Math.max(0.5, seconds);
    const sub = ctx.createOscillator(), grit = noise(ctx, seconds + 0.6), drive = ctx.createWaveShaper(), lo = ctx.createBiquadFilter(), env = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(34, at);
    sub.frequency.linearRampToValueAtTime(44, end);
    drive.curve = SATURATION;
    lo.type = 'lowpass';
    lo.Q.value = 3;
    lo.frequency.setValueAtTime(120, at);
    lo.frequency.exponentialRampToValueAtTime(520, end);
    // It rolls: the loudness wobbles, slow at first, faster as it grows.
    const roll = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    roll.gain.value = 0.7;
    depth.gain.value = 0.3;
    lfo.frequency.setValueAtTime(2, at);
    lfo.frequency.exponentialRampToValueAtTime(9, end);
    lfo.connect(depth).connect(roll.gain);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(0.12, at + 0.4);
    env.gain.exponentialRampToValueAtTime(0.6, end - 0.3);
    env.gain.exponentialRampToValueAtTime(0.0001, end + 0.5);
    sub.connect(drive);
    grit.connect(drive);
    drive.connect(lo).connect(roll).connect(env).connect(this.out!);
    for (const o of [sub, lfo, grit]) { o.start(at); o.stop(end + 0.6); }
    return () => {
      const now = ctx.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0, now, 0.05);
      for (const o of [sub, lfo, grit]) o.stop(now + 0.3);
    };
  }

  /** The Silencer's eyes turn red: a dark, clashing low stab and a cold metal ring over it. */
  glare() {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx);
    const lo = ctx.createBiquadFilter(), lg = ctx.createGain();
    lo.type = 'lowpass';
    lo.frequency.setValueAtTime(2200, at);
    lo.frequency.exponentialRampToValueAtTime(300, at + 1.2);
    lg.gain.setValueAtTime(0.0001, at);
    lg.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    lg.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
    lo.connect(lg).connect(this.out!);
    for (const f of [55, 58.3, 82.4, 110]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lo);
      o.start(at);
      o.stop(at + 1.45);
    }
    const hi = ctx.createBiquadFilter(), hg = ctx.createGain();
    hi.type = 'bandpass';
    hi.frequency.value = 2900;
    hi.Q.value = 8;
    hg.gain.setValueAtTime(0.0001, at);
    hg.gain.exponentialRampToValueAtTime(0.2, at + 0.01);
    hg.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    hi.connect(hg).connect(this.out!);
    for (const f of [1397, 1480, 2093]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(hi);
      o.start(at);
      o.stop(at + 1.65);
    }
  }

  /** The Silencer as a cat: a meow, a buzzy tone through a vowel-like filter that opens and closes. */
  meow() {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx), len = 0.55;
    const osc = ctx.createOscillator(), vowel = ctx.createBiquadFilter(), g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, at);
    osc.frequency.linearRampToValueAtTime(720, at + len * 0.35);
    osc.frequency.exponentialRampToValueAtTime(400, at + len);
    vowel.type = 'bandpass';
    vowel.Q.value = 5;
    vowel.frequency.setValueAtTime(700, at);
    vowel.frequency.linearRampToValueAtTime(1900, at + len * 0.3);
    vowel.frequency.exponentialRampToValueAtTime(800, at + len);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.55, at + 0.06);
    g.gain.setValueAtTime(0.55, at + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(vowel).connect(g).connect(this.out!);
    osc.start(at);
    osc.stop(at + len + 0.02);
  }

  /** The Silencer as a saw: a whine that spins up and keeps going. Returns how to cut it off. */
  whirr(seconds: number): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const at = this.now(ctx);
    const a = ctx.createOscillator(), b = ctx.createOscillator(), tone = ctx.createBiquadFilter(), g = ctx.createGain(), wob = ctx.createOscillator(), depth = ctx.createGain();
    a.type = b.type = 'sawtooth';
    for (const [o, f] of [[a, 1], [b, 1.012]] as const) {
      o.frequency.setValueAtTime(140 * f, at);
      o.frequency.exponentialRampToValueAtTime(420 * f, at + Math.min(1.2, seconds));
    }
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    wob.frequency.value = 34;
    depth.gain.value = 0.06;
    wob.connect(depth).connect(g.gain);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.3);
    g.gain.setValueAtTime(0.16, at + seconds - 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    a.connect(tone);
    b.connect(tone);
    tone.connect(g).connect(this.out!);
    for (const o of [a, b, wob]) { o.start(at); o.stop(at + seconds + 0.02); }
    return () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, 0.03);
      for (const o of [a, b, wob]) o.stop(now + 0.15);
    };
  }

  /**
   * The Silencer as a toad: a deep, wet croak in two parts, "rrr-ribbit". A buzzy voice
   * falling in pitch, chopped 35 times a second into a rasp, through two throat formants.
   */
  croak() {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx);
    for (const [t0, dur, f0, f1] of [[0, 0.17, 125, 92], [0.21, 0.12, 150, 112]] as const) {
      const s = at + t0, end = s + dur;
      const voice = ctx.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(f0, s);
      voice.frequency.exponentialRampToValueAtTime(f1, end);
      const chop = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      chop.gain.value = 0.5;
      depth.gain.value = 0.5;
      lfo.type = 'square';
      lfo.frequency.value = 35;
      lfo.connect(depth).connect(chop.gain);
      voice.connect(chop);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, s);
      env.gain.exponentialRampToValueAtTime(1.6, s + 0.012);
      env.gain.setValueAtTime(1.6, s + dur * 0.6);
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      for (const [f, q, v] of [[420, 3, 1], [1150, 5, 0.6]] as const) {
        const bp = ctx.createBiquadFilter(), g = ctx.createGain();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = q;
        g.gain.value = v;
        chop.connect(bp).connect(g).connect(env);
      }
      env.connect(this.out!);
      for (const o of [voice, lfo]) { o.start(s); o.stop(end + 0.02); }
    }
  }

  /** Something sent back at the Silencer: a tone rising away, the way it rolls. */
  sentBack() {
    this.tone(330, 0.32, 0.3, 990, 0, true);
  }

  /** The Silencer hit by his own power: a big low groan, falling. */
  bossHit() {
    this.play('kill');
    this.tone(220, 0.7, 0.5, 55);
    this.tone(330, 0.5, 0.25, 82, 0.05);
  }

  /**
   * The nearest Sinepede's steady tone. segments: how many it has left, 0 for none. near:
   * 0 far away, 1 on top of him. The sine is saturated a little before its level is set,
   * so it sounds the same at any distance, and a little reverb goes with it.
   */
  hum(segments: number, near: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.humOsc) {
      if (!segments) return;
      this.humOsc = ctx.createOscillator();
      const shape = ctx.createWaveShaper(), wet = ctx.createGain();
      shape.curve = SATURATION;
      shape.oversample = '2x';
      wet.gain.value = HUM_VERB_WET;
      this.humGain = ctx.createGain();
      this.humGain.gain.value = 0;
      this.humOsc.connect(shape).connect(this.humGain).connect(this.out!);
      // Its reverb rings as long as the hum goes on, so where the sound is light it is the cheap room.
      if (this.music.light) this.humGain.connect(wet).connect(this.room(ctx, this.out!));
      else {
        const verb = ctx.createConvolver();
        verb.buffer = roomImpulse(ctx, HUM_VERB_TIME);
        this.humGain.connect(verb).connect(wet).connect(this.out!);
      }
      this.humOsc.start();
    }
    const now = ctx.currentTime, gain = this.humGain!.gain, freq = this.humOsc.frequency;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(this.muted || !segments ? 0 : HUM_VOLUME * near * near, now, 0.04);
    if (segments) { freq.cancelScheduledValues(now); freq.setTargetAtTime(humPitch(segments), now, 0.03); }
  }

  /**
   * The Quake closing in: the Silencer's dubstep wobble bass, "whoaa... whooa", two detuned
   * saws and a square an octave under driven into a resonant lowpass. Its swing starts slow
   * and speeds up, and it swells, as the two fronts close in on him. Returns how to cut it off.
   */
  sawWobble(seconds: number): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const at = this.now(ctx), end = at + seconds;
    const pre = ctx.createGain(), drive = ctx.createWaveShaper(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    pre.gain.value = 2.5;
    drive.curve = GROWL;
    f.type = 'lowpass';
    f.Q.value = 8;
    f.frequency.value = 520;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(1.2, at);
    lfo.frequency.exponentialRampToValueAtTime(9, end);
    depth.gain.value = 440;
    lfo.connect(depth).connect(f.frequency);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.1, at + 0.15);
    g.gain.exponentialRampToValueAtTime(0.22, end);
    g.gain.setTargetAtTime(0, end, 0.03);
    pre.connect(drive).connect(f).connect(g).connect(this.out!);
    const oscs: OscillatorNode[] = [lfo];
    // A, two octaves under the music's A.
    for (const [wave, mult, cents] of [['sawtooth', 1, -12], ['sawtooth', 1, 12], ['square', 0.5, 0]] as [OscillatorType, number, number][]) {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.value = 110 * mult;
      o.detune.value = cents;
      o.connect(pre);
      oscs.push(o);
    }
    for (const o of oscs) { o.start(at); o.stop(end + 0.15); }
    return () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, 0.03);
      for (const o of oscs) o.stop(now + 0.15);
    };
  }

  /** A low tremble under the line's vibration, before a Disturchin comes up. Returns how to cut it off. */
  rumble(seconds: number): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const at = this.now(ctx);
    const osc = ctx.createOscillator(), g = ctx.createGain(), wobble = ctx.createOscillator(), depth = ctx.createGain();
    osc.frequency.value = 58;
    wobble.frequency.value = 26;
    depth.gain.value = 0.16;
    wobble.connect(depth).connect(g.gain);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.22, at + seconds);
    g.gain.setValueAtTime(0, at + seconds);
    osc.connect(g).connect(this.out!);
    for (const o of [osc, wobble]) { o.start(at); o.stop(at + seconds); }
    return () => { for (const o of [osc, wobble]) o.stop(); };
  }

  /**
   * A Disturchin: harsh and clipped. pitch: a short blip's own pitch; size: how big it has
   * grown, each size lower and louder. Returns how to cut it off.
   */
  crunch(seconds: number, pitch = 1, size = 0): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const at = this.now(ctx);
    const a = ctx.createOscillator(), b = ctx.createOscillator(), clip = ctx.createWaveShaper(), tone = ctx.createBiquadFilter(), g = ctx.createGain();
    a.type = b.type = 'sawtooth';
    const p = pitch * sizePitch(size), v = 0.3 * sizeVolume(size);
    a.frequency.value = 110 * p;
    b.frequency.value = 117 * p;
    clip.curve = DISTORTION;
    tone.type = 'lowpass';
    tone.frequency.value = 3200;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(v, at + 0.015);
    g.gain.setValueAtTime(v, at + Math.max(0.015, seconds - 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    a.connect(clip);
    b.connect(clip);
    clip.connect(tone).connect(g).connect(this.out!);
    for (const o of [a, b]) { o.start(at); o.stop(at + seconds + 0.02); }
    return () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, 0.01);
      for (const o of [a, b]) o.stop(now + 0.06);
    };
  }

  /** A second of the music's own noise, made once: never Math.random, which the game's replays depend on. */
  private air: AudioBuffer | null = null;
  private airSource(ctx: AudioContext) {
    if (!this.air) {
      const buf = this.air = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = noteRand() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.air;
    src.loop = true;
    return src;
  }

  /** Where a decoration goes: panned, into the style's lowpass and echo like every sound. */
  private panned(ctx: AudioContext, pan: number) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.out!);
    return p;
  }

  /**
   * Floating up: his head fills like a balloon over `seconds`, a breathy whistle rising an
   * octave (A 440 to A 880) over a rush of air, a little vibrato coming in as it fills,
   * then a soft tick as it lets go of the line.
   */
  inflate(seconds: number) { this.whistle(seconds, 1); }
  /** Landing: the same, backwards. The tick as he touches down, then the whistle and the air sink an octave and die away. */
  deflate(seconds: number) { this.whistle(seconds, -1); }

  private whistle(seconds: number, dir: 1 | -1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx), end = at + seconds;
    const low = 440, high = 880, [from, to] = dir > 0 ? [low, high] : [high, low];
    const out = this.panned(ctx, 0);
    // Inflating swells in and stops as it lets go; deflating starts full and dies away.
    const envelope = (g: GainNode, peak: number) => {
      g.gain.setValueAtTime(0.0001, at);
      if (dir > 0) {
        g.gain.exponentialRampToValueAtTime(peak, end - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, end + 0.05);
      } else {
        g.gain.exponentialRampToValueAtTime(peak, at + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
      }
    };
    const glide = (p: AudioParam, a: number, z: number) => { p.setValueAtTime(a, at); p.exponentialRampToValueAtTime(z, end); };
    // The flute: a sine with a vibrato that deepens as the bubble fills (or fades as it empties).
    const osc = ctx.createOscillator(), tg = ctx.createGain(), vib = ctx.createOscillator(), depth = ctx.createGain();
    glide(osc.frequency, from, to);
    vib.frequency.value = 6;
    depth.gain.setValueAtTime(dir > 0 ? 0 : 9, at);
    depth.gain.linearRampToValueAtTime(dir > 0 ? 9 : 0, end);
    vib.connect(depth).connect(osc.frequency);
    envelope(tg, FLOAT_VOLUME);
    osc.connect(tg).connect(out);
    // The whistle's breath: air through a narrow band on the note, so the air itself sings.
    const breath = this.airSource(ctx), band = ctx.createBiquadFilter(), bg = ctx.createGain();
    band.type = 'bandpass';
    band.Q.value = 12;
    glide(band.frequency, from * 2, to * 2);
    envelope(bg, FLOAT_VOLUME * 2.2);
    breath.connect(band).connect(bg).connect(out);
    // And a wide, soft rush of air under it.
    const rush = this.airSource(ctx), hp = ctx.createBiquadFilter(), rg = ctx.createGain();
    hp.type = 'highpass';
    glide(hp.frequency, from * 3, to * 3);
    envelope(rg, FLOAT_VOLUME * 0.35);
    rush.connect(hp).connect(rg).connect(out);
    for (const s of [osc, vib, breath, rush]) { s.start(at); s.stop(end + 0.08); }
    // The tick: as the bubble lets go of the line, or as it touches back down.
    const t = ctx.createOscillator(), g = ctx.createGain(), when = dir > 0 ? end : at;
    t.frequency.value = high * 2;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(FLOAT_VOLUME * 0.3, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    t.connect(g).connect(out);
    t.start(when);
    t.stop(when + 0.07);
  }

  /**
   * One layer of a noise sound: the music's own noise through a filter, shaped by an
   * envelope of [seconds after `at`, level] points (exponential between them). `to` sweeps
   * the filter there by `toAt` (default: the last point).
   */
  private noiseLayer(out: AudioNode, at: number, filter: { type: BiquadFilterType; f: number; q?: number; to?: number; toAt?: number }, env: readonly (readonly [number, number])[]) {
    const ctx = this.ctx!, src = this.airSource(ctx), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const end = at + env[env.length - 1][0];
    f.type = filter.type;
    f.Q.value = filter.q ?? 0.7;
    f.frequency.setValueAtTime(filter.f, at);
    if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, filter.toAt ? at + filter.toAt : end);
    g.gain.setValueAtTime(0.0001, at);
    for (const [t, v] of env) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v), at + t);
    src.connect(f).connect(g).connect(out);
    src.start(at);
    src.stop(end + 0.02);
  }

  /**
   * A snap: what a whip's tip does as it breaks the sound barrier. A click of a few
   * samples, a tight, bright burst around 3 kHz dying in a few hundredths of a second, a
   * little ping in it, and a breath of air on top. Nothing low, so it never booms like a shot.
   */
  private snap(out: AudioNode, at: number, v: number, soft = false) {
    const ctx = this.ctx!, f = soft ? 1800 : 2800;
    const n = Math.round(ctx.sampleRate * 0.002), click = ctx.createBuffer(1, n, ctx.sampleRate), d = click.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = i < 4 ? (1 - i * 0.25) * (i % 2 ? -1 : 1) : (noteRand() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), cg = ctx.createGain();
    src.buffer = click;
    hp.type = 'highpass';
    hp.frequency.value = soft ? 900 : 1500;
    cg.gain.value = v * (soft ? 0.5 : 1.2);
    src.connect(hp).connect(cg).connect(out);
    src.start(at);
    this.noiseLayer(out, at, { type: 'bandpass', f, q: 2.5 }, [[0.001, v * 3.5], [0.012, v * 0.7], [0.035, 0]]);
    if (!soft) this.noiseLayer(out, at, { type: 'highpass', f: 6000 }, [[0.001, v * 0.8], [0.02, 0]]);
    const ping = ctx.createOscillator(), pg = ctx.createGain();
    ping.frequency.setValueAtTime(f * 1.18, at);
    ping.frequency.exponentialRampToValueAtTime(f * 0.93, at + 0.03);
    pg.gain.setValueAtTime(0.0001, at);
    pg.gain.exponentialRampToValueAtTime(v * 0.5, at + 0.001);
    pg.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
    ping.connect(pg).connect(out);
    ping.start(at);
    ping.stop(at + 0.04);
  }

  /** The Whiplash's hall, made once with the music's own random numbers. */
  private lashVerb: AudioBuffer | null = null;
  /**
   * The hall itself, one for each place it rings into. A convolver is the dearest node there
   * is: one made for every swing piled up on a slow device (an Android TV box) until the sound
   * stuttered and broke up.
   */
  private halls = new Map<AudioNode, AudioNode>();
  /** Where the synthesized Whiplash goes: always the same place, so its hall can be shared. */
  private lashOut: StereoPannerNode | null = null;

  /** The cheap rooms, one for each place they ring into. */
  private rooms = new Map<AudioNode, AudioNode>();
  /**
   * A cheap stand-in for a hall, where the sound is light (Music.light): a few short echoes fed
   * back on themselves, darker each time round. A convolver is the dearest node there is: on an
   * Android TV box the Sinepede's reverb took over a quarter of the time there is to make the
   * sound, the Whiplash's hall nearly half, and the sound broke up. This takes a twentieth.
   * The filter has no peak and each echo comes back quieter, so it always dies away.
   */
  private room(ctx: AudioContext, out: AudioNode) {
    let into = this.rooms.get(out);
    if (into) return into;
    const input = ctx.createGain();
    input.gain.value = ROOM_INPUT;
    for (const [time, back] of ROOM_ECHOES) {
      const delay = ctx.createDelay(0.1), dark = ctx.createBiquadFilter(), fade = ctx.createGain();
      delay.delayTime.value = time;
      dark.type = 'lowpass';
      dark.Q.value = -3;
      dark.frequency.value = ROOM_DARK;
      fade.gain.value = back;
      input.connect(delay);
      delay.connect(dark).connect(fade).connect(delay);
      delay.connect(out);
    }
    into = input;
    this.rooms.set(out, into);
    return into;
  }

  /** Sends `from` into the shared hall that rings into `out`, this loud. */
  private hall(ctx: AudioContext, from: AudioNode, out: AudioNode, wet: number) {
    // Where the sound is light, the cheap room stands in (even once a hall has been made).
    let verb = this.music.light ? this.room(ctx, out) : this.halls.get(out);
    if (!verb) {
      if (!this.lashVerb) this.lashVerb = roomImpulse(ctx, LASH_VERB_TIME, noteRand);
      const hall = ctx.createConvolver();
      hall.buffer = this.lashVerb;
      hall.connect(out);
      this.halls.set(out, verb = hall);
    }
    const send = ctx.createGain();
    send.gain.value = wet;
    from.connect(send).connect(verb);
  }

  /**
   * A Whiplash lashes out, from behind him: the recorded whiplash (`whiplash.mp3`), played lower
   * and darker, a wind-up and then the crack, started so the crack lands `untilCrack` seconds from now, as the wave
   * sets off (with less time than its wind-up, it starts part of the way in). Like the other
   * sounds it goes through the style's lowpass and echo. Until the recording has loaded, a
   * synthesized one made after it stands in (with less time than the wind-up, that leaves the
   * wind-up out). Returns how to cut it off, if the wave never comes.
   */
  lash(untilCrack = 0): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    const rec = this.buffers.get('whiplash');
    if (rec) {
      const src = ctx.createBufferSource(), dark = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = rec;
      src.playbackRate.value = WHIP_RATE;
      dark.type = 'lowpass';
      dark.frequency.value = WHIP_DARK;
      g.gain.value = WHIP_SAMPLE_VOLUME;
      src.connect(dark).connect(g).connect(this.panned(ctx, WHIP_PAN));
      // The offset is in the recording's own time.
      const at = this.now(ctx);
      src.start(at + Math.max(0, untilCrack - WHIP_CRACK_AT), Math.max(0, WHIP_CRACK_AT - untilCrack) * WHIP_RATE);
      return () => { g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); src.stop(ctx.currentTime + 0.1); };
    }
    const now = this.now(ctx), crack = now + untilCrack, v = LASH_VOLUME;
    const out = this.lashOut ??= this.panned(ctx, WHIP_PAN), bus = ctx.createGain();
    bus.connect(out);
    this.hall(ctx, bus, out, LASH_WET);
    // The wind-up and the crack are kept to the middle of the range; only the hiss after them is bright.
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = LASH_BODY;
    body.connect(bus);
    // The wind-up: a whoosh swelling in and dying down, the band rising.
    const up = crack - WHIP_CRACK_AT;
    if (up >= now) {
      this.noiseLayer(body, up, { type: 'bandpass', f: 500, q: 1.4, to: 1000, toAt: 0.15 }, [[0.11, v * 1.2], [0.17, v * 0.55], [0.3, v * 0.25], [WHIP_CRACK_AT, v * 0.15]]);
      this.noiseLayer(body, up, { type: 'lowpass', f: 400 }, [[0.1, v * 0.35], [0.3, v * 0.25], [WHIP_CRACK_AT, v * 0.2]]);
    }
    // The crack: the middle of the range, struck hard, ringing for a moment, a thump under it.
    this.noiseLayer(body, crack, { type: 'bandpass', f: 750, q: 1.3 }, [[0.003, v * 2], [0.06, v * 1.2], [0.2, v * 0.6], [0.5, v * 0.16], [0.9, 0]]);
    this.noiseLayer(body, crack, { type: 'bandpass', f: 1500, q: 1.8 }, [[0.003, v * 0.45], [0.06, v * 0.22], [0.2, v * 0.13], [0.5, v * 0.03], [0.9, 0]]);
    this.noiseLayer(body, crack, { type: 'lowpass', f: 400 }, [[0.005, v * 0.5], [0.2, v * 0.25], [0.6, 0]]);
    // The lash just after it: a bright hiss, coming in and dying away.
    const hiss = crack + 0.11;
    this.noiseLayer(bus, hiss, { type: 'bandpass', f: 4000, q: 1.2 }, [[0.01, v * 0.12], [0.15, v * 0.07], [0.5, v * 0.015], [0.8, 0]]);
    this.noiseLayer(bus, hiss, { type: 'highpass', f: 7000 }, [[0.01, v * 0.06], [0.3, v * 0.015], [0.6, 0]]);
    return () => { bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02); };
  }

  /** The nearest Worm's drone, made when the first one comes. */
  private worm: { level: GainNode; pan: StereoPannerNode; pitch: AudioParam[] } | null = null;
  /**
   * The nearest Worm crawling. near: 0 for none, else how close it is (0 far, 1 on top of
   * him); pan: where it is, -1 left to 1 right; size: how big it has grown, each size lower
   * and louder. A low, buzzy A through a vowel-like filter opening and shutting once per hump
   * of its body ("wah, wah, wah"), swelling as it closes in.
   */
  crawl(near: number, pan = 0, size = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.worm) {
      if (!near) return;
      const lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      const level = ctx.createGain(), p = ctx.createStereoPanner();
      lp.type = 'lowpass';
      lp.Q.value = 7;
      lp.frequency.value = WAH_LOW * 2;
      lfo.frequency.value = WAH_RATE;
      depth.gain.value = WAH_LOW;
      lfo.connect(depth).connect(lp.frequency);
      level.gain.value = 0;
      const pitch: AudioParam[] = [];
      for (const [f, type, v] of [[55, 'sawtooth', 0.5], [55.4, 'sawtooth', 0.5], [110, 'square', 0.25]] as const) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.value = f;
        g.gain.value = v;
        o.connect(g).connect(lp);
        o.start();
        pitch.push(o.frequency);
      }
      lp.connect(level).connect(p).connect(this.out!);
      lfo.start();
      this.worm = { level, pan: p, pitch };
    }
    const now = ctx.currentTime, { level, pan: p, pitch } = this.worm;
    const loud = near ? 0.45 + 0.55 * near : 0;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(this.muted ? 0 : WORM_VOLUME * sizeVolume(size) * loud * loud, now, 0.05);
    if (near) pitch.forEach((f, i) => f.setTargetAtTime([55, 55.4, 110][i] * sizePitch(size), now, 0.08));
    if (near) p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)) * 0.7, now, 0.05);
  }

  /**
   * Wavell flips to the other side of the line: a round "whooop", like a voice or a slide
   * whistle. A soft tone glides an octave and a fifth, up as he comes over the line and down
   * as he goes under it, quick at first and easing into the note, its filter opening as it
   * starts (the "wh") with a breath of air, a little vibrato as it settles. It keeps to the scale.
   */
  flip(up: boolean) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const scale = this.style.scale ?? A_MINOR, at = this.now(ctx), end = at + FLIP_TIME, out = this.panned(ctx, 0);
    const low = onScale(FLIP_LOW, scale), high = onScale(FLIP_LOW * 3, scale), [from, to] = up ? [low, high] : [high, low];
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(from * 1.2, at);
    lp.frequency.setTargetAtTime(Math.max(from, to) * 3, at, 0.05);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(FLIP_VOLUME, at + 0.05);
    g.gain.setValueAtTime(FLIP_VOLUME, at + FLIP_TIME * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    lp.connect(g).connect(out);
    const vib = ctx.createOscillator(), depth = ctx.createGain();
    vib.frequency.value = 6;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(to * 0.012, end);
    vib.connect(depth);
    for (const [type, v] of [['triangle', 1], ['sine', 0.7]] as const) {
      const osc = ctx.createOscillator(), level = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, at);
      // Quick at first, easing into the note.
      osc.frequency.setTargetAtTime(to, at + 0.02, FLIP_TIME * 0.18);
      depth.connect(osc.frequency);
      level.gain.value = v;
      osc.connect(level).connect(lp);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    vib.start(at);
    vib.stop(end + 0.02);
    // The "wh": a breath of air at its start.
    this.noiseLayer(out, at, { type: 'bandpass', f: from * 2, q: 1.5, to: to * 2, toAt: 0.12 }, [[0.03, FLIP_VOLUME * 0.5], [0.15, 0]]);
  }

  /**
   * His wipe attack: the whip swung round, a soft whoosh rising in pitch and running across
   * the stereo the way he faces, ending on a soft snap as he lets go, `seconds` after it starts,
   * both ringing on in a hall.
   */
  wipe(facing: number, seconds = 0.32) {
    const ctx = this.ctx;
    if (!ctx || this.muted || !this.direct) return;
    const at = this.now(ctx), v = WIPE_VOLUME, out = ctx.createStereoPanner(), snapAt = at + seconds;
    out.pan.setValueAtTime(-0.7 * facing, at);
    out.pan.linearRampToValueAtTime(0.7 * facing, snapAt);
    out.connect(this.direct);
    // A hall after it, the Whiplash's, so the swing and its snap ring on. The hall is shared,
    // so it rings in the middle while the swing itself runs across.
    const bus = ctx.createGain();
    bus.connect(out);
    this.hall(ctx, bus, this.direct, WIPE_WET);
    this.noiseLayer(bus, at, { type: 'bandpass', f: 300, q: 2, to: 1500 }, [[seconds * 0.85, v], [seconds, v * 0.5], [seconds + 0.06, 0]]);
    this.snap(bus, snapAt, WIPE_SNAP, true);
  }

  /** A Bubble Burst starts to form on the line: three blubs, each a sine sweeping quickly up. */
  blub(volume = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const at = this.now(ctx), out = this.panned(ctx, 0);
    for (const [from, delay, v] of [[380, 0, 1], [520, 0.07, 0.8], [440, 0.15, 0.65]] as const) {
      const t = at + delay, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(from * 2.5, t + 0.07);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(BLUB_VOLUME * v * volume, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  private crackle: AudioBuffer | null = null;
  /**
   * A Disturchin's warning, with the rumble: a faint crackle of static and a thin buzz,
   * growing over `seconds` until its spikes come out. Returns how to cut it off.
   */
  static(seconds: number): () => void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return () => {};
    if (!this.crackle) {
      // Hiss with sparse pops in it, like a badly earthed amp.
      const buf = this.crackle = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const pop = noteRand() < 0.0015 ? (noteRand() * 2 - 1) * 6 : 0;
        d[i] = (noteRand() * 2 - 1) * 0.35 + pop;
      }
    }
    const at = this.now(ctx), end = at + seconds;
    const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), buzz = ctx.createOscillator(), bz = ctx.createGain();
    src.buffer = this.crackle;
    src.loop = true;
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    // A thin mains buzz under the crackle, its upper harmonics only, an octave over the rumble.
    buzz.type = 'sawtooth';
    buzz.frequency.value = 116;
    bz.gain.value = 0.5;
    buzz.connect(bz).connect(hp);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(STATIC_VOLUME, end - 0.02);
    g.gain.linearRampToValueAtTime(0, end);
    src.connect(hp).connect(g).connect(this.out!);
    for (const o of [src, buzz]) { o.start(at); o.stop(end + 0.02); }
    return () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, 0.01);
      for (const o of [src, buzz]) o.stop(now + 0.06);
    };
  }

  private lastTwinkle = -1;
  /**
   * A sparkle twinkles in (dir 1): two soft, high bells rising a fifth, E then B over A 880.
   * Out (dir -1): the same, falling. Several at once make one sound.
   */
  twinkle(dir: 1 | -1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = this.now(ctx);
    if (now - this.lastTwinkle < TWINKLE_GAP) return;
    this.lastTwinkle = now;
    const scale = this.style.scale ?? A_MINOR, out = this.panned(ctx, 0);
    const a = onScale(1318.5, scale), b = onScale(1975.5, scale), notes = dir > 0 ? [a, b] : [b, a];
    notes.forEach((f, i) => this.bell(f, now + i * 0.06, TWINKLE_VOLUME * (i ? 0.8 : 1), 0.25, out));
  }

  /**
   * A sparkle caught: a bell, one step up the scale for each in the chain, from A 880 for
   * the first. A gold one rings an octave over it too.
   */
  caught(chain: number, gold: boolean) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const f = catchPitch(chain, this.style.scale), at = this.now(ctx), out = this.panned(ctx, 0);
    this.bell(f, at, CATCH_VOLUME, 0.45, out);
    if (gold) this.bell(f * 2, at + 0.02, CATCH_VOLUME * 0.5, 0.6, out);
  }

  /** A small bell: a sine and its quiet, quickly dying overtone. */
  private bell(f: number, at: number, vol: number, seconds: number, out: AudioNode) {
    const ctx = this.ctx!;
    for (const [mul, v, len] of [[1, vol, seconds], [2.76, vol * 0.25, seconds * 0.4]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * mul;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(v, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + len + 0.02);
    }
  }

  toggleMute() { this.setMuted(!this.muted); }

  setMuted(on: boolean) {
    this.muted = audioPrefs.muted = on;
    saveAudioPrefs();
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  /** The music style: it plays the music and dresses every other sound. */
  setStyle(id: string) {
    this.music.style = styleById(id);
    audioPrefs.style = this.music.style.id;
    saveAudioPrefs();
    this.applyTint(this.nextBeat - this.lastBeat || 60 / 75);
  }

  /** The style after (1) or before (-1) the current one. */
  cycleStyle(d: number) {
    const i = STYLES.indexOf(this.style);
    this.setStyle(STYLES[(i + d + STYLES.length) % STYLES.length].id);
  }

  /** The style's lowpass and echo over the game's sounds. The echo is timed in beats, so it falls in time too. */
  private applyTint(beatSeconds: number) {
    const t = this.tint, ctx = this.ctx;
    if (!t || !ctx) return;
    const { cutoff, echo, echoBeats } = this.style.tint, now = ctx.currentTime;
    t.filter.frequency.setTargetAtTime(cutoff, now, 0.05);
    t.wet.gain.setTargetAtTime(echo, now, 0.05);
    t.delay.delayTime.setTargetAtTime(Math.min(1.9, beatSeconds * echoBeats), now, 0.05);
  }

  /** Nostalgia mode: the music goes through a bitcrusher. */
  setNostalgia(on: boolean) {
    this.crushed = on;
    this.music.setCrush(on);
  }

  /**
   * One beat of the music. Frames arrive unevenly, so each beat is placed exactly one
   * beat after the last on the audio clock, as long as the game is roughly there too.
   * beat: which beat of the bar, from 0. layers: how many of the style's layers play, 0 to 7.
   * boss: how many of the Silencer's own music's layers play alongside. mainVol, bossVol: how
   * loud each music is, 0 to 1.
   */
  beat(seconds: number, beat: number, meter: Meter, layers: number, boss = 0, mainVol = 1, bossVol = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const ahead = Math.min(BEAT_AHEAD_MAX, Math.max(BEAT_AHEAD, this.frameGap * 1.2));
    const soon = ctx.currentTime + ahead;
    const at = Math.abs(this.nextBeat - soon) < ahead - BEAT_AHEAD + BEAT_SLACK ? this.nextBeat : soon;
    this.nextBeat = at + seconds;
    this.lastBeat = at;
    // The echo is timed in quarters, whatever note the beat is.
    if (beat === 0) this.applyTint(seconds / meter.unit);
    this.playing = Math.min(layers, this.layerCap);
    if (!this.muted) this.music.beat(at, seconds, beat, meter, this.playing, Math.min(boss, this.layerCap), mainVol, bossVol);
  }

  /** How long the last frame took (s): beats go further ahead on a slow device. */
  frameTook(seconds: number) {
    const ctx = this.ctx;
    if (ctx) this.strain.watch(performance.now() / 1000, ctx.currentTime, ctx.state === 'running', seconds, dryTime(ctx));
    if (seconds > 1) return; // a pause, not a frame
    this.frameGap = Math.max(seconds, this.frameGap * FRAME_DECAY);
  }

  /**
   * When the sound can't keep up, the music gets lighter: the first time, the light
   * orchestra (see Synth.light; main.ts turns it on); each time after, one layer fewer than
   * it was playing, down to STRAIN_MIN_LAYERS. It stays so while the page is open.
   */
  readonly strain = new AudioStrain();
  /** The most layers the music may play: lowered when the sound can't keep up. */
  layerCap = MAX_LAYERS;
  /** How many layers the music played last. */
  private playing = 0;
  private strained(level: number) {
    if (level > 1) this.layerCap = Math.max(STRAIN_MIN_LAYERS, Math.min(this.layerCap, this.playing) - 1);
  }

  /** A game starts its music from the first bar. */
  restartMusic() { this.music.restart(); }

  /** Sound can play: the browser has let it start, after a tap or a key. */
  get ready() { return this.ctx !== null; }

  /** The audio menu plays the music on its own clock, so a style can be heard while the game waits. */
  preview(bpm: number, meter: () => Meter, layers = LAYERS) {
    this.previewing = true;
    this.unlock();
    this.music.startPreview(bpm, meter, layers);
    this.applyTint(60 / bpm);
  }

  endPreview() {
    this.previewing = false;
    this.music.stopPreview();
  }
}

export const sfx = new Sfx();
