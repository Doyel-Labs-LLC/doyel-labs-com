CREATE TABLE IF NOT EXISTS replay_gate (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  hour INTEGER NOT NULL DEFAULT 0,
  admissions INTEGER NOT NULL DEFAULT 0 CHECK (admissions BETWEEN 0 AND 12)
);
INSERT OR IGNORE INTO replay_gate (singleton) VALUES (1);
