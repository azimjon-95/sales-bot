const db = require('../../db');

async function getAll(req, res) {
  const result = await db.query(
    `SELECT s.*, c.full_name as client_name
     FROM sales s
     LEFT JOIN clients c ON s.client_id = c.id
     ORDER BY s.created_at DESC
     LIMIT 50`
  );
  res.json(result.rows);
}

async function getOne(req, res) {
  const { id } = req.params;
  const sale = await db.query(
    `SELECT s.*, c.full_name as client_name, c.phone as client_phone
     FROM sales s
     LEFT JOIN clients c ON s.client_id = c.id
     WHERE s.id = $1`,
    [id]
  );
  if (!sale.rows[0]) return res.status(404).json({ error: 'Topilmadi' });

  const items = await db.query(
    'SELECT * FROM sale_items WHERE sale_id = $1',
    [id]
  );

  res.json({ ...sale.rows[0], items: items.rows });
}

async function create(req, res) {
  const { client_id, items, paid_amount = 0, payment_type = 'cash', notes } = req.body;

  if (!items || !items.length) {
    return res.status(400).json({ error: 'Kamida 1 ta mahsulot kerak' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Jami summani hisoblash
    let total_amount = 0;
    for (const item of items) {
      total_amount += item.quantity * item.price;
    }

    const debt_amount = Math.max(0, total_amount - paid_amount);

    // Sotuv yaratish
    const saleResult = await client.query(
      `INSERT INTO sales (client_id, total_amount, paid_amount, debt_amount, payment_type, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [client_id || null, total_amount, paid_amount, debt_amount, payment_type, notes]
    );
    const sale = saleResult.rows[0];

    // Sotuv elementlarini saqlash
    for (const item of items) {
      await client.query(
        `INSERT INTO sale_items (sale_id, product_id, product_name, quantity, price, total)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [sale.id, item.product_id, item.product_name, item.quantity, item.price, item.quantity * item.price]
      );
    }

    // Mijoz qarzini yangilash
    if (client_id && debt_amount > 0) {
      await client.query(
        'UPDATE clients SET total_debt = total_debt + $1 WHERE id = $2',
        [debt_amount, client_id]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(sale);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Server xatosi' });
  } finally {
    client.release();
  }
}

module.exports = { getAll, getOne, create };
