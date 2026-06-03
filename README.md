# 🤖 Savdo Bot — MVP

Node.js + PostgreSQL + Redis + BullMQ + Telegram Bot asosidagi savdo va qarzdorlik boshqaruv tizimi.

## 📁 Loyiha tuzilmasi

```
src/
├── index.js                  # Asosiy kirish nuqtasi
├── api/
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── productController.js
│   │   ├── clientController.js
│   │   ├── saleController.js
│   │   ├── expenseController.js
│   │   ├── debtController.js
│   │   └── dashboardController.js
│   ├── middleware/
│   │   └── auth.js           # JWT middleware
│   └── routes/
│       └── index.js
├── bot/
│   ├── handlers/
│   │   └── index.js          # Barcha handler funksiyalar
│   ├── keyboards/
│   │   └── index.js          # Telegram klaviaturalar
│   └── scenes/
│       └── saleScene.js      # Sotuv wizard (WizardScene)
├── db/
│   ├── index.js              # PostgreSQL ulanish
│   └── migrate.js            # Jadvallar yaratish
├── queues/
│   └── index.js              # BullMQ + notifikatsiyalar
└── utils/
    ├── redis.js
    └── jwt.js
```

## 🚀 O'rnatish

### 1. Talablar
- Node.js 18+
- PostgreSQL 14+
- Redis 7+

### 2. O'rnatish

```bash
git clone <repo>
cd sales-bot
npm install
cp .env.example .env
```

### 3. .env to'ldirish

```env
BOT_TOKEN=...            # @BotFather dan oling
ADMIN_TELEGRAM_ID=...    # O'z Telegram ID-ingiz
JWT_SECRET=...           # Tasodifiy uzun string
DB_NAME=sales_bot
DB_USER=postgres
DB_PASSWORD=...
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
```

### 4. Migratsiya

```bash
# PostgreSQL da bazani yarating
psql -U postgres -c "CREATE DATABASE sales_bot;"

# Jadvallarni yarating
npm run migrate
```

### 5. Ishga tushirish

```bash
npm run dev     # Development
npm start       # Production
```

## 🤖 Bot komandalar

| Komanda | Tavsif |
|---------|--------|
| `/start` | Bosh menyu |
| `/products` | Mahsulotlar ro'yxati |
| `/product_add` | Mahsulot qo'shish |
| `/clients` | Mijozlar ro'yxati |
| `/expense` | Chiqim qo'shish |
| `/debts` | Qarzdorlar ro'yxati |
| `/report` | Bugungi hisobot |

## 🔌 API Endpointlar

| Method | URL | Tavsif |
|--------|-----|--------|
| POST | `/api/auth/login` | Login |
| GET | `/api/dashboard` | Umumiy hisobot |
| CRUD | `/api/products` | Mahsulotlar |
| CRUD | `/api/clients` | Mijozlar |
| GET/POST | `/api/sales` | Sotuvlar |
| GET/POST | `/api/expenses` | Chiqimlar |
| GET/POST | `/api/debts` | Qarzdorlik |
| POST | `/api/debts/pay` | Qarz to'lash |

## 📝 Keyingi bosqich (2-bosqich)

- [ ] Admin web panel (React)
- [ ] Excel eksport
- [ ] Hisobot grafiklar
- [ ] SMS/email bildirishnomalar
- [ ] Mahsulot ombori (stock tracking)
- [ ] Ko'p foydalanuvchi tizimi
