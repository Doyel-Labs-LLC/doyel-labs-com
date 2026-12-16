CREATE TABLE IF NOT EXISTS journey_codes (
  digest TEXT PRIMARY KEY,
  source TEXT NOT NULL UNIQUE,
  product TEXT NOT NULL,
  stage INTEGER NOT NULL CHECK(stage IN (0,1)),
  expires INTEGER NOT NULL
);
