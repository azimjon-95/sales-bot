const db = require('./index');

async function migrate() {
  console.log('🔄 Migratsiya boshlanmoqda...');

  await db.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id SERIAL PRIMARY KEY,
      username VARCHAR(100) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      telegram_id BIGINT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      price DECIMAL(12,2) NOT NULL,
      unit VARCHAR(50) DEFAULT 'dona',
      stock INTEGER DEFAULT 0,
      is_active BOOLEAN DEFAULT true,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS clients (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(255) NOT NULL,
      phone VARCHAR(20),
      address TEXT,
      notes TEXT,
      total_debt DECIMAL(12,2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS sales (
      id SERIAL PRIMARY KEY,
      client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      total_amount DECIMAL(12,2) NOT NULL,
      paid_amount DECIMAL(12,2) DEFAULT 0,
      debt_amount DECIMAL(12,2) DEFAULT 0,
      payment_type VARCHAR(20) DEFAULT 'cash',
      notes TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS sale_items (
      id SERIAL PRIMARY KEY,
      sale_id INTEGER REFERENCES sales(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name VARCHAR(255) NOT NULL,
      quantity DECIMAL(10,2) NOT NULL,
      price DECIMAL(12,2) NOT NULL,
      total DECIMAL(12,2) NOT NULL
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      category VARCHAR(100) DEFAULT 'Umumiy',
      description TEXT NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS debt_payments (
      id SERIAL PRIMARY KEY,
      sale_id INTEGER REFERENCES sales(id) ON DELETE CASCADE,
      client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
      amount DECIMAL(12,2) NOT NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 3-bosqich: guruhlar va postlar
  await db.query(`
    CREATE TABLE IF NOT EXISTS tg_groups (
      id SERIAL PRIMARY KEY,
      chat_id BIGINT UNIQUE NOT NULL,
      title VARCHAR(255),
      category VARCHAR(100) DEFAULT 'asosiy',
      is_active BOOLEAN DEFAULT true,
      added_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS post_templates (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      body TEXT NOT NULL,
      cta TEXT,
      hashtags TEXT,
      photo_url TEXT,
      is_active BOOLEAN DEFAULT true,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS scheduled_posts (
      id SERIAL PRIMARY KEY,
      template_id INTEGER REFERENCES post_templates(id) ON DELETE SET NULL,
      group_ids INTEGER[],
      cron_time VARCHAR(50),
      send_at TIMESTAMP,
      status VARCHAR(20) DEFAULT 'pending',
      sent_at TIMESTAMP,
      error TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS post_logs (
      id SERIAL PRIMARY KEY,
      scheduled_post_id INTEGER REFERENCES scheduled_posts(id),
      group_id INTEGER REFERENCES tg_groups(id),
      status VARCHAR(20),
      tg_message_id BIGINT,
      sent_at TIMESTAMP DEFAULT NOW(),
      error TEXT
    );
  `);

  // Indekslar
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sales_client ON sales(client_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_debt_payments_client ON debt_payments(client_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_scheduled_posts_status ON scheduled_posts(status);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_post_logs_post ON post_logs(scheduled_post_id);`);

  console.log('✅ Barcha jadvallar yaratildi (3-bosqich)');
  process.exit(0);
}

migrate().catch((err) => {
  console.error('❌ Migratsiya xatosi:', err);
  process.exit(1);
});
