-- One row for each quote sent to WhatsApp. It holds nothing about the customer.
CREATE TABLE quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  at INTEGER NOT NULL,
  quote TEXT NOT NULL CHECK (json_valid(quote)),
  received_at INTEGER,
  received_by TEXT,
  called_at INTEGER,
  called_by TEXT,
  outcome TEXT CHECK (outcome IN ('bought', 'not_interested')),
  outcome_at INTEGER,
  outcome_by TEXT,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX quotes_at ON quotes (at);

-- What is left of a quote after 90 days: numbers only, with no code and no note.
CREATE TABLE quote_totals (
  month TEXT NOT NULL,
  what TEXT NOT NULL CHECK (what IN ('received', 'called', 'bought', 'product')),
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (month, what, id)
);
