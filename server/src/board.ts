// The online scoreboard's requests, for the Worker in index.ts: a Cloudflare Worker with a D1 database. The game itself stays on
// GitHub Pages and calls this from the browser.
//
//   GET  /top?n=20   the best score of each set of initials, best first
//   POST /score      { initials, score, level, loop, duration, version } -> { rank }
//
// Any site may call it (the TV apps don't load the game from GitHub Pages' address), and
// nothing here trusts the caller: see src/core/scoreRules.ts for what is accepted.

import { checkSubmission } from '../../src/core/scoreRules';

/** The parts of Cloudflare's D1 binding used here. */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1 { prepare(sql: string): D1Statement }

export interface Env {
  DB: D1;
  /** Mixed into the hash of the sender's address. Set with `wrangler secret put SALT`. */
  SALT?: string;
}

export type Row = { initials: string; score: number; level: number; loop: number; at: number };

/** Scores one address may send in an hour. */
export const PER_HOUR = 10;
const HOUR = 3600_000, DAY = 24 * HOUR;
const TOP_DEFAULT = 20, TOP_MAX = 100;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS, ...extra } });

async function sha256(s: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The board: each set of initials once, at its best score (the earliest, on a tie). */
export async function top(db: D1, n: number) {
  const { results } = await db.prepare(
    `SELECT initials, MAX(score) AS score, level, loop, created_at AS at
       FROM scores WHERE hidden = 0 GROUP BY initials
       ORDER BY score DESC, at ASC LIMIT ?`,
  ).bind(n).all<Row>();
  return results;
}

/** Where this score stands on the board: 1 plus the initials with a better best. */
async function rankOf(db: D1, score: number) {
  const row = await db.prepare(
    `SELECT COUNT(*) AS above FROM (SELECT MAX(score) AS best FROM scores WHERE hidden = 0 GROUP BY initials) WHERE best > ?`,
  ).bind(score).first<{ above: number }>();
  return (row?.above ?? 0) + 1;
}

async function postScore(req: Request, env: Env, now: number) {
  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: 'not json' }, 400); }
  const checked = checkSubmission(body);
  if (!checked.ok) return json({ error: checked.error }, 400);
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  const ipHash = await sha256(`${env.SALT ?? 'the-line'}|${ip}`);
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE ip_hash = ? AND created_at > ?')
    .bind(ipHash, now - HOUR).first<{ n: number }>();
  if ((recent?.n ?? 0) >= PER_HOUR) return json({ error: 'too many' }, 429, { 'Retry-After': '3600' });
  const v = checked.value;
  await env.DB.prepare(
    'INSERT INTO scores (initials, score, level, loop, duration, version, hidden, created_at, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(v.initials, v.score, v.level, v.loop, v.duration, v.version, checked.hidden ? 1 : 0, now, ipHash).run();
  // Addresses are only kept as long as the rate limit needs them, and a little longer.
  await env.DB.prepare('UPDATE scores SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created_at < ?').bind(now - DAY).run();
  // A hidden score gets no rank: the player is told it was sent, nothing more.
  return json({ rank: checked.hidden ? null : await rankOf(env.DB, v.score) }, 201);
}

export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method === 'GET' && url.pathname === '/top') {
      const asked = Number(url.searchParams.get('n'));
      const n = Number.isInteger(asked) && asked > 0 ? Math.min(asked, TOP_MAX) : TOP_DEFAULT;
      return json(await top(env.DB, n), 200, { 'Cache-Control': 'public, max-age=30' });
    }
    if (req.method === 'POST' && url.pathname === '/score') return await postScore(req, env, now);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
  return json({ error: 'not found' }, 404);
}

