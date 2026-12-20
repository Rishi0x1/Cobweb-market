// Creates and checks the login tokens (JWTs) and the cookie that carries them.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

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

function signToken(userId) {
  // The token only says who you are (sub = subject). Your role is looked up in
  // the database on every request, so if an admin demotes someone, it takes
  // effect at once instead of when their token expires.
  return jwt.sign({}, SECRET, {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: TOKEN_LIFETIME_SECONDS,
  });
}

// Returns the token's payload, or null if the token is invalid or expired.
function verifyToken(token) {
  try {
    // Only HS256 is accepted. Without this list, the library would go by the
    // "alg" field in the token's own header, and the attacker writes that header.
    return jwt.verify(token, SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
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

module.exports = { SESSION_COOKIE, signToken, verifyToken, setSessionCookie, clearSessionCookie };
