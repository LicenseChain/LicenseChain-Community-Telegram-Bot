const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');
const { LicenseChain } = require('../src/licensechain');
const { Store } = require('../src/store');
const { byName, parseTextArgs, createDispatcher } = require('../src/commands');
const { chunk } = require('../src/runtime');

const env = { LICENSECHAIN_API_KEY: 'test-key', BOT_OWNER_ID: 'owner', ADMIN_USER_IDS: 'admin' };
const KEY = 'LC-AAAAAA-BBBBBB-CCCCCC';

function withFetch(t, handler) {
  const calls = [];
  const original = global.fetch;
  global.fetch = async (url, options) => {
    const call = { url: new URL(url), method: options.method, body: options.body ? JSON.parse(options.body) : undefined };
    calls.push(call);
    const [status, body] = handler(call);
    return new Response(JSON.stringify(body), { status });
  };
  t.after(() => { global.fetch = original; });
  return calls;
}

function setup(api = {}, extra = {}) {
  const config = loadConfig({ ...env, ...extra });
  const store = new Store(':memory:');
  const staff = [];
  const dispatch = createDispatcher({ config, api, store, sendToStaff: async (to, text) => staff.push({ to, text }) });
  return { dispatch, store, staff };
}

test('config requires keys and normalizes the API URL', () => {
  assert.throws(() => loadConfig({}), /LICENSECHAIN_API_KEY, BOT_OWNER_ID/);
  assert.throws(() => loadConfig({ ...env, LICENSECHAIN_API_URL: 'http://example.com' }), /https/);
  const config = loadConfig({ ...env, LICENSECHAIN_API_URL: 'https://api.licensechain.app/v1/' });
  assert.equal(config.apiUrl, 'https://api.licensechain.app');
  assert.deepEqual([...config.adminIds], ['owner', 'admin']);
});

test('verify checks app ownership and never sends a hardware id', async (t) => {
  const calls = withFetch(t, ({ url }) => (url.pathname.endsWith('/verify')
    ? [200, { valid: true, status: 'ACTIVE' }]
    : [200, { id: '1', licenseKey: KEY }]));
  const api = new LicenseChain(loadConfig(env));
  assert.equal((await api.verify(KEY)).valid, true);
  assert.equal(calls[1].url.pathname, '/v1/licenses/verify');
  assert.deepEqual(calls[1].body, { key: KEY });
});

test('verify rejects keys from other apps', async (t) => {
  const calls = withFetch(t, () => [403, { error: 'Access denied' }]);
  const api = new LicenseChain(loadConfig(env));
  assert.equal((await api.verify(KEY)).valid, false);
  assert.equal(calls.length, 1);
});

test('create sends the app id and does not retry failures', async (t) => {
  const calls = withFetch(t, ({ url }) => (url.pathname === '/v1/apps'
    ? [200, { apps: [{ id: 'app-1', name: 'Shop', apiKey: 'secret' }] }]
    : [500, { error: 'Failed to create license' }]));
  const api = new LicenseChain(loadConfig(env));
  assert.deepEqual(await api.getApp(), { id: 'app-1', name: 'Shop' });
  await assert.rejects(api.createLicense({ plan: 'PRO' }), /Failed to create license/);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url.pathname, '/v1/apps/app-1/licenses');
  assert.equal(calls[1].body.appId, 'app-1');
});

test('revoke uses the revoke route', async (t) => {
  const calls = withFetch(t, () => [200, { success: true }]);
  await new LicenseChain(loadConfig(env)).revokeLicense(KEY);
  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].url.pathname, `/v1/licenses/${KEY}/revoke`);
});

test('admin commands are refused for other users', async () => {
  const { dispatch } = setup();
  assert.match(await dispatch('licenses', 'someone', ''), /admins only/);
  assert.doesNotMatch(await dispatch('help', 'someone', ''), /\/revoke/);
  assert.match(await dispatch('help', 'admin', ''), /\/revoke/);
  assert.match(await dispatch('help', 'admin', 'revoke'), /Who can use it: Admins/);
  assert.match(await dispatch('help', 'someone', 'revoke'), /Unknown command/);
});

test('tickets reach staff and stay private', async () => {
  const { dispatch, staff } = setup({}, { STAFF_CHANNEL_ID: 'staff' });
  assert.match(await dispatch('ticket', 'u1', 'Login | Cannot sign in'), /Ticket #1 created. Staff have been notified./);
  assert.equal(staff[0].to, 'staff');
  assert.match(await dispatch('viewticket', 'u2', '1'), /not found/);
  assert.match(await dispatch('viewticket', 'u1', '1'), /Cannot sign in/);
  assert.match(await dispatch('closeticket', 'owner', '1'), /closed/);
});

test('buy builds checkout links', async () => {
  const { dispatch } = setup({ listProducts: async () => [{ id: 'p1', name: 'Pro', price: 10, currency: 'usd' }] });
  assert.match(await dispatch('buy', 'u1', ''), /https:\/\/pay\.licensechain\.app\/checkout\/p1/);
  assert.match(await dispatch('buy', 'u1', 'pro'), /checkout\/p1/);
  assert.match(await dispatch('buy', 'u1', 'missing'), /Product not found/);
});

test('analytics falls back to app stats', async () => {
  const { dispatch } = setup({
    licenseStats: async () => ({ total: 3, active: 2, expired: 1, revoked: 0 }),
    sellerAnalytics: async () => { throw new Error('denied'); },
  });
  const out = await dispatch('analytics', 'owner', '');
  assert.match(out, /Total: 3/);
  assert.match(out, /unavailable/);
});

test('rate limit applies to non-admins', async () => {
  const { dispatch } = setup();
  for (let i = 0; i < 10; i += 1) await dispatch('help', 'u1', '');
  assert.match(await dispatch('help', 'u1', ''), /Too many requests/);
});

test('argument parsing and chunking', () => {
  assert.deepEqual(parseTextArgs(byName.get('extend'), `${KEY} 30`), { key: KEY, days: '30' });
  assert.deepEqual(chunk('aaa\nbbb', 5), ['aaa', 'bbb']);
});
