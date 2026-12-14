// The online scoreboard's Worker. Everything it does is in board.ts: a Worker's entry file
// may only export its handler, as every other export is taken for an entrypoint of its own.

import { handle, type Env } from './board';

export default { fetch: (req: Request, env: Env) => handle(req, env) };
