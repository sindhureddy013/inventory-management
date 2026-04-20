import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import db from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;
const JWT_SECRET = process.env.JWT_SECRET || 'inventory_secret_key';

app.use(cors());
app.use(express.json());

const signToken = (user) => jwt.sign({ username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '1d' });

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ message: 'Missing token.' });
  try {
    req.user = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token.' });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have access to perform this action.' });
  }
  next();
};

const normalizeName = (value) => String(value || '').trim();

const getInventorySnapshot = db.prepare(`
  SELECT
    p.id,
    p.name,
    p.reorder_level AS reorderLevel,
    p.target_stock AS targetStock,
    p.unit_price AS unitPrice,
    p.category_id AS categoryId,
    p.supplier_id AS supplierId,
    c.name AS categoryName,
    s.name AS supplierName,
    COALESCE(SUM(i.quantity), 0) AS totalQuantity
  FROM products p
  LEFT JOIN inventory i ON i.product_id = p.id
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN suppliers s ON s.id = p.supplier_id
  GROUP BY p.id
  ORDER BY LOWER(p.name) ASC
`);

const getInventoryByBranch = db.prepare(`
  SELECT b.id, b.name, COALESCE(i.quantity, 0) AS quantity
  FROM branches b
  LEFT JOIN inventory i ON i.branch_id = b.id AND i.product_id = ?
  ORDER BY LOWER(b.name) ASC
`);

