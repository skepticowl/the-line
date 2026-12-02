// The touch gestures, fed to the real Input as pointer events on a 800x400 screen.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/core/input';
import { VIEW_H, VIEW_W, fitArea } from '../src/core/neon';

const LEFT = { x: 100, y: 200 }, RIGHT = { x: 600, y: 200 };

function touchScreen() {
  const el = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
    setPointerCapture() {},
  }) as unknown as HTMLElement;
  const send = (type: string, id: number, x: number, y: number) =>
    el.dispatchEvent(Object.assign(new Event(type), { pointerId: id, pointerType: 'touch', clientX: x, clientY: y }));
  return { input: new Input(el), send };
}

beforeEach(() => { vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 800, innerHeight: 400 })); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the left thumb moves him', () => {
  it('walks sideways, without going up or down', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    send('pointermove', 1, LEFT.x + 30, LEFT.y + 10);
    input.poll();
    expect(input.right).toBe(true);
    expect(input.left).toBe(false);
    expect(input.upPressed || input.downPressed || input.up || input.down).toBe(false);
  });

  it('pushed up floats, once, and keeps steering while held', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    send('pointermove', 1, LEFT.x, LEFT.y - 40);
    input.poll();
    expect(input.upPressed).toBe(true);
    expect(input.up).toBe(true);
    send('pointermove', 1, LEFT.x, LEFT.y - 45);
    input.poll();
    expect(input.upPressed).toBe(false);
    expect(input.up).toBe(true);
    send('pointerup', 1, LEFT.x, LEFT.y - 45);
    input.poll();
    expect(input.up).toBe(false);
  });

  it('pushed down goes through the line, and again after coming back', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    send('pointermove', 1, LEFT.x, LEFT.y + 40);
    input.poll();
    expect(input.downPressed).toBe(true);
    send('pointermove', 1, LEFT.x, LEFT.y);
    send('pointermove', 1, LEFT.x, LEFT.y + 40);
    input.poll();
    expect(input.downPressed).toBe(true);
  });

  it('a walking thumb that drifts does not flip him', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    send('pointermove', 1, LEFT.x + 50, LEFT.y + 20);
    send('pointermove', 1, LEFT.x + 55, LEFT.y + 35);
    input.poll();
    expect(input.right).toBe(true);
    expect(input.downPressed).toBe(false);
  });

  it('after a long walk, the usual push still goes up', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    for (let dx = 10; dx <= 120; dx += 10) send('pointermove', 1, LEFT.x + dx, LEFT.y);
    input.poll();
    expect(input.right).toBe(true);
    send('pointermove', 1, LEFT.x + 120, LEFT.y - 40);
    input.poll();
    expect(input.upPressed).toBe(true);
  });

  it('a thumb pushed far up comes back down the usual way', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    for (let dy = 10; dy <= 120; dy += 10) send('pointermove', 1, LEFT.x, LEFT.y - dy);
    input.poll();
    expect(input.upPressed).toBe(true);
    // Back by the length of one push past where it started from, not the whole way.
    send('pointermove', 1, LEFT.x, LEFT.y - 120 + 75);
    input.poll();
    expect(input.downPressed).toBe(true);
  });

  it('a flick that lifts before any move still counts', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    send('pointerup', 1, LEFT.x, LEFT.y + 40);
    input.poll();
    expect(input.downPressed).toBe(true);
    expect(input.down).toBe(false);
  });
});

