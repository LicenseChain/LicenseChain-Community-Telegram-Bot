const { LicenseChainClient, ApiClient } = require('@licensechain/nodejs-sdk');

const PLANS = ['FREE', 'PRO', 'BUSINESS', 'ENTERPRISE'];
const id = (value) => encodeURIComponent(String(value));

class LicenseChain {
  constructor({ apiKey, apiUrl }) {
    // The SDK retries every failed request, so a single attempt keeps writes from repeating.
    this.sdk = new LicenseChainClient({ apiKey, baseUrl: apiUrl, timeout: 15000, retries: 1 });
    this.api = new ApiClient(this.sdk.getConfiguration());
    this.licenses = this.sdk.getLicenses();
    this.app = null;
  }

  async getApp() {
    if (this.app) return this.app;
    const { apps = [] } = await this.api.get('/apps');
    if (apps.length !== 1) throw new Error('Use an app API key that belongs to a single app');
    this.app = { id: apps[0].id, name: apps[0].name };
    return this.app;
  }

  async health() {
    return this.sdk.health();
  }

  async verify(key) {
    // The public verify endpoint accepts any key, so confirm it belongs to this app first.
    try {
      await this.getLicense(key);
    } catch (error) {
      if (/^(Not Found|Unauthorized: Access denied)/.test(error.message)) return { valid: false };
      throw error;
    }
    // No hwuid: a chat check must not claim a device seat.
    const result = await this.api.post('/licenses/verify', { key });
    return {
      valid: Boolean(result.valid),
      status: result.status || null,
      expiresAt: result.expiresAt || null,
      reason: result.reason || result.error || null,
    };
  }

  async getLicense(key) {
    return this.licenses.get(id(key));
  }

  async listLicenses({ limit = 10, offset = 0 } = {}) {
    return this.api.get('/licenses', { limit, offset });
  }

  async createLicense({ plan, email, days }) {
    const app = await this.getApp();
    return this.licenses.create({
      app_id: app.id,
      plan,
      issued_email: email || undefined,
      expires_at: days ? new Date(Date.now() + days * 86400000).toISOString() : undefined,
    });
  }

  async revokeLicense(key) {
    return this.api.patch(`/licenses/${id(key)}/revoke`, {});
  }

  async activateLicense(key) {
    return this.api.patch(`/licenses/${id(key)}/activate`, {});
  }

  async extendLicense(key, days) {
    const license = await this.getLicense(key);
    const current = license.expiresAt ? new Date(license.expiresAt).getTime() : 0;
    const expiresAt = new Date(Math.max(current, Date.now()) + days * 86400000).toISOString();
    await this.api.patch(`/licenses/${id(license.id)}/extend`, { expiresAt });
    return { ...license, status: 'ACTIVE', expiresAt };
  }

  async updateLicense(key, changes) {
    return this.api.patch(`/licenses/${id(key)}`, changes);
  }

  async licenseStats() {
    return this.licenses.stats();
  }

  async sellerAnalytics() {
    return this.api.get('/seller/analytics');
  }

  async listProducts() {
    const { products = [] } = await this.api.get('/products', { active: 'true', limit: 25 });
    return products
      .filter((p) => p.active !== false && !(p.hideEmail && p.autoRedirect))
      .map((p) => ({ id: p.id, name: p.name, price: p.price, currency: p.currency }));
  }
}

module.exports = { LicenseChain, PLANS };
