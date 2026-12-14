// The online scoreboard, from the game's side: sending a score, and fetching the board.
// The server is in server/. Its address comes from VITE_SCORE_API at build time: without
// one the game has no online board, and plays as before.
//
// A score that can't be sent (offline, or the server down) waits in localStorage and goes
// the next time the game starts or the browser comes back online.

import type { Submission } from './scoreRules';

export type BoardRow = { initials: string; score: number; level: number; loop: number };
/** What became of a score: its place on the board, sent but kept off it, waiting to be sent, or refused. */
export type Sent = { kind: 'ranked'; rank: number } | { kind: 'hidden' } | { kind: 'queued' } | { kind: 'refused' };

const QUEUE_STORE = 'the-line-score-queue', INITIALS_STORE = 'the-line-initials';
/** The most scores kept waiting: past that, the oldest go. */
const QUEUE_MAX = 20;
/** How long a request may take before it counts as offline (ms). */
const TIMEOUT = 8000;

export const scoreApi = (import.meta.env.VITE_SCORE_API as string | undefined ?? '').replace(/\/+$/, '');
export const boardOnline = () => scoreApi !== '';

function load<T>(key: string, fallback: T): T {
  try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
}

/** The initials last entered, to start from next time. */
export const lastInitials = () => load<string>(INITIALS_STORE, '');
export const keepInitials = (s: string) => save(INITIALS_STORE, s);

async function call(path: string, init?: RequestInit) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT);
  try { return await fetch(scoreApi + path, { ...init, signal: ctl.signal }); } finally { clearTimeout(timer); }
}

/** Sends one score. Null: it couldn't get through, so it should wait and go again. */
async function send(s: Submission): Promise<Sent | null> {
  let res: Response;
  try {
    res = await call('/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
  } catch { return null; }
  if (res.status === 429 || res.status >= 500) return null;
  if (!res.ok) return { kind: 'refused' };
  const { rank } = (await res.json().catch(() => ({}))) as { rank?: number | null };
  return typeof rank === 'number' ? { kind: 'ranked', rank } : { kind: 'hidden' };
}

let flushing = false;
/** Sends what has been waiting, oldest first, and stops at the first that still can't go. */
export async function flush() {
  if (!boardOnline() || flushing) return;
  flushing = true;
  try {
    for (;;) {
      const queue = load<Submission[]>(QUEUE_STORE, []);
      if (!queue.length) return;
      if ((await send(queue[0])) === null) return;
      save(QUEUE_STORE, load<Submission[]>(QUEUE_STORE, []).slice(1));
    }
  } finally { flushing = false; }
}

/** Sends a score now, or keeps it to send later. */
export async function submit(s: Submission): Promise<Sent> {
  // What was waiting goes first, so the board gets scores in the order they were made.
  await flush();
  const waiting = load<Submission[]>(QUEUE_STORE, []).length > 0;
  const sent = waiting ? null : await send(s);
  if (sent) return sent;
  save(QUEUE_STORE, [...load<Submission[]>(QUEUE_STORE, []), s].slice(-QUEUE_MAX));
  return { kind: 'queued' };
}

/** The board, best first. Null if it can't be fetched. */
export async function fetchTop(n: number): Promise<BoardRow[] | null> {
  if (!boardOnline()) return null;
  try {
    const res = await call(`/top?n=${n}`);
    return res.ok ? ((await res.json()) as BoardRow[]) : null;
  } catch { return null; }
}

/** Once, as the game starts: anything left waiting goes, now and whenever the browser is back online. */
export function startScoreboard() {
  if (!boardOnline()) return;
  void flush();
  window.addEventListener('online', () => void flush());
}
