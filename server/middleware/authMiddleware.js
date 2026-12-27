const prisma = require('../db');
module.exports = async function (req, res, next) {
    if (req.method === 'OPTIONS') return next();
    const id = req.session?.userId;
    if (!Number.isSafeInteger(id) || id < 1) return res.status(401).json({ message: 'Войдите через Google' });
    try {
        // Существование пользователя и его актуальная роль проверяются для каждого запроса.
        const user = await prisma.users.findUnique({ where: { ID: id }, select: { ID: true, EMAIL: true, ACCESS_LEVEL: true, USER_NAME: true } });
        if (!user) return res.status(401).json({ message: 'Учётная запись удалена' });
        req.user = { id: user.ID, email: user.EMAIL, role: user.ACCESS_LEVEL, userName: user.USER_NAME };
        return next();
    } catch (e) { return next(e); }
};
