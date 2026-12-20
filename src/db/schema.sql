-- The Cobweb Market database schema.
-- seed.js drops every table and then runs this file, so it only needs CREATE statements.
--
-- Money is always stored as a whole number of cents (2499 means $24.99).
-- Timestamps are UTC text such as '2026-12-20 14:05:00'; CURRENT_TIMESTAMP produces that format.

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  -- NOCASE makes uniqueness ignore letter case, so nobody can register "Alice"
  -- next to "alice" and pass themselves off as her.
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  -- Without the CHECK, any text could end up here, such as a typo like 'admn'
  -- that the code would then treat as neither role.
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  -- Only the random file name the server chose, never a path. NULL means no avatar.
  avatar_filename TEXT,
  -- Preferences (theme, language, notifications) as a JSON object.
  settings_json TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE products (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reviews (
  id         INTEGER PRIMARY KEY,
  -- A review means nothing without its product or its author, so deleting
  -- either one deletes the review too.
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cart_items (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  -- One row per product per cart: adding the same product again raises the
  -- quantity instead of creating a second row.
  UNIQUE (user_id, product_id)
);

CREATE TABLE coupons (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  percent_off INTEGER NOT NULL CHECK (percent_off BETWEEN 1 AND 100),
  -- SQLite has no true/false type, so 1 means active and 0 means switched off.
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE orders (
  id             INTEGER PRIMARY KEY,
  -- RESTRICT blocks deleting a user who has orders: a shop has to keep its sales records.
  user_id        INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  -- NULL when no coupon was used.
  coupon_id      INTEGER REFERENCES coupons (id) ON DELETE RESTRICT,
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  total_cents    INTEGER NOT NULL CHECK (total_cents >= 0),
  delivery_note  TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE order_items (
  id               INTEGER PRIMARY KEY,
  order_id         INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id       INTEGER NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  -- A copy of the price when the order was placed. If the product's price
  -- changes later, the order still shows what the customer actually paid.
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0)
);

-- One row per challenge in src/config/challenges.js. The challenge's name and
-- description live in that file; this table holds what changes per install:
-- the random flag, the current mode and whether it has been solved.
CREATE TABLE challenges (
  id         TEXT PRIMARY KEY,
  flag       TEXT NOT NULL UNIQUE,
  -- 1 = vulnerable mode, 0 = secure mode. Every challenge starts vulnerable.
  vulnerable INTEGER NOT NULL DEFAULT 1 CHECK (vulnerable IN (0, 1)),
  -- NULL until the flag is submitted on the scoreboard.
  solved_at  TEXT
);

-- Secrets that belong to challenges and change on every install, such as the
-- weak JWT secret for jwt-weak-secret. Kept in the database, like flags, so
-- they're never written in the source code.
CREATE TABLE lab_secrets (
  name  TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Internal notes for the shop's staff. No page reads this table: the only way
-- to see it from the website is through the sqli-search challenge.
CREATE TABLE secret_notes (
  id         INTEGER PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Records which user used which coupon on which order.
-- There is deliberately no UNIQUE (coupon_id, user_id) here: "once per user"
-- is enforced by the checkout code inside a transaction. A database constraint
-- can't be switched off by isVulnerable(), and the coupon race condition
-- challenge needs the vulnerable checkout to be able to record a second use.
CREATE TABLE coupon_redemptions (
  id          INTEGER PRIMARY KEY,
  coupon_id   INTEGER NOT NULL REFERENCES coupons (id) ON DELETE RESTRICT,
  user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  order_id    INTEGER NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  redeemed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
