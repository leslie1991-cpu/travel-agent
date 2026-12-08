-- Only the private migration tool changes authority. There is no public toggle.
CREATE TABLE IF NOT EXISTS app_sync_services (
  trip TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('expenses','quiz','votes-lunch','votes-dinner')),
  mode TEXT NOT NULL CHECK (mode IN ('prepared','active','paused')),
  seed_hash TEXT NOT NULL CHECK (length(seed_hash) = 64),
  source_hash TEXT NOT NULL CHECK (length(source_hash) = 64),
  aliases_json TEXT NOT NULL DEFAULT '[]',
  prepared_at TEXT NOT NULL,
  activated_at TEXT,
  PRIMARY KEY (trip,scope)
);
