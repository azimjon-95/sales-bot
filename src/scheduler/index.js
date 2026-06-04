const cron = require('node-cron');
const db = require('../db');
const { addPost } = require('../queues');
const { generateNextProductPost } = require('../ai/postGenerator');
require('dotenv').config();

const CONTACT = process.env.OWNER_CONTACT || '@username';

/**
 * Aktiv guruhlarni olish
 */
async function getActiveGroups() {
  const res = await db.query(
    'SELECT * FROM tg_groups WHERE is_active = true ORDER BY id'
  );
  return res.rows;
}

/**
 * Guruhga post yuborish — queue orqali
 */
async function schedulePostToGroups(label) {
  const groups = await getActiveGroups();
  if (!groups.length) {
    console.log(`[Scheduler:${label}] Aktiv guruh yo'q`);
    return;
  }

  try {
    const { text, product } = await generateNextProductPost(CONTACT);
    const photoUrl = product.photo_url || null;

    // DB ga scheduled_post yozish
    const spRes = await db.query(
      `INSERT INTO scheduled_posts (group_ids, cron_time, status, send_at)
       VALUES ($1, $2, 'sending', NOW()) RETURNING id`,
      [groups.map((g) => g.id), label]
    );
    const scheduledPostId = spRes.rows[0].id;

    // Har bir guruhga navbat bilan, 3 soniya interval bilan
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      await addPost(
        {
          chatId: group.chat_id,
          text,
          photoUrl,
          scheduledPostId,
          groupDbId: group.id,
        },
        i * 3000 // har biri 3 soniya keyin
      );
    }

    await db.query(
      `UPDATE scheduled_posts SET status='queued', sent_at=NOW() WHERE id=$1`,
      [scheduledPostId]
    );

    console.log(`📤 [Scheduler:${label}] ${groups.length} guruhga post navbatga qo'yildi — "${product.name}"`);
  } catch (err) {
    console.error(`❌ [Scheduler:${label}] Xato:`, err.message);
  }
}

/**
 * Qarz eslatma — har kuni 10:00 da
 */
async function sendDebtReminders() {
  const { addNotification } = require('../queues');
  const { generateDebtReminder } = require('../ai/postGenerator');

  const debtors = await db.query(
    `SELECT c.*, a.telegram_id
     FROM clients c
     JOIN admins a ON true
     WHERE c.total_debt > 0
     LIMIT 20`
  );

  console.log(`[DebtReminder] ${debtors.rows.length} ta qarzdorga eslatma`);

  // Admin ga xulosa yuborish
  const adminId = process.env.ADMIN_TELEGRAM_ID;
  if (adminId && debtors.rows.length) {
    const total = debtors.rows.reduce((s, c) => s + parseFloat(c.total_debt), 0);
    const list = debtors.rows
      .slice(0, 10)
      .map((c, i) => `${i + 1}. ${c.full_name} — ${parseFloat(c.total_debt).toLocaleString()} so'm`)
      .join('\n');

    await addNotification(
      'debt-summary',
      adminId,
      `📊 *Kunlik qarz xulosasi*\n\n${list}\n\n💰 Jami: *${total.toLocaleString()} so'm*`
    );
  }
}

/**
 * Cron jadval — 4 vaqtda post
 *
 * 09:00 — Ertalab
 * 12:00 — Tushlik
 * 18:00 — Kechqurun
 * 22:00 — Kechasi
 */
function startScheduler() {
  console.log('⏰ Scheduler ishga tushdi');

  // 09:00
  cron.schedule('0 9 * * *', () => schedulePostToGroups('09:00'), {
    timezone: 'Asia/Tashkent',
  });

  // 12:00
  cron.schedule('0 12 * * *', () => schedulePostToGroups('12:00'), {
    timezone: 'Asia/Tashkent',
  });

  // 18:00
  cron.schedule('0 18 * * *', () => schedulePostToGroups('18:00'), {
    timezone: 'Asia/Tashkent',
  });

  // 22:00
  cron.schedule('0 22 * * *', () => schedulePostToGroups('22:00'), {
    timezone: 'Asia/Tashkent',
  });

  // Qarz eslatma — har kuni 10:00
  cron.schedule('0 10 * * *', () => sendDebtReminders(), {
    timezone: 'Asia/Tashkent',
  });

  console.log('📅 Jadval: 09:00 | 12:00 | 18:00 | 22:00 (Toshkent vaqti)');
}

module.exports = { startScheduler, schedulePostToGroups };
