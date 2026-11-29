import { describe, expect, it } from 'vitest';
import { AudioStrain } from '../src/core/strain';

/** Runs `seconds` of 60 fps frames from `start`; the audio clock runs at `speed` times real time. */
function run(s: AudioStrain, seconds: number, speed: number, start = { wall: 0, audio: 0 }, running = true, dryShare = 0) {
  const frame = 1 / 60;
  let { wall, audio } = start;
  for (let t = 0; t < seconds; t += frame) {
    wall += frame;
    audio += frame * speed;
    s.watch(wall, audio, running, frame, wall * dryShare);
  }
  return { wall, audio };
}

describe('audio strain', () => {
  it('a sound that keeps up is left alone', () => {
    const s = new AudioStrain();
    run(s, 120, 1);
    // Audio clocks often run a hair off the page's, and move in steps: neither counts.
    run(s, 120, 0.99);
    expect(s.level).toBe(0);
  });

  it('a sound falling behind counts, once per two checks in a row', () => {
    const s = new AudioStrain();
    const levels: number[] = [];
    s.onStrain = (l) => levels.push(l);
    run(s, 4.5, 0.8);
    expect(s.level).toBe(0); // one check is not enough
    run(s, 30, 0.8, { wall: 4.5, audio: 3.6 });
    expect(s.level).toBeGreaterThanOrEqual(2);
    expect(levels).toEqual(Array.from({ length: s.level }, (_, i) => i + 1));
  });

  it('a pause, a hidden page or a suspended sound starts the check again', () => {
    const s = new AudioStrain();
    let at = run(s, 3, 1);
    // Suspended: the audio clock stands still while the page's runs on.
    at = run(s, 10, 0, at, false);
    run(s, 3, 1, at);
    // A long frame: the page was hidden.
    s.watch(at.wall + 30, at.audio + 1, true, 30);
    run(s, 3, 1, { wall: at.wall + 30, audio: at.audio + 1 });
    expect(s.level).toBe(0);
  });

  it('a sound running dry counts, though its clock keeps time', () => {
    const s = new AudioStrain();
    // An Android TV box: the clock carries on while a fifth of the sound never plays.
    run(s, 30, 1, undefined, true, 0.2);
    expect(s.level).toBeGreaterThanOrEqual(2);
    // A dry moment now and then does not.
    const t = new AudioStrain();
    run(t, 30, 1, undefined, true, 0.01);
    expect(t.level).toBe(0);
  });
});
