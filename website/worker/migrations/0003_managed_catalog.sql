-- Additive managed catalog only; existing results, epochs and ledgers are untouched.
CREATE TABLE IF NOT EXISTS managed_catalog_heads (
 trip TEXT PRIMARY KEY,
 mode TEXT NOT NULL CHECK (mode IN ('prepared','active','paused')),
 revision INTEGER NOT NULL CHECK (revision >= 0),
 version TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS managed_catalog_versions (
 trip TEXT NOT NULL,
 version TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK (revision >= 0),
 source_revision INTEGER NOT NULL CHECK (source_revision >= 0),
 managed_revision INTEGER NOT NULL CHECK (managed_revision >= 0),
 source_digest TEXT NOT NULL CHECK (length(source_digest) = 64),
 managed_digest TEXT NOT NULL CHECK (length(managed_digest) = 64),
 checksum TEXT NOT NULL CHECK (length(checksum) = 64),
 runtime_checksum TEXT NOT NULL CHECK (length(runtime_checksum) = 64),
 byte_length INTEGER NOT NULL CHECK (byte_length BETWEEN 1 AND 16777216),
 chunk_count INTEGER NOT NULL CHECK (chunk_count BETWEEN 1 AND 257),
 PRIMARY KEY (trip,version)
);
CREATE TABLE IF NOT EXISTS managed_catalog_chunks (
 trip TEXT NOT NULL,
 version TEXT NOT NULL,
 position INTEGER NOT NULL CHECK (position >= 0),
 data TEXT NOT NULL CHECK (length(CAST(data AS BLOB)) BETWEEN 1 AND 65536),
 PRIMARY KEY (trip,version,position)
);
CREATE TABLE IF NOT EXISTS managed_catalog_guards (
 token TEXT PRIMARY KEY,
 accepted INTEGER NOT NULL CONSTRAINT managed_catalog_cas CHECK (accepted = 1)
);
