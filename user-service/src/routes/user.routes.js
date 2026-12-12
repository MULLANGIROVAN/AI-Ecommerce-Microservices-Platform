const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const userController = require('../controllers/user.controller');

const router = express.Router();

// All user routes require a valid JWT from auth-service.
router.use(authMiddleware);

router.post('/profile', userController.createProfile);
router.get('/me', userController.getMyProfile);
router.put('/me', userController.updateMyProfile);
router.delete('/me', userController.deleteMyProfile);
router.get('/:id', userController.getProfileById);

module.exports = router;
