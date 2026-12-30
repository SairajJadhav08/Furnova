import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { AREAS, BUNDLES, DEFAULT_STOCK, OFFERS, PRODUCTS } from './seed.js'

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS products (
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
  CREATE TABLE IF NOT EXISTS waitlist (email TEXT NOT NULL, pin TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (email, pin));
`

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  db.exec(SCHEMA)
  if (!db.prepare('SELECT 1 FROM products LIMIT 1').get()) transaction(db, () => seed(db))
  return db
}

function seed(db) {
  const product = db.prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  PRODUCTS.forEach((p, i) => product.run(p.id, i, p.name, p.category, p.room, p.rent, p.size, p.grade, p.photo, p.about, DEFAULT_STOCK))
  const bundle = db.prepare('INSERT INTO bundles VALUES (?, ?, ?, ?, ?, ?)')
  BUNDLES.forEach((b, i) => bundle.run(b.id, i, b.name, b.who, b.photo, JSON.stringify(b.items)))
  const offer = db.prepare('INSERT INTO offers VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  OFFERS.forEach((o, i) => offer.run(o.code, i, o.title, o.detail, o.percent, o.max, o.minRent, JSON.stringify(o.categories)))
  const area = db.prepare('INSERT INTO areas VALUES (?, ?, ?)')
  AREAS.forEach((a, i) => area.run(a.pin, i, a.name))
}

export function transaction(db, work) {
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
