CREATE TABLE IF NOT EXISTS trials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket TEXT NOT NULL UNIQUE,
  started INTEGER NOT NULL,
  name TEXT CHECK (name IS NULL OR length(name) BETWEEN 1 AND 12),
  score INTEGER, count INTEGER, best INTEGER, ms INTEGER,
  CHECK (name IS NULL OR (score > 0 AND count = 108 AND count >= best AND best >= 1 AND ms >= 3000))
);
CREATE INDEX IF NOT EXISTS trials_top ON trials(ms, id) WHERE name IS NOT NULL;
CREATE INDEX IF NOT EXISTS trials_expiry ON trials(started) WHERE name IS NULL;
