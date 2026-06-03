const db = require('../db');
const { fuzzyMatch } = require('./parser');

/**
 * Mijozni ismdan topish yoki yangi yaratish
 * Fuzzy matching ishlatadi: "aziz" → "Aziz Karimov"
 */
async function resolveClient(name) {
  if (!name) return null;

  const clients = await db.query('SELECT * FROM clients ORDER BY full_name');
  const inputLower = name.toLowerCase();

  let bestMatch = null;
  let bestScore = 0;

  for (const c of clients.rows) {
    const fullLower = c.full_name.toLowerCase();
    const firstName = fullLower.split(' ')[0];

    // To'liq mos
    if (fullLower === inputLower) return c;

    // Ism bo'yicha mos
    if (firstName === inputLower || fuzzyMatch(inputLower, firstName)) {
      const score = firstName === inputLower ? 1.0 : 0.8;
      if (score > bestScore) {
        bestScore = score;
        bestMatch = c;
      }
    }

    // To'liq ism fuzzy
    if (fuzzyMatch(inputLower, fullLower)) {
      if (0.7 > bestScore) {
        bestScore = 0.7;
        bestMatch = c;
      }
    }
  }

  if (bestMatch && bestScore >= 0.7) return bestMatch;

  // Topilmadi — yangi yaratish
  const newClient = await db.query(
    'INSERT INTO clients (full_name) VALUES ($1) RETURNING *',
    [capitalize(name)]
  );
  return { ...newClient.rows[0], isNew: true };
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

module.exports = { resolveClient };
