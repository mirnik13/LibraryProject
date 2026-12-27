const session = require('express-session');
const prisma = require('../db');

const publicUrl = new URL(process.env.PUBLIC_URL || 'https://localhost');
if (!['http:', 'https:'].includes(publicUrl.protocol) || publicUrl.pathname !== '/') {
    throw new Error('PUBLIC_URL должен содержать HTTP(S)-адрес приложения без пути');
}
const cookieName = 'bookhub_session';
const cookieOptions = {
    httpOnly: true,
    secure: publicUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
};

class PrismaSessionStore extends session.Store {
    get(id, callback) {
        prisma.auth_sessions.findUnique({ where: { ID: id } })
            .then(async row => {
                if (!row || row.EXPIRES_AT <= new Date()) {
                    if (row) await prisma.auth_sessions.deleteMany({ where: { ID: id, EXPIRES_AT: { lte: new Date() } } });
                    return callback(null, null);
                }
                callback(null, row.DATA);
            })
            .catch(callback);
    }

    set(id, data, callback = () => {}) {
        const values = {
            DATA: JSON.parse(JSON.stringify(data)),
            USER_ID: data.userId || null,
            EXPIRES_AT: new Date(data.cookie.expires),
        };
        prisma.auth_sessions.upsert({
            where: { ID: id },
            create: { ID: id, ...values },
            update: values,
        }).then(() => callback()).catch(callback);
    }

    destroy(id, callback = () => {}) {
        prisma.auth_sessions.deleteMany({ where: { ID: id } })
            .then(() => callback()).catch(callback);
    }

    touch(id, data, callback = () => {}) {
        prisma.auth_sessions.updateMany({
            where: { ID: id, EXPIRES_AT: { gt: new Date() } },
            data: { EXPIRES_AT: new Date(data.cookie.expires) },
        }).then(() => callback()).catch(callback);
    }
}

function createSessionMiddleware() {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32) throw new Error('SESSION_SECRET должен содержать не менее 32 символов');
    return session({
        name: cookieName,
        secret,
        store: new PrismaSessionStore(),
        resave: false,
        saveUninitialized: false,
        cookie: cookieOptions,
    });
}

function protectOrigin(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.headers.origin !== publicUrl.origin) {
        return res.status(403).json({ message: 'Запрос должен исходить со страницы библиотеки' });
    }
    return next();
}

module.exports = { createSessionMiddleware, protectOrigin, publicUrl, cookieName, cookieOptions, PrismaSessionStore };