const changeInventory = ({ productId, branchId, quantityDelta, movementType, referenceType = null, referenceId = null, notes = '' }) => {
  const current = db.prepare('SELECT quantity FROM inventory WHERE product_id = ? AND branch_id = ?').get(productId, branchId);
  const nextQuantity = (current?.quantity || 0) + quantityDelta;
  if (nextQuantity < 0) throw new Error('Insufficient stock for this branch.');

  db.prepare(`
    INSERT INTO inventory (product_id, branch_id, quantity)
    VALUES (?, ?, ?)
    ON CONFLICT(product_id, branch_id) DO UPDATE SET quantity = excluded.quantity
  `).run(productId, branchId, nextQuantity);

  db.prepare(`
    INSERT INTO stock_movements (product_id, branch_id, movement_type, quantity, reference_type, reference_id, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(productId, branchId, movementType, quantityDelta, referenceType, referenceId, notes);
};

const withProductDetails = (rows) => rows.map((row) => ({ ...row, inventoryByBranch: getInventoryByBranch.all(row.id) }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: 'Username and password are required.' });

  const user = db.prepare('SELECT username, role FROM users WHERE username = ? AND password = ?').get(username, password);
  if (!user) return res.status(401).json({ message: 'Invalid credentials.' });

  res.json({ token: signToken(user), user });
});

app.get('/api/dashboard', authMiddleware, (_req, res) => {
  const overview = {
    totalProducts: db.prepare('SELECT COUNT(*) AS count FROM products').get().count,
    totalSuppliers: db.prepare('SELECT COUNT(*) AS count FROM suppliers').get().count,
    totalBranches: db.prepare('SELECT COUNT(*) AS count FROM branches').get().count,
    totalInventoryUnits: db.prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory').get().total,
    totalSalesValue: db.prepare('SELECT COALESCE(SUM(quantity * unit_price), 0) AS total FROM sales').get().total,
    totalPurchaseValue: db.prepare('SELECT COALESCE(SUM(quantity * unit_cost), 0) AS total FROM purchases').get().total
  };

  const lowStockProducts = db.prepare(`
    SELECT p.id, p.name, p.reorder_level AS reorderLevel, COALESCE(SUM(i.quantity), 0) AS totalQuantity
    FROM products p
    LEFT JOIN inventory i ON i.product_id = p.id
    GROUP BY p.id
    HAVING totalQuantity <= p.reorder_level
    ORDER BY totalQuantity ASC, LOWER(p.name) ASC
  `).all();

  const overstockProducts = db.prepare(`
    SELECT p.id, p.name, p.target_stock AS targetStock, COALESCE(SUM(i.quantity), 0) AS totalQuantity
    FROM products p
    LEFT JOIN inventory i ON i.product_id = p.id
    GROUP BY p.id
    HAVING totalQuantity > p.target_stock
    ORDER BY totalQuantity DESC
  `).all();

  const branchStock = db.prepare(`
    SELECT b.id, b.name, COALESCE(SUM(i.quantity), 0) AS totalQuantity
    FROM branches b
    LEFT JOIN inventory i ON i.branch_id = b.id
    GROUP BY b.id
    ORDER BY LOWER(b.name) ASC
  `).all();

  const salesTrend = db.prepare(`
    WITH RECURSIVE dates(day) AS (
      SELECT date('now', '-6 day')
      UNION ALL
      SELECT date(day, '+1 day') FROM dates WHERE day < date('now')
    )
    SELECT dates.day AS day, COALESCE(SUM(s.quantity), 0) AS quantity
    FROM dates
    LEFT JOIN sales s ON date(s.created_at) = dates.day
    GROUP BY dates.day
    ORDER BY dates.day ASC
  `).all();

  const demandInsights = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.reorder_level AS reorderLevel,
      p.target_stock AS targetStock,
      COALESCE(SUM(i.quantity), 0) AS totalQuantity,
      COALESCE((
        SELECT SUM(s.quantity)
        FROM sales s
        WHERE s.product_id = p.id AND datetime(s.created_at) >= datetime('now', '-14 day')
      ), 0) AS soldLast14Days
    FROM products p
    LEFT JOIN inventory i ON i.product_id = p.id
    GROUP BY p.id
    ORDER BY soldLast14Days DESC, LOWER(p.name) ASC
  `).all().map((item) => ({
    ...item,
    recommendation:
      item.totalQuantity <= item.reorderLevel
        ? 'Understock risk'
        : item.totalQuantity > item.targetStock
          ? 'Overstock risk'
          : item.soldLast14Days >= Math.max(4, item.reorderLevel)
            ? 'Healthy demand'
            : 'Monitor trend'
  }));

  const recentActivity = db.prepare(`
    SELECT
      sm.id,
      p.name AS productName,
      b.name AS branchName,
      sm.movement_type AS movementType,
      sm.quantity,
      sm.notes,
      strftime('%Y-%m-%dT%H:%M:%SZ', sm.created_at) AS createdAt
    FROM stock_movements sm
    INNER JOIN products p ON p.id = sm.product_id
    INNER JOIN branches b ON b.id = sm.branch_id
    ORDER BY datetime(sm.created_at) DESC, sm.id DESC
    LIMIT 8
  `).all();

  res.json({ overview, lowStockProducts, overstockProducts, branchStock, salesTrend, demandInsights, recentActivity });
});

app.get('/api/meta', authMiddleware, (_req, res) => {
  res.json({
    branches: db.prepare('SELECT id, name, location FROM branches ORDER BY LOWER(name) ASC').all(),
    categories: db.prepare('SELECT id, name FROM categories ORDER BY LOWER(name) ASC').all(),
    suppliers: db.prepare('SELECT id, name, contact_name AS contactName, phone, email FROM suppliers ORDER BY LOWER(name) ASC').all()
  });
});

app.post('/api/categories', authMiddleware, requireRole('admin'), (req, res) => {
  const name = normalizeName(req.body.name);
  if (!name) return res.status(400).json({ message: 'Category name is required.' });
  try {
    const result = db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
    res.status(201).json(db.prepare('SELECT id, name FROM categories WHERE id = ?').get(result.lastInsertRowid));
  } catch {
    res.status(409).json({ message: 'Category already exists.' });
  }
});

