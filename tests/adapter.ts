import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import type { Database } from '../server/api.ts'

export function database(path = ':memory:'): Database {
  const db = new DatabaseSync(path)
  if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='games'").get())
    db.exec(readFileSync(new URL('../drizzle/0000_useful_black_queen.sql', import.meta.url), 'utf-8'))
  return {
    prepare: sql => ({
      bind: (...values) => ({
        first: async <T>() => db.prepare(sql).get(...values) as T ?? null,
        run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
      }),
    }),
  }
}
