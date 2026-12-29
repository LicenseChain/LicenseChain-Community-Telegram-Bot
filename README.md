# LicenseChain Telegram Bot

A self-hosted Telegram bot that lets your customers check licenses, find checkout links, and open support tickets, and lets you manage the licenses of one [LicenseChain](https://www.licensechain.app) app.

## Requirements

- Node.js 24 or later
- A LicenseChain account on the Pro plan or higher
- A bot API key for the app this bot should manage. On the [API Keys](https://dashboard.licensechain.app/api-keys) page of the LicenseChain Dashboard, choose the app under **Bot API key** and select **Create bot key**

## Setup

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy its token into `TELEGRAM_BOT_TOKEN`.
2. Put your numeric Telegram user ID in `BOT_OWNER_ID`.
3. Open a private chat with the bot and send `/start`. Telegram only lets bots message people who have started a chat with them, so each admin should do this too.

Then install and configure the bot:

```bash
npm ci
cp .env.example .env
```

Put the bot API key in `LICENSECHAIN_API_KEY`, fill in the rest of `.env`, confirm the LicenseChain connection, and start the bot:

```bash
npm run check
npm start
```

The bot uses long polling, so it needs no public URL. Commands that involve license keys or tickets only work in a private chat. For tickets, use `/ticket Subject | Details`.

## Commands

| Command | What it does | Who can use it |
| --- | --- | --- |
| `/help [command]` | Show available commands | Everyone |
| `/validate <key>` | Check a license key for this app | Everyone |
| `/buy [product]` | Show checkout links for your active products | Everyone |
| `/ticket <subject> <description>` | Open a support ticket | Everyone |
| `/tickets` | List your tickets, or all open tickets for admins | Everyone |
| `/viewticket <id>` | View a ticket | Everyone |
| `/closeticket <id>` | Close a ticket | Admins |
| `/license <key>` | Show license details | Admins |
| `/licenses [page]` | List licenses | Admins |
| `/create <plan> [email] [days]` | Create a license | Admins |
| `/extend <key> <days>` | Extend a license from its expiry date, or from today if expired | Admins |
| `/update <key> <plan\|email> <value>` | Change a license plan or email | Admins |
| `/revoke <key>` | Revoke a license | Admins |
| `/activate <key>` | Reactivate a license | Admins |
| `/analytics` | Show app license totals and account sales | Admins |

`plan` is one of `FREE`, `PRO`, `BUSINESS`, or `ENTERPRISE`. Checking a license from chat does not use a device seat.

## Access and data

- Only `BOT_OWNER_ID` and the IDs in `ADMIN_USER_IDS` can run admin commands.
- Other users are limited to 10 commands per minute.
- The bot API key can manage every license in its app, list your products, and read sales analytics. It cannot reach your balance or withdrawals. Keep `.env` private. If the key leaks, select **Revoke bot key** on the API Keys page, which also replaces the app's own API key.
- Support tickets are stored in a local SQLite file at `data/bot.sqlite`. Back up that file if you need to keep them.
- Checkout links open the hosted checkout page for your active products. Payments are handled there.

## Development

```bash
npm test
```

`src/licensechain.js` wraps the [LicenseChain Node.js SDK](https://github.com/LicenseChain/LicenseChain-NodeJS-SDK). `src/commands.js` defines the commands and `src/platform.js` connects them to Telegram.

## License

[MIT](LICENSE)
