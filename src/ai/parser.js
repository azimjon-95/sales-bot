const db = require('../db');

/**
 * AI Parser — matndan sotuv ma'lumotlarini ajratib oladi
 * Ishlatish uchun OpenAI API kerak emas — regex + fuzzy matching yetarli
 *
 * Qo'llab-quvvatlanadigan formatlar:
 *   Aziza 2 krem 50000
 *   Aziza 2 ta krem 50000 va 1 pomada 20000
 *   Aziza pomada 5000
 *   Aziza 2 krem              ← narx yo'q, katalogdan oladi
 *   aziza 3ta shampun 15000
 */

const WORD_NUMBERS = {
  bir: 1, ikki: 2, uch: 3, to'rt: 4, besh: 5,
  olti: 6, yetti: 7, sakkiz: 8, to'qqiz: 9, o'n: 10,
};

function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[,;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// So'z raqamini soniga aylantirish
function parseWordNumber(word) {
  return WORD_NUMBERS[word] || null;
}

// Matndan raqam tokenlarini ajratish
function tokenize(text) {
  const normalized = normalizeText(text);
  const tokens = normalized.split(' ');
  const result = [];
  for (const t of tokens) {
    const clean = t.replace(/[^\w']/g, '');
    if (!clean) continue;
    const num = parseFloat(clean.replace(/\s/g, ''));
    if (!isNaN(num)) {
      result.push({ type: 'number', value: num, raw: clean });
    } else {
      const wordNum = parseWordNumber(clean);
      if (wordNum) {
        result.push({ type: 'number', value: wordNum, raw: clean });
      } else if (['ta', 'dona', 'va', 'dan', 'tadan', 'bo\'lib'].includes(clean)) {
        result.push({ type: 'skip', value: clean });
      } else {
        result.push({ type: 'word', value: clean, raw: clean });
      }
    }
  }
  return result;
}

// Fuzzy mos kelishini tekshirish (levenshtein)
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function fuzzyMatch(input, target) {
  const a = input.toLowerCase();
  const b = target.toLowerCase();
  if (b.includes(a) || a.includes(b)) return true;
  const dist = levenshtein(a, b);
  return dist <= Math.max(1, Math.floor(Math.min(a.length, b.length) * 0.35));
}

// Mahsulotni katalogdan topish
async function findProduct(wordTokens) {
  const products = await db.query(
    'SELECT * FROM products WHERE is_active = true'
  );

  // Multi-word product nomlarini birinchi tekshiramiz
  const combined = wordTokens.map((w) => w.value).join(' ');

  let bestMatch = null;
  let bestScore = Infinity;

  for (const p of products.rows) {
    const pName = p.name.toLowerCase();
    // To'liq nom mos kelishi
    if (combined.includes(pName) || pName.includes(combined)) {
      if (pName.length < bestScore) {
        bestScore = pName.length;
        bestMatch = p;
      }
      continue;
    }
    // Har bir so'z uchun tekshirish
    for (const wt of wordTokens) {
      if (fuzzyMatch(wt.value, pName) || fuzzyMatch(wt.value, p.name.split(' ')[0])) {
        const score = levenshtein(wt.value, pName);
        if (score < bestScore) {
          bestScore = score;
          bestMatch = p;
        }
      }
    }
  }
  return bestMatch;
}

/**
 * ASOSIY PARSER FUNKSIYA
 * @param {string} text — "Aziza 2 krem 50000 va 1 pomada 20000"
 * @returns {{ clientName, items, rawText, confidence }}
 */
async function parseOrder(text) {
  const tokens = tokenize(text);
  if (!tokens.length) return null;

  // 1. Birinchi so'z — mijoz ismi
  let clientName = null;
  let startIdx = 0;

  if (tokens[0].type === 'word') {
    clientName = tokens[0].raw;
    // Ism ikki so'zdan iborat bo'lishi mumkin (Aziz Ali)
    if (tokens[1]?.type === 'word' && !tokens[2]) {
      // Faqat 2 token bo'lsa, ikkinchisi mahsulot
    } else if (tokens[1]?.type === 'word' && tokens[2]?.type !== 'number') {
      clientName += ' ' + tokens[1].raw;
      startIdx = 2;
    } else {
      startIdx = 1;
    }
  }

  // 2. Qolgan tokenlarni items ga bo'lish
  const remaining = tokens.slice(startIdx);
  const items = [];
  let confidence = 1.0;

  let i = 0;
  while (i < remaining.length) {
    const token = remaining[i];

    if (token.type === 'skip') { i++; continue; }

    // Pattern 1: [raqam] [mahsulot so'zlari] [narx]
    // Pattern 2: [mahsulot so'zlari] [narx]
    // Pattern 3: [raqam ta] [mahsulot] [narx]

    let qty = 1;
    let productWords = [];
    let price = null;

    // Raqam bor mi?
    if (token.type === 'number') {
      // Narx yoki miqdor?
      const nextWord = remaining[i + 1];
      if (!nextWord || nextWord.type === 'skip' || nextWord.type === 'number') {
        // Yolg'iz raqam — narx bo'lishi mumkin
        i++;
        continue;
      }
      qty = token.value;
      i++;
    }

    // Mahsulot so'zlarini to'plash (raqamga yoki "va"ga qadar)
    while (i < remaining.length) {
      const t = remaining[i];
      if (t.type === 'skip') { i++; break; }
      if (t.type === 'number') break;
      productWords.push(t);
      i++;
    }

    // Narx — keyingi raqam token
    if (i < remaining.length && remaining[i]?.type === 'number') {
      const candidate = remaining[i].value;
      // Narx 1000 dan katta bo'lsa (miqdor emas)
      if (candidate >= 100) {
        price = candidate;
        i++;
      }
    }

    if (!productWords.length) continue;

    // Mahsulotni katalogdan topish
    const product = await findProduct(productWords);

    if (product) {
      const finalPrice = price ?? parseFloat(product.price);
      items.push({
        product_id: product.id,
        product_name: product.name,
        quantity: qty,
        price: finalPrice,
        total: qty * finalPrice,
        from_catalog: !price,
      });
    } else {
      // Katalogda yo'q — yangi mahsulot sifatida qo'shamiz
      const productName = productWords.map((w) => w.raw).join(' ');
      items.push({
        product_id: null,
        product_name: productName,
        quantity: qty,
        price: price || 0,
        total: qty * (price || 0),
        from_catalog: false,
        not_found: !price,
      });
      if (!price) confidence -= 0.2;
    }
  }

  const totalAmount = items.reduce((s, it) => s + it.total, 0);

  return {
    clientName,
    items,
    totalAmount,
    rawText: text,
    confidence: Math.max(0, confidence),
  };
}

module.exports = { parseOrder, fuzzyMatch };
