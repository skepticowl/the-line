/// <reference types="node" />
// The online scoreboard: what the server accepts, and the Worker itself against a real
// SQLite database standing in for D1.

import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Input } from '../src/core/input';
import { hasGlyph } from '../src/core/pixelfont';
import type { Sent } from '../src/core/scoreboard';
import { strokeWord } from '../src/game/lettering';
import { ScoreEntry } from '../src/game/scoreEntry';
import { headlessGame } from './helpers';
import { BURST_POINTS, INITIALS_CHARS, POINTS_PER_SECOND, checkSubmission, initialsOk, type Submission } from '../src/core/scoreRules';
import { PER_HOUR, handle, type D1, type D1Statement, type Env, type Row } from '../server/src/board';

const good = { initials: 'ABC', score: 1200, level: 6, loop: 0, duration: 240.25, version: '1.0.1' };

describe('score rules', () => {
  it('takes three letters or digits, and not the blocked ones', () => {
    expect(initialsOk('ABC')).toBe(true);
    expect(initialsOk('A1Z')).toBe(true);
    expect(initialsOk('AB')).toBe(false);
    expect(initialsOk('ABCD')).toBe(false);
    expect(initialsOk('abc')).toBe(false);
    expect(initialsOk('A C')).toBe(false);
    expect(initialsOk('ASS')).toBe(false);
  });

  it('accepts a real run and rounds its time', () => {
    const c = checkSubmission(good);
    expect(c).toEqual({ ok: true, hidden: false, reason: '', value: { ...good, duration: 240.3 } });
  });

  it('refuses anything malformed', () => {
    for (const bad of [null, 'x', { ...good, initials: 'abc' }, { ...good, score: 0 }, { ...good, score: 1.5 }, { ...good, score: '100' },
      { ...good, level: 0 }, { ...good, loop: -1 }, { ...good, duration: 0 }, { ...good, duration: NaN }, { ...good, duration: 1e9 }]) {
      expect(checkSubmission(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it('hides a score with too few seconds behind it', () => {
    const most = BURST_POINTS + POINTS_PER_SECOND * 100;
    const fine = checkSubmission({ ...good, score: most, duration: 100 });
    const fast = checkSubmission({ ...good, score: most + 1, duration: 100 });
    expect(fine.ok && fine.hidden).toBe(false);
    expect(fast.ok && fast.hidden).toBe(true);
  });

  it('cuts a long version string short', () => {
    const c = checkSubmission({ ...good, version: 'x'.repeat(100) });
    expect(c.ok && c.value.version.length).toBe(20);
  });
});

/** D1's prepare/bind/first/all/run, over node's own SQLite. */
function fakeD1(): D1 {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../server/migrations/0001_scores.sql', import.meta.url), 'utf8'));
  const statement = (sql: string, args: unknown[] = []): D1Statement => ({
    bind: (...values) => statement(sql, values),
    first: async <T,>() => (db.prepare(sql).get(...(args as never[])) as T | undefined) ?? null,
    all: async <T,>() => ({ results: db.prepare(sql).all(...(args as never[])) as T[] }),
    run: async () => db.prepare(sql).run(...(args as never[])),
  });
  return { prepare: (sql) => statement(sql) };
}

const post = (env: Env, body: unknown, ip = '1.2.3.4', now = 1_000_000_000_000) =>
  handle(new Request('https://scores.test/score', { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': ip } }), env, now);
const topOf = async (env: Env, n = '') => (await (await handle(new Request(`https://scores.test/top${n}`), env)).json()) as Row[];

describe('scoreboard worker', () => {
  it('stores a score, ranks it, and lists each set of initials once at its best', async () => {
    const env = { DB: fakeD1() };
    expect(await (await post(env, { ...good, score: 500 })).json()).toEqual({ rank: 1 });
    expect(await (await post(env, { ...good, initials: 'XYZ', score: 900 })).json()).toEqual({ rank: 1 });
    expect(await (await post(env, { ...good, score: 700 })).json()).toEqual({ rank: 2 });
    const board = await topOf(env);
    expect(board.map((r) => [r.initials, r.score])).toEqual([['XYZ', 900], ['ABC', 700]]);
    expect(board[1].level).toBe(6);
  });

  it('keeps a too-fast score off the board, without a rank', async () => {
    const env = { DB: fakeD1() };
    const res = await post(env, { ...good, score: 100_000, duration: 10 });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ rank: null });
    expect(await topOf(env)).toEqual([]);
  });

  it('refuses a bad submission and a body that isn\'t JSON', async () => {
    const env = { DB: fakeD1() };
    expect((await post(env, { ...good, initials: 'NO' })).status).toBe(400);
    const res = await handle(new Request('https://scores.test/score', { method: 'POST', body: '{oops' }), env);
    expect(res.status).toBe(400);
  });

  it('takes a limited number of scores an hour from one address', async () => {
    const env = { DB: fakeD1() };
    for (let i = 0; i < PER_HOUR; i++) expect((await post(env, good)).status).toBe(201);
    expect((await post(env, good)).status).toBe(429);
    expect((await post(env, good, '5.6.7.8')).status).toBe(201);
    expect((await post(env, good, '1.2.3.4', 1_000_000_000_000 + 3601_000)).status).toBe(201);
  });

  it('forgets addresses after a day', async () => {
    const env = { DB: fakeD1() };
    await post(env, good);
    await post(env, good, '9.9.9.9', 1_000_000_000_000 + 25 * 3600_000);
    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE ip_hash IS NOT NULL').first<{ n: number }>();
    expect(left?.n).toBe(1);
  });

  it('lets any site call it, and caps the board\'s length', async () => {
    const env = { DB: fakeD1() };
    for (let i = 0; i < 5; i++) await post(env, { ...good, initials: `AA${i}`, score: 100 + i }, `10.0.0.${i}`);
    expect((await topOf(env, '?n=2')).length).toBe(2);
    expect((await topOf(env, '?n=junk')).length).toBe(5);
    const pre = await handle(new Request('https://scores.test/score', { method: 'OPTIONS' }), env);
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect((await handle(new Request('https://scores.test/nope'), env)).status).toBe(404);
  });
});

/** localStorage, for node. */
function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

describe('scoreboard client', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

  /** The client, built as if with an online board, and a server that answers from `answer`. */
  async function client(answer: (url: string, init?: RequestInit) => Response | Promise<Response>) {
    vi.stubEnv('VITE_SCORE_API', 'https://scores.test/');
    const store = fakeStorage(), calls: string[] = [];
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { calls.push(`${init?.method ?? 'GET'} ${url}`); return answer(url, init); }));
    vi.resetModules();
    const sb = await import('../src/core/scoreboard');
    const menu = await import('../src/game/menu');
    return { sb, menu, store, calls };
  }
  const run = { score: 100, level: 2, loop: 0, duration: 60, version: '1' };

  it('adds SCORES to the menu, between CREDITS and FLATTEN', async () => {
    const { menu } = await client(() => new Response('[]'));
    expect(menu.ENTRIES).toEqual(['START', 'CONTROL', 'CREDITS', 'SCORES', 'FLATTEN']);
  });

  it('sends a score and gives back its place', async () => {
    const { sb, calls } = await client(() => new Response(JSON.stringify({ rank: 3 }), { status: 201 }));
    expect(await sb.submit({ ...run, initials: 'ABC' })).toEqual({ kind: 'ranked', rank: 3 });
    expect(calls).toEqual(['POST https://scores.test/score']);
  });

  it('keeps a score that can\'t be sent, and sends it once the server answers', async () => {
    let up = false;
    const { sb, store } = await client(() => { if (!up) throw new TypeError('offline'); return new Response('{"rank":1}', { status: 201 }); });
    expect(await sb.submit({ ...run, initials: 'ABC' })).toEqual({ kind: 'queued' });
    expect(await sb.submit({ ...run, initials: 'XYZ' })).toEqual({ kind: 'queued' });
    expect(JSON.parse(store.getItem('the-line-score-queue')!)).toHaveLength(2);
    up = true;
    await sb.flush();
    expect(JSON.parse(store.getItem('the-line-score-queue')!)).toEqual([]);
  });

  it('drops a score the server refuses, rather than keep sending it', async () => {
    const { sb, store } = await client(() => new Response('{"error":"bad"}', { status: 400 }));
    expect(await sb.submit({ ...run, initials: 'ABC' })).toEqual({ kind: 'refused' });
    expect(store.getItem('the-line-score-queue')).toBeNull();
  });

  it('says a score kept off the board was sent', async () => {
    const { sb } = await client(() => new Response('{"rank":null}', { status: 201 }));
    expect(await sb.submit({ ...run, initials: 'ABC' })).toEqual({ kind: 'hidden' });
  });

  it('fetches the board, or null when it can\'t', async () => {
    const { sb, calls } = await client(() => new Response(JSON.stringify([{ initials: 'ABC', score: 9, level: 1, loop: 0 }])));
    expect(await sb.fetchTop(10)).toHaveLength(1);
    expect(calls).toEqual(['GET https://scores.test/top?n=10']);
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    expect(await sb.fetchTop(10)).toBeNull();
  });

  it('has no board without an address, and leaves SCORES out of the menu', async () => {
    vi.resetModules();
    const sb = await import('../src/core/scoreboard');
    const menu = await import('../src/game/menu');
    expect(sb.boardOnline()).toBe(false);
    expect(await sb.fetchTop(10)).toBeNull();
    expect(menu.ENTRIES).not.toContain('SCORES');
  });
});

describe('initials at game over', () => {
  const n = headlessGame().neon;
  const press = (p: Partial<Input>) => ({ menuUp: false, menuDown: false, menuLeft: false, menuRight: false, confirm: false, tap: null, ...p }) as Input;
  const entry = (sent: Sent = { kind: 'ranked', rank: 2 }) => {
    const send = vi.fn(async (_s: Submission) => sent);
    return { e: new ScoreEntry({ score: 500, level: 4, loop: 0, duration: 120, version: '1' }, send), send };
  };

  it('starts at AAA and is changed with the arrows, wrapping round', () => {
    const { e } = entry();
    expect(e.initials).toBe('AAA');
    e.handle(press({ menuUp: true }), n, false);
    expect(e.initials).toBe('BAA');
    e.handle(press({ menuDown: true }), n, false);
    e.handle(press({ menuDown: true }), n, false);
    expect(e.initials).toBe('9AA');
    e.handle(press({ menuRight: true }), n, false);
    e.handle(press({ menuUp: true }), n, false);
    expect(e.initials).toBe('9BA');
  });

  it('moves on with OK, and sends from the last letter', async () => {
    const { e, send } = entry();
    e.handle(press({ confirm: true }), n, false);
    e.handle(press({ confirm: true }), n, false);
    expect(e.slot).toBe(2);
    expect(send).not.toHaveBeenCalled();
    e.handle(press({ confirm: true }), n, false);
    expect(e.state).toBe('sending');
    await Promise.resolve();
    expect(send).toHaveBeenCalledWith({ initials: 'AAA', score: 500, level: 4, loop: 0, duration: 120, version: '1' });
    expect(e.state).toBe('done');
    expect(e.message).toBe('AAA: PLACE 2 ON THE BOARD');
    expect(e.finished).toBe(false);
    e.step(1);
    expect(e.finished).toBe(true);
  });

  it('won\'t send blocked initials', () => {
    const { e, send } = entry();
    e.letters.splice(0, 3, ...'ASS'.split('').map((c) => INITIALS_CHARS.indexOf(c)));
    e.slot = 2;
    e.handle(press({ confirm: true }), n, false);
    expect(send).not.toHaveBeenCalled();
    expect(e.note).toBe('PICK OTHER LETTERS');
  });

  it('is skipped with Back, and sends nothing', () => {
    const { e, send } = entry();
    e.handle(press({}), n, true);
    expect(e.state).toBe('done');
    expect(e.message).toBe('NOT SENT');
    expect(send).not.toHaveBeenCalled();
  });

  it('takes taps on the arrows, SEND and SKIP', () => {
    const { e, send } = entry();
    const s = n.h * 0.045, y = n.lineY + s * 3.6;
    const at = (x: number, ty: number) => [x + n.ox, ty + n.oy] as [number, number];
    e.handle(press({ tap: at(n.w / 2 + s * 2.2, y - s * 1.35) }), n, false);
    expect(e.initials).toBe('AAB');
    expect(e.slot).toBe(2);
    expect(e.placeAt(n, n.w / 2 - s * 1.6, y + s * 2.8)).toEqual({ kind: 'send' });
    expect(e.placeAt(n, n.w / 2 + s * 1.6, y + s * 2.8)).toEqual({ kind: 'skip' });
    e.handle(press({ tap: at(n.w / 2 - s * 1.6, y + s * 2.8) }), n, false);
    expect(send).toHaveBeenCalled();
  });

  it('has a pixel font for everything it and the SCORES page write', () => {
    const texts = ['YOUR INITIALS', 'SEND', 'SKIP', 'PICK OTHER LETTERS', 'TAP THE ARROWS, THEN SEND', '↑ ↓ ← →   ·   OK: NEXT, THEN SEND   ·   BACK: SKIP',
      '↑ ↓ LETTER   ← → MOVE   ·   ENTER: NEXT, THEN SEND   ·   ESC: SKIP', 'SENDING...', 'ABC: PLACE 10 ON THE BOARD', 'SCORE SENT', 'OFFLINE: IT GOES ONLINE NEXT TIME',
      'THE BOARD DIDN\'T TAKE IT', 'NOT SENT', 'BEST PLAYERS', 'LOADING...', 'THE BOARD IS OFFLINE', 'NO SCORES YET', '10.', 'LOOP 2  LEVEL 10', 'LEVEL 10', 'SCORES', INITIALS_CHARS];
    for (const t of texts) for (const ch of t) expect(hasGlyph(ch), `${ch} in ${t}`).toBe(true);
    expect(strokeWord('SCORES').pts.length).toBeGreaterThan(0);
  });
});

