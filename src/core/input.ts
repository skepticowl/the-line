// Keyboard and touch input. On touch screens the left part is a floating stick that
// moves Wavell: sideways to walk, towards the line to go through it, away from it to
// float. The right part attacks: swipe sideways to pull, up or down to wipe.
// Walking and moving through the line now share a thumb, so going up or down takes a
// longer push than walking, and has to be mostly vertical. That stops a walking thumb
// that drifts from flipping him by accident. The base keeps close behind the thumb, so
// that push is the same however long he has been walking.
// Presses are latched so a gesture shorter than one frame is never lost.
// A joypad does the same as the keys, and which keys and buttons do what is in `binds`.
// An LG TV's remote counts as keys too (see controls.ts), and its Back button never leaves the page.
// On a computer the mouse is a control of its own, picked under CONTROL instead of the
// keyboard (the two never mix in a game): the pointer left or right of Wavell walks him
// that way, the pointer above or below the line puts him on that side of it, the wheel
// floats him off the line and steers his bubble, the left button wipes, the right button
// pulls and the middle one pauses. Whatever is picked, the mouse still clicks the
// on-screen buttons, the menus and the DEV box, and its wheel scrolls the menus.

import { ACTIONS, defaultBindings, fromRemote, keyCode, markTV, onTV, type Action, type Bindings } from './controls';

export interface Controls {
  left: boolean; right: boolean; up: boolean; down: boolean;
  /** dragPressed is the wipe (a crest on his side), pullPressed the pull (a trough on his side). */
  upPressed: boolean; downPressed: boolean; dragPressed: boolean; pullPressed: boolean;
}

interface Stick { id: number; ox: number; oy: number; x: number; y: number }
interface Swipe { id: number; ox: number; oy: number; fired: boolean }

/** A key or a joypad button, when one is being waited for. */
export type Captured = { key: string } | { button: number };

/**
 * Is this someone on a phone or a tablet? Never on a TV: its browser may take the Magic
 * Remote's pointer for a finger, but the remote has buttons, and the screen is far away.
 */
export const usesTouch = (inp: { touchUsed: boolean; tv: boolean }) => !inp.tv && (inp.touchUsed || matchMedia('(pointer: coarse)').matches);

/** How far a joypad's stick has to go to count. */
const PAD_STICK = 0.5;
/**
 * A stick's axis only counts once it has been seen back near the middle. Some joypads
 * report a trigger, or nothing, as an axis stuck at one end, and on Android a joypad that
 * wakes up or reconnects can come back with its axes in another order. Either would
 * otherwise hold a direction down for good.
 */
const PAD_REST = 0.25;
/** The standard layout: the buttons that work in menus whatever the bindings are. */
const PAD_CONFIRM = [0, 9], PAD_BACK = 1, PAD_MENU = 8, PAD_UP = 12, PAD_DOWN = 13, PAD_LEFT = 14, PAD_RIGHT = 15;

interface Held { left: boolean; right: boolean; up: boolean; down: boolean; drag: boolean; pull: boolean }

/** The part of the screen, from the left, where a touch becomes the stick. */
const STICK_ZONE = 0.45;
/** How much further than walking the stick must go up or down, as a multiple of the threshold. */
const STICK_VERTICAL = 1.4;
/** How far sideways the thumb can get from the base, as a multiple of the threshold, before the base follows. */
const STICK_FOLLOW_X = 2;
/** The same up and down. More than sideways, or a push could never beat a long walk at being mostly vertical. */
const STICK_FOLLOW_Y = 2.5;
/** How far back it can come before up or down lets go, so steering the bubble doesn't flicker. */
const STICK_RELEASE = 0.6;
/** How far a swipe must travel, as a multiple of the threshold: attacks should feel instant. */
const SWIPE_TRAVEL = 0.8;
/**
 * How far past the line at rest the pointer must be (CSS px) to put him on that side of it.
 * Wide enough that a pointer just above the line he dents with his weight stays above it.
 */
