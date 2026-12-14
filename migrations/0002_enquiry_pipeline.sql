CREATE TABLE enquiry_emails(
  enquiry_id TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('client','team')),
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','accepted','failed','unknown')),
  provider_id TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(enquiry_id,kind)
);
CREATE INDEX enquiries_created_idx ON enquiries(created_at);
CREATE INDEX enquiries_status_idx ON enquiries(status,created_at);
CREATE INDEX rate_limits_expires_idx ON rate_limits(expires);
