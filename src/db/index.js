// Opens the one database connection the whole app shares.
// Node runs a module only the first time it is required and hands every later
// require() the same exported object, so every file that requires this one
// gets this same connection.

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

// Built from this file's location rather than the folder the command was run
// from, so `npm run seed` and the server always open the same file.
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'cobweb.db');

// SQLite creates the database file if it's missing, but not the folder it goes in.
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

// SQLite ignores REFERENCES clauses unless this is switched on, and the setting
// only lasts for this connection, so it has to be set every time we connect.
db.pragma('foreign_keys = ON');

module.exports = db;
