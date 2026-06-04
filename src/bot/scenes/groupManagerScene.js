const { Scenes, Markup } = require('telegraf');
const db = require('../../db');
const { mainMenu } = require('../keyboards');

/**
 * Guruh qo'shish scene
 * Foydalanuvchi botni guruhga admin qilgandan so'ng
 * /addgroup buyrug'ini guruhda yozadi
 */
const groupManagerScene = new Scenes.WizardScene(
  'group_manager',

  // Step 1: Ko'rsatma
  async (ctx) => {
    const groups = await db.query(
      'SELECT * FROM tg_groups WHERE is_active = true ORDER BY added_at DESC'
    );

    let msg = '📢 *Guruhlar boshqaruvi*\n\n';

    if (groups.rows.length) {
      msg += '*Qo\'shilgan guruhlar:*\n';
      groups.rows.forEach((g, i) => {
        msg += `${i + 1}. ${g.title || 'Nomsiz'} \`${g.chat_id}\`\n`;
      });
      msg += '\n';
    } else {
      msg += '❌ Hali guruh qo\'shilmagan\n\n';
    }

    msg += '*Guruh qo\'shish uchun:*\n';
    msg += '1. Botni guruhga qo\'shing\n';
    msg += '2. Botni admin qiling\n';
    msg += '3. Guruhda /addgroup yozing\n\n';
    msg += 'Yoki guruh Chat ID sini kiriting:';

    const keyboard = Markup.keyboard([
      ['📋 Guruhlar ro\'yxati', '🗑 Guruh o\'chirish'],
      ['📤 Test post yuborish'],
      ['❌ Yopish'],
    ]).resize();

    await ctx.reply(msg, { parse_mode: 'Markdown', ...keyboard });
    return ctx.wizard.next();
  },

  // Step 2: Amal tanlash
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Yopish') {
      await ctx.reply('Yopildi', mainMenu);
      return ctx.scene.leave();
    }

    if (text === '📋 Guruhlar ro\'yxati') {
      const groups = await db.query(
        'SELECT * FROM tg_groups ORDER BY is_active DESC, added_at DESC'
      );
      if (!groups.rows.length) {
        await ctx.reply('❌ Guruhlar yo\'q');
        return;
      }
      const list = groups.rows.map((g, i) =>
        `${i + 1}. ${g.is_active ? '🟢' : '🔴'} *${g.title || 'Nomsiz'}*\n   ID: \`${g.chat_id}\`\n   Kategoriya: ${g.category}`
      ).join('\n\n');
      await ctx.reply(list, { parse_mode: 'Markdown' });
      return;
    }

    if (text === '🗑 Guruh o\'chirish') {
      await ctx.reply('Chat ID ni kiriting (masalan: -1001234567890):');
      ctx.wizard.state.action = 'delete';
      return ctx.wizard.next();
    }

    if (text === '📤 Test post yuborish') {
      await ctx.reply('Qaysi guruh Chat ID ga test post yuboramiz?');
      ctx.wizard.state.action = 'test';
      return ctx.wizard.next();
    }

    // Chat ID kiritilgan bo'lsa
    const chatId = parseInt(text);
    if (!isNaN(chatId)) {
      ctx.wizard.state.action = 'add';
      ctx.wizard.state.chatId = chatId;
      await ctx.reply('Kategoriya nomini kiriting (masalan: asosiy, savdo, reklama):');
      return ctx.wizard.next();
    }

    await ctx.reply('❗ Tugmadan tanlang yoki Chat ID kiriting');
  },

  // Step 3: Amal bajarish
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;
    const { action } = ctx.wizard.state;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (action === 'add') {
      const { chatId } = ctx.wizard.state;
      const category = text.trim() || 'asosiy';

      try {
        // Bot guruhda borligini tekshirish
        const chat = await ctx.telegram.getChat(chatId);
        await db.query(
          `INSERT INTO tg_groups (chat_id, title, category)
           VALUES ($1, $2, $3)
           ON CONFLICT (chat_id) DO UPDATE SET title=$2, category=$3, is_active=true`,
          [chatId, chat.title || 'Nomsiz', category]
        );
        await ctx.reply(
          `✅ Guruh qo'shildi!\n\n📢 *${chat.title}*\nKategoriya: ${category}`,
          { parse_mode: 'Markdown', ...mainMenu }
        );
      } catch (err) {
        await ctx.reply(
          `❌ Xato: ${err.message}\n\nBot guruhda admin emasmi?`,
          mainMenu
        );
      }
      return ctx.scene.leave();
    }

    if (action === 'delete') {
      const chatId = parseInt(text);
      if (isNaN(chatId)) {
        await ctx.reply('❗ To\'g\'ri Chat ID kiriting');
        return;
      }
      await db.query(
        'UPDATE tg_groups SET is_active = false WHERE chat_id = $1',
        [chatId]
      );
      await ctx.reply('✅ Guruh o\'chirildi', mainMenu);
      return ctx.scene.leave();
    }

    if (action === 'test') {
      const chatId = parseInt(text);
      if (isNaN(chatId)) {
        await ctx.reply('❗ To\'g\'ri Chat ID kiriting');
        return;
      }
      try {
        const { addPost } = require('../../queues');
        await addPost({
          chatId,
          text: '🤖 *Test xabar*\n\nBot muvaffaqiyatli ulandi! ✅\nAvtomatik postlar shu yerga keladi.',
        });
        await ctx.reply('✅ Test xabar yuborildi!', mainMenu);
      } catch (err) {
        await ctx.reply(`❌ Xato: ${err.message}`, mainMenu);
      }
      return ctx.scene.leave();
    }
  }
);

module.exports = groupManagerScene;
