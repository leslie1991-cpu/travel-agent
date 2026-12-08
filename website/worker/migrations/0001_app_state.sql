-- App-managed data only. Trip content remains in its existing Sheets source.
CREATE TABLE IF NOT EXISTS app_state_heads (
  scope TEXT NOT NULL CHECK (scope IN ('expenses','quiz','votes-lunch','votes-dinner')),
  trip TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 0),
  version TEXT NOT NULL,
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  byte_length INTEGER NOT NULL CHECK (byte_length BETWEEN 1 AND 3000000),
  chunk_count INTEGER NOT NULL CHECK (chunk_count BETWEEN 1 AND 100),
  PRIMARY KEY (scope, trip)
);
CREATE TABLE IF NOT EXISTS app_state_chunks (
  scope TEXT NOT NULL,
  trip TEXT NOT NULL,
  version TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  data TEXT NOT NULL CHECK (length(CAST(data AS BLOB)) BETWEEN 1 AND 65536),
  PRIMARY KEY (scope, trip, version, position)
);
-- A failed named CHECK aborts the entire D1 batch, including later statements.
CREATE TABLE IF NOT EXISTS app_state_guards (
  token TEXT PRIMARY KEY,
  accepted INTEGER NOT NULL CONSTRAINT app_store_cas CHECK (accepted = 1)
);
