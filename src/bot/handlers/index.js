const db = require('../../db');
const { mainMenu, cancelBtn } = require('../keyboards');

// /start va asosiy menyu
async function startHandler(ctx) {
  await ctx.reply(
    `🤖 *Savdo Bot*\nXush kelibsiz!\n\nQuyidagi amallardan birini tanlang:`,
    { parse_mode: 'Markdown', ...mainMenu }
  );
}

// 📦 Mahsulotlar
async function productsMenu(ctx) {
  const result = await db.query('SELECT * FROM products WHERE is_active = true ORDER BY name');
  if (!result.rows.length) {
    return ctx.reply('📦 Mahsulotlar yo\'q.\n/product_add - yangi mahsulot qo\'shish');
  }
  const list = result.rows
    .map((p, i) => `${i + 1}. *${p.name}* — ${parseFloat(p.price).toLocaleString()} so'm`)
    .join('\n');
  await ctx.reply(`📦 *Mahsulotlar ro'yxati:*\n\n${list}\n\n/product_add — qo'shish\n/product_del — o'chirish`, {
    parse_mode: 'Markdown',
  });
}

async function addProductStart(ctx) {
  await ctx.reply('📦 Yangi mahsulot nomini kiriting:', cancelBtn);
  ctx.session.addingProduct = 'name';
}

async function handleProductInput(ctx) {
  if (!ctx.session.addingProduct) return false;
  const text = ctx.message.text;

  if (text === '❌ Bekor qilish') {
    ctx.session.addingProduct = null;
    ctx.session.productData = null;
    await ctx.reply('Bekor qilindi', mainMenu);
    return true;
  }

  if (ctx.session.addingProduct === 'name') {
    ctx.session.productData = { name: text };
    ctx.session.addingProduct = 'price';
    await ctx.reply(`✅ Nom: ${text}\n\n💰 Narxini kiriting (so'm):`, cancelBtn);
    return true;
  }

  if (ctx.session.addingProduct === 'price') {
    const price = parseFloat(text.replace(/\s/g, ''));
    if (isNaN(price)) return ctx.reply('❗ Raqam kiriting') && true;

    const { name } = ctx.session.productData;
    await db.query('INSERT INTO products (name, price) VALUES ($1, $2)', [name, price]);
    ctx.session.addingProduct = null;
    ctx.session.productData = null;
    await ctx.reply(`✅ *${name}* qo'shildi — ${price.toLocaleString()} so'm`, {
      parse_mode: 'Markdown',
      ...mainMenu,
    });
    return true;
  }
  return false;
}

// 👥 Mijozlar
async function clientsMenu(ctx) {
  const result = await db.query('SELECT * FROM clients ORDER BY full_name');
  if (!result.rows.length) {
    return ctx.reply('👥 Mijozlar yo\'q.\n/client_add — yangi mijoz qo\'shish');
  }
  const list = result.rows
    .map((c, i) => `${i + 1}. *${c.full_name}* ${c.phone ? `— ${c.phone}` : ''} ${c.total_debt > 0 ? `🔴 ${parseFloat(c.total_debt).toLocaleString()} so'm` : ''}`)
    .join('\n');
  await ctx.reply(`👥 *Mijozlar:*\n\n${list}\n\n/client_add — qo'shish`, {
    parse_mode: 'Markdown',
  });
}

// 💸 Chiqim
async function expenseStart(ctx) {
  await ctx.reply('💸 Chiqim tavsifini kiriting:', cancelBtn);
  ctx.session.addingExpense = 'desc';
}

async function handleExpenseInput(ctx) {
  if (!ctx.session.addingExpense) return false;
  const text = ctx.message.text;

  if (text === '❌ Bekor qilish') {
    ctx.session.addingExpense = null;
    ctx.session.expenseData = null;
    await ctx.reply('Bekor qilindi', mainMenu);
    return true;
  }

  if (ctx.session.addingExpense === 'desc') {
    ctx.session.expenseData = { description: text };
    ctx.session.addingExpense = 'amount';
    await ctx.reply(`📝 Tavsif: ${text}\n\n💰 Summani kiriting:`, cancelBtn);
    return true;
  }

  if (ctx.session.addingExpense === 'amount') {
    const amount = parseFloat(text.replace(/\s/g, ''));
    if (isNaN(amount)) return ctx.reply('❗ Raqam kiriting') && true;

    const { description } = ctx.session.expenseData;
    await db.query('INSERT INTO expenses (description, amount) VALUES ($1, $2)', [description, amount]);
    ctx.session.addingExpense = null;
    ctx.session.expenseData = null;
    await ctx.reply(`✅ Chiqim saqlandi: *${description}* — ${amount.toLocaleString()} so'm`, {
      parse_mode: 'Markdown',
      ...mainMenu,
    });
    return true;
  }
  return false;
}

// 🔴 Qarzdorlar
async function debtsMenu(ctx) {
  const result = await db.query(
    'SELECT * FROM clients WHERE total_debt > 0 ORDER BY total_debt DESC'
  );
  if (!result.rows.length) {
    return ctx.reply('✅ Qarzdorlar yo\'q!', mainMenu);
  }
  const list = result.rows
    .map((c, i) => `${i + 1}. *${c.full_name}* — 🔴 ${parseFloat(c.total_debt).toLocaleString()} so'm`)
    .join('\n');

  const total = result.rows.reduce((s, c) => s + parseFloat(c.total_debt), 0);
  await ctx.reply(
    `🔴 *Qarzdorlar:*\n\n${list}\n\n💰 Jami qarz: *${total.toLocaleString()} so'm*\n\n/pay — to'lov qabul qilish`,
    { parse_mode: 'Markdown' }
  );
}

// 📊 Hisobot / Dashboard
async function dashboardMenu(ctx) {
  const today = new Date().toISOString().split('T')[0];
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString().split('T')[0];

  const [todaySales, totalDebt, monthExpenses] = await Promise.all([
    db.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(total_amount),0) as total FROM sales WHERE DATE(created_at) = $1`, [today]),
    db.query(`SELECT COALESCE(SUM(total_debt),0) as total FROM clients`),
    db.query(`SELECT COALESCE(SUM(amount),0) as total FROM expenses WHERE created_at >= $1`, [monthStart]),
  ]);

  const s = todaySales.rows[0];
  await ctx.reply(
    `📊 *Bugungi hisobot*\n\n` +
    `💰 Bugungi sotuv: *${parseFloat(s.total).toLocaleString()} so'm* (${s.cnt} ta)\n` +
    `🔴 Jami qarz: *${parseFloat(totalDebt.rows[0].total).toLocaleString()} so'm*\n` +
    `💸 Bu oylik chiqim: *${parseFloat(monthExpenses.rows[0].total).toLocaleString()} so'm*`,
    { parse_mode: 'Markdown', ...mainMenu }
  );
}

module.exports = {
  startHandler,
  productsMenu,
  addProductStart,
  handleProductInput,
  clientsMenu,
  expenseStart,
  handleExpenseInput,
  debtsMenu,
  dashboardMenu,
};
