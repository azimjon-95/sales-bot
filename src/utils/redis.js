const { createClient } = require('redis');
require('dotenv').config();

const redis = createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
  },
  password: process.env.REDIS_PASSWORD || undefined,
});

redis.on('connect', () => console.log('✅ Redis ulanildi'));
redis.on('error', (err) => console.error('❌ Redis xatosi:', err));

redis.connect().catch(console.error);

module.exports = redis;
