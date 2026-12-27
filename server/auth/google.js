const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const prisma = require('../db');
const { publicUrl } = require('./session');

const configured = Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
const callbackURL = new URL('/api/users/google/callback', publicUrl).href;
const administratorEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

async function findGoogleUser(profile) {
    const googleId = profile.id;
    const email = String(profile.emails?.[0]?.value || '').trim().toLowerCase();
    if (!googleId || profile._json?.email_verified !== true || !email || email.length > 254) {
        throw new Error('Google не подтвердил адрес электронной почты');
    }
    const linked = await prisma.users.findUnique({ where: { GOOGLE_ID: googleId } });
    if (linked) return linked;

    const existing = await prisma.users.findUnique({ where: { EMAIL: email } });
    const authoritative = email.endsWith('@gmail.com') || Boolean(profile._json?.hd);
    if (existing) {
        if (existing.GOOGLE_ID || (!authoritative && email !== administratorEmail)) {
            throw new Error('Для этой учётной записи требуется привязка владельцем сервера');
        }
        try {
            const result = await prisma.users.updateMany({
                where: { ID: existing.ID, GOOGLE_ID: null },
                data: { GOOGLE_ID: googleId },
            });
            if (result.count) return prisma.users.findUnique({ where: { ID: existing.ID } });
        } catch (error) {
            if (error.code !== 'P2002') throw error;
        }
        const winner = await prisma.users.findUnique({ where: { GOOGLE_ID: googleId } });
        if (winner) return winner;
        throw new Error('Учётная запись уже привязана к другому аккаунту');
    }
    try {
        return await prisma.users.create({
            data: {
                EMAIL: email,
                GOOGLE_ID: googleId,
                USER_NAME: (profile.displayName || email.split('@')[0]).trim().slice(0, 20) || 'Читатель',
                ACCESS_LEVEL: email === administratorEmail ? 'ADMIN' : 'USER',
            },
        });
    } catch (error) {
        if (error.code !== 'P2002') throw error;
        const winner = await prisma.users.findUnique({ where: { GOOGLE_ID: googleId } });
        if (!winner) throw error;
        return winner;
    }
}

if (configured) {
    passport.use(new GoogleStrategy({
        clientID: process.env.GOOGLE_CLIENT_ID.trim(),
        clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        callbackURL,
        state: true,
        pkce: true,
    }, (accessToken, refreshToken, profile, done) => {
        findGoogleUser(profile).then(user => done(null, user)).catch(done);
    }));
}

module.exports = { passport, configured, callbackURL, findGoogleUser };
