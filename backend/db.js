import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { AREAS, BUNDLES, DEFAULT_STOCK, OFFERS, PRODUCTS } from './seed.js'

// Each step runs once, in order. To change the database later, add a step at the end; never edit an old one.
const MIGRATIONS = [
  // 1. Catalogue, guest requests and waitlist
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, position INTEGER NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, room TEXT NOT NULL,
    rent INTEGER NOT NULL, size TEXT NOT NULL, grade TEXT NOT NULL, photo TEXT NOT NULL, about TEXT NOT NULL,
    stock INTEGER NOT NULL CHECK (stock >= 0)
  );
  CREATE TABLE IF NOT EXISTS bundles (
    id TEXT PRIMARY KEY, position INTEGER NOT NULL, name TEXT NOT NULL, who TEXT NOT NULL, photo TEXT NOT NULL, items TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS offers (
    code TEXT PRIMARY KEY, position INTEGER NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL, percent INTEGER NOT NULL,
    max INTEGER NOT NULL, min_rent INTEGER NOT NULL, categories TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS areas (pin TEXT PRIMARY KEY, position INTEGER NOT NULL, name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
    name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL, pin TEXT NOT NULL,
    delivery_date TEXT NOT NULL, slot TEXT NOT NULL, coupon TEXT, rent INTEGER NOT NULL, gst INTEGER NOT NULL,
    discount INTEGER NOT NULL, first_month INTEGER NOT NULL, monthly INTEGER NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS order_items (
    order_id INTEGER NOT NULL REFERENCES orders(id), product_id TEXT NOT NULL, name TEXT NOT NULL,
    months INTEGER NOT NULL, rent INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS waitlist (email TEXT NOT NULL, pin TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (email, pin));`,

  // 2. Accounts, ID checks, bills, rentals and support
  `CREATE TABLE users (
    id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
    autopay INTEGER NOT NULL DEFAULT 0, coupon TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, expires_at TEXT NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE codes (phone TEXT PRIMARY KEY, code_hash TEXT NOT NULL, tries INTEGER NOT NULL, expires_at TEXT NOT NULL);
  CREATE TABLE code_sends (phone TEXT NOT NULL, sent_at TEXT NOT NULL);
  CREATE INDEX code_sends_phone ON code_sends(phone);
  CREATE TABLE addresses (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), address TEXT NOT NULL, pin TEXT NOT NULL, used_at TEXT NOT NULL,
    UNIQUE (user_id, address, pin)
  );
  CREATE TABLE cart_items (
    user_id INTEGER NOT NULL REFERENCES users(id), product_id TEXT NOT NULL REFERENCES products(id), months INTEGER NOT NULL,
    PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE wishlist_items (
    user_id INTEGER NOT NULL REFERENCES users(id), product_id TEXT NOT NULL REFERENCES products(id), PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE id_checks (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), type TEXT NOT NULL, last4 TEXT NOT NULL, name TEXT NOT NULL,
    status TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', deposit_needed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, decided_at TEXT, decided_by INTEGER REFERENCES users(id)
  );
  CREATE INDEX id_checks_user ON id_checks(user_id);

  ALTER TABLE orders ADD COLUMN user_id INTEGER REFERENCES users(id);
  ALTER TABLE orders ADD COLUMN deposit INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE orders ADD COLUMN delivered_on TEXT;
  CREATE INDEX orders_user ON orders(user_id);

  CREATE TABLE rental_items (
    id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), product_id TEXT NOT NULL, name TEXT NOT NULL,
    months INTEGER NOT NULL, rent INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, deposit INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Reserved', starts_on TEXT, ends_on TEXT, paid_through TEXT,
    renewal_from TEXT, renewal_rent INTEGER, return_on TEXT, return_slot TEXT, return_reason TEXT, returned_on TEXT
  );
  INSERT INTO rental_items (order_id, product_id, name, months, rent) SELECT order_id, product_id, name, months, rent FROM order_items ORDER BY rowid;
  DROP TABLE order_items;
  ALTER TABLE rental_items RENAME TO order_items;
  CREATE INDEX order_items_order ON order_items(order_id);

  CREATE TABLE condition_photos (
    id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES order_items(id), note TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX condition_photos_item ON condition_photos(item_id);
  CREATE TABLE bills (
    id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users(id), order_id INTEGER NOT NULL REFERENCES orders(id),
    kind TEXT NOT NULL, lines TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, due_on TEXT NOT NULL,
    method TEXT, reference TEXT, created_at TEXT NOT NULL, paid_at TEXT
  );
  CREATE INDEX bills_user ON bills(user_id);
  CREATE INDEX bills_order ON bills(order_id);
  CREATE TABLE credits (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), amount INTEGER NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX credits_user ON credits(user_id);
  CREATE TABLE tickets (
    id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users(id), order_id INTEGER REFERENCES orders(id),
    item_id INTEGER REFERENCES order_items(id), bill_id INTEGER REFERENCES bills(id), kind TEXT NOT NULL, status TEXT NOT NULL, owner TEXT NOT NULL,
    move_address TEXT, move_pin TEXT, move_date TEXT, move_slot TEXT, due_at TEXT NOT NULL, created_at TEXT NOT NULL, resolved_at TEXT
  );
  CREATE INDEX tickets_user ON tickets(user_id);
  CREATE TABLE ticket_messages (
    id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES tickets(id), author TEXT NOT NULL, from_team INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX ticket_messages_ticket ON ticket_messages(ticket_id);`,
]

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  migrate(db)
  if (!db.prepare('SELECT 1 FROM products LIMIT 1').get()) transaction(db, () => seed(db))
  return db
}

export function migrate(db, upTo = MIGRATIONS.length) {
  const { user_version: done } = db.prepare('PRAGMA user_version').get()
  MIGRATIONS.slice(done, upTo).forEach((sql, i) => transaction(db, () => db.exec(`${sql} PRAGMA user_version = ${done + i + 1};`)))
}

export function seed(db) {
  const product = db.prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  PRODUCTS.forEach((p, i) => product.run(p.id, i, p.name, p.category, p.room, p.rent, p.size, p.grade, p.photo, p.about, DEFAULT_STOCK))
  const bundle = db.prepare('INSERT INTO bundles VALUES (?, ?, ?, ?, ?, ?)')
  BUNDLES.forEach((b, i) => bundle.run(b.id, i, b.name, b.who, b.photo, JSON.stringify(b.items)))
  const offer = db.prepare('INSERT INTO offers VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  OFFERS.forEach((o, i) => offer.run(o.code, i, o.title, o.detail, o.percent, o.max, o.minRent, JSON.stringify(o.categories)))
  const area = db.prepare('INSERT INTO areas VALUES (?, ?, ?)')
  AREAS.forEach((a, i) => area.run(a.pin, i, a.name))
}

// Everything inside happens, or nothing does. A transaction inside another one joins it.
export function transaction(db, work) {
  if (db.isTransaction) return work()
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
