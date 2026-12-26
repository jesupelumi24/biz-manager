const express = require('express');

module.exports = function ({ db, auth, requireRole }) {
  const router = express.Router();

  // ---- Expenses (admin only; added, never edited or deleted) ----
  router.get('/expenses', auth, requireRole('admin'), async (req, res) => {
    const { rows } = await db.query(
      `SELECT e.id, e.description, e.amount::float8 AS amount,
              to_char(e.date, 'YYYY-MM-DD') AS date, u.username AS "recordedBy"
       FROM expenses e JOIN users u ON u.id = e.recorded_by
       ORDER BY e.date DESC, e.id DESC`);
    res.json(rows);
  });

  router.post('/expenses', auth, requireRole('admin'), async (req, res) => {
    const description = String((req.body && req.body.description) || '').trim();
    const amount = Number(req.body && req.body.amount);
    const date = req.body && req.body.date;

    if (!description) return res.status(400).json({ error: 'Description required' });
    if (!(amount > 0)) return res.status(400).json({ error: 'Amount must be above 0' });
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))))
      return res.status(400).json({ error: 'Date must look like 2026-12-21' });

    const { rows } = await db.query(
      `INSERT INTO expenses (description, amount, date, recorded_by)
       VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4)
       RETURNING id, description, amount::float8 AS amount, to_char(date, 'YYYY-MM-DD') AS date`,
      [description, Math.round(amount * 100) / 100, date || null, req.user.id]);
    await db.query('INSERT INTO activity_log (user_id, action) VALUES ($1,$2)',
      [req.user.id, `recorded expense ${description}`]);
    res.status(201).json({ ...rows[0], recordedBy: req.user.username });
  });

  // ---- Dashboard (admin sees everything, staff see only their own invoices) ----
  router.get('/dashboard', auth, async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const own = isAdmin ? '' : ' AND i.created_by = $1';
    const args = isAdmin ? [] : [req.user.id];

    const totals = (await db.query(
      `SELECT
         COALESCE(SUM(i.total) FILTER (WHERE i.date = CURRENT_DATE), 0)::float8 AS "todaySales",
         COALESCE(SUM(i.total - i.amount_paid), 0)::float8 AS outstanding,
         COUNT(*) FILTER (WHERE i.amount_paid < i.total)::int AS "unpaidCount"
       FROM invoices i WHERE i.voided = FALSE${own}`, args)).rows[0];

    const collectedToday = (await db.query(
      `SELECT COALESCE(SUM(py.amount), 0)::float8 AS total
       FROM payments py JOIN invoices i ON i.id = py.invoice_id
       WHERE py.date = CURRENT_DATE AND i.voided = FALSE${own}`, args)).rows[0].total;

    const lowStock = (await db.query(
      `SELECT id, name, stock, reorder_level AS reorder
       FROM products WHERE stock <= reorder_level ORDER BY stock, name`)).rows;

    const recentInvoices = (await db.query(
      `SELECT i.id, i.number, c.name AS "customerName", i.total::float8 AS total,
              i.amount_paid::float8 AS "amountPaid", i.status, i.voided
       FROM invoices i JOIN customers c ON c.id = i.customer_id
       WHERE TRUE${own} ORDER BY i.id DESC LIMIT 5`, args)).rows;

    res.json({
      todaySales: totals.todaySales,
      collectedToday,
      outstanding: totals.outstanding,
      unpaidCount: totals.unpaidCount,
      lowStockCount: lowStock.length,
      lowStock,
      recentInvoices,
    });
  });

  router.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  });

  return router;
};