describe('the right thumb attacks', () => {
  it('sideways is a pull, either way', () => {
    for (const d of [-1, 1]) {
      const { input, send } = touchScreen();
      send('pointerdown', 2, RIGHT.x, RIGHT.y);
      send('pointermove', 2, RIGHT.x + d * 30, RIGHT.y + 5);
      input.poll();
      expect(input.pullPressed).toBe(true);
      expect(input.dragPressed).toBe(false);
    }
  });

  it('up or down is a wipe, and never moves him', () => {
    for (const d of [-1, 1]) {
      const { input, send } = touchScreen();
      send('pointerdown', 2, RIGHT.x, RIGHT.y);
      send('pointermove', 2, RIGHT.x + 5, RIGHT.y + d * 30);
      input.poll();
      expect(input.dragPressed).toBe(true);
      expect(input.pullPressed).toBe(false);
      expect(input.upPressed || input.downPressed || input.up || input.down).toBe(false);
    }
  });

  it('a tap is not an attack', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 2, RIGHT.x, RIGHT.y);
    send('pointerup', 2, RIGHT.x + 1, RIGHT.y);
    input.poll();
    expect(input.anyPressed).toBe(true);
    expect(input.dragPressed || input.pullPressed).toBe(false);
  });

  it('a swipe attacks only once', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 2, RIGHT.x, RIGHT.y);
    send('pointermove', 2, RIGHT.x + 30, RIGHT.y);
    input.poll();
    send('pointermove', 2, RIGHT.x - 30, RIGHT.y);
    input.poll();
    expect(input.pullPressed).toBe(false);
  });

  it('a flick that lifts before any move still counts', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 2, RIGHT.x, RIGHT.y);
    send('pointerup', 2, RIGHT.x, RIGHT.y - 40);
    input.poll();
    expect(input.dragPressed).toBe(true);
  });

  it('both thumbs work at once', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, LEFT.x, LEFT.y);
    send('pointermove', 1, LEFT.x + 30, LEFT.y);
    send('pointerdown', 2, RIGHT.x, RIGHT.y);
    send('pointermove', 2, RIGHT.x + 30, RIGHT.y);
    input.poll();
    expect(input.right).toBe(true);
    expect(input.pullPressed).toBe(true);
  });
});

describe('on-screen buttons', () => {
  it('run when the finger lifts, and take the touch for themselves', () => {
    const { input, send } = touchScreen();
    const run = vi.fn();
    input.uiTap = () => run;
    send('pointerdown', 3, RIGHT.x, RIGHT.y);
    expect(run).not.toHaveBeenCalled();
    send('pointerup', 3, RIGHT.x, RIGHT.y);
    expect(run).toHaveBeenCalledOnce();
    input.poll();
    expect(input.anyPressed).toBe(false);
  });
});

describe('in menus', () => {
  it('a finger that lifts where it landed is a tap, and one that travels is not', () => {
    const { input, send } = touchScreen();
    send('pointerdown', 1, RIGHT.x, RIGHT.y);
    send('pointerup', 1, RIGHT.x + 1, RIGHT.y);
    input.poll();
    expect(input.tap).toEqual([RIGHT.x + 1, RIGHT.y]);
    input.poll();
    expect(input.tap).toBeNull();
    send('pointerdown', 2, LEFT.x, LEFT.y);
    send('pointerup', 2, LEFT.x, LEFT.y + 60);
    input.poll();
    expect(input.tap).toBeNull();
    expect(input.swipeV).toBe(1);
  });

  it('keys go where the bindings say, and the next one can be captured instead', () => {
    const { input } = touchScreen();
    const press = (code: string) => window.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false }));
    press('KeyZ');
    input.poll();
    expect(input.dragPressed).toBe(true);
    expect(input.confirm).toBe(true);
    const got: unknown[] = [];
    input.capture = (e) => got.push(e);
    press('KeyZ');
    input.poll();
    expect(got).toEqual([{ key: 'KeyZ' }]);
    expect(input.dragPressed).toBe(false);
  });

  it('a joypad presses and holds like the keys, once per press', () => {
    const { input } = touchScreen();
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    const pad = { connected: true, buttons, axes: [0, 0] };
    vi.stubGlobal('navigator', { getGamepads: () => [null, pad] });
    buttons[0].pressed = true;
    input.poll();
    expect(input.padFound).toBe(true);
    expect(input.dragPressed && input.confirm && input.anyPressed).toBe(true);
    input.poll();
    expect(input.dragPressed).toBe(false);
    pad.axes[1] = -1;
    pad.axes[0] = 1;
    input.poll();
    expect(input.upPressed && input.up && input.right && input.menuUp).toBe(true);
    input.poll();
    expect(input.upPressed).toBe(false);
    expect(input.up).toBe(true);
    buttons[9].pressed = true;
    input.poll();
    expect(input.pausePressed).toBe(true);
  });

  it('an axis stuck at one end never holds a direction, until it has been back to the middle', () => {
    const { input } = touchScreen();
    const pad = { index: 0, id: 'pad', connected: true, buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, -1] };
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    for (let i = 0; i < 3; i++) input.poll();
    expect(input.up || input.upPressed).toBe(false);
    pad.axes[1] = 0;
    input.poll();
    pad.axes[1] = -1;
    input.poll();
    expect(input.up && input.upPressed).toBe(true);
    // It comes back as another joypad, axis stuck again: not trusted until it rests.
    Object.assign(pad, { index: 1 });
    input.poll();
    expect(input.up).toBe(false);
  });

  it('a key whose release went to the joypad is let go when the joypad turns up, or a game starts', () => {
    const { input } = touchScreen();
    const key = (type: string) => window.dispatchEvent(Object.assign(new Event(type), { code: 'ArrowUp', repeat: false }));
    key('keydown');
    input.poll();
    expect(input.up).toBe(true);
    const pad = { index: 0, id: 'pad', connected: true, buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    input.poll();
    expect(input.up).toBe(false);
    key('keydown');
    input.letGo();
    input.poll();
    expect(input.up).toBe(false);
  });
});

