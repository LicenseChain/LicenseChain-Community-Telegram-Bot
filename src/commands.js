const { PLANS } = require('./licensechain');

class UserError extends Error {}

const day = (value) => (value ? String(value).slice(0, 10) : 'never');
const clean = (value, max = 200) => String(value ?? '').replace(/[\r\n]+/g, ' ').slice(0, max);

function licenseKey(value) {
  const key = String(value || '').trim();
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(key)) throw new UserError('Enter a valid license key.');
  return key;
}

function plan(value) {
  const p = String(value || '').toUpperCase();
  if (!PLANS.includes(p)) throw new UserError(`Plan must be one of: ${PLANS.join(', ')}.`);
  return p;
}

function email(value) {
  const e = String(value || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254) throw new UserError('Enter a valid email address.');
  return e;
}

function int(value, name, min = 1, max = 3650) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new UserError(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}

function describeLicense(l) {
  return [
    `Key: ${l.licenseKey || l.key}`,
    `Status: ${l.status}`,
    `Plan: ${l.plan}`,
    `Expires: ${day(l.expiresAt)}`,
    l.issuedEmail ? `Email: ${l.issuedEmail}` : null,
    l.issuedTo ? `Issued to: ${clean(l.issuedTo)}` : null,
  ].filter(Boolean).join('\n');
}

function describeTicket(t) {
  return `Ticket #${t.id} (${t.status})\nFrom: ${t.user_id}\nSubject: ${t.subject}\n\n${t.description}`;
}

const arg = (name, description, required = true) => ({ name, description, required });

const commands = [
  {
    name: 'help',
    description: 'Show the available commands',
    args: [],
    run: async (ctx) => commands
      .filter((c) => !c.admin || ctx.isAdmin)
      .map((c) => `/${c.name} ${c.args.map((a) => (a.required ? `<${a.name}>` : `[${a.name}]`)).join(' ')}`.trim() + ` - ${c.description}`)
      .join('\n'),
  },
  {
    name: 'validate',
    description: 'Check whether a license key is valid',
    args: [arg('key', 'License key')],
    run: async (ctx, a) => {
      const r = await ctx.api.verify(licenseKey(a.key));
      if (r.valid) return `License is valid.\nStatus: ${r.status || 'active'}\nExpires: ${day(r.expiresAt)}`;
      return `License is not valid.${r.reason ? `\nReason: ${clean(r.reason)}` : ''}`;
    },
  },
  {
    name: 'buy',
    description: 'Show checkout links for available products',
    args: [],
    run: async (ctx) => {
      const products = await ctx.api.listProducts();
      if (!products.length) return 'No products are available right now.';
      return products.slice(0, 10).map((p) => {
        const price = p.price != null ? ` (${p.price} ${String(p.currency || 'USD').toUpperCase()})` : '';
        return `${clean(p.name, 80)}${price}\n${ctx.config.payUrl}/checkout/${encodeURIComponent(p.id)}`;
      }).join('\n\n');
    },
  },
  {
    name: 'ticket',
    description: 'Open a support ticket',
    args: [arg('subject', 'Short subject'), arg('description', 'What you need help with')],
    run: async (ctx, a) => {
      const ticket = ctx.store.createTicket(ctx.userId, clean(a.subject, 100), String(a.description).slice(0, 1500));
      const delivered = await ctx.notifyStaff(`New support ticket\n${describeTicket(ticket)}`);
      return `Ticket #${ticket.id} created.${delivered ? ' Staff have been notified.' : ''}`;
    },
  },
  {
    name: 'tickets',
    description: 'List your tickets, or all open tickets for admins',
    args: [],
    run: async (ctx) => {
      const list = ctx.store.listTickets(ctx.isAdmin ? null : ctx.userId);
      if (!list.length) return 'No tickets found.';
      return list.map((t) => `#${t.id} [${t.status}] ${t.subject}`).join('\n');
    },
  },
  {
    name: 'viewticket',
    description: 'View a support ticket',
    args: [arg('id', 'Ticket number')],
    run: async (ctx, a) => {
      const t = ctx.store.getTicket(int(a.id, 'Ticket number', 1, Number.MAX_SAFE_INTEGER));
      if (!t || (!ctx.isAdmin && t.user_id !== String(ctx.userId))) throw new UserError('Ticket not found.');
      return describeTicket(t);
    },
  },
  {
    name: 'closeticket',
    description: 'Close a support ticket',
    admin: true,
    args: [arg('id', 'Ticket number')],
    run: async (ctx, a) => {
      const t = ctx.store.closeTicket(int(a.id, 'Ticket number', 1, Number.MAX_SAFE_INTEGER));
      if (!t) throw new UserError('Ticket not found.');
      return `Ticket #${t.id} closed.`;
    },
  },
  {
    name: 'license',
    description: 'Show license details',
    admin: true,
    args: [arg('key', 'License key')],
    run: async (ctx, a) => describeLicense(await ctx.api.getLicense(licenseKey(a.key))),
  },
  {
    name: 'licenses',
    description: 'List licenses for this app',
    admin: true,
    args: [arg('page', 'Page number', false)],
    run: async (ctx, a) => {
      const page = a.page ? int(a.page, 'Page', 1, 10000) : 1;
      const { licenses = [], total = 0 } = await ctx.api.listLicenses({ limit: 10, offset: (page - 1) * 10 });
      if (!licenses.length) return 'No licenses found.';
      return [`Licenses (page ${page}, ${total} total)`, ...licenses.map((l) => `${l.licenseKey} ${l.status} ${l.plan} expires ${day(l.expiresAt)}`)].join('\n');
    },
  },
  {
    name: 'create',
    description: 'Create a license',
    admin: true,
    args: [arg('plan', PLANS.join(', ')), arg('email', 'Customer email', false), arg('days', 'Days until expiry', false)],
    run: async (ctx, a) => {
      const created = await ctx.api.createLicense({
        plan: plan(a.plan),
        email: a.email ? email(a.email) : undefined,
        days: a.days ? int(a.days, 'Days') : undefined,
      });
      return `License created.\n${describeLicense(created)}`;
    },
  },
  {
    name: 'extend',
    description: 'Extend a license',
    admin: true,
    args: [arg('key', 'License key'), arg('days', 'Days to add')],
    run: async (ctx, a) => `License extended.\n${describeLicense(await ctx.api.extendLicense(licenseKey(a.key), int(a.days, 'Days')))}`,
  },
  {
    name: 'update',
    description: 'Change a license plan or email',
    admin: true,
    args: [arg('key', 'License key'), arg('field', 'plan or email'), arg('value', 'New value')],
    run: async (ctx, a) => {
      const field = String(a.field).toLowerCase();
      let changes;
      if (field === 'plan') changes = { plan: plan(a.value) };
      else if (field === 'email') changes = { issuedEmail: email(a.value) };
      else throw new UserError('Field must be plan or email.');
      return `License updated.\n${describeLicense(await ctx.api.updateLicense(licenseKey(a.key), changes))}`;
    },
  },
  {
    name: 'revoke',
    description: 'Revoke a license',
    admin: true,
    args: [arg('key', 'License key')],
    run: async (ctx, a) => {
      await ctx.api.revokeLicense(licenseKey(a.key));
      return 'License revoked.';
    },
  },
  {
    name: 'activate',
    description: 'Reactivate a license',
    admin: true,
    args: [arg('key', 'License key')],
    run: async (ctx, a) => {
      await ctx.api.activateLicense(licenseKey(a.key));
      return 'License activated.';
    },
  },
  {
    name: 'analytics',
    description: 'Show license and sales totals for your account',
    admin: true,
    args: [],
    run: async (ctx) => {
      const stats = await ctx.api.licenseStats();
      const lines = [
        'App licenses',
        `Total: ${stats.total}`,
        `Active: ${stats.active}`,
        `Expired: ${stats.expired}`,
        `Revoked: ${stats.revoked}`,
      ];
      try {
        const { metrics } = await ctx.api.sellerAnalytics();
        lines.push('', 'Sales', `Licenses sold: ${metrics.licenses.total}`, `Last 30 days: ${metrics.licenses.last30Days}`);
        for (const r of metrics.revenueByCurrency || []) {
          lines.push(`Revenue: ${r.revenue} ${String(r.currency || '').toUpperCase()}`.trim());
        }
      } catch {
        lines.push('', 'Sales totals are unavailable for this API key.');
      }
      return lines.join('\n');
    },
  },
];

