/// <reference types="node" />
// The service worker's install: it must never keep a page whose code is from another build.

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const TEMPLATE = readFileSync(new URL('../tools/sw.template.js', import.meta.url), 'utf8');
const FILES = ['./', './assets/game-NEW.js', './index.html', './loading.webp'];
const page = (js: string) => `<script type="module" crossorigin src="./assets/${js}"></script><img src="./loading.webp">`;

/** Runs the worker with a server answering from `site`, and returns what its install did. */
async function install(site: Record<string, string>) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const cached = new Map<string, string>();
  const fetched: RequestCache[] = [];
  const self = { addEventListener: (k: string, f: (e: unknown) => void) => { listeners[k] = f; }, skipWaiting: async () => {} };
  const fetch = async (req: Request) => {
    fetched.push(req.cache);
    const path = './' + new URL(req.url).pathname.slice(1);
    const body = site[path];
    return new Response(body ?? 'not found', { status: body === undefined ? 404 : 200 });
  };
  const caches = { open: async () => ({ put: async (k: string, r: Response) => { cached.set(k, await r.text()); } }) };
  const code = TEMPLATE.replace('__VERSION__', 'test').replace('__FILES__', JSON.stringify(FILES));
  runInNewContext(code, {
    self, caches, URL, Response, Error,
    fetch: (r: Request) => fetch(new Request(new URL(r.url, 'https://game.test/'), { cache: r.cache })),
    Request: class extends Request { constructor(u: string, init?: RequestInit) { super(new URL(u, 'https://game.test/'), init); } },
  });
  let done: Promise<unknown> = Promise.resolve();
  listeners.install({ waitUntil: (p: Promise<unknown>) => { done = p; } });
  const ok = await done.then(() => true, () => false);
  return { ok, cached, fetched };
}

describe('service worker install', () => {
  const files = { './assets/game-NEW.js': 'code', './loading.webp': 'owl' };

  it('keeps a whole build, fetched around the browser\'s cache', async () => {
    const { ok, cached, fetched } = await install({ ...files, './': page('game-NEW.js'), './index.html': page('game-NEW.js') });
    expect(ok).toBe(true);
    expect([...cached.keys()].sort()).toEqual([...FILES].sort());
    expect(fetched.every((c) => c === 'reload')).toBe(true);
  });

  it('refuses a page that loads code from another build, and caches nothing', async () => {
    const { ok, cached } = await install({ ...files, './': page('game-OLD.js'), './index.html': page('game-NEW.js') });
    expect(ok).toBe(false);
    expect(cached.size).toBe(0);
  });

  it('fails when a file is missing on the server', async () => {
    const { ok } = await install({ './': page('game-NEW.js'), './index.html': page('game-NEW.js'), './loading.webp': 'owl' });
    expect(ok).toBe(false);
  });
});
