const { passport, configured } = require('../auth/google');
const { cookieName, cookieOptions } = require('../auth/session');

const publicUser = user => ({
    id: user.ID,
    email: user.EMAIL,
    role: user.ACCESS_LEVEL,
    userName: user.USER_NAME,
    avatar: user.AVATAR_FILE || null,
});

function googleLogin(req, res, next) {
    if (!configured) {
        return res.redirect('/login?error=google_not_configured');
    }
    req.session.cookie.maxAge = 10 * 60 * 1000;
    return passport.authenticate('google', {
        scope: ['openid', 'email', 'profile'],
        session: false,
        prompt: 'select_account',
    })(req, res, next);
}

function googleCallback(req, res, next) {
    if (!configured) return res.redirect('/login?error=google_not_configured');
    return passport.authenticate('google', { session: false }, (error, user) => {
        if (error || !user) return res.redirect('/login?error=google_failed');
        req.session.regenerate(regenerateError => {
            if (regenerateError) return next(regenerateError);
            req.session.userId = user.ID;
            req.session.save(saveError => {
                if (saveError) return next(saveError);
                return res.redirect('/');
            });
        });
    })(req, res, next);
}

function logout(req, res, next) {
    req.session.destroy(error => {
        if (error) return next(error);
        const { maxAge, ...options } = cookieOptions;
        res.clearCookie(cookieName, options);
        return res.json({ message: 'Вы вышли из аккаунта' });
    });
}

module.exports = { googleLogin, googleCallback, logout, publicUser };
