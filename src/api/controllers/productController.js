const db = require('../../db');

async function getAll(req, res) {
  const result = await db.query(
    'SELECT * FROM products WHERE is_active = true ORDER BY name ASC'
  );
  res.json(result.rows);
}

async function getOne(req, res) {
  const { id } = req.params;
  const result = await db.query('SELECT * FROM products WHERE id = $1', [id]);
  if (!result.rows[0]) return res.status(404).json({ error: 'Topilmadi' });
  res.json(result.rows[0]);
}

async function create(req, res) {
  const { name, price, unit = 'dona', stock = 0 } = req.body;
  if (!name || !price) return res.status(400).json({ error: 'Nom va narx kerak' });

  const result = await db.query(
    'INSERT INTO products (name, price, unit, stock) VALUES ($1, $2, $3, $4) RETURNING *',
    [name, price, unit, stock]
  );
  res.status(201).json(result.rows[0]);
}

async function update(req, res) {
  const { id } = req.params;
  const { name, price, unit, stock } = req.body;

  const result = await db.query(
    `UPDATE products SET
      name = COALESCE($1, name),
      price = COALESCE($2, price),
      unit = COALESCE($3, unit),
      stock = COALESCE($4, stock),
      updated_at = NOW()
    WHERE id = $5 RETURNING *`,
    [name, price, unit, stock, id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Topilmadi' });
  res.json(result.rows[0]);
}

async function remove(req, res) {
  const { id } = req.params;
  await db.query('UPDATE products SET is_active = false WHERE id = $1', [id]);
  res.json({ success: true });
}

module.exports = { getAll, getOne, create, update, remove };
