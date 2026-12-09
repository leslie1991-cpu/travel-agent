-- Inactive owner-only booking storage; no source/reader activation or imports.
CREATE TABLE IF NOT EXISTS booking_heads (
 trip TEXT PRIMARY KEY,
 mode TEXT NOT NULL CHECK(mode IN ('prepared','active','paused')),
 revision INTEGER NOT NULL CHECK(revision>=0 AND revision<9007199254740991),
 version TEXT NOT NULL,
 booking_digest TEXT NOT NULL CHECK(length(booking_digest)=64),
 public_digest TEXT NOT NULL CHECK(length(public_digest)=64)
);
CREATE TABLE IF NOT EXISTS booking_versions (
 trip TEXT NOT NULL,
 version TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=0 AND revision<9007199254740991),
 packet_digest TEXT NOT NULL CHECK(length(packet_digest)=64),
 checksum TEXT NOT NULL CHECK(length(checksum)=64),
 booking_digest TEXT NOT NULL CHECK(length(booking_digest)=64),
 public_digest TEXT NOT NULL CHECK(length(public_digest)=64),
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64),
 context_digest TEXT NOT NULL CHECK(length(context_digest)=64),
 registry_revision INTEGER NOT NULL CHECK(registry_revision>=0),
 registry_digest TEXT NOT NULL CHECK(length(registry_digest)=64),
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 1 AND 33554432),
 chunk_count INTEGER NOT NULL CHECK(chunk_count BETWEEN 1 AND 513),
 PRIMARY KEY(trip,version),
 UNIQUE(trip,revision)
);
CREATE TABLE IF NOT EXISTS booking_chunks (
 trip TEXT NOT NULL,
 version TEXT NOT NULL,
 position INTEGER NOT NULL CHECK(position>=0),
 data TEXT NOT NULL CHECK(length(CAST(data AS BLOB)) BETWEEN 1 AND 65536),
 PRIMARY KEY(trip,version,position)
);
CREATE TABLE IF NOT EXISTS booking_guards (
 token TEXT PRIMARY KEY,
 accepted INTEGER NOT NULL CONSTRAINT booking_cas CHECK(accepted=1)
);
