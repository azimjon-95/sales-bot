const { Scenes, Markup } = require('telegraf');
const { parseOrder } = require('../../ai/parser');
const { resolveClient } = require('../../ai/clientResolver');
const { processTextSale } = require('../../ai/saleProcessor');
const { formatParsedPreview, formatSaleResult } = require('../../ai/formatter');
const { mainMenu } = require('../keyboards');

const paymentKeyboard = Markup.keyboard([
  ['💵 Naqd', '💳 Plastik'],
  ['🔴 Qarzga', '✏️ Tahrirlash'],
  ['❌ Bekor qilish'],
]).resize();

const aiSaleScene = new Scenes.WizardScene(
  'ai_sale',

  // ── Step 1: Matn qabul qilish ─────────────────────────
  async (ctx) => {
    await ctx.reply(
      '🤖 *AI Sotuv*\n\nOddiy matn yozing:\n\n' +
      '_Misollar:_\n' +
      '`Aziza 2 krem 50000`\n' +
      '`Aziza 2 ta krem 50000 va 1 pomada 20000`\n' +
      '`Aziza pomada` ← narx katalogdan\n\n' +
      '❌ Bekor qilish uchun /cancel',
      { parse_mode: 'Markdown', ...Markup.removeKeyboard() }
    );
    return ctx.wizard.next();
  },

  // ── Step 2: Parse va preview ──────────────────────────
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text.trim();

    if (text === '/cancel' || text === '❌ Bekor qilish') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    await ctx.reply('⏳ Tahlil qilinmoqda...');

    try {
      const parsed = await parseOrder(text);

      if (!parsed || !parsed.items.length) {
        await ctx.reply(
          '❓ Matndan mahsulot aniqlanmadi.\n\nQaytadan urinib ko\'ring:\n`Aziza 2 krem 50000`',
          { parse_mode: 'Markdown' }
        );
        return; // Step 2 da qoladi
      }

      const client = parsed.clientName
        ? await resolveClient(parsed.clientName)
        : null;

      // Session ga saqlash
      ctx.wizard.state.parsed = parsed;
      ctx.wizard.state.client = client;
      ctx.wizard.state.rawText = text;

      const preview = formatParsedPreview(parsed, client);
      await ctx.reply(
        `${preview}\n\n💳 *To'lov turini tanlang:*`,
        { parse_mode: 'Markdown', ...paymentKeyboard }
      );

      return ctx.wizard.next();
    } catch (err) {
      console.error('[aiSaleScene] parse error:', err);
      await ctx.reply('❌ Tahlilda xatolik. Qayta urinib ko\'ring.');
    }
  },

  // ── Step 3: To'lov turi tanlash ───────────────────────
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish' || text === '/cancel') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (text === '✏️ Tahrirlash') {
      await ctx.reply(
        '✏️ Matnni qaytadan yozing:',
        { ...Markup.removeKeyboard() }
      );
      ctx.wizard.selectStep(1);
      return;
    }

    const payMap = {
      '💵 Naqd': 'cash',
      '💳 Plastik': 'card',
      '🔴 Qarzga': 'debt',
    };

    const paymentType = payMap[text];
    if (!paymentType) return ctx.reply('❗ To\'lov turini tanlang', paymentKeyboard);

    await ctx.reply('💾 Saqlanmoqda...');

    const result = await processTextSale(ctx.wizard.state.rawText, paymentType);

    if (!result.success) {
      await ctx.reply(`❌ ${result.error}`, mainMenu);
      return ctx.scene.leave();
    }

    const msg = formatSaleResult(result);
    await ctx.reply(msg, { parse_mode: 'Markdown', ...mainMenu });
    return ctx.scene.leave();
  }
);

// /cancel buyrug'ini qo'llab-quvvatlash
aiSaleScene.command('cancel', async (ctx) => {
  await ctx.reply('🚫 Bekor qilindi', mainMenu);
  return ctx.scene.leave();
});

module.exports = aiSaleScene;
