-- Additive weather ownership only. One retained latest forecast or prepared
-- climate record per target; these records are never labelled observations.
CREATE TABLE IF NOT EXISTS weather_services (
  trip TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'prepared' CHECK(mode IN ('prepared','active','paused'))
);
CREATE TABLE IF NOT EXISTS weather_records (
  trip TEXT NOT NULL,
  location TEXT NOT NULL,
  date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('forecast','climate')),
  version INTEGER NOT NULL CHECK(version=1),
  revision INTEGER NOT NULL CHECK(revision>0),
  provider TEXT NOT NULL,
  location_json TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  fetched_at INTEGER,
  issued_at INTEGER,
  received_at INTEGER NOT NULL,
  refresh_after INTEGER,
  request_at INTEGER NOT NULL,
  CHECK(refresh_after IS NULL OR fetched_at IS NOT NULL AND refresh_after>=fetched_at),
  PRIMARY KEY(trip,location,date,kind)
);
CREATE INDEX IF NOT EXISTS weather_records_trip_date ON weather_records(trip,date,location,kind);
CREATE TABLE IF NOT EXISTS weather_refresh (
  trip TEXT NOT NULL,
  location TEXT NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 3),
  next_attempt_at INTEGER,
  lease_token TEXT,
  lease_until INTEGER,
  request_at INTEGER NOT NULL,
  stopped INTEGER NOT NULL DEFAULT 0 CHECK(stopped IN (0,1)),
  PRIMARY KEY(trip,location)
);
CREATE INDEX IF NOT EXISTS weather_refresh_due ON weather_refresh(stopped,next_attempt_at,trip,location);
