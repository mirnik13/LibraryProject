require('dotenv').config();
const prisma = require('../db');

async function ensureAdministrator() {
    const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    if (!email) return;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Укажите адрес Google-аккаунта в ADMIN_EMAIL');
    }
    await prisma.$transaction(async tx => {
        const existing = await tx.users.findUnique({ where: { EMAIL: email } });
        if (existing) {
            await tx.users.update({ where: { ID: existing.ID }, data: { ACCESS_LEVEL: 'ADMIN' } });
            return;
        }
        const previous = await tx.users.findUnique({ where: { EMAIL: 'admin@admin.com' } });
        if (previous?.ACCESS_LEVEL === 'ADMIN' && !previous.GOOGLE_ID) {
            await tx.users.update({ where: { ID: previous.ID }, data: { EMAIL: email } });
            return;
        }
        await tx.users.create({ data: { EMAIL: email, USER_NAME: 'Администратор', ACCESS_LEVEL: 'ADMIN' } });
    });
}

module.exports = ensureAdministrator;
if (require.main === module) {
    ensureAdministrator().then(() => console.log('Администратор Google подготовлен.'))
        .catch(error => { console.error(error.message); process.exitCode = 1; })
        .finally(() => prisma.$disconnect());
}
