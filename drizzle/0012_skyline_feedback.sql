CREATE TABLE IF NOT EXISTS skyline_feedback_receipts (
 id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, ip_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('sending','sent','failed')), created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS skyline_feedback_ip_created ON skyline_feedback_receipts(ip_hash,created);
CREATE INDEX IF NOT EXISTS skyline_feedback_created ON skyline_feedback_receipts(created);
