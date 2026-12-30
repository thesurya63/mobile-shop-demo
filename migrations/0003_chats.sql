-- Chats with the assistant. Phone, ID, card and bank numbers are taken out before a row is written.
CREATE TABLE chats (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
CREATE INDEX chats_at ON chats (at);

CREATE TABLE chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  kind TEXT CHECK (kind IN ('answer', 'ask', 'full', 'closed')),
  -- The names of the products on the cards, for staff.
  products TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(products)),
  -- What the assistant looked up, so it can go on with the same chat.
  turn TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(turn)),
  wrong_at INTEGER,
  wrong_by TEXT
);
CREATE INDEX chat_messages_chat ON chat_messages (chat, id);

-- Money spent on the assistant each day in India, in millionths of a dollar.
CREATE TABLE chat_spend (
  day TEXT PRIMARY KEY,
  spent INTEGER NOT NULL
);
