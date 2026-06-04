const { Markup } = require('telegraf');

const mainMenu = Markup.keyboard([
  ['🤖 AI Sotuv', '💰 Sotuv qo\'shish'],
  ['📦 Mahsulotlar', '👥 Mijozlar'],
  ['💸 Chiqim', '🔴 Qarzdorlar'],
  ['📊 Hisobot', '🃏 Mijoz kartasi'],
  ['📢 Post yuborish', '⚙️ Guruhlar'],
]).resize();

const cancelBtn = Markup.keyboard([['❌ Bekor qilish']]).resize();

const paymentTypeKeyboard = Markup.keyboard([
  ['💵 Naqd', '💳 Plastik'],
  ['🔴 Qarzga', '❌ Bekor qilish'],
]).resize();

const confirmKeyboard = Markup.keyboard([
  ['✅ Tasdiqlash', '❌ Bekor qilish'],
]).resize();

function productListKeyboard(products) {
  const rows = [];
  for (let i = 0; i < products.length; i += 2) {
    const row = [products[i].name];
    if (products[i + 1]) row.push(products[i + 1].name);
    rows.push(row);
  }
  rows.push(['✅ Sotuv yakunlash', '❌ Bekor qilish']);
  return Markup.keyboard(rows).resize();
}

function clientListKeyboard(clients) {
  const rows = clients.map((c) => [`👤 ${c.full_name}`]);
  rows.push(['➕ Yangi mijoz', '❌ Bekor qilish']);
  return Markup.keyboard(rows).resize();
}

module.exports = {
  mainMenu,
  cancelBtn,
  paymentTypeKeyboard,
  confirmKeyboard,
  productListKeyboard,
  clientListKeyboard,
};
