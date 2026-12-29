const test = require('node:test');
const assert = require('node:assert/strict');
const { TelegramBot } = require('node-telegram-bot-api');
const { buildCommands, handleMessage } = require('../src/platform');

const fakeBot = () => ({ sent: [], async sendMessage(chat, text) { this.sent.push(text); } });
const dispatch = async (name, user, text) => `${name}:${user}:${text}`;

test('uses methods the Telegram library provides', () => {
  for (const m of ['getMe', 'setMyCommands', 'sendMessage', 'startPolling', 'stopPolling']) {
    assert.equal(typeof TelegramBot.prototype[m], 'function', m);
  }
  assert.ok(!buildCommands().some((c) => c.command === 'revoke'));
});

test('handles private commands and keeps them out of groups', async () => {
  const bot = fakeBot();
  await handleMessage(bot, { text: '/validate KEY', from: { id: 7 }, chat: { id: 7, type: 'private' } }, dispatch, 'shopbot');
  await handleMessage(bot, { text: '/validate KEY', from: { id: 7 }, chat: { id: -1, type: 'group' } }, dispatch, 'shopbot');
  await handleMessage(bot, { text: '/help@otherbot', from: { id: 7 }, chat: { id: -1, type: 'group' } }, dispatch, 'shopbot');
  assert.deepEqual(bot.sent, ['validate:7:KEY', 'Please send this command to me in a private chat.']);
});
