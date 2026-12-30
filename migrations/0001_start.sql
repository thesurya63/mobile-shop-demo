-- Every product, variant, fit, plan, offer, slide and the shop's details: one row each, as checked by lib/schema.ts.
CREATE TABLE records (
  position INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('products', 'variants', 'fits', 'plans', 'offers', 'slides', 'shop')),
  id TEXT NOT NULL,
  data TEXT NOT NULL CHECK (json_valid(data)),
  UNIQUE (kind, id)
);

-- One row for each save. The newest id is the version of the data: two saves at once would need the same id, so one fails.
CREATE TABLE history (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  who TEXT NOT NULL,
  what TEXT NOT NULL CHECK (what IN ('start', 'save', 'upload', 'undo')),
  undoes INTEGER,
  changes TEXT NOT NULL CHECK (json_valid(changes))
);

CREATE TABLE staff (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pin_hash TEXT NOT NULL
);
CREATE TABLE attempts (
  key TEXT PRIMARY KEY,
  wrong INTEGER NOT NULL,
  locked_until INTEGER NOT NULL
);
-- Only a hash of the cookie is kept, so a copy of this table opens nothing.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  staff_key TEXT NOT NULL REFERENCES staff (key) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
