-- Inactive, additive Registry storage. No source/result migration or activation.
CREATE TABLE IF NOT EXISTS registry_head (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 mode TEXT NOT NULL CHECK(mode IN ('prepared','active','paused')),
 revision INTEGER NOT NULL CHECK(revision>=0 AND revision<9007199254740991),
 snapshot_revision INTEGER NOT NULL,
 previous_revision INTEGER
);
CREATE TABLE IF NOT EXISTS registry_snapshots (
 revision INTEGER PRIMARY KEY,
 source_json TEXT NOT NULL,
 source_hash TEXT NOT NULL CHECK(length(source_hash)=64),
 archive_hash TEXT NOT NULL CHECK(length(archive_hash)=64),
 archive_bytes INTEGER NOT NULL CHECK(archive_bytes BETWEEN 1 AND 33554432),
 archive_chunks INTEGER NOT NULL CHECK(archive_chunks BETWEEN 1 AND 513),
 projection_hash TEXT NOT NULL CHECK(length(projection_hash)=64),
 discovery_hash TEXT NOT NULL CHECK(length(discovery_hash)=64),
 discovery_count INTEGER NOT NULL CHECK(discovery_count BETWEEN 0 AND 5000)
);
CREATE TABLE IF NOT EXISTS registry_archive_chunks (
 snapshot_revision INTEGER NOT NULL,
 position INTEGER NOT NULL CHECK(position>=0),
 data TEXT NOT NULL CHECK(length(CAST(data AS BLOB)) BETWEEN 1 AND 65536),
 PRIMARY KEY(snapshot_revision,position)
);
CREATE TABLE IF NOT EXISTS registry_records (
 snapshot_revision INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('trip','user','media','route')),
 id TEXT NOT NULL,
 position INTEGER NOT NULL CHECK(position>=0),
 data_json TEXT NOT NULL CHECK(length(CAST(data_json AS BLOB)) BETWEEN 1 AND 65536),
 data_hash TEXT NOT NULL CHECK(length(data_hash)=64),
 public_json TEXT,
 public_hash TEXT,
 members_count INTEGER,
 members_hash TEXT,
 linked_hash TEXT,
 PRIMARY KEY(snapshot_revision,kind,id),
 UNIQUE(snapshot_revision,kind,position)
);
CREATE TABLE IF NOT EXISTS registry_record_index (
 snapshot_revision INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('trip','user','media','route')),
 id TEXT NOT NULL,
 expected_hash TEXT NOT NULL CHECK(length(expected_hash)=64),
 PRIMARY KEY(snapshot_revision,kind,id)
);
CREATE TABLE IF NOT EXISTS registry_memberships (
 snapshot_revision INTEGER NOT NULL,
 position INTEGER NOT NULL CHECK(position>=0),
 trip TEXT NOT NULL,
 user TEXT NOT NULL,
 member_order INTEGER NOT NULL CHECK(member_order>0 AND member_order<=9007199254740991),
 data_json TEXT NOT NULL CHECK(length(CAST(data_json AS BLOB)) BETWEEN 1 AND 65536),
 data_hash TEXT NOT NULL CHECK(length(data_hash)=64),
 PRIMARY KEY(snapshot_revision,trip,user),
 UNIQUE(snapshot_revision,position),
 UNIQUE(snapshot_revision,trip,member_order)
);
CREATE INDEX IF NOT EXISTS registry_memberships_user ON registry_memberships(snapshot_revision,user,trip);
CREATE TABLE IF NOT EXISTS registry_guards (
 token TEXT PRIMARY KEY,
 accepted INTEGER NOT NULL CONSTRAINT registry_cas CHECK(accepted=1)
);
