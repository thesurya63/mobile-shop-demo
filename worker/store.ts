import type { Changed, Kind, Row } from '../lib/records.ts'
import { fromRecords } from '../lib/records.ts'
import type { Catalog } from '../lib/schema.ts'

export const version = async (db: D1Database) => (await db.prepare('SELECT max(id) AS v FROM history').first<number | null>('v')) ?? 0

export async function load(db: D1Database): Promise<{ version: number; catalog: Catalog }> {
  const [v, rows] = await db.batch<{ v: number; kind: Kind; data: string }>([
    db.prepare('SELECT max(id) AS v FROM history'),
    db.prepare('SELECT kind, data FROM records ORDER BY position'),
  ])
  return { version: v!.results[0]?.v ?? 0, catalog: fromRecords(rows!.results.map((r) => ({ kind: r.kind, data: JSON.parse(r.data) as Row }))) }
}

export type Entry = { who: string; what: 'start' | 'save' | 'upload' | 'undo'; undoes?: number }

/** All or nothing. False when someone else saved first. */
export async function store(db: D1Database, from: number, changed: Changed[], entry: Entry): Promise<boolean> {
  const all = JSON.stringify(changed)
  try {
    await db.batch([
      db.prepare('INSERT INTO history (id, at, who, what, undoes, changes) VALUES (?, ?, ?, ?, ?, ?)').bind(from + 1, Date.now(), entry.who, entry.what, entry.undoes ?? null, all),
      db.prepare("DELETE FROM records WHERE (kind, id) IN (SELECT value ->> 'kind', value ->> 'id' FROM json_each(?) WHERE value ->> 'after' IS NULL)").bind(all),
      db
        .prepare("INSERT INTO records (kind, id, data) SELECT value ->> 'kind', value ->> 'id', value -> 'after' FROM json_each(?) WHERE value ->> 'after' IS NOT NULL ON CONFLICT (kind, id) DO UPDATE SET data = excluded.data")
        .bind(all),
    ])
    return true
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed: history.id')) return false
    throw error
  }
}
