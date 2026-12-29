const { TelegramBot } = require('node-telegram-bot-api');
const { createRuntime } = require('./runtime');
const { buildCommands, handleMessage, sendToStaff } = require('./platform');

async function main() {
  let bot;
  const runtime = await createRuntime(['TELEGRAM_BOT_TOKEN'], (target, text) => sendToStaff(bot, target, text));
  bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: false });
  const me = await bot.getMe();
  await bot.setMyCommands(buildCommands());
  bot.on('message', (msg) => {
    handleMessage(bot, msg, runtime.dispatch, me.username).catch((error) => console.error(error.message));
  });
  bot.on('polling_error', (error) => console.error(`Polling error: ${error.message}`));

  const stop = async () => {
    await bot.stopPolling();
    runtime.store.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await bot.startPolling();
  console.log(`Telegram bot @${me.username} is online for app ${runtime.app.name}`);
}

main().catch((error) => {
  console.error(`Startup failed: ${error.message}`);
  process.exit(1);
});
