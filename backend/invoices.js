const express = require('express');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = function ({ db, auth, requireRole }) {
  const router = express.Router();

  const cents = (n) => Math.round(Number(n) * 100);
  const statusFor = (paid, total) => (paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid');
  const idOf = (req) => {
    const n = Number(req.params.id);
    if (!Number.isInteger(n)) throw new HttpError(404, 'Not found');
    return n;
  };

  async function withTransaction(work) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  const INVOICE_SELECT = `
    SELECT i.id, i.number, to_char(i.date, 'YYYY-MM-DD') AS date,
           i.customer_id AS "customerId", c.name AS "customerName", u.username AS "createdBy",
           i.total::float8 AS total, i.amount_paid::float8 AS "amountPaid", i.status, i.voided
    FROM invoices i
    JOIN customers c ON c.id = i.customer_id
    JOIN users u ON u.id = i.created_by`;

  async function loadInvoice(id) {
    const inv = (await db.query(INVOICE_SELECT + ' WHERE i.id = $1', [id])).rows[0];
    if (!inv) return null;
    inv.items = (await db.query(
      `SELECT ii.product_id AS "productId", p.name, ii.quantity AS qty, ii.unit_price::float8 AS "unitPrice"
       FROM invoice_items ii JOIN products p ON p.id = ii.product_id
       WHERE ii.invoice_id = $1 ORDER BY ii.id`, [id])).rows;
    inv.payments = (await db.query(
      `SELECT to_char(py.date, 'YYYY-MM-DD') AS date, py.method, py.amount::float8 AS amount, u.username AS "recordedBy"
       FROM payments py JOIN users u ON u.id = py.recorded_by
       WHERE py.invoice_id = $1 ORDER BY py.id`, [id])).rows;
    return inv;
  }

  const canSee = (user, inv) => user.role === 'admin' || inv.createdBy === user.username;

  router.get('/invoices', auth, async (req, res) => {
    const { rows } = req.user.role === 'admin'
      ? await db.query(INVOICE_SELECT + ' ORDER BY i.id DESC')
      : await db.query(INVOICE_SELECT + ' WHERE i.created_by = $1 ORDER BY i.id DESC', [req.user.id]);
    res.json(rows);
  });

  router.get('/invoices/:id', auth, async (req, res) => {
    const inv = await loadInvoice(idOf(req));
    if (!inv || !canSee(req.user, inv)) throw new HttpError(404, 'Invoice not found');
    res.json(inv);
  });

  router.post('/invoices', auth, async (req, res) => {
    const customerId = Number(req.body.customerId);
    const input = Array.isArray(req.body.items) ? req.body.items : [];
    if (!Number.isInteger(customerId)) throw new HttpError(400, 'Choose a customer');
    if (!input.length) throw new HttpError(400, 'Add at least one item');

    const wanted = new Map();
    for (const it of input) {
      const pid = Number(it.productId);
      const qty = Number(it.qty);
      if (!Number.isInteger(pid) || !Number.isInteger(qty) || qty <= 0)
        throw new HttpError(400, 'Each item needs a product and a whole-number quantity above 0');
      wanted.set(pid, (wanted.get(pid) || 0) + qty);
    }

    const newId = await withTransaction(async (client) => {
      const cust = (await client.query(
        'SELECT id, created_by FROM customers WHERE id = $1', [customerId])).rows[0];
      if (!cust || (req.user.role !== 'admin' && cust.created_by !== req.user.id))
        throw new HttpError(400, 'Customer not found');

      let totalCents = 0;
      const lines = [];
      for (const [pid, qty] of [...wanted].sort((a, b) => a[0] - b[0])) {
        const p = (await client.query(
          'SELECT id, name, price::float8 AS price, stock FROM products WHERE id = $1 FOR UPDATE', [pid])).rows[0];
        if (!p) throw new HttpError(400, `Product ${pid} not found`);
        if (p.stock < qty) throw new HttpError(400, `Not enough stock for ${p.name}. Only ${p.stock} left.`);
        lines.push({ pid, qty, price: p.price });
        totalCents += cents(p.price) * qty;
      }

      const id = Number((await client.query(
        "SELECT nextval(pg_get_serial_sequence('invoices','id')) AS id")).rows[0].id);
      const number = 'INV-' + String(id).padStart(4, '0');

      await client.query(
        'INSERT INTO invoices (id, number, customer_id, created_by, total) VALUES ($1,$2,$3,$4,$5)',
        [id, number, customerId, req.user.id, totalCents / 100]);
      for (const l of lines) {
        await client.query(
          'INSERT INTO invoice_items (invoice_id, product_id, quantity, unit_price) VALUES ($1,$2,$3,$4)',
          [id, l.pid, l.qty, l.price]);
        await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [l.qty, l.pid]);
      }
      await client.query('INSERT INTO activity_log (user_id, action) VALUES ($1,$2)',
        [req.user.id, `created invoice ${number}`]);
      return id;
    });

    res.status(201).json(await loadInvoice(newId));
  });

  router.post('/invoices/:id/payments', auth, async (req, res) => {
    const id = idOf(req);
    const amount = Number(req.body.amount);
    const method = req.body.method;
    if (!(amount > 0)) throw new HttpError(400, 'Amount must be above 0');
    if (!['cash', 'transfer', 'pos'].includes(method)) throw new HttpError(400, 'Method must be cash, transfer or pos');

    await withTransaction(async (client) => {
      const inv = (await client.query(
        `SELECT id, number, created_by, total::float8 AS total, amount_paid::float8 AS paid, voided
         FROM invoices WHERE id = $1 FOR UPDATE`, [id])).rows[0];
      if (!inv || (req.user.role !== 'admin' && inv.created_by !== req.user.id))
        throw new HttpError(404, 'Invoice not found');
      if (inv.voided) throw new HttpError(400, 'Invoice is voided');

      const balance = cents(inv.total) - cents(inv.paid);
      if (cents(amount) > balance)
        throw new HttpError(400, `Amount is more than the balance of ${balance / 100}`);

      const newPaidCents = cents(inv.paid) + cents(amount);
      await client.query(
        'INSERT INTO payments (invoice_id, amount, method, recorded_by) VALUES ($1,$2,$3,$4)',
        [id, cents(amount) / 100, method, req.user.id]);
      await client.query('UPDATE invoices SET amount_paid = $1, status = $2 WHERE id = $3',
        [newPaidCents / 100, statusFor(newPaidCents, cents(inv.total)), id]);
      await client.query('INSERT INTO activity_log (user_id, action) VALUES ($1,$2)',
        [req.user.id, `recorded payment on ${inv.number}`]);
    });

    res.status(201).json(await loadInvoice(id));
  });

  router.post('/invoices/:id/void', auth, requireRole('admin'), async (req, res) => {
    const id = idOf(req);
    await withTransaction(async (client) => {
      const inv = (await client.query(
        'SELECT id, number, voided FROM invoices WHERE id = $1 FOR UPDATE', [id])).rows[0];
      if (!inv) throw new HttpError(404, 'Invoice not found');
      if (inv.voided) throw new HttpError(400, 'Invoice is already voided');

      const items = (await client.query(
        'SELECT product_id, quantity FROM invoice_items WHERE invoice_id = $1', [id])).rows;
      for (const it of items) {
        await client.query('UPDATE products SET stock = stock + $1 WHERE id = $2', [it.quantity, it.product_id]);
      }
      await client.query('UPDATE invoices SET voided = TRUE WHERE id = $1', [id]);
      await client.query('INSERT INTO activity_log (user_id, action) VALUES ($1,$2)',
        [req.user.id, `voided invoice ${inv.number}`]);
    });
    res.json(await loadInvoice(id));
  });

  // Errors from the routes above
  router.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Server error' : err.message });
  });

  return router;
};