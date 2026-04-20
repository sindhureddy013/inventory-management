import db from './db.js';

db.exec(`
DROP TABLE IF EXISTS transfers;
DROP TABLE IF EXISTS purchases;
DROP TABLE IF EXISTS sales;
DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS inventory;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS suppliers;
DROP TABLE IF EXISTS branches;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'staff'))
);

CREATE TABLE branches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  location TEXT
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  contact_name TEXT,
  phone TEXT,
  email TEXT
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  category_id INTEGER,
  supplier_id INTEGER,
  reorder_level INTEGER NOT NULL DEFAULT 5,
  target_stock INTEGER NOT NULL DEFAULT 20,
  unit_price REAL NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

CREATE TABLE inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  branch_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  UNIQUE(product_id, branch_id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
);

CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  branch_id INTEGER NOT NULL,
  movement_type TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  reference_type TEXT,
  reference_id INTEGER,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
);

CREATE TABLE sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  branch_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_price REAL NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
);

CREATE TABLE purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  supplier_id INTEGER,
  branch_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_cost REAL NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
);

CREATE TABLE transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  from_branch_id INTEGER NOT NULL,
  to_branch_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (from_branch_id) REFERENCES branches(id),
  FOREIGN KEY (to_branch_id) REFERENCES branches(id)
);
`);

const insertUser = db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)');
insertUser.run('admin', 'admin123', 'admin');
insertUser.run('staff', 'staff123', 'staff');

const insertBranch = db.prepare('INSERT INTO branches (name, location) VALUES (?, ?)');
insertBranch.run('Main Branch', 'Hyderabad');
insertBranch.run('North Branch', 'Secunderabad');

const insertCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');
['Electronics', 'Accessories', 'Office Supplies'].forEach((name) => insertCategory.run(name));

const insertSupplier = db.prepare('INSERT INTO suppliers (name, contact_name, phone, email) VALUES (?, ?, ?, ?)');
insertSupplier.run('TechSource', 'Arjun Rao', '9876543210', 'techsource@example.com');
insertSupplier.run('OfficeMart', 'Nisha Gupta', '9123456780', 'officemart@example.com');

const insertProduct = db.prepare(`
  INSERT INTO products (name, category_id, supplier_id, reorder_level, target_stock, unit_price)
  VALUES (?, ?, ?, ?, ?, ?)
`);
insertProduct.run('Keyboard', 2, 1, 5, 18, 1499);
insertProduct.run('Mouse', 2, 1, 6, 20, 799);
insertProduct.run('Monitor', 1, 1, 3, 10, 8999);
insertProduct.run('USB Cable', 2, 1, 8, 30, 299);
insertProduct.run('Printer Paper', 3, 2, 12, 50, 399);

const upsertInventory = db.prepare(`
  INSERT INTO inventory (product_id, branch_id, quantity)
  VALUES (?, ?, ?)
  ON CONFLICT(product_id, branch_id) DO UPDATE SET quantity = excluded.quantity
`);

[
  [1, 1, 10], [1, 2, 4],
  [2, 1, 7], [2, 2, 3],
  [3, 1, 2], [3, 2, 1],
  [4, 1, 15], [4, 2, 6],
  [5, 1, 18], [5, 2, 9]
].forEach((row) => upsertInventory.run(...row));

const insertMovement = db.prepare(`
  INSERT INTO stock_movements (product_id, branch_id, movement_type, quantity, reference_type, reference_id, notes, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertSale = db.prepare('INSERT INTO sales (product_id, branch_id, quantity, unit_price, created_at) VALUES (?, ?, ?, ?, ?)');
const insertPurchase = db.prepare('INSERT INTO purchases (product_id, supplier_id, branch_id, quantity, unit_cost, created_at) VALUES (?, ?, ?, ?, ?, ?)');
const insertTransfer = db.prepare('INSERT INTO transfers (product_id, from_branch_id, to_branch_id, quantity, created_at) VALUES (?, ?, ?, ?, ?)');

const today = new Date();
const isoMinusDays = (days) => new Date(today.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

insertPurchase.run(1, 1, 1, 8, 1100, isoMinusDays(20));
insertMovement.run(1, 1, 'purchase', 8, 'purchase', 1, 'Restocked keyboards', isoMinusDays(20));
insertPurchase.run(4, 1, 1, 20, 180, isoMinusDays(18));
insertMovement.run(4, 1, 'purchase', 20, 'purchase', 2, 'Cable replenishment', isoMinusDays(18));
insertPurchase.run(5, 2, 2, 15, 250, isoMinusDays(14));
insertMovement.run(5, 2, 'purchase', 15, 'purchase', 3, 'Paper boxes received', isoMinusDays(14));

insertSale.run(1, 1, 2, 1499, isoMinusDays(7));
insertMovement.run(1, 1, 'sale', -2, 'sale', 1, 'Sold keyboards', isoMinusDays(7));
insertSale.run(2, 1, 3, 799, isoMinusDays(6));
insertMovement.run(2, 1, 'sale', -3, 'sale', 2, 'Mouse sale', isoMinusDays(6));
insertSale.run(4, 2, 4, 299, isoMinusDays(3));
insertMovement.run(4, 2, 'sale', -4, 'sale', 3, 'Cable sale', isoMinusDays(3));
insertSale.run(5, 1, 5, 399, isoMinusDays(1));
insertMovement.run(5, 1, 'sale', -5, 'sale', 4, 'Paper sale', isoMinusDays(1));

insertTransfer.run(1, 1, 2, 2, isoMinusDays(2));
insertMovement.run(1, 1, 'transfer_out', -2, 'transfer', 1, 'Moved to North Branch', isoMinusDays(2));
insertMovement.run(1, 2, 'transfer_in', 2, 'transfer', 1, 'Received from Main Branch', isoMinusDays(2));

console.log('Enhanced inventory database initialized successfully.');
