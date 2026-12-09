-- Additive managed rate history. Existing expense FX snapshots are independent.
CREATE TABLE IF NOT EXISTS managed_rate_service (
  singleton INTEGER PRIMARY KEY CHECK (singleton=1),
  mode TEXT NOT NULL CHECK (mode IN ('prepared','active','paused')),
  source_digest TEXT NOT NULL CHECK (length(source_digest)=64)
);
CREATE TABLE IF NOT EXISTS managed_rate_quotes (
  requested_date TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('JPY','CNY','MYR')),
  network TEXT NOT NULL CHECK (network IN ('mastercard','visa')),
  revision INTEGER NOT NULL CHECK (revision>=0),
  rate_type TEXT NOT NULL CHECK (rate_type IN ('archive','manual','ecb-estimate')),
  raw_decimal TEXT NOT NULL,
  row_json TEXT NOT NULL CHECK (length(CAST(row_json AS BLOB))<=8192),
  PRIMARY KEY(requested_date,currency,network)
);
CREATE TABLE IF NOT EXISTS managed_rate_requests (
  origin TEXT NOT NULL CHECK (origin IN ('manual','trip','global')),
  owner TEXT NOT NULL,
  requested_date TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('JPY','CNY','MYR')),
  network TEXT NOT NULL CHECK (network IN ('mastercard','visa')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 8),
  due_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','done','stopped','exhausted')),
  original_json TEXT,
  PRIMARY KEY(origin,owner,requested_date,currency,network)
);
CREATE INDEX IF NOT EXISTS managed_rate_due ON managed_rate_requests(status,due_at,requested_date,network);
CREATE INDEX IF NOT EXISTS managed_rate_trip_requests ON managed_rate_requests(origin,owner,status);
CREATE TABLE IF NOT EXISTS managed_rate_cursors (
  origin TEXT NOT NULL CHECK (origin IN ('trip','global')),
  owner TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('JPY','CNY','MYR')),
  through_date TEXT NOT NULL,
  PRIMARY KEY(origin,owner,currency)
);
CREATE TABLE IF NOT EXISTS managed_rate_guards (
  token TEXT PRIMARY KEY,
  accepted INTEGER NOT NULL CONSTRAINT managed_rate_cas CHECK (accepted=1)
);
CREATE TABLE IF NOT EXISTS managed_rate_runs (
  singleton INTEGER PRIMARY KEY CHECK (singleton=1),
  token TEXT NOT NULL,
  lease_until TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS managed_rate_policy_state (
  singleton INTEGER PRIMARY KEY CHECK (singleton=1),
  last_policy TEXT NOT NULL
);
