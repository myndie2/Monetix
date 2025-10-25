import { DB } from "https://deno.land/x/sqlite@v3.9.1/mod.ts";

const db = new DB("database.db");


db.query(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        age INTEGER,
        role TEXT,
        money INTEGER DEFAULT 350000
    )
`);

db.query(`
    CREATE TABLE IF NOT EXISTS user_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      token TEXT,
      expiration INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);



db.query(`
  CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      base_price REAL,
      factory_price REAL,
      factory_sell_price REAL,
      storage_price REAL,
      storage_sell_price REAL,
      coeff_tick REAL,
      coeff_demand REAL,
      tick_min REAL, 
      tick_base REAL,
      profit_per_product REAL DEFAULT 0,
      tick REAL DEFAULT 1
  )
  `);

db.query(`
    CREATE TABLE IF NOT EXISTS user_products (
        user_id INTEGER,
        product_id INTEGER,
        unlock INTEGER DEFAULT 0,
        PRIMARY KEY (user_id, product_id)
    )
`);

db.query(`
    CREATE TABLE IF NOT EXISTS factories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        product_id INTEGER,
        quantity INTEGER DEFAULT 0
    )
`);


db.query(`
    CREATE TABLE IF NOT EXISTS storage (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        product_id INTEGER,
        quantity INTEGER DEFAULT 0
    )
`);



export default db;