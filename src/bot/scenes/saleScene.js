const { Scenes } = require('telegraf');
const db = require('../../db');
const { productListKeyboard, clientListKeyboard, paymentTypeKeyboard, confirmKeyboard, mainMenu } = require('../keyboards');

const saleScene = new Scenes.WizardScene(
  'sale',

  // Step 1: Mahsulot tanlash
  async (ctx) => {
    const products = await db.query('SELECT * FROM products WHERE is_active = true ORDER BY name');
    if (!products.rows.length) {
      await ctx.reply('❌ Mahsulotlar yo\'q. Avval mahsulot qo\'shing.');
      return ctx.scene.leave();
    }
    ctx.wizard.state.items = [];
    ctx.wizard.state.products = products.rows;
    await ctx.reply('📦 Qaysi mahsulotni tanlaysiz?', productListKeyboard(products.rows));
    return ctx.wizard.next();
  },

  // Step 2: Miqdor kiritish / Yana mahsulot / Yakunlash
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (text === '✅ Sotuv yakunlash') {
      if (!ctx.wizard.state.items.length) {
        return ctx.reply('❗ Kamida 1 ta mahsulot tanlang');
      }
      // Mijoz tanlash bosqichiga o'tish
      const clients = await db.query('SELECT * FROM clients ORDER BY full_name');
      ctx.wizard.state.clients = clients.rows;
      const list = clients.rows.map((c, i) => `${i + 1}. ${c.full_name} ${c.phone ? `(${c.phone})` : ''}`).join('\n');
      await ctx.reply(
        `👥 Mijozni tanlang yoki raqam kiriting:\n\n${list || 'Mijoz yo\'q'}`,
        clientListKeyboard(clients.rows)
      );
      return ctx.wizard.next();
    }

    // Mahsulot nomini topish
    const product = ctx.wizard.state.products.find((p) => p.name === text);
    if (!product) return ctx.reply('❗ Mahsulotni ro\'yxatdan tanlang');

    ctx.wizard.state.selectedProduct = product;
    await ctx.reply(`📦 *${product.name}*\n💰 Narxi: ${product.price.toLocaleString()} so'm\n\nNecha dona?`, {
      parse_mode: 'Markdown',
    });
    return ctx.wizard.next();
  },

  // Step 3: Miqdor kiritish
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    const qty = parseFloat(text);
    if (isNaN(qty) || qty <= 0) return ctx.reply('❗ To\'g\'ri miqdor kiriting');

    const product = ctx.wizard.state.selectedProduct;
    ctx.wizard.state.items.push({
      product_id: product.id,
      product_name: product.name,
      quantity: qty,
      price: parseFloat(product.price),
    });

    const total = ctx.wizard.state.items.reduce((s, i) => s + i.quantity * i.price, 0);
    const itemsList = ctx.wizard.state.items
      .map((i) => `• ${i.product_name}: ${i.quantity} × ${i.price.toLocaleString()} = ${(i.quantity * i.price).toLocaleString()}`)
      .join('\n');

    await ctx.reply(
      `✅ Qo'shildi!\n\n${itemsList}\n\n💰 Jami: *${total.toLocaleString()} so'm*\n\nYana mahsulot yoki yakunlash?`,
      { parse_mode: 'Markdown', ...productListKeyboard(ctx.wizard.state.products) }
    );
    ctx.wizard.selectStep(1);
  },

  // Step 4: Mijoz tanlash
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    if (text === '➕ Yangi mijoz') {
      await ctx.reply('👤 Yangi mijoz ismini kiriting:');
      ctx.wizard.state.addingClient = true;
      return;
    }

    if (ctx.wizard.state.addingClient) {
      const newClient = await db.query(
        'INSERT INTO clients (full_name) VALUES ($1) RETURNING *',
        [text]
      );
      ctx.wizard.state.client_id = newClient.rows[0].id;
      ctx.wizard.state.addingClient = false;
    } else {
      const match = ctx.wizard.state.clients.find(
        (c) => `👤 ${c.full_name}` === text
      );
      if (match) ctx.wizard.state.client_id = match.id;
      else ctx.wizard.state.client_id = null;
    }

    const total = ctx.wizard.state.items.reduce((s, i) => s + i.quantity * i.price, 0);
    await ctx.reply(
      `💳 To'lov turi?\n\n💰 Jami summa: *${total.toLocaleString()} so'm*`,
      { parse_mode: 'Markdown', ...paymentTypeKeyboard }
    );
    return ctx.wizard.next();
  },

  // Step 5: To'lov turi
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text === '❌ Bekor qilish') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    const total = ctx.wizard.state.items.reduce((s, i) => s + i.quantity * i.price, 0);
    let payment_type = 'cash';
    let paid_amount = total;

    if (text === '💵 Naqd') { payment_type = 'cash'; paid_amount = total; }
    else if (text === '💳 Plastik') { payment_type = 'card'; paid_amount = total; }
    else if (text === '🔴 Qarzga') { payment_type = 'debt'; paid_amount = 0; }
    else return ctx.reply('❗ To\'lov turini tanlang');

    ctx.wizard.state.payment_type = payment_type;
    ctx.wizard.state.paid_amount = paid_amount;

    const itemsList = ctx.wizard.state.items
      .map((i) => `• ${i.product_name}: ${i.quantity} × ${i.price.toLocaleString()}`)
      .join('\n');

    const emoji = { cash: '💵', card: '💳', debt: '🔴' };
    await ctx.reply(
      `📋 *Sotuv tasdiqlash*\n\n${itemsList}\n\n💰 Jami: *${total.toLocaleString()} so'm*\n${emoji[payment_type]} To'lov: ${text}\n\n✅ Tasdiqlaysizmi?`,
      { parse_mode: 'Markdown', ...confirmKeyboard }
    );
    return ctx.wizard.next();
  },

  // Step 6: Tasdiqlash
  async (ctx) => {
    if (!ctx.message?.text) return;
    const text = ctx.message.text;

    if (text !== '✅ Tasdiqlash') {
      await ctx.reply('🚫 Bekor qilindi', mainMenu);
      return ctx.scene.leave();
    }

    try {
      const { items, client_id, payment_type, paid_amount } = ctx.wizard.state;
      const total = items.reduce((s, i) => s + i.quantity * i.price, 0);
      const debt = Math.max(0, total - paid_amount);

      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        const sale = await client.query(
          'INSERT INTO sales (client_id, total_amount, paid_amount, debt_amount, payment_type) VALUES ($1,$2,$3,$4,$5) RETURNING *',
          [client_id || null, total, paid_amount, debt, payment_type]
        );
        for (const item of items) {
          await client.query(
            'INSERT INTO sale_items (sale_id, product_id, product_name, quantity, price, total) VALUES ($1,$2,$3,$4,$5,$6)',
            [sale.rows[0].id, item.product_id, item.product_name, item.quantity, item.price, item.quantity * item.price]
          );
        }
        if (client_id && debt > 0) {
          await client.query(
            'UPDATE clients SET total_debt = total_debt + $1 WHERE id = $2',
            [debt, client_id]
          );
        }
        await client.query('COMMIT');

        const msg = debt > 0
          ? `✅ Sotuv saqlandi!\n💰 Jami: ${total.toLocaleString()} so'm\n🔴 Qarz: ${debt.toLocaleString()} so'm`
          : `✅ Sotuv saqlandi!\n💰 Jami: ${total.toLocaleString()} so'm\n✅ To'liq to'landi`;

        await ctx.reply(msg, mainMenu);
      } finally {
        client.release();
      }
    } catch (err) {
      console.error(err);
      await ctx.reply('❌ Xatolik yuz berdi', mainMenu);
    }
    return ctx.scene.leave();
  }
);

module.exports = saleScene;
