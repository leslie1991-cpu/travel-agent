-- Immutable exact-request approvals. Owner management INSERT only, after
-- independent review; HTTP has no approval write/list/SQL operation.
CREATE TABLE IF NOT EXISTS trip_source_approvals (
 trip TEXT NOT NULL CHECK(length(trip) BETWEEN 1 AND 80 AND substr(trip,1,1) GLOB '[a-z]' AND trip NOT GLOB '*[^a-z0-9-]*'),
 operation_id TEXT NOT NULL CHECK(length(operation_id) BETWEEN 8 AND 128 AND substr(operation_id,1,1) GLOB '[a-z0-9]' AND operation_id NOT GLOB '*[^a-z0-9._:-]*'),
 operation TEXT NOT NULL CHECK(operation IN ('commit','setMode')),
 request_digest TEXT NOT NULL CHECK(length(request_digest)=64 AND request_digest NOT GLOB '*[^a-f0-9]*'),
 evidence_digest TEXT NOT NULL CHECK(length(evidence_digest)=64 AND evidence_digest NOT GLOB '*[^a-f0-9]*'),
 review_digest TEXT NOT NULL CHECK(length(review_digest)=64 AND review_digest NOT GLOB '*[^a-f0-9]*'),
 PRIMARY KEY(trip,operation_id)
) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS trip_source_approvals_no_update
 BEFORE UPDATE ON trip_source_approvals BEGIN
 SELECT RAISE(ABORT,'trip_source_approval_immutable');
END;
CREATE TRIGGER IF NOT EXISTS trip_source_approvals_no_delete
 BEFORE DELETE ON trip_source_approvals BEGIN
 SELECT RAISE(ABORT,'trip_source_approval_immutable');
END;
-- SQLite REPLACE may omit DELETE triggers when recursive_triggers is off.
-- Reject an already-recorded identity before conflict handling can replace it.
CREATE TRIGGER IF NOT EXISTS trip_source_approvals_no_replace
 BEFORE INSERT ON trip_source_approvals
 WHEN EXISTS(SELECT 1 FROM trip_source_approvals WHERE trip=NEW.trip AND operation_id=NEW.operation_id)
 BEGIN
 SELECT RAISE(ABORT,'trip_source_approval_immutable');
END;
