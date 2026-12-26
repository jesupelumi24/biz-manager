const bcrypt = require('bcryptjs');
const db = require('./db');

const [username, password] = process.argv.slice(2);
if (!username || !password) {
  console.log('Usage: node reset-password.js username newpassword');
  process.exit(1);
}

(async () => {
  try {
    const { rows } = await db.query(
      'UPDATE users SET password_hash = $1 WHERE username = $2 RETURNING username',
      [bcrypt.hashSync(password, 10), username]
    );
    console.log(rows[0] ? 'Password updated for ' + rows[0].username : 'User not found');
  } catch (e) {
    console.log('Error:', e.message);
  }
  process.exit(0);
})();