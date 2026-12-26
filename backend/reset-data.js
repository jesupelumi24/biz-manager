const db = require('./db');

if (process.argv[2] !== '--yes') {
  console.log('This deletes ALL invoices, payments, expenses, customers, products,');
  console.log('the activity log, and every staff account. The admin account is kept.');
  console.log('To go ahead, run: node reset-data.js --yes');
  process.exit(0);
}

(async () => {
  try {
    await db.query(
      'TRUNCATE invoice_items, payments, invoices, expenses, activity_log, customers, products RESTART IDENTITY');
    const r = await db.query("DELETE FROM users WHERE role <> 'admin'");
    console.log('Done. Business data cleared and ' + r.rowCount + ' staff account(s) removed. Admin kept.');
  } catch (e) {
    console.log('Error:', e.message);
  }
  process.exit(0);
})();