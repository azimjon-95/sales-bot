const { Scenes, Markup } = require('telegraf');
const db = require('../../db');
const { mainMenu } = require('../keyboards');
const { generateProductPost } = require('../../ai/postGenerator');
const { addPost } = require('../../queues');
require('dotenv').config();

const CONTACT = process.env.OWNER_CONTACT || '@username';

const postScene = new Scenes.WizardScene(
  'post_scene',

  // Step 1: Amal tanlash
  async (ctx) => {
    const [groups, products] = await Promise.all([
      db.query('SELECT COUNT(*) FROM tg_groups WHERE is_active=true'),
      db.query('SELECT COUNT(*) FROM products WHERE is_active=true'),
    ]);
    const gc = groups.rows[0].count;
    const pc = products.rows[0].count;

    await ctx.reply(
      `📤 *Post yuborish*\n\n🟢 Aktiv guruhlar: *${gc} ta*\n📦 Mahsulotlar: *${pc} ta*\n\nNima qilasiz?`,
      {
        parse_mode: 'Markdown',
        ...Markup.keyboard([
          ['🤖 AI Post (mahsulotdan)', '✏️ O\'zim yozaman'],
          ['📋 Guruh tanlash', '❌ Bekor qilish'],
        ]).resize(),
      }
    );
    return ctx.wizard.next();
  },

  // Step 2: Yo'nalish
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (text === '🤖 AI Post (mahsulotdan)') {
      // Mahsulotlar ro'yxati
      const products = await db.query(
        'SELECT * FROM products WHERE is_active=true ORDER BY name'
      );
      if (!products.rows.length) {
        await ctx.reply('❌ Mahsulotlar yo\'q. Avval qo\'shing.', mainMenu);
        return ctx.scene.leave();
      }
      const btns = products.rows.map((p) => [`📦 ${p.name} — ${parseFloat(p.price).toLocaleString()} so'm`]);
      btns.push(['❌ Bekor qilish']);
      ctx.wizard.state.mode = 'ai';
      ctx.wizard.state.products = products.rows;
      await ctx.reply('Qaysi mahsulot uchun post?', Markup.keyboard(btns).resize());
      return ctx.wizard.next();
    }

    if (text === '✏️ O\'zim yozaman') {
      ctx.wizard.state.mode = 'manual';
      await ctx.reply(
        'Post matnini yozing (Markdown qo\'llab-quvvatlanadi):\n\n_Misol:_\n`🛍️ *Krem* — 50,000 so\'m\n📞 Buyurtma: @sizning_username`',
        { parse_mode: 'Markdown', ...Markup.keyboard([['❌ Bekor qilish']]).resize() }
      );
      return ctx.wizard.next();
    }

    if (text === '📋 Guruh tanlash') {
      await ctx.scene.enter('group_manager');
      return;
    }
  },

  // Step 3a: AI — mahsulot tanlandi | Manual — matn kiritildi
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;
    const { mode, products } = ctx.wizard.state;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (mode === 'ai') {
      const productName = text.replace('📦 ', '').split(' — ')[0];
      const product = products.find((p) => p.name === productName);
      if (!product) {
        await ctx.reply('❗ Mahsulotni ro\'yxatdan tanlang');
        return;
      }

      await ctx.reply('⏳ Post yaratilmoqda...');
      try {
        const { text: postText } = await generateProductPost(product.id, CONTACT);
        ctx.wizard.state.postText = postText;
        ctx.wizard.state.photoUrl = null;

        await ctx.reply(
          `📝 *Yaratilgan post:*\n\n${postText}\n\n─────────────────\nRasm qo'shasizmi?`,
          {
            parse_mode: 'Markdown',
            ...Markup.keyboard([
              ['📸 Rasm qo\'shish', '✅ Shu holda yuborish'],
              ['❌ Bekor qilish'],
            ]).resize(),
          }
        );
        return ctx.wizard.next();
      } catch (err) {
        await ctx.reply(`❌ Xato: ${err.message}`, mainMenu);
        return ctx.scene.leave();
      }
    }

    if (mode === 'manual') {
      ctx.wizard.state.postText = text;
      ctx.wizard.state.photoUrl = null;

      await ctx.reply(
        'Rasm qo\'shasizmi?',
        Markup.keyboard([
          ['📸 Rasm qo\'shish', '✅ Shu holda yuborish'],
          ['❌ Bekor qilish'],
        ]).resize()
      );
      return ctx.wizard.next();
    }
  },

  // Step 4: Rasm yoki yuborish
  async (ctx) => {
    const text = ctx.message?.text;
    const photo = ctx.message?.photo;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (photo) {
      // Eng katta rasmni olish
      const fileId = photo[photo.length - 1].file_id;
      ctx.wizard.state.photoFileId = fileId;
      await ctx.reply(
        '✅ Rasm qabul qilindi!\n\nNow yuborilsinmi?',
        Markup.keyboard([
          ['✅ Yuborish', '❌ Bekor qilish'],
        ]).resize()
      );
      return ctx.wizard.next();
    }

    if (text === '📸 Rasm qo\'shish') {
      await ctx.reply(
        '📸 Rasmni yuboring:',
        Markup.keyboard([['❌ Bekor qilish']]).resize()
      );
      return;
    }

    if (text === '✅ Shu holda yuborish') {
      // Rasimsiz yuborish
      ctx.wizard.state.photoFileId = null;
      return sendToGroups(ctx);
    }
  },

  // Step 5: Tasdiqlash va yuborish
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (text === '✅ Yuborish') {
      return sendToGroups(ctx);
    }
  }
);

