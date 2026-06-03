const db = require('../../db');

async function getAll(req, res) {
  const result = await db.query(
    'SELECT * FROM expenses ORDER BY created_at DESC LIMIT 100'
  );
  res.json(result.rows);
}

async function create(req, res) {
  const { category = 'Umumiy', description, amount } = req.body;
  if (!description || !amount) {
    return res.status(400).json({ error: 'Tavsif va summa kerak' });
  }

  const result = await db.query(
    'INSERT INTO expenses (category, description, amount) VALUES ($1, $2, $3) RETURNING *',
    [category, description, amount]
  );
  res.status(201).json(result.rows[0]);
}

async function remove(req, res) {
  const { id } = req.params;
  await db.query('DELETE FROM expenses WHERE id = $1', [id]);
  res.json({ success: true });
}

module.exports = { getAll, create, remove };
