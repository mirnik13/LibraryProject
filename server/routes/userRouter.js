const Router = require('express');
const router = new Router();
const validateId = require('../middleware/validateId');
router.param('id', validateId);
router.param('bookId', validateId);
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');
const checkRole = require('../middleware/checkRoleMiddleware');

const googleAuth = require('../controllers/googleAuthController');
const { configured } = require('../auth/google');
router.get('/google/config', (req, res) => res.json({ configured }));
router.get('/google', googleAuth.googleLogin);
router.get('/google/callback', googleAuth.googleCallback);
router.post('/logout', googleAuth.logout);
router.get('/auth', authMiddleware, userController.check);
/** Обновление профиля текущего пользователя (имя, аватар). */
router.patch('/profile', authMiddleware, userController.updateProfile);
/** Список пользователей (только ADMIN). */
router.get('/', checkRole('ADMIN'), userController.getAllUsers);
/** Удаление пользователя (только ADMIN). */
router.delete('/:id', checkRole('ADMIN'), userController.deleteUser);

module.exports = router;
