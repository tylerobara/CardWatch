import { createRequire } from 'node:module'
import type { DatabaseSync as DB } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS person (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#6366f1'
);
CREATE TABLE IF NOT EXISTS card (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id INTEGER NOT NULL REFERENCES person(id),
  merchant TEXT NOT NULL,
  card_number TEXT NOT NULL DEFAULT '',
  pin TEXT NOT NULL DEFAULT '',
  initial_amount_cents INTEGER NOT NULL,
  expires_on TEXT,
  has_photo_front INTEGER NOT NULL DEFAULT 0,
  has_photo_back INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS purchase (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES card(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL,
  date TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_card_person ON card(person_id);
CREATE INDEX IF NOT EXISTS idx_purchase_card ON purchase(card_id);
`

// loaded via require: Vite/Vitest strips the `node:` prefix from the static import
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')

export function openDb(path: string): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  db.exec(SCHEMA)
  return db
}

export const CARD_SELECT = `
  SELECT c.*, p.name AS person_name,
    c.initial_amount_cents - COALESCE((SELECT SUM(amount_cents) FROM purchase WHERE card_id = c.id), 0) AS balance_cents
  FROM card c JOIN person p ON p.id = c.person_id`
