const db = require('../../db');

async function getAll(req, res) {
  const result = await db.query(
    'SELECT * FROM clients ORDER BY full_name ASC'
  );
  res.json(result.rows);
}

async function getOne(req, res) {
  const { id } = req.params;
  const client = await db.query('SELECT * FROM clients WHERE id = $1', [id]);
  if (!client.rows[0]) return res.status(404).json({ error: 'Topilmadi' });

  // Mijozning barcha sotuvlari
  const sales = await db.query(
    'SELECT * FROM sales WHERE client_id = $1 ORDER BY created_at DESC LIMIT 10',
    [id]
  );

  res.json({ ...client.rows[0], recent_sales: sales.rows });
}

async function create(req, res) {
  const { full_name, phone, address, notes } = req.body;
  if (!full_name) return res.status(400).json({ error: 'Ism-familya kerak' });

  const result = await db.query(
    'INSERT INTO clients (full_name, phone, address, notes) VALUES ($1, $2, $3, $4) RETURNING *',
    [full_name, phone, address, notes]
  );
  res.status(201).json(result.rows[0]);
}

async function update(req, res) {
  const { id } = req.params;
  const { full_name, phone, address, notes } = req.body;

  const result = await db.query(
    `UPDATE clients SET
      full_name = COALESCE($1, full_name),
      phone = COALESCE($2, phone),
      address = COALESCE($3, address),
      notes = COALESCE($4, notes),
      updated_at = NOW()
    WHERE id = $5 RETURNING *`,
    [full_name, phone, address, notes, id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Topilmadi' });
  res.json(result.rows[0]);
}

async function remove(req, res) {
  const { id } = req.params;
  await db.query('DELETE FROM clients WHERE id = $1', [id]);
  res.json({ success: true });
}

module.exports = { getAll, getOne, create, update, remove };
