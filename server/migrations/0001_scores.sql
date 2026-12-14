-- Every score sent. A player's place on the board is their best one.
CREATE TABLE scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  initials TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,
  loop INTEGER NOT NULL,
  duration REAL NOT NULL,
  version TEXT NOT NULL,
  -- Kept off the board: too many points for the time played. Set it to 0 by hand to show one.
  hidden INTEGER NOT NULL DEFAULT 0,
  -- Milliseconds since 1970.
  created_at INTEGER NOT NULL,
  -- A salted hash of the sender's address, only for the rate limit: cleared after a day.
  ip_hash TEXT
);

CREATE INDEX scores_board ON scores (hidden, initials, score);
CREATE INDEX scores_sender ON scores (ip_hash, created_at);
