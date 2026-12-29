const { loadConfig } = require('./config');
const { LicenseChain } = require('./licensechain');
const { Store } = require('./store');
const { createDispatcher } = require('./commands');

async function createRuntime(platformVars, sendToStaff, env = process.env) {
  const config = loadConfig(env, platformVars);
  const api = new LicenseChain(config);
  const app = await api.getApp();
  const store = new Store(config.databasePath);
  const dispatch = createDispatcher({ config, api, store, sendToStaff: (target, text) => sendToStaff(target, text, config) });
  return { config, api, app, store, dispatch };
}

function chunk(text, size) {
  const parts = [];
  let rest = String(text);
  while (rest.length > size) {
    const cut = rest.lastIndexOf('\n', size);
    const at = cut > 0 ? cut : size;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at).replace(/^\n/, '');
  }
  parts.push(rest);
  return parts;
}

module.exports = { createRuntime, chunk };
