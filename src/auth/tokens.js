// Creates and checks the login tokens (JWTs) and the cookie that carries them.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const db = require('../db');
const { isVulnerable } = require('../middleware/challenges');

const SESSION_COOKIE = 'session';
const TOKEN_LIFETIME_SECONDS = 2 * 60 * 60;

// Kept next to the database, so it is git-ignored and, in Docker, lives in the volume.
const SECRET_PATH = process.env.JWT_SECRET_PATH || path.join(__dirname, '..', '..', 'data', 'jwt-secret');

// Anyone who knows the secret can sign a token saying "I am user 1" and the
// server will believe it. So it must be long and random: short or guessable
// secrets can be cracked offline from any token an attacker gets hold of.
function loadSecret() {
  if (process.env.JWT_SECRET) {
    if (process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters long.');
    }
    return process.env.JWT_SECRET;
  }

  try {
    return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  } catch (err) {
    // ENOENT means "no such file", which is expected on the first start.
    // Any other error, such as no permission to read it, is a real problem.
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }

  // 64 random bytes is 512 bits: far too many possibilities to ever guess.
  const secret = crypto.randomBytes(64).toString('hex');
  fs.mkdirSync(path.dirname(SECRET_PATH), { recursive: true });
  // mode 0o600: only the file's owner can read it (on Linux and macOS).
  // flag 'wx': fail if the file already exists, rather than overwrite a secret
  // that another process created a moment ago.
  fs.writeFileSync(SECRET_PATH, secret, { mode: 0o600, flag: 'wx' });
  return secret;
}

const SECRET = loadSecret();

// For jwt-weak-secret: common passwords, every one of them near the top of
// the well-known rockyou.txt password list. One is picked at random per install.
const WEAK_SECRETS = [
  'sunshine', 'princess', 'football', 'iloveyou', 'dragon',
  'monkey', 'shadow', 'superman', 'butterfly', 'chocolate',
];

// The weak secret is stored in the database, like a flag, so it changes per
// install. It's picked the first time it's needed, so a reseed (which empties
// lab_secrets) picks a new one.
function getWeakSecret() {
  const row = db.prepare("SELECT value FROM lab_secrets WHERE name = 'weak_jwt_secret'").get();
  if (row) {
    return row.value;
  }
  const choice = WEAK_SECRETS[crypto.randomInt(WEAK_SECRETS.length)];
  db.prepare("INSERT OR IGNORE INTO lab_secrets (name, value) VALUES ('weak_jwt_secret', ?)").run(choice);
  return db.prepare("SELECT value FROM lab_secrets WHERE name = 'weak_jwt_secret'").get().value;
}

// The key used both to sign new tokens and to check them.
function signingSecret() {
  if (isVulnerable('jwt-weak-secret')) {
    // VULNERABLE: a common password as the signing key. Every token the
    // server hands out is a sample an attacker can test guesses against
    // offline: sign the same header and payload with each candidate, and
    // the one that reproduces the signature is the key.
    return getWeakSecret();
  }
  // SECURE: 64 random bytes. No password list contains it, and trying every
  // possible value would take longer than the age of the universe.
  return SECRET;
}

function signToken(userId) {
  // The token only says who you are (sub = subject). Your role is looked up in
  // the database on every request, so if an admin demotes someone, it takes
  // effect at once instead of when their token expires.
  return jwt.sign({}, signingSecret(), {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: TOKEN_LIFETIME_SECONDS,
  });
}

// Checks the signature, always. Returns the payload, or null if the token is
// invalid or expired. The admin vault uses this directly, in both modes.
function verifySignedToken(token) {
  try {
    // Only HS256 is accepted. Without this list, the library would go by the
    // "alg" field in the token's own header, and the attacker writes that header.
    return jwt.verify(token, signingSecret(), { algorithms: ['HS256'] });
  } catch {
    return null;
  }
}

// Used on every request to work out who is logged in.
function verifyToken(token) {
  if (isVulnerable('jwt-none')) {
    // VULNERABLE: decode() reads the token WITHOUT checking anything. The code
    // then trusts the "alg" the token claims for itself, and "none" means
    // "this token isn't signed". Whoever writes the token writes its header,
    // so an attacker can declare their own token unsigned and put any user
    // id in the payload.
    const decoded = jwt.decode(token, { complete: true });
    const alg = decoded && typeof decoded.header.alg === 'string' ? decoded.header.alg : '';
    if (alg.toLowerCase() === 'none' && decoded.payload && typeof decoded.payload === 'object') {
      return decoded.payload;
    }
  }

  // SECURE: the server decides which algorithm is acceptable (HS256 only),
  // never the token. An unsigned token, or one that claims another
  // algorithm, fails the check.
  return verifySignedToken(token);
}

const cookieOptions = {
  // Page JavaScript can't read this cookie, so even if an attacker gets a
  // script onto a page, it can't steal the session token.
  httpOnly: true,
  // The browser doesn't attach this cookie to POST requests that another site
  // starts, which blocks cross-site request forgery on our forms.
  sameSite: 'lax',
  // No `secure` flag: the lab runs on plain http://127.0.0.1, and a Secure
  // cookie is only sent over HTTPS, so you could never stay logged in.
  // On a real site served over HTTPS this must be true.
  path: '/',
};

function setSessionCookie(res, userId) {
  res.cookie(SESSION_COOKIE, signToken(userId), {
    ...cookieOptions,
    // maxAge is in milliseconds. Matching the token lifetime means the browser
    // throws the cookie away at the same moment the token stops working.
    maxAge: TOKEN_LIFETIME_SECONDS * 1000,
  });
}

function clearSessionCookie(res) {
  // The browser only deletes a cookie if the path and other options match
  // the ones it was set with, so reuse the same options.
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

module.exports = {
  SESSION_COOKIE,
  signToken,
  verifyToken,
  verifySignedToken,
  setSessionCookie,
  clearSessionCookie,
};
