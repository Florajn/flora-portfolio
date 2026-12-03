CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  company TEXT NOT NULL,
  platform TEXT NOT NULL,
  role TEXT NOT NULL,
  applied_on TEXT NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0 CHECK (stage BETWEEN 0 AND 4),
  highest_stage INTEGER NOT NULL DEFAULT 0 CHECK (highest_stage BETWEEN 0 AND 4)
);

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  visitor TEXT NOT NULL,
  session TEXT NOT NULL,
  page TEXT NOT NULL,
  name TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  seconds INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL,
  campaign TEXT,
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  sequence INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL
);
CREATE INDEX events_time ON events(recorded_at);
CREATE INDEX events_session ON events(session, recorded_at, name);
CREATE INDEX events_campaign ON events(campaign, recorded_at);
CREATE INDEX events_name_time ON events(name, recorded_at);

CREATE TABLE login_attempts (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
