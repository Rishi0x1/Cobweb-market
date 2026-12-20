// Resets the database: drops every table, recreates them from schema.sql and
// loads the sample data. Run it with `npm run seed`. The server also calls it
// on startup when the database has no tables yet.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const db = require('./index');
const sample = require('./seed-data');
const { AVATARS_DIR } = require('../uploads');
const { syncChallenges, getFlag } = require('../middleware/challenges');

// bcrypt's cost factor: every +1 doubles the work needed to hash one password.
// At 12, one hash takes a fraction of a second, which nobody notices when logging in,
// but it makes trying billions of guesses against a stolen hash far too slow.
const BCRYPT_COST = 12;

function isDatabaseEmpty() {
  // sqlite_master is SQLite's built-in list of every table, index and view.
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get();
  return row === undefined;
}

function dropAllTables() {
  // Reading the table names from the database, rather than listing them by hand,
  // means tables added by later milestones get dropped too.
  // Names starting with sqlite_ are SQLite's own internal tables.
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all();

  for (const { name } of tables) {
    // Table names can't be sent as ? parameters (parameters are only for values),
    // so the name goes into the SQL text. That's safe here only because these
    // names come from the database itself, never from a user.
    db.exec(`DROP TABLE "${name}"`);
  }
}

function insertSampleData(users) {
  // Statements are prepared once and run many times. The values are sent
  // separately from the SQL, so they can never change what the SQL does.
  const insertUser = db.prepare(
    'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
  );
  const insertProduct = db.prepare(
    'INSERT INTO products (name, description, price_cents) VALUES (?, ?, ?)'
  );
  const insertReview = db.prepare(
    'INSERT INTO reviews (product_id, user_id, rating, body) VALUES (?, ?, ?, ?)'
  );
  const insertCoupon = db.prepare(
    'INSERT INTO coupons (code, percent_off, active) VALUES (?, ?, ?)'
  );
  const insertOrder = db.prepare(
    `INSERT INTO orders (user_id, subtotal_cents, discount_cents, total_cents, delivery_note)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertOrderItem = db.prepare(
    'INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES (?, ?, ?, ?)'
  );

  // Remember each new row's id so later rows can refer to it by name.
  const userIds = {};
  for (const user of users) {
    const result = insertUser.run(user.username, user.email, user.passwordHash, user.role);
    userIds[user.username] = result.lastInsertRowid;
  }

  const productsByName = {};
  for (const product of sample.products) {
    const result = insertProduct.run(product.name, product.description, product.price_cents);
    productsByName[product.name] = { id: result.lastInsertRowid, price_cents: product.price_cents };
  }

  for (const review of sample.reviews) {
    insertReview.run(productsByName[review.product].id, userIds[review.user], review.rating, review.body);
  }

  for (const coupon of sample.coupons) {
    insertCoupon.run(coupon.code, coupon.percent_off, coupon.active);
  }

  for (const order of sample.orders) {
    // Totals are worked out from the product prices, the same way the real
    // checkout will do it, rather than typed in by hand where they could disagree.
    let subtotal = 0;
    for (const item of order.items) {
      subtotal += productsByName[item.product].price_cents * item.quantity;
    }

    const discount = 0;
    const result = insertOrder.run(userIds[order.user], subtotal, discount, subtotal - discount, order.delivery_note);

    for (const item of order.items) {
      const product = productsByName[item.product];
      insertOrderItem.run(result.lastInsertRowid, product.id, item.quantity, product.price_cents);
    }
  }
}

// Puts challenge flags into the sample data. This runs after syncChallenges(),
// because the flags only exist once the challenge rows have been created.
function placeFlags() {
  // idor-orders: the flag is in the delivery note of the admin's order, which
  // only the admin should ever be able to read.
  db.prepare(
    `UPDATE orders SET delivery_note = delivery_note || ' Gate code: ' || ?
     WHERE user_id = (SELECT id FROM users WHERE role = 'admin')`
  ).run(getFlag('idor-orders'));

  // sqli-search: the flag is in a table that no page ever reads.
  const insertNote = db.prepare('INSERT INTO secret_notes (title, body) VALUES (?, ?)');
  insertNote.run('Supplier meeting', 'Ask the silk supplier about bulk prices before the holidays.');
  insertNote.run('Launch checklist', `Remove test data before launch. Launch flag: ${getFlag('sqli-search')}`);
}

function seedDatabase() {
  // Hash the passwords before touching the database. Hashing is deliberately
  // slow, and there's no reason to keep the database locked while it runs.
  const users = sample.users.map((user) => {
    // The admin's password is 32 random bytes from the operating system's secure
    // random source. It lives only in this variable for a moment: it's hashed,
    // never printed or saved, and then forgotten, so nobody can know it.
    const password = user.role === 'admin' ? crypto.randomBytes(32).toString('base64url') : user.password;
    return { ...user, passwordHash: bcrypt.hashSync(password, BCRYPT_COST) };
  });

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

  // With foreign keys on, dropping a table that other tables point to fails.
  // SQLite ignores this setting inside a transaction, so it must be switched
  // off before the transaction starts.
  db.pragma('foreign_keys = OFF');

  try {
    // db.transaction() wraps the function in BEGIN and COMMIT. If anything inside
    // throws, everything is rolled back and the old database is left untouched,
    // instead of ending up half reset.
    const reset = db.transaction(() => {
      dropAllTables();
      db.exec(schema);
      insertSampleData(users);
      // The challenges table was just recreated empty, so every challenge gets
      // a brand-new flag and progress starts again from zero.
      syncChallenges();
      placeFlags();

      // Foreign keys were off while inserting, so check them by hand before
      // committing. This lists every row that points to a row that doesn't exist.
      const problems = db.pragma('foreign_key_check');
      if (problems.length > 0) {
        throw new Error(`Sample data has broken references: ${JSON.stringify(problems)}`);
      }
    });
    reset();
  } finally {
    // Runs whether the reset worked or not, so the connection never stays unprotected.
    db.pragma('foreign_keys = ON');
  }

  // The new database has no record of the old avatars, so delete the files too.
  // Only the avatars folder is emptied, never the uploads folder above it.
  for (const name of fs.readdirSync(AVATARS_DIR)) {
    fs.rmSync(path.join(AVATARS_DIR, name), { force: true });
  }

  console.log(
    `Database ready: ${sample.users.length} users, ${sample.products.length} products, ` +
      `${sample.reviews.length} reviews, ${sample.orders.length} orders.`
  );
  console.log('Every challenge has a new random flag, and all progress has been reset.');
  console.log('Sample logins:');
  for (const user of sample.users) {
    if (user.password) {
      console.log(`  ${user.username} / ${user.password}`);
    }
  }
  console.log('The admin account has a random password that is never shown.');
}

// require.main is the file Node was started with. This is true for
// `node src/db/seed.js` but false when server.js requires this file,
// so requiring it only makes the functions available without seeding.
if (require.main === module) {
  seedDatabase();
}

module.exports = { isDatabaseEmpty, seedDatabase };
