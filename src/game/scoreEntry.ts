// After FLATLINED, with the online board on: three initials, picked arcade style, so the
// same few buttons work on a keyboard, a mouse, a phone, a joypad and a TV remote.
//
//   ↑ ↓ change the letter   ← → move between them   OK / Enter: next, then send   Esc / Back: skip
//
// On a phone or with a mouse, the arrows above and below each letter can be tapped, and
// so can SEND and SKIP.

import type { Input } from '../core/input';
import { usesTouch } from '../core/input';
import { COLORS, type Neon } from '../core/neon';
import { keepInitials, lastInitials, submit, type Sent } from '../core/scoreboard';
import { INITIALS_CHARS, INITIALS_LENGTH, initialsOk, type Submission } from '../core/scoreRules';
import { sfx } from '../core/sfx';
import { hudSize } from './hud';
import { drawArrow } from './menu';

const GOLD = '#c9a640';
/** Seconds after the score is sent, or skipped, before a key carries on to the title. */
const SETTLE = 0.6;
/** Seconds a note (initials refused) stays up. */
const NOTE_TIME = 2;

type Place = { kind: 'up' | 'down' | 'pick'; slot: number } | { kind: 'send' | 'skip' };

/** Where everything is drawn, around the middle of the screen below the line. */
function layout(n: Neon) {
  const s = hudSize(n), cx = n.w / 2, y = n.lineY + s * 3.6;
  return { s, cx, y, gap: s * 2.2, size: s * 1.5, arrow: s * 1.35, buttons: y + s * 2.8, buttonGap: s * 3.2 };
}

export class ScoreEntry {
  /** Each initial, as an index into INITIALS_CHARS. */
  readonly letters: number[];
  slot = 0;
  state: 'editing' | 'sending' | 'done' = 'editing';
  /** What became of the score; null if skipped. */
  result: Sent | null = null;
  note = '';
  private noteT = 0;
  private doneT = 0;

  constructor(private readonly run: Omit<Submission, 'initials'>, private readonly send = submit) {
    const last = lastInitials();
    this.letters = Array.from({ length: INITIALS_LENGTH }, (_, i) => Math.max(0, INITIALS_CHARS.indexOf(last[i] ?? 'A')));
  }

  get initials() { return this.letters.map((i) => INITIALS_CHARS[i]).join(''); }
  /** Done with: a key now goes back to the title. */
  get finished() { return this.state === 'done' && this.doneT >= SETTLE; }

  step(dt: number) {
    if (this.state === 'done') this.doneT += dt;
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note = '';
  }

  /** One frame of input. `back`: Esc, or a remote's or joypad's Back. */
  handle(inp: Input, n: Neon, back: boolean) {
    if (this.state !== 'editing') return;
    if (back) { this.skip(); return; }
    const tapped = inp.tap ? this.placeAt(n, inp.tap[0] - n.ox, inp.tap[1] - n.oy) : null;
    if (tapped) { this.act(tapped); return; }
    if (inp.menuUp) this.turn(1);
    if (inp.menuDown) this.turn(-1);
    if (inp.menuLeft) this.move(-1);
    if (inp.menuRight) this.move(1);
    if (inp.confirm) {
      if (this.slot < INITIALS_LENGTH - 1) this.move(1);
      else this.trySend();
    }
  }

  private act(p: Place) {
    if (p.kind === 'send') this.trySend();
    else if (p.kind === 'skip') this.skip();
    else if ('slot' in p) {
      this.slot = p.slot;
      if (p.kind !== 'pick') this.turn(p.kind === 'up' ? 1 : -1);
    }
  }

  private turn(d: number) {
    const k = INITIALS_CHARS.length;
    this.letters[this.slot] = (this.letters[this.slot] + d + k) % k;
    sfx.play(d > 0 ? 'flipUp' : 'flipDown', 0.35);
  }

  private move(d: number) {
    this.slot = Math.max(0, Math.min(INITIALS_LENGTH - 1, this.slot + d));
  }

  private skip() {
    this.state = 'done';
    this.result = null;
  }

