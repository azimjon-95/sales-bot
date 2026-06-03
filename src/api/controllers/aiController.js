const { parseOrder } = require('../../ai/parser');
const { resolveClient } = require('../../ai/clientResolver');
const { processTextSale } = require('../../ai/saleProcessor');

/**
 * POST /api/ai/parse
 * Body: { text: "Aziza 2 krem 50000" }
 * Preview — saqlashsiz
 */
async function parseText(req, res) {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'text kerak' });

  try {
    const parsed = await parseOrder(text);
    if (!parsed) return res.json({ success: false, items: [] });

    const client = parsed.clientName ? await resolveClient(parsed.clientName) : null;
    res.json({ success: true, parsed, client });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/ai/sale
 * Body: { text: "Aziza 2 krem 50000", payment_type: "cash" }
 * Parse + saqlash
 */
async function createAiSale(req, res) {
  const { text, payment_type = 'cash' } = req.body;
  if (!text) return res.status(400).json({ error: 'text kerak' });

  try {
    const result = await processTextSale(text, payment_type);
    if (!result.success) return res.status(422).json({ error: result.error, parsed: result.parsed });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { parseText, createAiSale };
