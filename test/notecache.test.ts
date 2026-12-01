import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NoteCache } from '../src/core/music';

/** An OfflineAudioContext that only knows how long the sound it makes is. */
class FakeOffline {
  destination = {};
  constructor(_channels: number, readonly length: number, readonly sampleRate: number) {}
  startRendering() { return Promise.resolve({ duration: this.length / this.sampleRate }); }
}

const SR = 1000;

describe('the note cache', () => {
  beforeEach(() => { vi.stubGlobal('OfflineAudioContext', FakeOffline); });
  afterEach(() => { vi.unstubAllGlobals(); });

  const cache = () => new NoteCache({ sampleRate: SR } as BaseAudioContext);
  const ask = (c: NoteCache, key: string, seconds = 1) => c.get(key, seconds, false, () => {});

  it('plays a note live until it has been made, then from the cache', async () => {
    const c = cache();
    expect(ask(c, 'a')).toBeNull();
    expect(ask(c, 'a')).toBeNull(); // asked once, not twice
    await c.settled();
    expect(ask(c, 'a')).not.toBeNull();
  });

  it('makes only a few notes at once, and none too long', async () => {
    const c = cache();
    for (const k of ['a', 'b', 'c', 'd']) ask(c, k);
    await c.settled();
    expect(ask(c, 'd')).toBeNull(); // the fourth wasn't made: it asks now
    expect(ask(c, 'long', 6)).toBeNull();
    await c.settled();
    expect(ask(c, 'long', 6)).toBeNull();
    expect(ask(c, 'a')).not.toBeNull();
  });

  it('once full, lets go of the notes unheard longest', async () => {
    const c = cache();
    // 150 s in all: thirty 5 s notes fill it.
    for (let i = 0; i < 30; i++) { ask(c, `n${i}`, 5); await c.settled(); }
    expect(ask(c, 'n0', 5)).not.toBeNull(); // heard again: now the most recent
    ask(c, 'new', 5);
    await c.settled();
    expect(ask(c, 'new', 5)).not.toBeNull();
    expect(ask(c, 'n0', 5)).not.toBeNull();
    expect(ask(c, 'n1', 5)).toBeNull(); // the oldest unheard one went
  });
});
