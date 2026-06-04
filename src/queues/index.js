const { Queue, Worker } = require('bullmq');
require('dotenv').config();

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

// ── Queuelar ───────────────────────────────────────────
const postQueue = new Queue('auto-post', { connection });
const notifyQueue = new Queue('notifications', { connection });

// ── Post Worker ────────────────────────────────────────
const postWorker = new Worker(
  'auto-post',
  async (job) => {
    const { chatId, text, photoUrl, scheduledPostId, groupDbId } = job.data;
    const bot = global.botInstance;
    if (!bot) throw new Error('Bot instance yo\'q');

    let tgMessageId = null;

    try {
      if (photoUrl) {
        const msg = await bot.telegram.sendPhoto(chatId, photoUrl, {
          caption: text,
          parse_mode: 'Markdown',
        });
        tgMessageId = msg.message_id;
      } else {
        const msg = await bot.telegram.sendMessage(chatId, text, {
          parse_mode: 'Markdown',
        });
        tgMessageId = msg.message_id;
      }

      // Log yozish
      const db = require('../db');
      if (scheduledPostId) {
        await db.query(
          `INSERT INTO post_logs (scheduled_post_id, group_id, status, tg_message_id)
           VALUES ($1, $2, 'sent', $3)`,
          [scheduledPostId, groupDbId, tgMessageId]
        );
      }

      console.log(`✅ [PostQueue] chatId=${chatId} yuborildi`);
      return { tgMessageId };
    } catch (err) {
      const db = require('../db');
      if (scheduledPostId) {
        await db.query(
          `INSERT INTO post_logs (scheduled_post_id, group_id, status, error)
           VALUES ($1, $2, 'failed', $3)`,
          [scheduledPostId, groupDbId, err.message]
        );
      }
      throw err;
    }
  },
  { connection, concurrency: 2 }
);

// ── Notification Worker ────────────────────────────────
const notifyWorker = new Worker(
  'notifications',
  async (job) => {
    const { type, chatId, text } = job.data;
    const bot = global.botInstance;
    if (!bot || !chatId) return;

    await bot.telegram.sendMessage(chatId, text, { parse_mode: 'Markdown' });
    console.log(`✅ [NotifyQueue] type=${type} chatId=${chatId}`);
  },
  { connection, concurrency: 5 }
);

// ── Event handlerlar ───────────────────────────────────
postWorker.on('completed', (job) => {
  console.log(`📤 [Post #${job.id}] yuborildi`);
});
postWorker.on('failed', (job, err) => {
  console.error(`❌ [Post #${job?.id}] xato: ${err.message}`);
});

// ── Helper funksiyalar ─────────────────────────────────
async function addPost(data, delayMs = 0) {
  return postQueue.add('send-post', data, {
    delay: delayMs,
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
  });
}

async function addNotification(type, chatId, text) {
  return notifyQueue.add(type, { type, chatId, text }, {
    attempts: 2,
    backoff: { type: 'fixed', delay: 3000 },
  });
}

module.exports = { postQueue, notifyQueue, addPost, addNotification };