const MOUSE_SIDE = 16;
/** Standing, he only walks once the pointer is this much further out than where he stops (a share of that distance), so he never flickers between the two. */
const MOUSE_WALK_MARGIN = 0.5;
/** In the bubble, how far above or below it the pointer must be to move it (CSS px), and how close it comes before it stops. */
const BUBBLE_GO = 8, BUBBLE_STOP = 3;
/** A gap in the wheel's events this long (ms) starts a new turn of it: only the first event of a turn floats him off the line. */
const WHEEL_GAP = 300;
/** Each event of the wheel holds up or down this long (ms), so a turn of it steers the bubble. */
const WHEEL_HOLD = 350;
/** In menus, one line per this long (ms) at most, however many events one turn of the wheel sends. */
const WHEEL_MENU = 150;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class Input implements Controls {
  left = false; right = false; up = false; down = false;
  upPressed = false; downPressed = false; dragPressed = false; pullPressed = false;
  /** Any key or touch this frame (for menus). */
  anyPressed = false;
  /** Asked to pause, this frame. */
  pausePressed = false;
  /** For menus, this frame: one line up, down, left, right; go ahead; go back. */
  menuUp = false; menuDown = false; menuLeft = false; menuRight = false;
  confirm = false; backPressed = false;
  /** For menus, this frame: a finger or a click that lifted where it landed, on the canvas. */
  tap: [number, number] | null = null;
  /** For menus, this frame: a swipe up (-1) or down (1). */
  swipeV = 0;
  /** Which keys and buttons do what. Call setBindings() after changing it. */
  binds: Bindings = defaultBindings();
  /** Waiting for a key or a button: the next one goes here and nowhere else. */
  capture: ((e: Captured) => void) | null = null;
  /** A joypad has turned up: browsers only report one after a button is pressed on it. */
  padFound = false;
  /** Where the mouse is on the canvas (for hovering over on-screen buttons). */
  mouseX = -1;
  mouseY = -1;
  /** Set once a finger has touched the screen: show the on-screen controls. */
  touchUsed = false;
  /** Positions are in CSS pixels from the canvas's top left corner. */
  stick: Stick | null = null;
  swipe: Swipe | null = null;
  /** For a moment after a wipe (a vertical swipe). */
  dragFlash = 0;
  /** For a moment after a pull (a sideways swipe). */
  pullFlash = 0;
  /** -1 or 1 for a moment after the stick goes up or down. */
  stickFlash = 0;
  /** This frame: the first event of a turn of the wheel, up (-1) or down (1), or 0. */
  wheelPressed = 0;
  /** Which side of the line the pointer is on: 1 above, -1 below, 0 on it or off the page (mouse control only). */
  pointerSide = 0;
  /**
   * Where Wavell stands on the canvas (CSS pixels): his x, the line's height at rest, how
   * close the pointer stops him, and his bubble's height (NaN when not in it). Null when
   * there is no game to play: clicks and the wheel are for menus then.
   */
  anchor: (() => [number, number, number, number] | null) | null = null;

  private keys: Held = { left: false, right: false, up: false, down: false, drag: false, pull: false };
  private keyMap = new Map<string, Action>();
  private latch = {
    up: false, down: false, drag: false, pull: false, any: false, pause: false,
    menuUp: false, menuDown: false, menuLeft: false, menuRight: false, confirm: false, back: false,
  };
  private tapAt: [number, number] | null = null;
  private swipeAt = 0;
  private downs = new Map<number, [number, number]>();
  private stickHeld = { left: false, right: false, up: false, down: false };
  private mouseHeld = { left: false, right: false, up: false, down: false };
  private wheelAt = -Infinity;
  private wheelDir = 0;
  private wheelLatch = 0;
  private padHeld = { left: false, right: false, up: false, down: false };
  private padPrev: boolean[] = [];
  /** Which of the joypad's axes have been seen at rest, and which joypad that was. */
  private axisRest: boolean[] = [];
  private padKey = '';
  private ui: { id: number; run: () => void } | null = null;
  readonly onKey = new Map<string, () => void>();
  /**
   * On-screen buttons get first refusal on a touch: this returns what the button does, or null.
   * It runs when the finger lifts: browsers only allow fullscreen, installing and sound
   * from there, not from the moment a finger lands.
   */
  uiTap: ((x: number, y: number) => (() => void) | null) | null = null;
  /** Every lifted finger or pressed key, the moments a browser lets a page start sound. */
  onGesture: (() => void) | null = null;
  /** On an LG TV, whose remote has OK and Back in place of Enter and Esc. Set when a remote's button is first seen, if the browser didn't say. */
  tv = onTV();
  /**
   * ?pad: an app (the Android TV one) turns a joypad into keys before the page sees it. The
   * game then names the joypad's buttons, and they can't be rebound: they arrive as fixed keys.
   */
  readonly padOnly = typeof location !== 'undefined' && new URLSearchParams(location.search).has('pad');
  /** The last key that came in, as its keyCode and name: ?perf shows it, for finding out what a remote sends. */
  lastKey = '';

  constructor(private el: HTMLElement) {
    this.setBindings(this.binds);
    window.addEventListener('keydown', (e) => {
      const code = keyCode(e);
      this.lastKey = `${e.keyCode} ${code || '?'}`;
      if (!this.tv && fromRemote(e)) this.becomeTV();
      // Back must never take the browser off the game.
      if (code === 'BrowserBack') { e.preventDefault(); this.backAt = performance.now(); }
      if (e.repeat) return;
      this.onGesture?.();
      if (this.capture) { e.preventDefault(); this.capture({ key: code }); return; }
      const own = this.onKey.get(code);
      own?.();
      const k = this.keyMap.get(code);
      // A key with a job of its own (mute, pause) doesn't count as "press any key".
      if (!own && k !== 'pause') this.latch.any = true;
      // The arrows and Enter always work in menus, so no one can get lost whatever they bind.
      const l = this.latch;
      if (k === 'up' || code === 'ArrowUp') l.menuUp = true;
      if (k === 'down' || code === 'ArrowDown') l.menuDown = true;
      if (k === 'left' || code === 'ArrowLeft') l.menuLeft = true;
      if (k === 'right' || code === 'ArrowRight') l.menuRight = true;
      if (k === 'drag' || k === 'pull' || code === 'Enter' || code === 'NumpadEnter') { l.confirm = true; e.preventDefault(); }
      if (!k) return;
      e.preventDefault();
      if (k === 'pause') { l.pause = true; return; }
      // Playing with the mouse, the keys don't play: they only work the menus.
      if (this.mouseOn) return;
      this.keys[k] = true;
      if (k === 'up' || k === 'down' || k === 'drag' || k === 'pull') l[k] = true;
    });
    window.addEventListener('mousemove', (e) => { [this.mouseX, this.mouseY] = this.pos(e); });
    // Off the page, the pointer stops steering.
    if (typeof document !== 'undefined') document.documentElement?.addEventListener?.('mouseleave', () => { this.mouseX = this.mouseY = -1; });
    // The right button pulls: no menu.
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!e.deltaY) return;
      const now = performance.now(), dir = Math.sign(e.deltaY);
      if (!this.anchor?.()) {
        // In menus: a line up or down.
        if (now - this.wheelAt < WHEEL_MENU) return;
        this.wheelAt = now;
        if (dir < 0) this.latch.menuUp = true;
        else this.latch.menuDown = true;
        return;
      }
      if (!this.mouseOn) return;
      // A new turn of the wheel (or the other way) floats him off; every event keeps steering.
      if (now - this.wheelAt > WHEEL_GAP || dir !== this.wheelDir) { this.wheelLatch = dir; this.stickFlash = dir; }
      this.wheelAt = now;
      this.wheelDir = dir;
    }, { passive: false });
    window.addEventListener('keyup', (e) => { const k = this.keyMap.get(keyCode(e)); if (k && k !== 'pause') this.keys[k] = false; });
    if (this.tv) this.trapBack();
    window.addEventListener('blur', () => this.letGo());
    // An app sent to the background may never hear its keys come back up.
    if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', () => this.letGo());

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      if (e.pointerType !== 'mouse') this.touchUsed = true;
      const [x, y] = this.pos(e);
      const run = this.uiTap?.(x, y);
      if (run) { this.ui = { id: e.pointerId, run }; return; }
      this.latch.any = true;
      this.downs.set(e.pointerId, [x, y]);
      if (e.pointerType === 'mouse') {
        // In a game played with the mouse, the left button wipes, the right one pulls and the
        // middle one pauses, and carries on from the pause (there is no game to steer then, so
        // it doesn't wait for one). Otherwise, and in menus, a click is a tap.
        if (e.button === 1 && this.mouseOn) { this.latch.pause = true; return; }
        if (!this.anchor?.() || !this.mouseOn) return;
        if (e.button === 0) { this.latch.drag = true; this.dragFlash = 1; }
        else if (e.button === 2) { this.latch.pull = true; this.pullFlash = 1; }
        return;
      }
      if (x < el.getBoundingClientRect().width * STICK_ZONE && !this.stick) {
        this.stick = { id: e.pointerId, ox: x, oy: y, x, y };
      } else {
        // The latest finger on the right is the one that counts, so attacks can overlap.
        this.swipe = { id: e.pointerId, ox: x, oy: y, fired: false };
      }
    });
    el.addEventListener('pointermove', (e) => {
      const [x, y] = this.pos(e), s = this.stick;
      if (s && s.id === e.pointerId) {
        this.moveStick(x, y);
        return;
      }
      if (this.swipe?.id === e.pointerId) this.readSwipe(x, y);
    });
    const end = (e: PointerEvent) => {
      if (e.type === 'pointerup') this.onGesture?.();
      const down = this.downs.get(e.pointerId);
      this.downs.delete(e.pointerId);
      if (down && e.type === 'pointerup') {
        const [x, y] = this.pos(e), dx = x - down[0], dy = y - down[1], far = Math.hypot(dx, dy) > this.threshold * SWIPE_TRAVEL;
        if (!far) this.tapAt = [x, y];
        else if (Math.abs(dy) > Math.abs(dx)) this.swipeAt = Math.sign(dy);
      }
      if (this.ui?.id === e.pointerId) {
        const run = this.ui.run;
        this.ui = null;
        if (e.type === 'pointerup') run();
        return;
      }
      if (this.stick?.id === e.pointerId) {
        // A flick up or down can lift before a move event reports it, as on the right.
        if (e.type === 'pointerup') this.moveStick(...this.pos(e));
        this.stick = null;
        this.readStick();
      }
      if (this.swipe?.id === e.pointerId) {
        // A flick can lift before a move event reports how far it went.
        if (e.type === 'pointerup') this.readSwipe(...this.pos(e));
        this.swipe = null;
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  /**
   * Forget every key held down. A key whose release went missing would otherwise stay
   * held for as long as the page is open. On Android a joypad's first press can arrive as
   * a key, with its release then going to the joypad instead, so up stays held. Called
   * when a game starts, when a joypad turns up, and when the page loses focus.
   */
  letGo() {
    for (const k of Object.keys(this.keys) as (keyof Held)[]) this.keys[k] = false;
  }

  get threshold() { return Math.min(window.innerWidth, window.innerHeight) * 0.045; }

  /** An event's position on the canvas. */
  private pos(e: { clientX: number; clientY: number }): [number, number] {
    const r = this.el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  /** One attack per swipe, as soon as it has gone far enough to tell which way. */
  private readSwipe(x: number, y: number) {
    const w = this.swipe;
    if (!w || w.fired) return;
    const dx = x - w.ox, dy = y - w.oy;
    if (Math.hypot(dx, dy) <= this.threshold * SWIPE_TRAVEL) return;
    w.fired = true;
    if (Math.abs(dx) > Math.abs(dy)) { this.latch.pull = true; this.pullFlash = 1; }
    else { this.latch.drag = true; this.dragFlash = 1; }
  }

  /**
   * The thumb is here. The base follows a thumb that wanders too far, sideways and up or
   * down apart: a long walk then never makes going up or down take a longer push, and a
   * thumb that pushed far up has only the usual way to come back down.
   */
  private moveStick(x: number, y: number) {
    const s = this.stick;
    if (!s) return;
    s.x = x; s.y = y;
    const th = this.threshold, maxX = th * STICK_FOLLOW_X, maxY = th * STICK_FOLLOW_Y;
    s.ox = clamp(s.ox, x - maxX, x + maxX);
    s.oy = clamp(s.oy, y - maxY, y + maxY);
    this.readStick();
  }

  private readStick() {
    const s = this.stick, h = this.stickHeld;
    if (!s) { h.left = h.right = h.up = h.down = false; return; }
    const th = this.threshold, dx = s.x - s.ox, dy = s.y - s.oy;
    h.left = dx < -th; h.right = dx > th;
    const go = th * STICK_VERTICAL, keep = go * STICK_RELEASE;
    const up = h.up ? dy < -keep : dy < -go && -dy > Math.abs(dx);
    const down = h.down ? dy > keep : dy > go && dy > Math.abs(dx);
    if (up && !h.up) { this.latch.up = true; this.stickFlash = -1; }
    if (down && !h.down) { this.latch.down = true; this.stickFlash = 1; }
    h.up = up; h.down = down;
  }

  /** When Back last came in as a key (ms). */
  private backAt = -Infinity;
  private backTrapped = false;

  /**
   * The TV's browser may turn Back into going back a page instead of a key, so there is
   * always one page of the game's own to go back to. Back seen as a key just before is the same press.
   */
  private trapBack() {
    if (this.backTrapped || typeof history === 'undefined') return;
    this.backTrapped = true;
    history.pushState(null, '', location.href);
    window.addEventListener('popstate', () => {
      history.pushState(null, '', location.href);
      if (performance.now() - this.backAt > 500) this.onKey.get('BrowserBack')?.();
    });
  }

  /** The browser didn't say it was a TV, but a remote's button just came in. */
  private becomeTV() {
    markTV();
    this.tv = true;
    this.trapBack();
    // The hints should name the remote's buttons, unless the player has bound keys of their own.
    if (JSON.stringify(this.binds.keys) === JSON.stringify(defaultBindings(false).keys)) {
      this.binds.keys = defaultBindings(true).keys;
      this.setBindings(this.binds);
    }
  }

  /** These keys and buttons from now on. */
  setBindings(b: Bindings) {
    if (this.padOnly) { b.device = 'joypad'; this.padFound = true; }
    this.binds = b;
    this.keyMap.clear();
    for (const { action } of ACTIONS) for (const code of b.keys[action]) this.keyMap.set(code, action);
    for (const k of Object.keys(this.keys) as (keyof Held)[]) this.keys[k] = false;
  }

  /** What the joypad has done since the last frame, as if it were keys. */
  private pollPad() {
    let pad: Gamepad | null = null;
    try { pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected) ?? null; } catch { /* not allowed in this page */ }
    const h = this.padHeld, l = this.latch;
    if (!pad) { h.left = h.right = h.up = h.down = false; this.padPrev = []; this.padKey = ''; return; }
    this.padFound = true;
    const key = `${pad.index} ${pad.id}`;
    if (key !== this.padKey) {
      // A joypad that just turned up, or came back: its axes start out not trusted, and what came in as keys before it is let go.
      this.padKey = key;
      this.axisRest = [];
      this.letGo();
    }
    pad.axes.forEach((v, i) => { if (Math.abs(v) < PAD_REST) this.axisRest[i] = true; });
    const now = pad.buttons.map((b) => b.pressed), before = this.padPrev;
    this.padPrev = now;
    const isDown = (a: Action) => this.binds.pad[a].some((b) => now[b]);
    const x = this.axisRest[0] ? pad.axes[0] ?? 0 : 0, y = this.axisRest[1] ? pad.axes[1] ?? 0 : 0;
    const held = { left: isDown('left') || x < -PAD_STICK, right: isDown('right') || x > PAD_STICK, up: isDown('up') || y < -PAD_STICK, down: isDown('down') || y > PAD_STICK };
    const stick = { left: x < -PAD_STICK, right: x > PAD_STICK, up: y < -PAD_STICK, down: y > PAD_STICK };
    for (let i = 0; i < now.length; i++) {
      if (!now[i] || before[i]) continue;
      this.onGesture?.();
      if (this.capture) { this.capture({ button: i }); continue; }
      l.any = true;
      if (PAD_CONFIRM.includes(i)) l.confirm = true;
      if (i === PAD_BACK) l.back = true;
      if (i === PAD_MENU) this.onKey.get('Escape')?.();
      if (i === PAD_UP) l.menuUp = true;
      if (i === PAD_DOWN) l.menuDown = true;
      if (i === PAD_LEFT) l.menuLeft = true;
      if (i === PAD_RIGHT) l.menuRight = true;
      for (const { action } of ACTIONS) {
        if (!this.binds.pad[action].includes(i)) continue;
        if (action === 'pause') l.pause = true;
        if (action === 'drag' || action === 'pull') { l[action] = true; l.confirm = true; }
      }
    }
    // Up and down on the stick or on buttons bound to them: each push once, for the moves that take a press.
    if (held.up && !h.up) { l.up = true; if (!this.capture) l.menuUp = true; }
    if (held.down && !h.down) { l.down = true; if (!this.capture) l.menuDown = true; }
    if (stick.left && !h.left && !this.capture) l.menuLeft = true;
    if (stick.right && !h.right && !this.capture) l.menuRight = true;
    Object.assign(h, held);
  }

  /** The mouse plays, instead of the keyboard (never on a TV, whose remote is its keyboard). */
  get mouseOn() { return this.binds.device === 'mouse' && !this.tv; }

  /**
   * The mouse: left or right of Wavell walks him that way, turning round the moment the
   * pointer crosses him. Over him or close to it he stops, and only walks again once the
   * pointer is a little further out, so he never flickers between the two. Which side of
   * the line the pointer is on is the side he goes to. In the bubble, the pointer above or
   * below it moves it up or down, so the bubble follows it, down onto the line to land.
   * The wheel holds up or down for a moment after each event.
   */
  private readMouse() {
    const h = this.mouseHeld, a = this.mouseOn ? this.anchor?.() : null;
    const wheel = !!a && performance.now() - this.wheelAt < WHEEL_HOLD;
    if (!a || this.mouseX < 0) {
      h.left = h.right = false;
      h.up = wheel && this.wheelDir < 0;
      h.down = wheel && this.wheelDir > 0;
      this.pointerSide = 0;
      return;
    }
    const [x, line, stop, bubble] = a, dx = this.mouseX - x;
    const walking = h.left || h.right, far = Math.abs(dx) > (walking ? stop : stop * (1 + MOUSE_WALK_MARGIN));
    h.left = far && dx < 0;
    h.right = far && dx > 0;
    const dy = this.mouseY - line;
    this.pointerSide = dy < -MOUSE_SIDE ? 1 : dy > MOUSE_SIDE ? -1 : 0;
    let up = false, down = false;
    if (!Number.isNaN(bubble)) {
      const by = this.mouseY - bubble;
      up = h.up ? by < -BUBBLE_STOP : by < -BUBBLE_GO;
      down = h.down ? by > BUBBLE_STOP : by > BUBBLE_GO;
    }
    h.up = up || (wheel && this.wheelDir < 0);
    h.down = down || (wheel && this.wheelDir > 0);
  }

  /** Call once per frame before reading the controls. */
  poll() {
    this.pollPad();
    this.readMouse();
    const k = this.keys, s = this.stickHeld, p = this.padHeld, m = this.mouseHeld, l = this.latch;
    this.left = k.left || s.left || p.left || m.left;
    this.right = k.right || s.right || p.right || m.right;
    this.up = k.up || s.up || p.up || m.up;
    this.down = k.down || s.down || p.down || m.down;
    this.wheelPressed = this.wheelLatch;
    this.wheelLatch = 0;
    this.upPressed = l.up;
    this.downPressed = l.down;
    this.dragPressed = l.drag;
    this.pullPressed = l.pull;
    this.anyPressed = l.any;
    this.pausePressed = l.pause;
    this.menuUp = l.menuUp;
    this.menuDown = l.menuDown;
    this.menuLeft = l.menuLeft;
    this.menuRight = l.menuRight;
    this.confirm = l.confirm;
    this.backPressed = l.back;
    this.tap = this.tapAt;
    this.swipeV = this.swipeAt;
    this.tapAt = null;
    this.swipeAt = 0;
    for (const key of Object.keys(l) as (keyof typeof l)[]) l[key] = false;
  }
}
