require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const log = (userId, action) =>
  db.query('INSERT INTO activity_log (user_id, action) VALUES ($1,$2)', [userId, action]);

// ---- Middleware ----
async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await db.query(
      'SELECT id, name, username, role, active FROM users WHERE id = $1', [payload.id]);
    if (!rows[0] || !rows[0].active) return res.status(401).json({ error: 'Unauthorized' });
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

const requireRole = (role) => (req, res, next) =>
  req.user.role === role ? next() : res.status(403).json({ error: 'Forbidden' });

// ---- Auth ----
app.post('/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Missing fields' });
  const { rows } = await db.query('SELECT * FROM users WHERE username = $1', [username]);
  const u = rows[0];
  if (!u || !u.active || !bcrypt.compareSync(password, u.password_hash))
    return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
  await log(u.id, 'login');
  res.json({ token, user: { id: u.id, name: u.name, role: u.role } });
});

app.get('/auth/me', auth, (req, res) => res.json(req.user));

// ---- Users (admin only) ----
app.post('/users', auth, requireRole('admin'), async (req, res) => {
  const { name, username, password } = req.body;
  if (!name || !username || !password || password.length < 6)
    return res.status(400).json({ error: 'Name, username and password (6+ chars) required' });
  try {
    const { rows } = await db.query(
      "INSERT INTO users (name, username, password_hash, role) VALUES ($1,$2,$3,'staff') RETURNING id, name, username, role, active",
      [name, username, bcrypt.hashSync(password, 10)]);
    await log(req.user.id, `created staff ${username}`);
    res.status(201).json(rows[0]);
  } catch {
    res.status(409).json({ error: 'Username taken' });
  }
});

app.get('/users', auth, requireRole('admin'), async (req, res) => {
  const { rows } = await db.query(
    'SELECT id, name, username, role, active FROM users ORDER BY id');
  res.json(rows);
});

app.patch('/users/:id', auth, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Cannot change your own status' });
  const { active } = req.body;
  if (typeof active !== 'boolean') return res.status(400).json({ error: 'active must be true/false' });
  const { rows } = await db.query(
    "UPDATE users SET active = $1 WHERE id = $2 AND role = 'staff' RETURNING id, name, username, role, active",
    [active, id]);
  if (!rows[0]) return res.status(404).json({ error: 'Staff not found' });
  await log(req.user.id, `${active ? 'enabled' : 'disabled'} staff ${rows[0].username}`);
  res.json(rows[0]);
});
// ---- Products ----
const PRODUCT_COLS = 'id, name, price::float8 AS price, stock, reorder_level AS reorder';

function readProduct(body, current = {}) {
  const name = String(body.name ?? current.name ?? '').trim();
  const price = Number(body.price ?? current.price);
  const stock = Number(body.stock ?? current.stock ?? 0);
  const reorder = Number(body.reorder ?? current.reorder ?? 5);
  if (!name) return { error: 'Name required' };
  if (!(price >= 0)) return { error: 'Price must be 0 or more' };
  if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock must be a whole number, 0 or more' };
  if (!Number.isInteger(reorder) || reorder < 0) return { error: 'Reorder level must be a whole number, 0 or more' };
  return { name, price, stock, reorder };
}

app.get('/products', auth, async (req, res) => {
  const { rows } = await db.query(`SELECT ${PRODUCT_COLS} FROM products ORDER BY id`);
  res.json(rows);
});

app.post('/products', auth, requireRole('admin'), async (req, res) => {
  const p = readProduct(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  const { rows } = await db.query(
    `INSERT INTO products (name, price, stock, reorder_level) VALUES ($1,$2,$3,$4) RETURNING ${PRODUCT_COLS}`,
    [p.name, p.price, p.stock, p.reorder]);
  await log(req.user.id, `added product ${p.name}`);
  res.status(201).json(rows[0]);
});

app.put('/products/:id', auth, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const cur = await db.query(`SELECT ${PRODUCT_COLS} FROM products WHERE id = $1`, [id]);
  if (!cur.rows[0]) return res.status(404).json({ error: 'Not found' });
  const p = readProduct(req.body, cur.rows[0]);
  if (p.error) return res.status(400).json({ error: p.error });
  const { rows } = await db.query(
    `UPDATE products SET name=$1, price=$2, stock=$3, reorder_level=$4 WHERE id=$5 RETURNING ${PRODUCT_COLS}`,
    [p.name, p.price, p.stock, p.reorder, id]);
  await log(req.user.id, `updated product ${p.name}`);
  res.json(rows[0]);
});

app.delete('/products/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const { rows } = await db.query('DELETE FROM products WHERE id = $1 RETURNING name', [Number(req.params.id)]);
    if (!rows[0]) return res.status(404).json({ error: 'Not found' });
    await log(req.user.id, `deleted product ${rows[0].name}`);
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Product is used on invoices and cannot be deleted' });
  }
});

// ---- Customers ----
const CUSTOMER_SELECT = `SELECT c.id, c.name, c.phone, c.email, c.address, u.username AS "createdBy"
  FROM customers c JOIN users u ON u.id = c.created_by`;

app.get('/customers', auth, async (req, res) => {
  const { rows } = req.user.role === 'admin'
    ? await db.query(CUSTOMER_SELECT + ' ORDER BY c.id')
    : await db.query(CUSTOMER_SELECT + ' WHERE c.created_by = $1 ORDER BY c.id', [req.user.id]);
  res.json(rows);
});

app.post('/customers', auth, async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Name required' });
  const phone = String(req.body.phone || '').trim();
  const email = String(req.body.email || '').trim();
  const address = String(req.body.address || '').trim();
  const { rows } = await db.query(
    'INSERT INTO customers (name, phone, email, address, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [name, phone, email, address, req.user.id]);
  await log(req.user.id, `added customer ${name}`);
  res.status(201).json({ id: rows[0].id, name, phone, email, address, createdBy: req.user.username });
});

// ---- Unexpected errors ----
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});
app.use(require('./invoices')({ db, auth, requireRole }));
app.use(require('./reports')({ db, auth, requireRole }));
app.use(express.static(require('path').join(__dirname, '..', 'frontend')));
app.listen(process.env.PORT || 3000, () => console.log('API running on port ' + (process.env.PORT || 3000)));