const byName = new Map(commands.map((c) => [c.name, c]));

function parseTextArgs(command, text) {
  const rest = String(text || '').trim();
  const out = {};
  if (!rest || !command.args.length) return out;
  if (command.name === 'ticket') {
    const [subject, ...body] = rest.includes('|') ? rest.split('|') : rest.split(/\s+/);
    out.subject = subject.trim();
    out.description = body.join(rest.includes('|') ? '|' : ' ').trim();
    return out;
  }
  const parts = rest.split(/\s+/);
  command.args.forEach((a, i) => {
    out[a.name] = i === command.args.length - 1 ? parts.slice(i).join(' ') : parts[i];
  });
  return out;
}

function createDispatcher({ config, api, store, sendToStaff, limit = 10, windowMs = 60000 }) {
  const hits = new Map();

  function allowed(userId) {
    const now = Date.now();
    const recent = (hits.get(userId) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return false;
    recent.push(now);
    hits.set(userId, recent);
    if (hits.size > 10000) hits.delete(hits.keys().next().value);
    return true;
  }

  async function notifyStaff(text) {
    const targets = config.staffChannelId ? [config.staffChannelId] : [...config.adminIds];
    const results = await Promise.allSettled(targets.map((t) => sendToStaff(t, text)));
    return results.some((r) => r.status === 'fulfilled');
  }

  return async function dispatch(name, userId, input) {
    const command = byName.get(name);
    if (!command) return 'Unknown command. Try /help.';
    const uid = String(userId);
    const isAdmin = config.adminIds.has(uid);
    if (command.admin && !isAdmin) return 'This command is for bot admins only.';
    if (!isAdmin && !allowed(uid)) return 'Too many requests. Try again in a minute.';

    const args = typeof input === 'string' ? parseTextArgs(command, input) : input || {};
    const missing = command.args.filter((a) => a.required && !args[a.name]);
    if (missing.length) {
      return `Usage: /${command.name} ${command.args.map((a) => (a.required ? `<${a.name}>` : `[${a.name}]`)).join(' ')}`;
    }
    try {
      return await command.run({ config, api, store, userId: uid, isAdmin, notifyStaff }, args);
    } catch (error) {
      if (error instanceof UserError) return error.message;
      console.error(`/${name} failed: ${error.message}`);
      if (!isAdmin) return 'Something went wrong. Please try again later.';
      return `Request failed: ${clean(error.message)}`;
    }
  };
}

module.exports = { commands, byName, parseTextArgs, createDispatcher };
