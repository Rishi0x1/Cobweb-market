const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');

const db = require('../db');
const { setSessionCookie, clearSessionCookie } = require('../auth/tokens');

const router = express.Router();

// Same cost as the seed script. Every +1 doubles the work for an attacker
// guessing passwords against a stolen hash.
const BCRYPT_COST = 12;

// A hash of a random password nobody knows. Login compares against it when the
// username doesn't exist, so a wrong username takes as long as a wrong password.
// Otherwise an attacker could time the responses to find out which usernames exist.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), BCRYPT_COST);

const findUserForLogin = db.prepare('SELECT id, password_hash FROM users WHERE username = ?');
const insertUser = db.prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)');

// Form fields arrive as text, but a request can be crafted to send a field
// twice (?username=a&username=b), which arrives as an array. Treating anything
// that isn't a string as empty means the code below only ever sees strings.
function field(body, name) {
  const value = body[name];
  return typeof value === 'string' ? value.trim() : '';
}

function validateSignup({ username, email, password }) {
  const errors = [];

  // A strict allowlist of characters keeps usernames readable and stops
  // look-alike tricks with spaces or unusual Unicode letters.
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    errors.push('Username must be 3 to 20 letters, digits or underscores.');
  }

  // Only a basic shape check: something@something.something. Fully validating
  // email addresses is famously hard; real sites send a confirmation link instead.
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Enter a valid email address.');
  }

  if (password.length < 10) {
    errors.push('Password must be at least 10 characters.');
  }
  // bcrypt only uses the first 72 bytes of a password and silently ignores
  // the rest. Refusing longer passwords is better than pretending to use them.
  // Bytes, not characters: an emoji is one character but 4 bytes.
  if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.push('Password must be at most 72 bytes long.');
  }

  return errors;
}

router.get('/signup', (req, res) => {
  if (req.user) {
    return res.redirect('/');
  }
  res.render('signup', { title: 'Sign up', errors: [], values: {} });
});

router.post('/signup', async (req, res) => {
  if (req.user) {
    return res.redirect('/');
  }

  const username = field(req.body, 'username');
  const email = field(req.body, 'email');
  // Passwords aren't trimmed: a space at the end is a real part of the password.
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  // The browser's form checks can be skipped entirely, for example with Burp,
  // so the server checks everything again. This is the check that counts.
  const errors = validateSignup({ username, email, password });
  if (errors.length > 0) {
    // The password is never sent back to the page.
    return res.status(400).render('signup', { title: 'Sign up', errors, values: { username, email } });
  }

  // The async version lets the server handle other requests while hashing.
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  let result;
  try {
    result = insertUser.run(username, email, passwordHash);
  } catch (err) {
    // Rely on the database's UNIQUE constraint rather than checking first:
    // two signups for the same name at the same moment could both pass a check,
    // but only one can pass the constraint.
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(400).render('signup', {
        title: 'Sign up',
        errors: ['That username or email is already taken.'],
        values: { username, email },
      });
    }
    throw err;
  }

  setSessionCookie(res, result.lastInsertRowid);
  res.redirect('/');
});

router.get('/login', (req, res) => {
  if (req.user) {
    return res.redirect('/');
  }
  res.render('login', { title: 'Log in', error: null, values: {} });
});

router.post('/login', async (req, res) => {
  const username = field(req.body, 'username');
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  const user = findUserForLogin.get(username);

  // Always run one bcrypt comparison, whether or not the user exists, so both
  // kinds of failure take the same time.
  const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !passwordMatches) {
    // One message for both mistakes. "No such user" would let anyone check
    // which usernames exist, giving them half of a login for free.
    return res.status(401).render('login', {
      title: 'Log in',
      error: 'Invalid username or password.',
      values: { username },
    });
  }

  setSessionCookie(res, user.id);
  res.redirect('/');
});

// POST, not GET: a GET link can be triggered from any other site, for example
// by an <img> tag, while SameSite=Lax stops other sites sending us POSTs with your cookie.
router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.redirect('/');
});

module.exports = router;
