import { expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { migrate } from '../../src/worker/db/migrate';

it('brings a database of this fork to what upstream makes, and leaves others alone', async () => {
  const db = env.DB;
  expect(await migrate(db)).toEqual([]);
  // As this fork's deploy branch left it.
  await db.batch([
    ...['sent_by_others', 'others_day', 'others_stored'].map((c) => db.prepare(`ALTER TABLE providers DROP COLUMN ${c}`)),
    db.prepare("DELETE FROM d1_migrations WHERE name IN ('0011_provider_sent.sql', '0014_domain_account.sql')"),
    db.prepare("INSERT INTO d1_migrations (name) VALUES ('0010_provider_sent.sql'), ('0011_domain_account.sql')"),
    db.prepare('CREATE INDEX messages_created ON messages (mailbox_id, created_at)'),
    ...['resend', 'brevo'].map((type, i) =>
      db.prepare("INSERT INTO providers (id, type, name, config, webhook_version, created_at) VALUES (?, ?, ?, '', 1, 1)").bind(i + 1, type, type),
    ),
  ]);
  // Two isolates starting at once.
  await Promise.all([migrate(db), migrate(db)]);
  expect((await db.prepare('SELECT type, sent_by_others, others_day, others_stored FROM providers ORDER BY id').all()).results).toEqual([
    { type: 'resend', sent_by_others: 1, others_day: null, others_stored: 0 },
    { type: 'brevo', sent_by_others: 0, others_day: null, others_stored: 0 },
  ]);
  expect(await db.prepare("SELECT name FROM sqlite_master WHERE name = 'messages_created'").first()).toBeNull();
  expect(await migrate(db)).toEqual([]);
});