describe('the mouse', () => {
  /** A mouse on the 800x400 screen, with Wavell at 400 on a line at 200, 6 px either side of his middle, while a game is on. */
  function mouseScreen({ playing = true, device = 'mouse' as 'mouse' | 'keyboard', bubble = NaN } = {}) {
    const el = Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
      setPointerCapture() {},
    }) as unknown as HTMLElement;
    const input = new Input(el);
    input.binds.device = device;
    input.anchor = () => (playing ? [400, 200, 6, bubble] : null);
    const click = (button: number, x = 400, y = 200) => {
      el.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, pointerType: 'mouse', button, clientX: x, clientY: y }));
      el.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 1, pointerType: 'mouse', button, clientX: x, clientY: y }));
    };
    const point = (x: number, y: number) => window.dispatchEvent(Object.assign(new Event('mousemove'), { clientX: x, clientY: y }));
    const wheel = (deltaY: number) => el.dispatchEvent(Object.assign(new Event('wheel'), { deltaY }));
    const key = (code: string) => {
      window.dispatchEvent(Object.assign(new Event('keydown'), { code }));
      input.poll();
    };
    return { input, click, point, wheel, key };
  }

  let now = 1000;
  beforeEach(() => { now = 1000; vi.spyOn(performance, 'now').mockImplementation(() => now); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('in menus a click is a tap, not an attack, and the wheel moves a line at a time', () => {
    const { input, click, wheel } = mouseScreen({ playing: false });
    click(0, 100, 100);
    input.poll();
    expect(input.tap).toEqual([100, 100]);
    expect(input.dragPressed || input.pullPressed).toBe(false);
    wheel(-100); wheel(-100);
    input.poll();
    expect(input.menuUp).toBe(true);
    now += 200;
    wheel(100);
    input.poll();
    expect(input.menuDown).toBe(true);
  });

  it('picked, in a game the left button wipes, the right one pulls and the middle one pauses', () => {
    const { input, click } = mouseScreen();
    click(0);
    input.poll();
    expect(input.dragPressed).toBe(true);
    click(2);
    input.poll();
    expect(input.pullPressed).toBe(true);
    expect(input.dragPressed).toBe(false);
    click(1);
    input.poll();
    expect(input.pausePressed).toBe(true);
  });

  it('the middle button carries on from the pause, when there is no game to steer', () => {
    const { input, click } = mouseScreen({ playing: false });
    click(1);
    input.poll();
    expect(input.pausePressed).toBe(true);
    const k = mouseScreen({ playing: false, device: 'keyboard' });
    k.click(1);
    k.input.poll();
    expect(k.input.pausePressed).toBe(false);
  });

  it('turns him round the moment the pointer crosses him, and stops over him without flickering', () => {
    const { input, point } = mouseScreen();
    // Standing: 6 px from his middle stops him, so he only sets off past 9.
    point(408, 150);
    input.poll();
    expect(input.left || input.right).toBe(false);
    point(410, 150);
    input.poll();
    expect([input.left, input.right]).toEqual([false, true]);
    // Walking, he keeps on until the pointer is within 6 px.
    point(408, 150);
    input.poll();
    expect(input.right).toBe(true);
    // Across him in one move: straight the other way.
    point(392, 250);
    input.poll();
    expect([input.left, input.right]).toEqual([true, false]);
    point(403, 150);
    input.poll();
    expect(input.left || input.right).toBe(false);
    point(398, 150);
    input.poll();
    expect(input.left || input.right).toBe(false);
  });

  it('in the bubble, the pointer above or below it moves it, and it stops near the pointer', () => {
    const { input, point } = mouseScreen({ bubble: 150 });
    point(400, 100);
    input.poll();
    expect(input.up).toBe(true);
    point(400, 146);
    input.poll();
    expect(input.up).toBe(true);
    point(400, 149);
    input.poll();
    expect(input.up || input.down).toBe(false);
    point(400, 155);
    input.poll();
    expect(input.down).toBe(false);
    point(400, 220);
    input.poll();
    expect(input.down).toBe(true);
  });

  it('the pointer says which side of the line he is on, never floating him', () => {
    const { input, point } = mouseScreen();
    point(400, 20);
    input.poll();
    expect(input.pointerSide).toBe(1);
    expect(input.up || input.upPressed).toBe(false);
    point(600, 380);
    input.poll();
    expect(input.pointerSide).toBe(-1);
    expect(input.down || input.downPressed).toBe(false);
    point(400, 202);
    input.poll();
    expect(input.pointerSide).toBe(0);
    // A little either side of the line is still on it: his own dent can't send him through.
    point(400, 212);
    input.poll();
    expect(input.pointerSide).toBe(0);
    point(400, 188);
    input.poll();
    expect(input.pointerSide).toBe(0);
    point(400, 220);
    input.poll();
    expect(input.pointerSide).toBe(-1);
  });

  it('a turn of the wheel presses once, and holds for a moment after each event, to steer the bubble', () => {
    const { input, wheel } = mouseScreen();
    wheel(-100);
    input.poll();
    expect(input.wheelPressed).toBe(-1);
    expect(input.up).toBe(true);
    now += 100;
    wheel(-100);
    input.poll();
    expect(input.wheelPressed).toBe(0);
    expect(input.up).toBe(true);
    now += 500;
    input.poll();
    expect(input.up).toBe(false);
    wheel(100);
    input.poll();
    expect(input.wheelPressed).toBe(1);
    expect(input.down).toBe(true);
  });

  it('never mixes with the keyboard: picked, the keys only work menus; not picked, the mouse does nothing in a game', () => {
    const m = mouseScreen();
    m.key('ArrowRight');
    expect(m.input.right).toBe(false);
    m.key('KeyZ');
    expect(m.input.dragPressed).toBe(false);
    expect(m.input.confirm).toBe(true);
    const k = mouseScreen({ device: 'keyboard' });
    k.point(700, 100);
    k.click(0, 700, 100);
    k.wheel(-100);
    k.input.poll();
    expect(k.input.right || k.input.dragPressed || k.input.wheelPressed !== 0 || k.input.pointerSide !== 0).toBe(false);
    k.key('ArrowRight');
    expect(k.input.right).toBe(true);
  });
});

describe('the play area', () => {
  const RATIO = VIEW_W / VIEW_H;

  it('has the same shape on every screen, and shows the same world', () => {
    for (const [W, H] of [[1920, 1080], [844, 390], [1024, 768], [390, 844], [2560, 1080], [320, 200]]) {
      const a = fitArea(W, H);
      expect(a.w / a.h).toBeCloseTo(RATIO, 6);
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x * 2 + a.w).toBeCloseTo(W, -0.5);
      expect(a.y * 2 + a.h).toBeCloseTo(H, -0.5);
    }
  });

  it('fills a 16:9 screen exactly', () => {
    expect(fitArea(1920, 1080)).toEqual({ w: 1920, h: 1080, x: 0, y: 0 });
  });
});
