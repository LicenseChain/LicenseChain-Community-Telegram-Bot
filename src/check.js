const { loadConfig } = require('./config');
const { LicenseChain } = require('./licensechain');

async function check(env = process.env, log = console.log) {
  const config = loadConfig(env);
  const api = new LicenseChain(config);
  await api.health();
  log('API reachable');
  const app = await api.getApp();
  log(`Connected to app: ${app.name}`);
  const stats = await api.licenseStats();
  log(`Licenses: ${stats.total}`);
  const products = await api.listProducts();
  log(`Products available for checkout: ${products.length}`);
  return { app, stats, products };
}

if (require.main === module) {
  check().catch((error) => {
    console.error(`Check failed: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { check };
