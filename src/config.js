const DEFAULT_API_URL = 'https://api.licensechain.app';
const DEFAULT_PAY_URL = 'https://pay.licensechain.app';

function httpsUrl(name, value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL`);
  }
  if (url.protocol !== 'https:') throw new Error(`${name} must use https`);
  return url.toString().replace(/\/+$/, '');
}

function idList(value) {
  return String(value || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function loadConfig(env = process.env, platformVars = []) {
  const missing = [...platformVars, 'LICENSECHAIN_API_KEY', 'BOT_OWNER_ID'].filter(
    (name) => !String(env[name] || '').trim()
  );
  if (missing.length) throw new Error(`Missing required settings: ${missing.join(', ')}`);

  const ownerId = env.BOT_OWNER_ID.trim();
  return {
    apiKey: env.LICENSECHAIN_API_KEY.trim(),
    apiUrl: httpsUrl('LICENSECHAIN_API_URL', env.LICENSECHAIN_API_URL || DEFAULT_API_URL).replace(/\/v1$/i, ''),
    payUrl: httpsUrl('PAY_BASE_URL', env.PAY_BASE_URL || DEFAULT_PAY_URL),
    ownerId,
    adminIds: new Set([ownerId, ...idList(env.ADMIN_USER_IDS)]),
    staffChannelId: String(env.STAFF_CHANNEL_ID || '').trim() || null,
    databasePath: String(env.DATABASE_PATH || 'data/bot.sqlite').trim(),
  };
}

module.exports = { loadConfig, DEFAULT_API_URL, DEFAULT_PAY_URL };
