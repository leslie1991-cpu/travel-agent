-- Immutable verified feed provenance per retained catalog version. Reads never
-- manufacture timestamps or alter catalog/results/Registry ownership.
CREATE TABLE IF NOT EXISTS managed_catalog_provenance (
 trip TEXT NOT NULL,
 version TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision=0),
 runtime_checksum TEXT NOT NULL CHECK(length(runtime_checksum)=64),
 source_revision INTEGER NOT NULL CHECK(source_revision>=0),
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64),
 managed_revision INTEGER NOT NULL CHECK(managed_revision>=0),
 managed_digest TEXT NOT NULL CHECK(length(managed_digest)=64),
 bound_registry_revision INTEGER NOT NULL CHECK(bound_registry_revision>=0),
 feed_revision TEXT NOT NULL CHECK(length(feed_revision)=64),
 checked_at TEXT NOT NULL,
 changed_at TEXT NOT NULL,
 checksum TEXT NOT NULL CHECK(length(checksum)=64),
 PRIMARY KEY(trip,version)
);
