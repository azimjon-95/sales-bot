const { Scenes, Markup } = require('telegraf');
const db = require('../../db');
const { resolveClient } = require('../../ai/clientResolver');
const { formatClientCard } = require('../../ai/formatter');
const { mainMenu } = require('../keyboards');

const clientCardScene = new Scenes.WizardScene(
  'client_card',

  // Step 1: Mijoz nomini so'rash
  async (ctx) => {
    const clients = await db.query('SELECT full_name FROM clients ORDER BY full_name LIMIT 20');
    const buttons = clients.rows.map((c) => [c.full_name]);
    buttons.push(['❌ Bekor qilish']);

    await ctx.reply(
      '👤 Mijoz ismini kiriting yoki tanlang:',
      Markup.keyboard(buttons).resize()
    );
    return ctx.wizard.next();
  },

  // Step 2: Kartani ko'rsatish
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    const client = await resolveClient(text);
    if (!client) {
      await ctx.reply('❓ Mijoz topilmadi. Qayta kiriting:');
      return;
    }

    const [salesRes, paymentsRes] = await Promise.all([
      db.query('SELECT * FROM sales WHERE client_id = $1 ORDER BY created_at DESC', [client.id]),
      db.query('SELECT * FROM debt_payments WHERE client_id = $1 ORDER BY created_at DESC LIMIT 10', [client.id]),
    ]);

    const card = formatClientCard(client, salesRes.rows, paymentsRes.rows);

    const actionKeyboard = Markup.inlineKeyboard([
      [Markup.button.callback('💸 Qarz to\'lash', `pay_debt:${client.id}`)],
      [Markup.button.callback('📋 Barcha xaridlar', `all_sales:${client.id}`)],
    ]);

    await ctx.reply(card, { parse_mode: 'Markdown', ...actionKeyboard });
    await ctx.reply('Asosiy menyu:', mainMenu);
    return ctx.scene.leave();
  }
);

module.exports = clientCardScene;
