require('dotenv').config();
const express = require('express');
const cartRoutes = require('./routes/cart.routes');
const wishlistRoutes = require('./routes/wishlist.routes');
const errorMiddleware = require('./middleware/error.middleware');

const app = express();

app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'UP', service: 'cart-service' });
});

app.use('/api/cart', cartRoutes);
app.use('/api/wishlist', wishlistRoutes);

app.use((req, res) => {
  res.status(404).json({
    status: 404,
    error: 'Not Found',
    message: `No endpoint for ${req.method} ${req.path}`,
  });
});

// Must be last — catches errors forwarded via next(err)
app.use(errorMiddleware);

module.exports = app;
