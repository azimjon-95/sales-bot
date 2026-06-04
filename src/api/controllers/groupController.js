const db = require('../../db');

async function getAll(req, res) {
  const result = await db.query(
    'SELECT * FROM tg_groups ORDER BY is_active DESC, added_at DESC'
  );
  res.json(result.rows);
}

async function add(req, res) {
  const { chat_id, title, category = 'asosiy' } = req.body;
  if (!chat_id) return res.status(400).json({ error: 'chat_id kerak' });

  const result = await db.query(
    `INSERT INTO tg_groups (chat_id, title, category)
     VALUES ($1, $2, $3)
     ON CONFLICT (chat_id) DO UPDATE SET title=$2, category=$3, is_active=true
     RETURNING *`,
    [chat_id, title, category]
  );
  res.status(201).json(result.rows[0]);
}

async function remove(req, res) {
  const { id } = req.params;
  await db.query('UPDATE tg_groups SET is_active=false WHERE id=$1', [id]);
  res.json({ success: true });
}

async function getLogs(req, res) {
  const result = await db.query(
    `SELECT pl.*, g.title as group_title, sp.cron_time
     FROM post_logs pl
     LEFT JOIN tg_groups g ON pl.group_id = g.id
     LEFT JOIN scheduled_posts sp ON pl.scheduled_post_id = sp.id
     ORDER BY pl.sent_at DESC LIMIT 50`
  );
  res.json(result.rows);
}

module.exports = { getAll, add, remove, getLogs };
