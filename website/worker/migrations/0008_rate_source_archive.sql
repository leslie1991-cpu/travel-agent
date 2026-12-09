-- Owner-only full source capture. Runtime rates never expose this archive.
CREATE TABLE IF NOT EXISTS managed_rate_source_archive (
 singleton INTEGER PRIMARY KEY CHECK (singleton=1),
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64),
 capture_hash TEXT NOT NULL CHECK(length(capture_hash)=64),
 capture_bytes INTEGER NOT NULL CHECK(capture_bytes>0 AND capture_bytes<=4194304),
 chunk_count INTEGER NOT NULL CHECK(chunk_count BETWEEN 1 AND 65)
);
CREATE TABLE IF NOT EXISTS managed_rate_source_chunks (
 position INTEGER PRIMARY KEY CHECK(position>=0),
 data TEXT NOT NULL CHECK(length(CAST(data AS BLOB)) BETWEEN 1 AND 65536)
);