async function sendToGroups(ctx) {
  const { postText, photoFileId } = ctx.wizard.state;
  const groups = await db.query('SELECT * FROM tg_groups WHERE is_active=true');

  if (!groups.rows.length) {
    await ctx.reply('❌ Aktiv guruh yo\'q. Avval guruh qo\'shing.', mainMenu);
    return ctx.scene.leave();
  }

  await ctx.reply(`📤 ${groups.rows.length} ta guruhga yuborilmoqda...`);

  const spRes = await db.query(
    `INSERT INTO scheduled_posts (group_ids, cron_time, status, send_at)
     VALUES ($1, 'manual', 'sending', NOW()) RETURNING id`,
    [groups.rows.map((g) => g.id)]
  );
  const scheduledPostId = spRes.rows[0].id;

  let sent = 0;
  for (let i = 0; i < groups.rows.length; i++) {
    const group = groups.rows[i];
    try {
      if (photoFileId) {
        await ctx.telegram.sendPhoto(group.chat_id, photoFileId, {
          caption: postText,
          parse_mode: 'Markdown',
        });
      } else {
        await ctx.telegram.sendMessage(group.chat_id, postText, {
          parse_mode: 'Markdown',
        });
      }
      sent++;
      await db.query(
        `INSERT INTO post_logs (scheduled_post_id, group_id, status)
         VALUES ($1, $2, 'sent')`,
        [scheduledPostId, group.id]
      );
      // Guruhlar orasida kichik pauza
      if (i < groups.rows.length - 1) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    } catch (err) {
      await db.query(
        `INSERT INTO post_logs (scheduled_post_id, group_id, status, error)
         VALUES ($1, $2, 'failed', $3)`,
        [scheduledPostId, group.id, err.message]
      );
    }
  }

  await db.query(
    `UPDATE scheduled_posts SET status='sent', sent_at=NOW() WHERE id=$1`,
    [scheduledPostId]
  );

  await ctx.reply(
    `✅ Yuborildi: *${sent}/${groups.rows.length}* guruh\n🆔 Post #${scheduledPostId}`,
    { parse_mode: 'Markdown', ...mainMenu }
  );
  return ctx.scene.leave();
}

module.exports = postScene;
