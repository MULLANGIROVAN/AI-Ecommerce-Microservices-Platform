require('dotenv').config();
const app = require('./app');
const eureka = require('./config/eureka');
const prisma = require('./config/prisma');

const PORT = process.env.PORT || 8089;

async function start() {
  try {
    await prisma.$connect();
    console.log('Connected to PostgreSQL');

    app.listen(PORT, () => {
      console.log(`cart-service listening on port ${PORT}`);

      eureka.start((err) => {
        if (err) {
          console.error('Eureka registration failed:', err.message);
        } else {
          console.log('Registered with Eureka as CART-SERVICE');
        }
      });
    });
  } catch (err) {
    console.error('Failed to start cart-service:', err);
    process.exit(1);
  }
}

process.on('SIGINT', async () => {
  eureka.stop();
  await prisma.$disconnect();
  process.exit(0);
});

start();
