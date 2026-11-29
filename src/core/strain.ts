// Notices when the sound can't keep up. Each bit of sound has to be made before the speakers
// need it; on a slow device, with too much playing at once, it isn't, and the sound stutters
// and breaks up. The audio clock then falls behind the page's own, which is what this watches,
// or, where the browser tells (AudioContext.playbackStats), the sound runs dry while its clock
// carries on: an Android TV box (a Shield) does that.

/** How long each check is (s), and how far behind the audio clock may fall in it, as a share. */
const WINDOW = 4, LAG = 0.05;
/** A frame longer than this (s) is a pause or a hidden page: the check starts again. */
const GAP = 0.25;
/** How many checks in a row have to come out behind before it counts. One can be a hiccup. */
const IN_A_ROW = 2;

export class AudioStrain {
  /** How many times the sound has been found struggling. It only goes up. */
  level = 0;
  private from: { wall: number; audio: number; dry: number } | null = null;
  private behind = 0;
  /** Called when level goes up. */
  onStrain: (level: number) => void = () => {};

  /**
   * Call each frame. wall: the page's clock, audio: the audio clock (both s); running: the
   * sound is playing (not suspended); frame: how long the frame took (s); dry: how long the
   * sound has run dry so far (s), where the browser tells.
   */
  watch(wall: number, audio: number, running: boolean, frame: number, dry = 0) {
    if (!running || frame > GAP) { this.from = null; this.behind = 0; return; }
    if (!this.from) { this.from = { wall, audio, dry }; return; }
    const span = wall - this.from.wall;
    if (span < WINDOW) return;
    const lag = Math.max(span - (audio - this.from.audio), dry - this.from.dry);
    this.from = { wall, audio, dry };
    if (lag <= span * LAG) { this.behind = 0; return; }
    if (++this.behind < IN_A_ROW) return;
    this.behind = 0;
    this.level++;
    this.onStrain(this.level);
  }
}
