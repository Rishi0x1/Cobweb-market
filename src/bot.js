// Sends "visit jobs" to the admin bot service (services/bot).

const db = require('./db');
const { signToken } = require('./auth/tokens');
const { getFlag } = require('./middleware/challenges');

// In Docker the bot is reached by its service name on the private network;
// when run directly it's on loopback.
const BOT_URL = process.env.BOT_URL || 'http://127.0.0.1:4000';

// A simple rate limit for the whole app: at most this many jobs per minute.
// Each visit keeps a browser busy for several seconds, so without a limit one
// player (or one script stuck in a loop) could keep the bot busy for ever.
const MAX_JOBS_PER_MINUTE = 5;
const ONE_MINUTE = 60 * 1000;
const recentJobTimes = [];

function isRateLimited() {
  const now = Date.now();
  // Forget jobs older than a minute; what's left is the last minute's jobs.
  while (recentJobTimes.length > 0 && now - recentJobTimes[0] > ONE_MINUTE) {
    recentJobTimes.shift();
  }
  if (recentJobTimes.length >= MAX_JOBS_PER_MINUTE) {
    return true;
  }
  recentJobTimes.push(now);
  return false;
}

// path: a path on our app, such as /products/3.
// challengeId: whose flag the bot carries, or null for a visit with no flag.
// Returns { ok: true } or { ok: false, reason } where reason is
// 'rate-limited', 'unreachable' or 'refused'.
async function sendBotVisit(path, challengeId) {
  if (isRateLimited()) {
    return { ok: false, reason: 'rate-limited' };
  }

  // The admin's password is random and unknown, so the bot can't log in.
  // Instead the app signs a normal login token for the admin account, the
  // same kind it gives anyone who logs in, and hands it to the bot.
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  if (!admin) {
    return { ok: false, reason: 'refused' };
  }

  const job = {
    path,
    sessionToken: signToken(admin.id),
    flag: challengeId ? getFlag(challengeId) : undefined,
  };

  try {
    const response = await fetch(`${BOT_URL}/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(job),
      // Give up after 3 seconds, so a stopped bot can't leave a page hanging.
      signal: AbortSignal.timeout(3000),
    });
    if (response.status === 429) {
      return { ok: false, reason: 'rate-limited' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'refused' };
    }
  } catch (err) {
    console.log(`[bot] could not reach the bot at ${BOT_URL}: ${err.message}`);
    return { ok: false, reason: 'unreachable' };
  }

  console.log(`[bot] sent the admin bot to ${path}${challengeId ? ` carrying the ${challengeId} flag` : ''}`);
  return { ok: true };
}

module.exports = { sendBotVisit };
