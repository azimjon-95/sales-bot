const db = require('../db');
const { parseOrder } = require('./parser');
const { resolveClient } = require('./clientResolver');

/**
 * Matnni to'liq qayta ishlash:
 * parse → mijoz topish → sotuv saqlash → natija qaytarish
 */
async function processTextSale(text, paymentType = 'cash') {
  // 1. Matnni parse qilish
  const parsed = await parseOrder(text);
  if (!parsed || !parsed.items.length) {
    return { success: false, error: 'Matndan ma\'lumot ajratib olishni uddalamadi' };
  }

  // 2. Narxsiz mahsulotlarni tekshirish
  const missingPrice = parsed.items.filter((i) => i.not_found);
  if (missingPrice.length) {
    const names = missingPrice.map((i) => `"${i.product_name}"`).join(', ');
    return {
      success: false,
      error: `Quyidagi mahsulotlar narxi topilmadi: ${names}`,
      parsed,
    };
  }

  // 3. Mijozni topish/yaratish
  const client = parsed.clientName
    ? await resolveClient(parsed.clientName)
    : null;

  // 4. To'lov turini aniqlash
  const paidAmount = paymentType === 'debt' ? 0 : parsed.totalAmount;
  const debtAmount = Math.max(0, parsed.totalAmount - paidAmount);

  // 5. Sotuv saqlash (transaction)
  const conn = await db.pool.connect();
  try {
    await conn.query('BEGIN');

    const saleRes = await conn.query(
      `INSERT INTO sales (client_id, total_amount, paid_amount, debt_amount, payment_type, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        client?.id || null,
        parsed.totalAmount,
        paidAmount,
        debtAmount,
        paymentType,
        `AI Parser: ${text}`,
      ]
    );
    const sale = saleRes.rows[0];

    for (const item of parsed.items) {
      await conn.query(
        `INSERT INTO sale_items (sale_id, product_id, product_name, quantity, price, total)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [sale.id, item.product_id, item.product_name, item.quantity, item.price, item.total]
      );
    }

    // Mijoz qarzini yangilash
    if (client?.id && debtAmount > 0) {
      await conn.query(
        'UPDATE clients SET total_debt = total_debt + $1, updated_at = NOW() WHERE id = $2',
        [debtAmount, client.id]
      );
    }

    await conn.query('COMMIT');

    return {
      success: true,
      sale,
      client,
      parsed,
      paymentType,
      paidAmount,
      debtAmount,
    };
  } catch (err) {
    await conn.query('ROLLBACK');
    console.error('[saleProcessor] Error:', err);
    return { success: false, error: 'Saqlashda xatolik: ' + err.message };
  } finally {
    conn.release();
  }
}

module.exports = { processTextSale };
