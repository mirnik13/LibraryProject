const schema = new URL(process.env.DATABASE_URL || '').pathname;
if (!/^\/library_test_google\d+$/.test(schema) || process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL) {
    throw new Error('Стенд OAuth запускается только на отдельной тестовой базе');
}
const { passport } = require('../auth/google');
const strategy = passport._strategy('google');
if (!strategy) throw new Error('Задайте тестовую конфигурацию Google');
strategy._oauth2.getOAuthAccessToken = (code, params, done) => {
    if (!params.code_verifier || !['reader', 'admin', 'unverified'].includes(code)) {
        return done(new Error('Invalid test authorization code'));
    }
    done(null, code, null, {});
};
strategy.userProfile = (code, done) => {
    const email = code === 'admin' ? process.env.ADMIN_EMAIL : 'oauth-reader@gmail.com';
    done(null, {
        id: 'google-test-' + code,
        displayName: 'Читатель OAuth',
        emails: [{ value: email }],
        _json: { email_verified: code !== 'unverified' },
    });
};
const app = require('../app');
if (process.env.MOCK_GOOGLE_UI === '1') {
    strategy._oauth2._authorizeUrl = process.env.PUBLIC_URL + '/testing/google';
    app.get('/testing/google', (req, res) => {
        const state = String(req.query.state || '');
        const links = ['reader', 'admin'].map(code => {
            const query = new URLSearchParams({ state, code });
            const label = code === 'admin' ? 'Войти тестовым администратором' : 'Войти тестовым читателем';
            return '<p><a href="/api/users/google/callback?' + query.toString() + '">' + label + '</a></p>';
        });
        res.type('html').send('<!doctype html><meta charset="utf-8"><h1>Тестовый стенд Google OAuth</h1>' + links.join(''));
    });
}
