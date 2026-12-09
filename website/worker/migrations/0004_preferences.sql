-- Separate opt-in service; installing this schema never activates a trip.
CREATE TABLE IF NOT EXISTS app_preference_services (
  trip TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'prepared' CHECK(mode IN ('prepared','active','paused'))
);
CREATE TABLE IF NOT EXISTS app_expense_preferences (
  trip TEXT NOT NULL REFERENCES app_preference_services(trip),
  profile TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision >= 0 AND revision <= 9007199254740991),
  value_json TEXT NOT NULL CHECK(length(CAST(value_json AS BLOB)) BETWEEN 1 AND 4096),
  value_hash TEXT NOT NULL CHECK(length(value_hash) = 64),
  PRIMARY KEY(trip,profile)
);
CREATE TABLE IF NOT EXISTS app_preference_requests (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  trip TEXT NOT NULL,
  profile TEXT NOT NULL,
  request_id TEXT NOT NULL,
  request_hash TEXT NOT NULL CHECK(length(request_hash) = 64),
  accepted_revision INTEGER NOT NULL CHECK(accepted_revision >= 0),
  changed INTEGER NOT NULL CHECK(changed IN (0,1)),
  UNIQUE(trip,profile,request_id),
  FOREIGN KEY(trip,profile) REFERENCES app_expense_preferences(trip,profile)
);
CREATE INDEX IF NOT EXISTS app_preference_receipt_order ON app_preference_requests(trip,profile,sequence DESC);
CREATE TABLE IF NOT EXISTS app_preference_guards (
  token TEXT PRIMARY KEY,
  accepted INTEGER NOT NULL CONSTRAINT app_preferences_cas CHECK(accepted = 1)
);
