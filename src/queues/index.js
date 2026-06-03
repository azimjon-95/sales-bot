const { Queue, Worker } = require('bullmq');
require('dotenv').config();

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

// Notification queue
const notificationQueue = new Queue('notifications', { connection });

// Notification worker
const notificationWorker = new Worker(
  'notifications',
  async (job) => {
    const { type, data } = job.data;
    console.log(`📨 [Queue] ${type}:`, data);
    // Bot instance keyinroq inject qilinadi
    if (global.botInstance && process.env.ADMIN_TELEGRAM_ID) {
      const adminId = process.env.ADMIN_TELEGRAM_ID;
      if (type === 'new_sale') {
        await global.botInstance.telegram.sendMessage(
          adminId,
          `🛒 Yangi sotuv: ${data.total?.toLocaleString()} so'm`
        );
      } else if (type === 'new_debt') {
        await global.botInstance.telegram.sendMessage(
          adminId,
          `🔴 Yangi qarz: ${data.client} — ${data.amount?.toLocaleString()} so'm`
        );
      }
    }
  },
  { connection }
);

notificationWorker.on('completed', (job) => {
  console.log(`✅ [Queue] job ${job.id} bajarildi`);
});
notificationWorker.on('failed', (job, err) => {
  console.error(`❌ [Queue] job ${job?.id} xato:`, err.message);
});

async function addNotification(type, data) {
  await notificationQueue.add(type, { type, data });
}

module.exports = { notificationQueue, addNotification };
