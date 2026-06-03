const { Scenes, Markup } = require('telegraf');
const db = require('../../db');
const { resolveClient } = require('../../ai/clientResolver');
const { mainMenu } = require('../keyboards');

const debtPayScene = new Scenes.WizardScene(
  'debt_pay',

  // Step 1: Qarzdorlar ro'yxati
  async (ctx) => {
    const debtors = await db.query(
      'SELECT * FROM clients WHERE total_debt > 0 ORDER BY total_debt DESC'
    );

    if (!debtors.rows.length) {
      await ctx.reply('✅ Qarzdorlar yo\'q!', mainMenu);
      return ctx.scene.leave();
    }

    ctx.wizard.state.debtors = debtors.rows;
    const buttons = debtors.rows.map((c) => [
      `${c.full_name} — ${parseFloat(c.total_debt).toLocaleString()} so'm`
    ]);
    buttons.push(['❌ Bekor qilish']);

    const total = debtors.rows.reduce((s, c) => s + parseFloat(c.total_debt), 0);
    await ctx.reply(
      `🔴 *Qarzdorlar* (${debtors.rows.length} ta)\n💰 Jami: *${total.toLocaleString()} so'm*\n\nMijozni tanlang:`,
      { parse_mode: 'Markdown', ...Markup.keyboard(buttons).resize() }
    );
    return ctx.wizard.next();
  },

  // Step 2: Mijoz tanlash va summa so'rash
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    // "Aziza — 150 000 so'm" formatidan ismni ajratish
    const clientName = text.split(' —')[0].trim();
    const client = await resolveClient(clientName);

    if (!client || parseFloat(client.total_debt) <= 0) {
      await ctx.reply('❓ Topilmadi. Qayta tanlang:');
      return;
    }

    ctx.wizard.state.client = client;
    const debt = parseFloat(client.total_debt);

    const quickButtons = [
      [
        `${(debt / 2).toLocaleString()} so'm`,
        `${debt.toLocaleString()} so'm`,
      ],
      ['❌ Bekor qilish'],
    ];

    await ctx.reply(
      `👤 *${client.full_name}*\n🔴 Qarz: *${debt.toLocaleString()} so'm*\n\nTo'lov summasini kiriting yoki tanlang:`,
      { parse_mode: 'Markdown', ...Markup.keyboard(quickButtons).resize() }
    );
    return ctx.wizard.next();
  },

  // Step 3: Summani qabul qilish
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    const amount = parseFloat(text.replace(/[^\d.]/g, ''));
    if (isNaN(amount) || amount <= 0) {
      await ctx.reply('❗ To\'g\'ri summa kiriting (masalan: 50000):');
      return;
    }

    const { client } = ctx.wizard.state;
    const debt = parseFloat(client.total_debt);

    if (amount > debt) {
      await ctx.reply(`❗ Qarzdan ko'p kiritildi. Maksimum: ${debt.toLocaleString()} so'm`);
      return;
    }

    // To'lovni saqlash
    const conn = await db.pool.connect();
    try {
      await conn.query('BEGIN');

      await conn.query(
        'INSERT INTO debt_payments (client_id, amount, notes) VALUES ($1, $2, $3)',
        [client.id, amount, `Bot orqali qabul qilindi`]
      );

      await conn.query(
        'UPDATE clients SET total_debt = GREATEST(0, total_debt - $1), updated_at = NOW() WHERE id = $2',
        [amount, client.id]
      );

      await conn.query('COMMIT');

      const remaining = Math.max(0, debt - amount);
      const msg = remaining > 0
        ? `✅ *${amount.toLocaleString()} so'm* qabul qilindi\n\n👤 ${client.full_name}\n🔴 Qolgan qarz: *${remaining.toLocaleString()} so'm*`
        : `✅ *${amount.toLocaleString()} so'm* qabul qilindi\n\n👤 ${client.full_name}\n✅ Qarz to'liq yopildi!`;

      await ctx.reply(msg, { parse_mode: 'Markdown', ...mainMenu });
    } catch (err) {
      await conn.query('ROLLBACK');
      await ctx.reply('❌ Xatolik: ' + err.message, mainMenu);
    } finally {
      conn.release();
    }

    return ctx.scene.leave();
  }
);

module.exports = debtPayScene;
