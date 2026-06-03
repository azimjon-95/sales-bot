const bcrypt = require('bcryptjs');
const db = require('../../db');
const { signToken } = require('../../utils/jwt');
require('dotenv').config();

async function login(req, res) {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username va parol kerak' });
  }

  try {
    const result = await db.query(
      'SELECT * FROM admins WHERE username = $1',
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Login yoki parol noto\'g\'ri' });
    }

    const admin = result.rows[0];
    const isMatch = await bcrypt.compare(password, admin.password);

    if (!isMatch) {
      return res.status(401).json({ error: 'Login yoki parol noto\'g\'ri' });
    }

    const token = signToken({ id: admin.id, username: admin.username });
    return res.json({ token, username: admin.username });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server xatosi' });
  }
}

// Birinchi admin yaratish uchun yordamchi funksiya
async function createAdminIfNotExists() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123';

  const exists = await db.query('SELECT id FROM admins WHERE username = $1', [username]);
  if (exists.rows.length === 0) {
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO admins (username, password) VALUES ($1, $2)',
      [username, hash]
    );
    console.log(`✅ Admin yaratildi: ${username}`);
  }
}

module.exports = { login, createAdminIfNotExists };
