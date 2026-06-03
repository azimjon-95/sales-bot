require('dotenv').config();
const { Telegraf, Scenes, session } = require('telegraf');
const express = require('express');
const cors = require('cors');

const { createAdminIfNotExists } = require('./api/controllers/authController');
const routes = require('./api/routes');

// Scenes
const saleScene = require('./bot/scenes/saleScene');
const aiSaleScene = require('./bot/scenes/aiSaleScene');
const clientCardScene = require('./bot/scenes/clientCardScene');
const debtPayScene = require('./bot/scenes/debtPayScene');

// Handlers
const handlers = require('./bot/handlers');
const { mainMenu } = require('./bot/keyboards');
const { formatDebtList } = require('./ai/formatter');
const db = require('./db');

require('./queues');

// ─── Express API ───────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', routes);
app.get('/health', (_, res) => res.json({ status: 'ok' }));

// ─── Telegram Bot ──────────────────────────────────────
const bot = new Telegraf(process.env.BOT_TOKEN);
global.botInstance = bot;

const stage = new Scenes.Stage([saleScene, aiSaleScene, clientCardScene, debtPayScene]);
bot.use(session());
bot.use(stage.middleware());

// Callback querylar (inline tugmalar)
bot.action(/pay_debt:(\d+)/, async (ctx) => {
  await ctx.answerCbQuery();
  ctx.wizard?.state && (ctx.wizard.state.preloadClientId = ctx.match[1]);
  await ctx.scene.enter('debt_pay');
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

// ── Menyu tugmalari ────────────────────────────────────
bot.hears('🤖 AI Sotuv', (ctx) => ctx.scene.enter('ai_sale'));
bot.hears('💰 Sotuv qo\'shish', (ctx) => ctx.scene.enter('sale'));
bot.hears('📦 Mahsulotlar', handlers.productsMenu);
bot.hears('👥 Mijozlar', handlers.clientsMenu);
bot.hears('💸 Chiqim', handlers.expenseStart);
bot.hears('📊 Hisobot', handlers.dashboardMenu);
bot.hears('🃏 Mijoz kartasi', (ctx) => ctx.scene.enter('client_card'));
bot.hears('🔴 Qarzdorlar', async (ctx) => {
  const result = await db.query(
    'SELECT * FROM clients WHERE total_debt > 0 ORDER BY total_debt DESC'
  );
  const msg = formatDebtList(result.rows);
  await ctx.reply(msg, { parse_mode: 'Markdown' });
  if (result.rows.length) {
    await ctx.reply('💸 To\'lov qabul qilish:', mainMenu);
    // Inline to'lov tugmalari
    const { Markup } = require('telegraf');
    const btns = result.rows.slice(0, 5).map((c) =>
      [Markup.button.callback(`${c.full_name} — ${parseFloat(c.total_debt).toLocaleString()} so'm`, `pay_debt:${c.id}`)]
    );
    await ctx.reply('Mijozni tanlang:', Markup.inlineKeyboard(btns));
  }
});

// ── Oddiy matn input ───────────────────────────────────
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
  console.log('🤖 Bot ishga tushdi (2-bosqich: AI CRM)');
}

start().catch(console.error);

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
