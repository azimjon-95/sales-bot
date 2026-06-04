require('dotenv').config();
const { Telegraf, Scenes, session } = require('telegraf');
const express = require('express');
const cors = require('cors');

const { createAdminIfNotExists } = require('./api/controllers/authController');
const routes = require('./api/routes');

// Scenes — 1-bosqich
const saleScene = require('./bot/scenes/saleScene');
// Scenes — 2-bosqich
const aiSaleScene = require('./bot/scenes/aiSaleScene');
const clientCardScene = require('./bot/scenes/clientCardScene');
const debtPayScene = require('./bot/scenes/debtPayScene');
// Scenes — 3-bosqich
const groupManagerScene = require('./bot/scenes/groupManagerScene');
const postScene = require('./bot/scenes/postScene');

const handlers = require('./bot/handlers');
const { mainMenu } = require('./bot/keyboards');
const { formatDebtList } = require('./ai/formatter');
const { startScheduler } = require('./scheduler');
const db = require('./db');

require('./queues');

// ─── Express API ───────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', routes);
app.get('/health', (_, res) => res.json({ status: 'ok', version: '3.0.0' }));

// ─── Telegram Bot ──────────────────────────────────────
const bot = new Telegraf(process.env.BOT_TOKEN);
global.botInstance = bot;

const stage = new Scenes.Stage([
  saleScene,
  aiSaleScene,
  clientCardScene,
  debtPayScene,
  groupManagerScene,
  postScene,
]);

bot.use(session());
bot.use(stage.middleware());

// ── Callback querylar ──────────────────────────────────
bot.action(/pay_debt:(\d+)/, async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.scene.enter('debt_pay');
});

// Guruh qo'shish — guruhda /addgroup yozilganda
bot.command('addgroup', async (ctx) => {
  if (ctx.chat.type === 'private') {
    return ctx.reply('❗ Bu buyruqni guruhda yozing');
  }
  const chatId = ctx.chat.id;
  const title = ctx.chat.title;
  try {
    await db.query(
      `INSERT INTO tg_groups (chat_id, title)
       VALUES ($1, $2)
       ON CONFLICT (chat_id) DO UPDATE SET title=$2, is_active=true`,
      [chatId, title]
    );
    await ctx.reply(`✅ *${title}* guruh qo'shildi!\n\nEndi avtomatik postlar shu yerga keladi. 🚀`, {
      parse_mode: 'Markdown',
    });
    // Admin ga xabar
    const adminId = process.env.ADMIN_TELEGRAM_ID;
    if (adminId) {
      await bot.telegram.sendMessage(
        adminId,
        `📢 Yangi guruh qo'shildi!\n*${title}*\nID: \`${chatId}\``,
        { parse_mode: 'Markdown' }
      );
    }
  } catch (err) {
    await ctx.reply('❌ Xato: ' + err.message);
  }
});

// ── Buyruqlar ──────────────────────────────────────────
bot.start(handlers.startHandler);
bot.command('cancel', (ctx) => ctx.reply('🚫 Bekor qilindi', mainMenu));
bot.command('products', handlers.productsMenu);
bot.command('product_add', handlers.addProductStart);
bot.command('clients', handlers.clientsMenu);
bot.command('expense', handlers.expenseStart);
bot.command('debts', handlers.debtsMenu);
bot.command('report', handlers.dashboardMenu);
bot.command('ai', (ctx) => ctx.scene.enter('ai_sale'));
bot.command('post', (ctx) => ctx.scene.enter('post_scene'));
bot.command('groups', (ctx) => ctx.scene.enter('group_manager'));

// ── Menyu tugmalari ────────────────────────────────────
bot.hears('🤖 AI Sotuv',       (ctx) => ctx.scene.enter('ai_sale'));
bot.hears('💰 Sotuv qo\'shish', (ctx) => ctx.scene.enter('sale'));
bot.hears('📦 Mahsulotlar',    handlers.productsMenu);
bot.hears('👥 Mijozlar',       handlers.clientsMenu);
bot.hears('💸 Chiqim',         handlers.expenseStart);
bot.hears('📊 Hisobot',        handlers.dashboardMenu);
bot.hears('🃏 Mijoz kartasi',  (ctx) => ctx.scene.enter('client_card'));
bot.hears('📢 Post yuborish',  (ctx) => ctx.scene.enter('post_scene'));
bot.hears('⚙️ Guruhlar',       (ctx) => ctx.scene.enter('group_manager'));

bot.hears('🔴 Qarzdorlar', async (ctx) => {
  const result = await db.query(
    'SELECT * FROM clients WHERE total_debt > 0 ORDER BY total_debt DESC'
  );
  const msg = formatDebtList(result.rows);
  await ctx.reply(msg, { parse_mode: 'Markdown' });

  if (result.rows.length) {
    const { Markup } = require('telegraf');
    const btns = result.rows.slice(0, 8).map((c) => [
      Markup.button.callback(
        `${c.full_name} — ${parseFloat(c.total_debt).toLocaleString()} so'm`,
        `pay_debt:${c.id}`
      ),
    ]);
    await ctx.reply('💸 To\'lov qabul qilish:', Markup.inlineKeyboard(btns));
  }
});

// ── Matn input handlerlar ──────────────────────────────
bot.on('text', async (ctx, next) => {
  const handled =
    (await handlers.handleProductInput(ctx)) ||
    (await handlers.handleExpenseInput(ctx));
  if (!handled) return next();
});

bot.catch((err, ctx) => {
  console.error(`[Bot Error] ${ctx.updateType}:`, err.message);
  ctx.reply('❌ Xatolik yuz berdi. /start bosing.', mainMenu).catch(() => {});
});

// ─── Start ─────────────────────────────────────────────
async function start() {
  await createAdminIfNotExists();

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 API: http://localhost:${PORT}/api`);
  });

  await bot.launch();
  console.log('🤖 Bot ishga tushdi — v3.0.0 (AI CRM + Auto Post)');

  // Scheduler ishga tushirish
  startScheduler();
}

start().catch(console.error);

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
