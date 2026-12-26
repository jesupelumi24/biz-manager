const bcrypt = require('bcryptjs');
const db = require('./db');

const [name, username, password] = process.argv.slice(2);
if (!name || !username || !password) {
  console.log('Usage: node seed-admin.js "Full Name" username password');
  process.exit(1);
}

(async () => {
  try {
    await db.query(
      "INSERT INTO users (name, username, password_hash, role) VALUES ($1,$2,$3,'admin')",
      [name, username, bcrypt.hashSync(password, 10)]
    );
    console.log('Admin created');
  } catch (e) {
    console.log('Error:', e.message);
  }
  process.exit(0);
})();