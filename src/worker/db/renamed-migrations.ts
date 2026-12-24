// Only in this fork. Its deploy branch ran two migrations that upstream merged under other names,
// one of them with more columns. The Worker runs migrations by name, so without this it would run
// them again on those databases, fail with "already exists", and stop. This brings such a database
// to what upstream's versions make and records their names. Everywhere else it does nothing.
const OLD = '0010_provider_sent.sql';
const NEW = ['0011_provider_sent.sql', '0014_domain_account.sql'];

export async function adoptRenamedMigrations(db: D1Database, applied: Set<string>): Promise<boolean> {
  if (!applied.has(OLD) || applied.has(NEW[0])) return false;
  // One batch is one transaction: if another isolate got there first, nothing here is kept.
  await db.batch([
    db.prepare('ALTER TABLE providers ADD COLUMN sent_by_others INTEGER NOT NULL DEFAULT 0'),
    db.prepare('ALTER TABLE providers ADD COLUMN others_day TEXT'),
    db.prepare('ALTER TABLE providers ADD COLUMN others_stored INTEGER NOT NULL DEFAULT 0'),
    // Mail other apps send through Resend was always on in this branch; upstream made it a switch,
    // off by default. Keep it on where it was.
    db.prepare("UPDATE providers SET sent_by_others = 1 WHERE type = 'resend' AND webhook_version = 1"),
    // From this branch's 0005; nothing uses it anymore, and every new message writes to it.
    db.prepare('DROP INDEX IF EXISTS messages_created'),
    ...NEW.map((name) => db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(name)),
  ]);
  return true;
}
