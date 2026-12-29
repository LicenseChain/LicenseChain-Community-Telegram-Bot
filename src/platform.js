const { commands } = require('./commands');
const { chunk } = require('./runtime');

const PUBLIC_COMMANDS = new Set(['help', 'buy']);

function buildCommands() {
  return commands.filter((c) => !c.admin).map((c) => ({ command: c.name, description: c.description }));
}

async function handleMessage(bot, msg, dispatch, username) {
  const match = /^\/([a-z0-9_]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i.exec(msg.text || '');
  if (!match || !msg.from) return;
  const [, rawName, mention, text = ''] = match;
  if (mention && mention.toLowerCase() !== String(username).toLowerCase()) return;
  const name = rawName.toLowerCase() === 'start' ? 'help' : rawName.toLowerCase();

  // License keys and ticket details stay out of group chats.
  if (msg.chat.type !== 'private' && !PUBLIC_COMMANDS.has(name)) {
    await bot.sendMessage(msg.chat.id, 'Please send this command to me in a private chat.');
    return;
  }
  for (const part of chunk(await dispatch(name, msg.from.id, text), 4000)) {
    await bot.sendMessage(msg.chat.id, part, { link_preview_options: { is_disabled: true } });
  }
}

async function sendToStaff(bot, target, text) {
  await bot.sendMessage(target, text.slice(0, 4000));
}

module.exports = { buildCommands, handleMessage, sendToStaff };
