const db = require('../../db');

async function getAllDebts(req, res) {
  const result = await db.query(
    `SELECT c.id, c.full_name, c.phone, c.total_debt,
            COUNT(s.id) as active_sales
     FROM clients c
     LEFT JOIN sales s ON s.client_id = c.id AND s.debt_amount > 0
     WHERE c.total_debt > 0
     GROUP BY c.id
     ORDER BY c.total_debt DESC`
  );
  res.json(result.rows);
}

async function payDebt(req, res) {
  const { sale_id, client_id, amount, notes } = req.body;
  if (!client_id || !amount) {
    return res.status(400).json({ error: 'Mijoz va summa kerak' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // To'lovni qayd etish
    await client.query(
      'INSERT INTO debt_payments (sale_id, client_id, amount, notes) VALUES ($1, $2, $3, $4)',
      [sale_id || null, client_id, amount, notes]
    );

    // Sotuv qarzini kamaytirish
    if (sale_id) {
      await client.query(
        `UPDATE sales SET
          paid_amount = paid_amount + $1,
          debt_amount = GREATEST(0, debt_amount - $1)
         WHERE id = $2`,
        [amount, sale_id]
      );
    }

    // Mijoz umumiy qarzini kamaytirish
    await client.query(
      'UPDATE clients SET total_debt = GREATEST(0, total_debt - $1) WHERE id = $2',
      [amount, client_id]
    );

    await client.query('COMMIT');
    res.json({ success: true, message: `${amount} so'm to'landi` });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Server xatosi' });
  } finally {
    client.release();
  }
}

async function getClientDebt(req, res) {
  const { id } = req.params;
  const client = await db.query('SELECT * FROM clients WHERE id = $1', [id]);
  if (!client.rows[0]) return res.status(404).json({ error: 'Topilmadi' });

  const sales = await db.query(
    'SELECT * FROM sales WHERE client_id = $1 AND debt_amount > 0 ORDER BY created_at DESC',
    [id]
  );
  const payments = await db.query(
    'SELECT * FROM debt_payments WHERE client_id = $1 ORDER BY created_at DESC LIMIT 20',
    [id]
  );

  res.json({
    client: client.rows[0],
    debts: sales.rows,
    payments: payments.rows,
  });
}

module.exports = { getAllDebts, payDebt, getClientDebt };
