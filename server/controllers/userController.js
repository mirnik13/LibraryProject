const ApiError = require('../error/ApiError');
const { validateUpload, saveUpload, removeFile } = require('../utils/bookStorage');
const prisma = require('../db');
const { publicUser } = require('./googleAuthController');

class UserController {
    async check(req, res, next) {
        try {
            const user = await prisma.users.findUnique({ where: { ID: req.user.id } });
            if (!user) return res.status(401).json({ message: 'Учётная запись удалена' });
            return res.json(publicUser(user));
        } catch (error) { next(error); }
    }

    /** PATCH /users/profile — имя и аватар. */
    async updateProfile(req, res, next) {
        let newAvatar;
        try {
            const userId = req.user.id;
            const body = req.body || {};
            const userName = body.userName;
            if (body.email !== undefined || body.password !== undefined || body.role !== undefined) {
                return next(ApiError.badRequest('Адрес аккаунта подтверждается Google. В профиле доступны имя и аватар.'));
            }

            const current = await prisma.users.findUnique({ where: { ID: userId } });
            if (!current) {
                return next(ApiError.badRequest('Пользователь не найден'));
            }

            const data = {};
            if (userName !== undefined && userName !== null) {
                const name = String(userName).trim().slice(0, 20);
                if (!name) return next(ApiError.badRequest('Имя не может быть пустым'));
                data.USER_NAME = name;
            }
            if (req.files && req.files.avatar) {
                const file = req.files.avatar;
                const useExt = validateUpload(file, true);
                const maxBytes = 2 * 1024 * 1024;
                if (file.size > maxBytes) {
                    return next(ApiError.badRequest('Размер аватара не более 2 МБ'));
                }
                newAvatar = await saveUpload(file, useExt);
                data.AVATAR_FILE = newAvatar;
            }

            if (Object.keys(data).length === 0) {
                return next(ApiError.badRequest('Нет данных для обновления'));
            }

            const user = await prisma.users.update({
                where: { ID: userId },
                data,
            });
            if (newAvatar) {
                newAvatar = null;
                await removeFile(current.AVATAR_FILE);
            }
            return res.json(publicUser(user));
        } catch (e) {
            if (newAvatar) await removeFile(newAvatar);
            next(e instanceof ApiError ? e : ApiError.internal('Не удалось сохранить профиль.'));
        }
    }

    /** GET /users — список пользователей для админ-панели (без паролей). */
    async getAllUsers(req, res, next) {
        try {
            const list = await prisma.users.findMany({
                select: {
                    ID: true,
                    EMAIL: true,
                    USER_NAME: true,
                    ACCESS_LEVEL: true,
                    DATA_CREATE: true,
                },
                orderBy: { ID: 'asc' },
            });
            return res.json(list);
        } catch (e) {
            next(ApiError.internal(e.message));
        }
    }

    /** DELETE /users/:id — удаление пользователя (ADMIN, не себя). */
    async deleteUser(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            if (!id) return next(ApiError.badRequest('Некорректный ID'));
            if (id === req.user.id) {
                return next(ApiError.badRequest('Нельзя удалить свою учётную запись'));
            }
            const target = await prisma.users.findUnique({ where: { ID: id } });
            if (!target) return next(ApiError.badRequest('Пользователь не найден'));
            await prisma.users.delete({ where: { ID: id } });
            return res.json({ message: 'Пользователь удалён', id });
        } catch (e) {
            next(ApiError.internal(e.message));
        }
    }
}

module.exports = new UserController();

