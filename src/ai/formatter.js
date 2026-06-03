/**
 * Parse natijasini chiroyli Telegram xabariga aylantirish
 */

function formatParsedPreview(parsed, client) {
  if (!parsed || !parsed.items.length) return '❌ Hech narsa aniqlanmadi';

  const lines = [];

  // Mijoz
  if (client) {
    const badge = client.isNew ? '🆕' : '👤';
    lines.push(`${badge} *Mijoz:* ${client.full_name}`);
  } else {
    lines.push(`👤 *Mijoz:* Noma'lum`);
  }

  lines.push('');
  lines.push('📦 *Mahsulotlar:*');

  let total = 0;
  for (const item of parsed.items) {
    const catalogNote = item.from_catalog ? ' _(katalog)_' : '';
    const priceStr = item.price.toLocaleString('uz-UZ');
    const totalStr = item.total.toLocaleString('uz-UZ');
    lines.push(`  • ${item.product_name}${catalogNote}`);
    lines.push(`    ${item.quantity} × ${priceStr} = *${totalStr}* so'm`);
    total += item.total;
  }

  lines.push('');
  lines.push(`💰 *Jami: ${total.toLocaleString('uz-UZ')} so'm*`);

  if (parsed.confidence < 0.8) {
    lines.push('');
    lines.push(`⚠️ _Ishonch darajasi past. Iltimos tekshiring._`);
  }

  return lines.join('\n');
}

function formatSaleResult(result) {
  const { sale, client, parsed, paymentType, debtAmount } = result;
  const lines = [];

  lines.push('✅ *Sotuv saqlandi!*');
  lines.push('');

  if (client) {
    lines.push(`👤 ${client.full_name}${client.isNew ? ' _(yangi mijoz)_' : ''}`);
  }

  for (const item of parsed.items) {
    lines.push(`  • ${item.product_name}: ${item.quantity} × ${item.price.toLocaleString()} = ${item.total.toLocaleString()} so'm`);
  }

  lines.push('');
  lines.push(`💰 Jami: *${parsed.totalAmount.toLocaleString()} so'm*`);

  const payLabels = { cash: '💵 Naqd', card: '💳 Plastik', debt: '🔴 Qarzga' };
  lines.push(`💳 To'lov: ${payLabels[paymentType] || paymentType}`);

  if (debtAmount > 0) {
    lines.push(`🔴 Qarz: *${debtAmount.toLocaleString()} so'm*`);
  }

  lines.push(`🆔 #${sale.id}`);

  return lines.join('\n');
}

function formatClientCard(client, sales, payments) {
  const lines = [];

  lines.push(`👤 *${client.full_name}*`);
  if (client.phone) lines.push(`📞 ${client.phone}`);
  lines.push('');

  const totalPurchase = sales.reduce((s, r) => s + parseFloat(r.total_amount), 0);
  const totalPaid = payments.reduce((s, r) => s + parseFloat(r.amount), 0);

  lines.push(`🛒 Jami xarid: *${totalPurchase.toLocaleString()} so'm*`);
  lines.push(`✅ To'langan: *${totalPaid.toLocaleString()} so'm*`);
  lines.push(`🔴 Joriy qarz: *${parseFloat(client.total_debt).toLocaleString()} so'm*`);

  if (sales.length) {
    lines.push('');
    lines.push('📋 *So\'nggi xaridlar:*');
    for (const s of sales.slice(0, 5)) {
      const date = new Date(s.created_at).toLocaleDateString('uz-UZ');
      const debt = parseFloat(s.debt_amount) > 0 ? ` 🔴${parseFloat(s.debt_amount).toLocaleString()}` : '';
      lines.push(`  • ${date}: ${parseFloat(s.total_amount).toLocaleString()} so'm${debt}`);
    }
  }

  if (payments.length) {
    lines.push('');
    lines.push('💸 *So\'nggi to\'lovlar:*');
    for (const p of payments.slice(0, 3)) {
      const date = new Date(p.created_at).toLocaleDateString('uz-UZ');
      lines.push(`  • ${date}: +${parseFloat(p.amount).toLocaleString()} so'm`);
    }
  }

  return lines.join('\n');
}

function formatDebtList(clients) {
  if (!clients.length) return '✅ Hozircha qarzdor yo\'q!';

  const lines = ['🔴 *Qarzdorlar ro\'yxati:*', ''];
  let grandTotal = 0;

  clients.forEach((c, i) => {
    const debt = parseFloat(c.total_debt);
    grandTotal += debt;
    lines.push(`${i + 1}. *${c.full_name}* — ${debt.toLocaleString()} so'm`);
  });

  lines.push('');
  lines.push(`📊 Jami qarz: *${grandTotal.toLocaleString()} so'm*`);
  return lines.join('\n');
}

module.exports = {
  formatParsedPreview,
  formatSaleResult,
  formatClientCard,
  formatDebtList,
};
