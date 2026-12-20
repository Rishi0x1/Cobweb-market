// The challenge engine: flags, modes and solving.
//
// Each function prepares its SQL when it's called, instead of once when this
// file is loaded. seed.js loads this file before the challenges table exists,
// and SQLite can't prepare a statement for a table that isn't there yet.
// Preparing a statement takes microseconds, so this costs nothing noticeable.

const crypto = require('node:crypto');

const db = require('../db');
const challengeList = require('../config/challenges');

// Flags are random and made on each install, never written in the code. The
// repository is public, so a flag in the source would be readable by anyone
// without solving anything. 16 random bytes is 128 bits: impossible to guess.
function generateFlag() {
  return `COBWEB{${crypto.randomBytes(16).toString('hex')}}`;
}

// Gives every challenge in the config a row, with a fresh flag and vulnerable
// mode on. INSERT OR IGNORE skips challenges that already have one, so this
// is safe to run on every start, and a challenge added in a later milestone
// works without reseeding.
function syncChallenges() {
  const insert = db.prepare('INSERT OR IGNORE INTO challenges (id, flag) VALUES (?, ?)');
  for (const challenge of challengeList) {
    insert.run(challenge.id, generateFlag());
  }
}

function findChallenge(id) {
  return challengeList.find((challenge) => challenge.id === id) || null;
}

function getRow(id) {
  const row = db.prepare('SELECT id, flag, vulnerable, solved_at FROM challenges WHERE id = ?').get(id);
  // A typo in an id is a bug in our code, so fail loudly rather than quietly
  // treating the challenge as secure or vulnerable.
  if (!row) {
    throw new Error(`Unknown challenge id: ${id}`);
  }
  return row;
}

// Read from the database on every call, so switching the mode on the
// challenges page takes effect on the very next request.
function isVulnerable(id) {
  return getRow(id).vulnerable === 1;
}

function getFlag(id) {
  return getRow(id).flag;
}

function setVulnerable(id, vulnerable) {
  getRow(id);
  db.prepare('UPDATE challenges SET vulnerable = ? WHERE id = ?').run(vulnerable ? 1 : 0, id);
}

// Returns the matching challenge and whether it was solved before, or null if
// the text isn't any challenge's flag.
function submitFlag(flag) {
  const row = db.prepare('SELECT id, solved_at FROM challenges WHERE flag = ?').get(flag);
  if (!row) {
    return null;
  }
  if (!row.solved_at) {
    db.prepare('UPDATE challenges SET solved_at = CURRENT_TIMESTAMP WHERE id = ?').run(row.id);
  }
  return { challenge: findChallenge(row.id), alreadySolved: row.solved_at !== null };
}

// The config list with each challenge's mode and solved status added.
// Flags are deliberately left out, so no page can show them by accident.
function listChallenges() {
  const rows = db.prepare('SELECT id, vulnerable, solved_at FROM challenges').all();
  const byId = new Map(rows.map((row) => [row.id, row]));

  return challengeList.map((challenge) => {
    const row = byId.get(challenge.id);
    return {
      ...challenge,
      vulnerable: row ? row.vulnerable === 1 : true,
      solvedAt: row ? row.solved_at : null,
    };
  });
}

module.exports = { syncChallenges, findChallenge, isVulnerable, getFlag, setVulnerable, submitFlag, listChallenges };
