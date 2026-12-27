module.exports = async function migrateGoogle(prisma) {
    const columns = await prisma.$queryRaw`SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`;
    if (columns.some(row => row.COLUMN_NAME === 'pass')) {
        await prisma.$executeRawUnsafe('ALTER TABLE users DROP COLUMN pass');
    }
    if (columns.length && !columns.some(row => row.COLUMN_NAME === 'GOOGLE_ID')) {
        await prisma.$executeRawUnsafe('ALTER TABLE users ADD COLUMN GOOGLE_ID VARCHAR(255) NULL');
    }
    if (columns.length) {
        const indexes = await prisma.$queryRaw`SHOW INDEX FROM users WHERE Key_name = 'users_GOOGLE_ID_key'`;
        if (!indexes.length) {
            const duplicates = await prisma.$queryRaw`SELECT GOOGLE_ID FROM users WHERE GOOGLE_ID IS NOT NULL GROUP BY GOOGLE_ID HAVING COUNT(*) > 1 LIMIT 1`;
            if (duplicates.length) throw new Error('В базе обнаружены повторные Google-идентификаторы');
            await prisma.$executeRawUnsafe('ALTER TABLE users ADD UNIQUE INDEX users_GOOGLE_ID_key (GOOGLE_ID)');
        }
    }
};
