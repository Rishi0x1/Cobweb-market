// A second connection to the same database file that can only read.
//
// The SQL injection challenge runs its deliberately unsafe query on this
// connection. Even if a player finds a way to make that query do something
// other than read, SQLite refuses: a read-only connection can't insert,
// update, delete, create or drop anything. It's a lab guard that stays on in
// both modes, so the challenge can leak data but never damage it.

const Database = require('better-sqlite3');

const db = require('./index');

// db.name is the file the main connection opened, so both always use the same file.
const readonlyDb = new Database(db.name, { readonly: true, fileMustExist: true });

module.exports = readonlyDb;