  private trySend() {
    if (!initialsOk(this.initials)) {
      this.note = 'PICK OTHER LETTERS';
      this.noteT = NOTE_TIME;
      return;
    }
    keepInitials(this.initials);
    this.state = 'sending';
    sfx.play('bonus', 0.5);
    void this.send({ ...this.run, initials: this.initials }).then((r) => {
      this.result = r;
      this.state = 'done';
    });
  }

  /** What is at this point of the play area, if anything. */
  placeAt(n: Neon, x: number, y: number): Place | null {
    const L = layout(n);
    for (let i = 0; i < INITIALS_LENGTH; i++) {
      const lx = L.cx + (i - 1) * L.gap;
      if (Math.abs(x - lx) > L.gap / 2) continue;
      if (Math.abs(y - (L.y - L.arrow)) < L.s * 0.8) return { kind: 'up', slot: i };
      if (Math.abs(y - (L.y + L.arrow)) < L.s * 0.8) return { kind: 'down', slot: i };
      if (Math.abs(y - L.y) < L.s) return { kind: 'pick', slot: i };
    }
    if (Math.abs(y - L.buttons) < L.s * 0.8) {
      if (Math.abs(x - (L.cx - L.buttonGap / 2)) < L.buttonGap / 2) return { kind: 'send' };
      if (Math.abs(x - (L.cx + L.buttonGap / 2)) < L.buttonGap / 2) return { kind: 'skip' };
    }
    return null;
  }

  /** What the result says, once there is one. */
  get message() {
    const r = this.result;
    if (this.state === 'sending') return 'SENDING...';
    if (!r) return 'NOT SENT';
    if (r.kind === 'ranked') return `${this.initials}: PLACE ${r.rank} ON THE BOARD`;
    if (r.kind === 'hidden') return 'SCORE SENT';
    if (r.kind === 'queued') return 'OFFLINE: IT GOES ONLINE NEXT TIME';
    return 'THE BOARD DIDN\'T TAKE IT';
  }

  draw(n: Neon, time: number, inp: Input) {
    const L = layout(n), touch = usesTouch(inp);
    if (this.state !== 'editing') {
      n.text(this.message, L.cx, L.y, L.s * 0.8, this.result?.kind === 'ranked' ? '#ffe680' : COLORS.hud);
      return;
    }
    n.text('YOUR INITIALS', L.cx, L.y - L.s * 2.2, L.s * 0.6, GOLD);
    for (let i = 0; i < INITIALS_LENGTH; i++) {
      const lx = L.cx + (i - 1) * L.gap, on = i === this.slot;
      const alpha = on ? 0.6 + 0.4 * Math.sin(time * 6) : 0.75;
      n.text(INITIALS_CHARS[this.letters[i]], lx, L.y, L.size, on ? COLORS.hud : GOLD, 'center', alpha);
      if (on || touch) {
        drawArrow(n, lx, L.y - L.arrow, 0, -1, L.s * 0.35, on ? COLORS.hud : GOLD);
        drawArrow(n, lx, L.y + L.arrow, 0, 1, L.s * 0.35, on ? COLORS.hud : GOLD);
      }
    }
    const last = this.slot === INITIALS_LENGTH - 1;
    n.text('SEND', L.cx - L.buttonGap / 2, L.buttons, L.s * 0.7, last ? COLORS.hud : GOLD, 'center', last ? 1 : 0.75);
    n.text('SKIP', L.cx + L.buttonGap / 2, L.buttons, L.s * 0.7, GOLD, 'center', 0.75);
    const help = this.note || (touch ? 'TAP THE ARROWS, THEN SEND'
      : inp.tv || inp.padOnly ? '↑ ↓ ← →   ·   OK: NEXT, THEN SEND   ·   BACK: SKIP'
        : '↑ ↓ LETTER   ← → MOVE   ·   ENTER: NEXT, THEN SEND   ·   ESC: SKIP');
    n.text(help, L.cx, L.buttons + L.s * 1.1, L.s * 0.5, this.note ? COLORS.danger : GOLD);
  }
}
