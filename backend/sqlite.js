import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function openDatabase(path = ':memory:') {
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA foreign_keys=ON');
  raw.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  if (!raw.prepare('SELECT name FROM schema_migrations WHERE name=?').get('0000_core')) {
    raw.exec('BEGIN');
    try {
      raw.exec(readFileSync(new URL('../db/migrations/0000_core.sql', import.meta.url), 'utf8'));
      raw.prepare('INSERT INTO schema_migrations VALUES (?)').run('0000_core');
      raw.exec('COMMIT');
    } catch (e) { raw.exec('ROLLBACK'); throw e; }
  }
  function prepare(sql) {
    const make = args => ({
      bind: (...values) => make(values),
      all: async () => ({ results: raw.prepare(sql).all(...args) }),
      first: async () => raw.prepare(sql).get(...args) ?? null,
      run: async () => raw.prepare(sql).run(...args),
      execute: () => raw.prepare(sql).run(...args)
    });
    return make([]);
  }
  return { prepare, async batch(statements) {
    raw.exec('BEGIN');
    try { const result = statements.map(s => s.execute()); raw.exec('COMMIT'); return result; }
    catch (e) { raw.exec('ROLLBACK'); throw e; }
  }, close: () => raw.close() };
}
