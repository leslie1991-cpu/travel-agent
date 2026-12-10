-- Additive whole-trip source and bound public runtime; no existing result mutations.

CREATE TABLE IF NOT EXISTS trip_source_heads (
 trip TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision>=0),
 version TEXT NOT NULL, digest TEXT NOT NULL CHECK(length(digest)=64)
);
CREATE TABLE IF NOT EXISTS trip_source_versions (
 trip TEXT NOT NULL, version TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=0),
 operation_id TEXT NOT NULL, operation_digest TEXT NOT NULL CHECK(length(operation_digest)=64), expected_json TEXT NOT NULL,
 digest TEXT NOT NULL CHECK(length(digest)=64), packet_digest TEXT NOT NULL CHECK(length(packet_digest)=64),
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64), public_digest TEXT NOT NULL CHECK(length(public_digest)=64),
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 1 AND 16777216),
 chunk_count INTEGER NOT NULL CHECK(chunk_count BETWEEN 1 AND 257),
 PRIMARY KEY(trip,version), UNIQUE(trip,revision), UNIQUE(trip,operation_id)
);
CREATE TABLE IF NOT EXISTS trip_source_chunks (
 trip TEXT NOT NULL, version TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
 data TEXT NOT NULL CHECK(length(CAST(data AS BLOB)) BETWEEN 1 AND 65536),
 PRIMARY KEY(trip,version,position)
);
CREATE TABLE IF NOT EXISTS trip_source_guards (
 token TEXT PRIMARY KEY, accepted INTEGER NOT NULL CONSTRAINT trip_source_cas CHECK(accepted=1)
);

CREATE TABLE IF NOT EXISTS trip_runtime_bindings (
 trip TEXT PRIMARY KEY,
 source_revision INTEGER NOT NULL CHECK(source_revision>=0), source_version TEXT NOT NULL,
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64), source_public_digest TEXT NOT NULL CHECK(length(source_public_digest)=64),
 catalog_revision INTEGER NOT NULL CHECK(catalog_revision>=0), catalog_version TEXT NOT NULL,
 catalog_checksum TEXT NOT NULL CHECK(length(catalog_checksum)=64), runtime_checksum TEXT NOT NULL CHECK(length(runtime_checksum)=64),
 provenance_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trip_runtime_guards (
 token TEXT PRIMARY KEY, accepted INTEGER NOT NULL CONSTRAINT trip_runtime_cas CHECK(accepted=1)
);
