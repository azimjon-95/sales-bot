const db = require('../db');

/**
 * AI Post Generator — mahsulotdan reklama posti yaratadi
 * Tashqi AI API siz, ichki shablon + dinamik ma'lumotlar bilan
 */

const TEMPLATES = [
  {
    id: 1,
    body: `🛍️ *{name}*\n\n✨ Sifatli mahsulot, arzon narxda!\n💰 Narxi: *{price} so'm*\n📦 Mavjud: {stock} dona\n\n{cta}`,
  },
  {
    id: 2,
    body: `🔥 *YANGI MAHSULOT!*\n\n📦 {name}\n💎 Premium sifat\n💰 Atigi *{price} so'm*\n\n{cta}`,
  },
  {
    id: 3,
    body: `⚡️ *Bugungi taklif:*\n\n🛒 {name}\n💰 Narx: *{price} so'm*\n✅ Sifat kafolati bilan\n\n{cta}`,
  },
  {
    id: 4,
    body: `💫 *{name}* — sizning tanlovi!\n\n🌟 Eng yaxshi sifat\n💰 *{price} so'm* dan boshlab\n📞 Buyurtma uchun murojaat qiling\n\n{cta}`,
  },
];

const HASHTAGS = [
  '#savdo #mahsulot #sifat #arzon',
  '#yangi #taklif #chegirma #buyurtma',
  '#sifatlimahsulot #uzb #toshkent',
  '#ulgurji #chakana #dokon',
];

const CTA_TEMPLATES = [
  '📞 Buyurtma: {contact}\n🚀 Tez yetkazib beramiz!',
  '✍️ Buyurtma uchun yozing: {contact}\n⏰ Kun davomida ishlаymiz!',
  '📲 Bog\'lanish: {contact}\n✅ Kafolat beramiz!',
  '🛒 Buyurtma berish: {contact}\n🎁 Birinchi xaridda chegirma!',
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function fillTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? '');
}

/**
 * Mahsulot ID bo'yicha post yaratish
 */
async function generateProductPost(productId, contact = '@sizning_username') {
  const res = await db.query('SELECT * FROM products WHERE id = $1', [productId]);
  const product = res.rows[0];
  if (!product) throw new Error('Mahsulot topilmadi');

  const template = pickRandom(TEMPLATES);
  const ctaTemplate = pickRandom(CTA_TEMPLATES);
  const hashtags = pickRandom(HASHTAGS);

  const cta = fillTemplate(ctaTemplate, { contact });
  const body = fillTemplate(template.body, {
    name: product.name,
    price: parseFloat(product.price).toLocaleString('uz-UZ'),
    stock: product.stock || '∞',
    cta,
  });

  return {
    product,
    text: body + '\n\n' + hashtags,
    hashtags,
    cta,
  };
}

/**
 * Barcha aktiv mahsulotlardan navbat bilan post yaratish
 */
async function generateNextProductPost(contact) {
  // Eng kam post yuborilgan mahsulotni tanlash
  const res = await db.query(`
    SELECT p.*, COUNT(pl.id) as post_count
    FROM products p
    LEFT JOIN post_logs pl ON pl.scheduled_post_id IS NOT NULL
    WHERE p.is_active = true
    GROUP BY p.id
    ORDER BY post_count ASC, RANDOM()
    LIMIT 1
  `);

  if (!res.rows[0]) throw new Error('Aktiv mahsulot yo\'q');
  return generateProductPost(res.rows[0].id, contact);
}

/**
 * Qarz eslatma xabari
 */
function generateDebtReminder(client) {
  const templates = [
    `👋 Salom, *${client.full_name}*!\n\nEslatma: sizda *${parseFloat(client.total_debt).toLocaleString()} so'm* qarz mavjud.\n\nIltimos, qulay vaqtda to'lab keting. 🙏`,
    `📌 *${client.full_name}*, sizning qarzingiz: *${parseFloat(client.total_debt).toLocaleString()} so'm*\n\nBog'lanish uchun javob yozing. ✅`,
  ];
  return pickRandom(templates);
}

module.exports = { generateProductPost, generateNextProductPost, generateDebtReminder };