app.post('/api/branches', authMiddleware, requireRole('admin'), (req, res) => {
  const name = normalizeName(req.body.name);
  const location = normalizeName(req.body.location);
  if (!name) return res.status(400).json({ message: 'Branch name is required.' });
  try {
    const result = db.prepare('INSERT INTO branches (name, location) VALUES (?, ?)').run(name, location || null);
    res.status(201).json(db.prepare('SELECT id, name, location FROM branches WHERE id = ?').get(result.lastInsertRowid));
  } catch {
    res.status(409).json({ message: 'Branch already exists.' });
  }
});

app.post('/api/suppliers', authMiddleware, requireRole('admin'), (req, res) => {
  const name = normalizeName(req.body.name);
  if (!name) return res.status(400).json({ message: 'Supplier name is required.' });
  try {
    const result = db.prepare(`
      INSERT INTO suppliers (name, contact_name, phone, email)
      VALUES (?, ?, ?, ?)
    `).run(name, normalizeName(req.body.contactName) || null, normalizeName(req.body.phone) || null, normalizeName(req.body.email) || null);

    res.status(201).json(db.prepare(`
      SELECT id, name, contact_name AS contactName, phone, email FROM suppliers WHERE id = ?
    `).get(result.lastInsertRowid));
  } catch {
    res.status(409).json({ message: 'Supplier already exists.' });
  }
});

app.get('/api/products', authMiddleware, (_req, res) => {
  res.json(withProductDetails(getInventorySnapshot.all()));
});

app.get('/api/products/suggestions', authMiddleware, (req, res) => {
  const query = normalizeName(req.query.q).toLowerCase();
  const rows = query
    ? db.prepare(`
        SELECT p.id, p.name, COALESCE(SUM(i.quantity),0) AS totalQuantity
        FROM products p
        LEFT JOIN inventory i ON i.product_id = p.id
        WHERE LOWER(p.name) LIKE ?
        GROUP BY p.id
        ORDER BY CASE WHEN LOWER(p.name) = ? THEN 0 ELSE 1 END, LOWER(p.name) ASC
        LIMIT 8
      `).all(`%${query}%`, query)
    : db.prepare(`
        SELECT p.id, p.name, COALESCE(SUM(i.quantity),0) AS totalQuantity
        FROM products p LEFT JOIN inventory i ON i.product_id = p.id
        GROUP BY p.id ORDER BY LOWER(p.name) ASC LIMIT 8
      `).all();
  res.json(rows);
});

app.post('/api/products', authMiddleware, requireRole('admin'), (req, res) => {
  const name = normalizeName(req.body.name);
  const categoryId = req.body.categoryId || null;
  const supplierId = req.body.supplierId || null;
  const reorderLevel = Number(req.body.reorderLevel ?? 5);
  const targetStock = Number(req.body.targetStock ?? 20);
  const unitPrice = Number(req.body.unitPrice ?? 0);
  const initialBranchId = Number(req.body.branchId);
  const initialQuantity = Number(req.body.quantity ?? 0);

  if (!name || Number.isNaN(reorderLevel) || Number.isNaN(targetStock) || Number.isNaN(unitPrice) || Number.isNaN(initialQuantity) || initialQuantity < 0) {
    return res.status(400).json({ message: 'Please provide valid product details.' });
  }

  const duplicate = db.prepare('SELECT id FROM products WHERE LOWER(name) = LOWER(?)').get(name);
  if (duplicate) return res.status(409).json({ message: 'Product already exists. Use suggestions to update it.' });

  const tx = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO products (name, category_id, supplier_id, reorder_level, target_stock, unit_price)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, categoryId || null, supplierId || null, reorderLevel, targetStock, unitPrice);

    if (initialBranchId && initialQuantity > 0) {
      changeInventory({ productId: result.lastInsertRowid, branchId: initialBranchId, quantityDelta: initialQuantity, movementType: 'opening_stock', notes: 'Opening stock' });
    }
    return result.lastInsertRowid;
  });

  try {
    const id = tx();
    const row = withProductDetails([getInventorySnapshot.all().find((item) => item.id === id)])[0];
    res.status(201).json(row);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to create product.' });
  }
});

