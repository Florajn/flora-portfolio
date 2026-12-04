CREATE TABLE development_projects (
  id TEXT PRIMARY KEY,
  draft TEXT NOT NULL,
  published TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  published_at INTEGER
);

CREATE INDEX development_projects_public
  ON development_projects (published_at DESC, id) WHERE published IS NOT NULL;
