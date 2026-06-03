const db = require('../../db');

async function getDashboard(req, res) {
  const today = new Date().toISOString().split('T')[0];
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString().split('T')[0];

  const [todaySales, monthSales, totalDebt, totalExpenses, topProducts, recentSales] =
    await Promise.all([
      // Bugungi sotuv
      db.query(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total,
                COALESCE(SUM(paid_amount), 0) as paid
         FROM sales WHERE DATE(created_at) = $1`,
        [today]
      ),
      // Oylik sotuv
      db.query(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
         FROM sales WHERE created_at >= $1`,
        [monthStart]
      ),
      // Umumiy qarz
      db.query('SELECT COALESCE(SUM(total_debt), 0) as total FROM clients'),
      // Bu oylik chiqim
      db.query(
        `SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE created_at >= $1`,
        [monthStart]
      ),
      // Top mahsulotlar
      db.query(
        `SELECT product_name, SUM(quantity) as total_qty, SUM(total) as total_amount
         FROM sale_items
         GROUP BY product_name
         ORDER BY total_amount DESC LIMIT 5`
      ),
      // So'nggi sotuvlar
      db.query(
        `SELECT s.id, s.total_amount, s.debt_amount, s.created_at, c.full_name
         FROM sales s LEFT JOIN clients c ON s.client_id = c.id
         ORDER BY s.created_at DESC LIMIT 5`
      ),
    ]);

  res.json({
    today: todaySales.rows[0],
    month: monthSales.rows[0],
    total_debt: totalDebt.rows[0].total,
    month_expenses: totalExpenses.rows[0].total,
    top_products: topProducts.rows,
    recent_sales: recentSales.rows,
  });
}

module.exports = { getDashboard };
