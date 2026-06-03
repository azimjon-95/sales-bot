require('dotenv').config();
const { Telegraf, Scenes, session } = require('telegraf');
const express = require('express');
const cors = require('cors');

const { createAdminIfNotExists } = require('./api/controllers/authController');
const routes = require('./api/routes');
const saleScene = require('./bot/scenes/saleScene');
const handlers = require('./bot/handlers');
const { mainMenu } = require('./bot/keyboards');

require('./queues'); // BullMQ worker ishga tushirish

// ─── Express API ───────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', routes);
app.get('/health', (_, res) => res.json({ status: 'ok' }));

// ─── Telegram Bot ──────────────────────────────────────
const bot = new Telegraf(process.env.BOT_TOKEN);
global.botInstance = bot;

const stage = new Scenes.Stage([saleScene]);
bot.use(session());
bot.use(stage.middleware());

// Buyruqlar
bot.start(handlers.startHandler);
bot.command('products', handlers.productsMenu);
bot.command('product_add', handlers.addProductStart);
bot.command('clients', handlers.clientsMenu);
bot.command('expense', handlers.expenseStart);
bot.command('debts', handlers.debtsMenu);
bot.command('report', handlers.dashboardMenu);

// Menyu tugmalari
bot.hears('💰 Sotuv qo\'shish', (ctx) => ctx.scene.enter('sale'));
bot.hears('📦 Mahsulotlar', handlers.productsMenu);
bot.hears('👥 Mijozlar', handlers.clientsMenu);
bot.hears('💸 Chiqim', handlers.expenseStart);
bot.hears('📊 Hisobot', handlers.dashboardMenu);
bot.hears('🔴 Qarzdorlar', handlers.debtsMenu);

// Oddiy matn input handlerlar (mahsulot/chiqim qo'shish)
bot.on('text', async (ctx, next) => {
  const handled =
    (await handlers.handleProductInput(ctx)) ||
    (await handlers.handleExpenseInput(ctx));
  if (!handled) return next();
});

bot.catch((err, ctx) => {
  console.error(`Bot xatosi [${ctx.updateType}]:`, err);
  ctx.reply('❌ Xatolik yuz berdi. Qayta urinib ko\'ring.', mainMenu).catch(() => {});
});

// ─── Start ─────────────────────────────────────────────
async function start() {
  await createAdminIfNotExists();

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 API: http://localhost:${PORT}/api`);
  });

  await bot.launch();
  console.log('🤖 Bot ishga tushdi');
}

start().catch(console.error);

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
