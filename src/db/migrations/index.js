const db = require('../index');

// Append compatible changes only. A previous release may need to start
// against this database if a different service fails its health check.
const migrations = [
  {
    id: '001-orders-by-customer',
    sql: 'CREATE INDEX IF NOT EXISTS orders_by_customer ON orders(user_id, id)',
  },
];

function migrate() {
  const apply = db.transaction(() => {
    db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY)');
    const applied = db.prepare('SELECT id FROM schema_migrations WHERE id = ?');
    const record = db.prepare('INSERT INTO schema_migrations (id) VALUES (?)');
    for (const migration of migrations) {
      if (applied.get(migration.id)) continue;
      db.exec(migration.sql);
      record.run(migration.id);
    }
  });
  apply.immediate();
}

module.exports = migrate;
