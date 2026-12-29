const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

class Store {
  constructor(file) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        subject TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS tickets_user ON tickets (user_id);
    `);
  }

  createTicket(userId, subject, description) {
    const { lastInsertRowid } = this.db
      .prepare('INSERT INTO tickets (user_id, subject, description) VALUES (?, ?, ?)')
      .run(String(userId), subject, description);
    return this.getTicket(Number(lastInsertRowid));
  }

  getTicket(ticketId) {
    return this.db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) || null;
  }

  listTickets(userId = null) {
    if (userId == null) {
      return this.db.prepare("SELECT * FROM tickets WHERE status = 'open' ORDER BY id DESC LIMIT 20").all();
    }
    return this.db
      .prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY id DESC LIMIT 20')
      .all(String(userId));
  }

  closeTicket(ticketId) {
    this.db.prepare("UPDATE tickets SET status = 'closed' WHERE id = ?").run(ticketId);
    return this.getTicket(ticketId);
  }

  close() {
    this.db.close();
  }
}

module.exports = { Store };
