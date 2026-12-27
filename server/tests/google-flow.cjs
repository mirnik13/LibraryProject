const assert = require('node:assert/strict');
const base = process.env.TEST_API_URL;
if (!/^\/library_test_google\d+$/.test(new URL(process.env.TEST_DATABASE_URL || '').pathname)) {
    throw new Error('Требуется отдельная тестовая база');
}
let passed = 0;
function cookie(response) {
    return response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
}
async function begin() {
    const response = await fetch(base + '/api/users/google', { redirect: 'manual' });
    assert.equal(response.status, 302);
    const target = new URL(response.headers.get('location'));
    assert.equal(target.hostname, process.env.MOCK_GOOGLE_UI === '1' ? new URL(process.env.PUBLIC_URL).hostname : 'accounts.google.com');
    assert.equal(target.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(target.searchParams.get('code_challenge'));
    assert.ok(target.searchParams.get('state'));
    const header = response.headers.get('set-cookie');
    assert.match(header, /HttpOnly/i);
    assert.match(header, /SameSite=Lax/i);
    return { cookie: cookie(response), state: target.searchParams.get('state') };
}
async function finish(start, code, state = start.state) {
    return fetch(base + '/api/users/google/callback?' + new URLSearchParams({ code, state }), {
        redirect: 'manual', headers: { Cookie: start.cookie },
    });
}
async function check(description, task) {
    await task();
    passed++;
    console.log('PASS', description);
}
(async () => {
    let active;
    await check('OAuth redirect and PKCE, verified reader, fresh session', async () => {
        const start = await begin();
        const response = await finish(start, 'reader');
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), '/');
        active = cookie(response);
        assert.ok(active && active !== start.cookie);
        const reader = await fetch(base + '/api/users/auth', { headers: { Cookie: active } });
        assert.equal(reader.status, 200);
        const data = await reader.json();
        assert.equal(data.role, 'USER');
        assert.equal(data.email, 'oauth-reader@gmail.com');
        assert.ok(!data.token);
        assert.equal((await fetch(base + '/api/users/auth', { headers: { Cookie: start.cookie } })).status, 401);
        assert.match((await finish(start, 'reader')).headers.get('location'), /google_failed/);
    });
    await check('Wrong OAuth state rejected', async () => {
        assert.match((await finish(await begin(), 'reader', 'invalid-state')).headers.get('location'), /google_failed/);
    });
    await check('Unverified Google email rejected', async () => {
        assert.match((await finish(await begin(), 'unverified')).headers.get('location'), /google_failed/);
    });
    await check('Configured Google administrator', async () => {
        const response = await finish(await begin(), 'admin');
        assert.equal(response.headers.get('location'), '/');
        const user = await (await fetch(base + '/api/users/auth', { headers: { Cookie: cookie(response) } })).json();
        assert.equal(user.role, 'ADMIN');
        assert.equal(user.email, process.env.ADMIN_EMAIL);
    });
    await check('Logout revokes the browser session', async () => {
        const response = await fetch(base + '/api/users/logout', { method: 'POST', headers: { Cookie: active, Origin: process.env.PUBLIC_URL } });
        assert.equal(response.status, 200);
        assert.equal((await fetch(base + '/api/users/auth', { headers: { Cookie: active } })).status, 401);
    });
    console.log('Google flow checks', passed);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