app.put('/api/products/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const name = normalizeName(req.body.name);
  const reorderLevel = Number(req.body.reorderLevel ?? 5);
  const targetStock = Number(req.body.targetStock ?? 20);
  const unitPrice = Number(req.body.unitPrice ?? 0);
  const categoryId = req.body.categoryId || null;
  const supplierId = req.body.supplierId || null;

  if (!name || Number.isNaN(reorderLevel) || Number.isNaN(targetStock) || Number.isNaN(unitPrice)) {
    return res.status(400).json({ message: 'Please provide valid product details.' });
  }

  const exists = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
  if (!exists) return res.status(404).json({ message: 'Product not found.' });

  const duplicate = db.prepare('SELECT id FROM products WHERE LOWER(name) = LOWER(?) AND id != ?').get(name, id);
  if (duplicate) return res.status(409).json({ message: 'Another product already uses this name.' });

  db.prepare(`
    UPDATE products
    SET name = ?, category_id = ?, supplier_id = ?, reorder_level = ?, target_stock = ?, unit_price = ?
    WHERE id = ?
  `).run(name, categoryId || null, supplierId || null, reorderLevel, targetStock, unitPrice, id);

  const row = withProductDetails([getInventorySnapshot.all().find((item) => item.id === id)])[0];
  res.json(row);
});

app.delete('/api/products/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ message: 'Product not found.' });
  res.status(204).send();
});

app.get('/api/sales/history', authMiddleware, (_req, res) => {
  const rows = db.prepare(`
    SELECT s.id, s.product_id AS productId, p.name AS productName, b.name AS branchName,
           s.quantity, s.unit_price AS unitPrice, strftime('%Y-%m-%dT%H:%M:%SZ', s.created_at) AS soldAt
    FROM sales s
    INNER JOIN products p ON p.id = s.product_id
    INNER JOIN branches b ON b.id = s.branch_id
    ORDER BY datetime(s.created_at) DESC, s.id DESC
  `).all();
  res.json(rows);
});

