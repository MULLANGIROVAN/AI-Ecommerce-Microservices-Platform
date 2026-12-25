require('dotenv').config();
const express = require('express');
const userRoutes = require('./routes/user.routes');
const internalUserRoutes = require('./routes/internal.routes');
const errorMiddleware = require('./middleware/error.middleware');

const app = express();

app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'UP', service: 'user-service' });
});

app.use('/internal/users', internalUserRoutes);
app.use('/api/users', userRoutes);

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