app.post('/api/sales', authMiddleware, requireRole('admin', 'staff'), (req, res) => {
  const productId = Number(req.body.productId);
  const branchId = Number(req.body.branchId);
  const quantity = Number(req.body.quantity);
  if (!productId || !branchId || Number.isNaN(quantity) || quantity <= 0) {
    return res.status(400).json({ message: 'Valid product, branch, and quantity are required.' });
  }

  const product = db.prepare('SELECT id, unit_price AS unitPrice FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ message: 'Product not found.' });

  try {
    const tx = db.transaction(() => {
      const sale = db.prepare('INSERT INTO sales (product_id, branch_id, quantity, unit_price) VALUES (?, ?, ?, ?)').run(productId, branchId, quantity, product.unitPrice);
      changeInventory({ productId, branchId, quantityDelta: -quantity, movementType: 'sale', referenceType: 'sale', referenceId: sale.lastInsertRowid, notes: 'Sales order booked' });
      return sale.lastInsertRowid;
    });
    const saleId = tx();
    res.status(201).json({ message: `Sale recorded successfully (#${saleId}).` });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to record sale.' });
  }
});

app.get('/api/purchases/history', authMiddleware, (_req, res) => {
  const rows = db.prepare(`
    SELECT pu.id, pu.product_id AS productId, p.name AS productName, b.name AS branchName, s.name AS supplierName,
           pu.quantity, pu.unit_cost AS unitCost, strftime('%Y-%m-%dT%H:%M:%SZ', pu.created_at) AS purchasedAt
    FROM purchases pu
    INNER JOIN products p ON p.id = pu.product_id
    INNER JOIN branches b ON b.id = pu.branch_id
    LEFT JOIN suppliers s ON s.id = pu.supplier_id
    ORDER BY datetime(pu.created_at) DESC, pu.id DESC
  `).all();
  res.json(rows);
});

app.post('/api/purchases', authMiddleware, requireRole('admin'), (req, res) => {
  const productId = Number(req.body.productId);
  const branchId = Number(req.body.branchId);
  const supplierId = req.body.supplierId ? Number(req.body.supplierId) : null;
  const quantity = Number(req.body.quantity);
  const unitCost = Number(req.body.unitCost ?? 0);
  if (!productId || !branchId || Number.isNaN(quantity) || quantity <= 0 || Number.isNaN(unitCost) || unitCost < 0) {
    return res.status(400).json({ message: 'Valid product, branch, quantity, and cost are required.' });
  }

  try {
    const tx = db.transaction(() => {
      const purchase = db.prepare(`
        INSERT INTO purchases (product_id, supplier_id, branch_id, quantity, unit_cost)
        VALUES (?, ?, ?, ?, ?)
      `).run(productId, supplierId, branchId, quantity, unitCost);
      changeInventory({ productId, branchId, quantityDelta: quantity, movementType: 'purchase', referenceType: 'purchase', referenceId: purchase.lastInsertRowid, notes: 'Purchase order received' });
      return purchase.lastInsertRowid;
    });
    const purchaseId = tx();
    res.status(201).json({ message: `Purchase recorded successfully (#${purchaseId}).` });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to record purchase.' });
  }
});

app.get('/api/transfers/history', authMiddleware, (_req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.product_id AS productId, p.name AS productName, fb.name AS fromBranchName, tb.name AS toBranchName,
           t.quantity, strftime('%Y-%m-%dT%H:%M:%SZ', t.created_at) AS transferredAt
    FROM transfers t
    INNER JOIN products p ON p.id = t.product_id
    INNER JOIN branches fb ON fb.id = t.from_branch_id
    INNER JOIN branches tb ON tb.id = t.to_branch_id
    ORDER BY datetime(t.created_at) DESC, t.id DESC
  `).all();
  res.json(rows);
});

app.post('/api/transfers', authMiddleware, requireRole('admin'), (req, res) => {
  const productId = Number(req.body.productId);
  const fromBranchId = Number(req.body.fromBranchId);
  const toBranchId = Number(req.body.toBranchId);
  const quantity = Number(req.body.quantity);
  if (!productId || !fromBranchId || !toBranchId || fromBranchId === toBranchId || Number.isNaN(quantity) || quantity <= 0) {
    return res.status(400).json({ message: 'Valid product, source branch, target branch, and quantity are required.' });
  }

  try {
    const tx = db.transaction(() => {
      const transfer = db.prepare(`
        INSERT INTO transfers (product_id, from_branch_id, to_branch_id, quantity)
        VALUES (?, ?, ?, ?)
      `).run(productId, fromBranchId, toBranchId, quantity);
      changeInventory({ productId, branchId: fromBranchId, quantityDelta: -quantity, movementType: 'transfer_out', referenceType: 'transfer', referenceId: transfer.lastInsertRowid, notes: 'Branch transfer out' });
      changeInventory({ productId, branchId: toBranchId, quantityDelta: quantity, movementType: 'transfer_in', referenceType: 'transfer', referenceId: transfer.lastInsertRowid, notes: 'Branch transfer in' });
      return transfer.lastInsertRowid;
    });
    const transferId = tx();
    res.status(201).json({ message: `Transfer completed successfully (#${transferId}).` });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to transfer stock.' });
  }
});

app.get('/api/stock/history', authMiddleware, (_req, res) => {
  const rows = db.prepare(`
    SELECT sm.id, p.name AS productName, b.name AS branchName, sm.movement_type AS movementType,
           sm.quantity, sm.reference_type AS referenceType, sm.notes,
           strftime('%Y-%m-%dT%H:%M:%SZ', sm.created_at) AS createdAt
    FROM stock_movements sm
    INNER JOIN products p ON p.id = sm.product_id
    INNER JOIN branches b ON b.id = sm.branch_id
    ORDER BY datetime(sm.created_at) DESC, sm.id DESC
  `).all();
  res.json(rows);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
