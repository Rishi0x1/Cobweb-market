// Preferences (theme, language, notifications) and the premium page.
// Every route needs a login, so each one starts with requireLogin.

const express = require('express');

const db = require('../db');
const { isVulnerable, getFlag } = require('../middleware/challenges');
const { labGuardAllowsWrite } = require('../lab-guard-prototype');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

const findSettings = db.prepare('SELECT settings_json FROM users WHERE id = ?');
const saveSettings = db.prepare('UPDATE users SET settings_json = ? WHERE id = ?');

// Every setting that exists, and the values each one may take.
const ALLOWED_SETTINGS = {
  theme: ['light', 'dark', 'cobweb'],
  language: ['en', 'fr', 'es'],
  notifications: [true, false],
};

// The names that reach an object's prototype instead of the object itself.
const FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// VULNERABLE: a hand-written deep merge, like the ones in many codebases and
// in old versions of popular libraries. It copies every key of source onto
// target, going into nested objects.
//
// The problem is the key "__proto__". JSON.parse makes it an ordinary key,
// but target["__proto__"] is not an ordinary property: it's the object's
// PROTOTYPE, which for a plain object is Object.prototype, shared by almost
// every object in the whole server. Merging into it changes all of them.
// "constructor" leads there too: target.constructor is Object, and
// Object.prototype is the same shared object.
function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (isPlainObject(value)) {
      const existing = target[key];
      if (existing === null || (typeof existing !== 'object' && typeof existing !== 'function')) {
        if (!labGuardAllowsWrite(target, key, {})) {
          continue;
        }
        target[key] = {};
      }
      deepMerge(target[key], value);
    } else {
      // The always-on lab guard, separate from the challenge: only true/false
      // may land on Object.prototype (see src/lab-guard-prototype.js).
      if (!labGuardAllowsWrite(target, key, value)) {
        continue;
      }
      target[key] = value;
    }
  }
  return target;
}

// SECURE: builds a brand-new settings object, accepting only known settings
// with known values. Returns { settings } or { error }.
function applySettingsSafely(stored, incoming) {
  // Object.create(null) makes an object with NO prototype. Even if a
  // "__proto__" key got this far, it would just be an ordinary property
  // here, with nothing shared behind it to pollute.
  const settings = Object.create(null);

  for (const name of Object.keys(ALLOWED_SETTINGS)) {
    if (ALLOWED_SETTINGS[name].includes(stored[name])) {
      settings[name] = stored[name];
    }
  }

  for (const key of Object.keys(incoming)) {
    if (FORBIDDEN_KEYS.includes(key)) {
      return { error: `"${key}" is not allowed.` };
    }
    // Object.hasOwn only looks at ALLOWED_SETTINGS's own keys, never at
    // anything inherited, so a polluted prototype can't add a setting.
    if (!Object.hasOwn(ALLOWED_SETTINGS, key)) {
      return { error: `Unknown setting "${key}".` };
    }
    if (!ALLOWED_SETTINGS[key].includes(incoming[key])) {
      return { error: `That value isn't allowed for "${key}".` };
    }
    settings[key] = incoming[key];
  }

  return { settings };
}

function loadSettings(userId) {
  return JSON.parse(findSettings.get(userId).settings_json);
}

router.get('/settings', requireLogin, (req, res) => {
  res.render('settings', { title: 'Settings', settings: loadSettings(req.user.id) });
});

// Takes JSON, sent by the settings page's script. express.json() is only
// added to this route, because it's the only one that accepts JSON.
router.post('/settings', requireLogin, express.json({ limit: '10kb' }), (req, res) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ error: 'Send a JSON object.' });
  }

  const stored = loadSettings(req.user.id);
  let settings;

  if (isVulnerable('proto-settings')) {
    // VULNERABLE: whatever JSON arrives is merged straight in.
    settings = deepMerge(stored, req.body);
  } else {
    // SECURE: only known settings with allowed values.
    const result = applySettingsSafely(stored, req.body);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    settings = result.settings;
  }

  // JSON.stringify only writes an object's OWN properties, so anything that
  // went onto the prototype isn't saved. It lives in the server's memory,
  // for every user, until the server restarts or it's cleaned up.
  saveSettings.run(JSON.stringify(settings), req.user.id);
  res.json({ ok: true, settings });
});

router.get('/premium', requireLogin, (req, res) => {
  // A fresh object, built for this request. No account in the shop has
  // isPremium: premium membership hasn't launched yet.
  const account = { username: req.user.username, role: req.user.role };

  let isPremium;
  if (isVulnerable('proto-settings')) {
    // VULNERABLE: reading account.isPremium also looks up the prototype
    // chain. If Object.prototype has isPremium: true, so does every account.
    isPremium = account.isPremium === true;
  } else {
    // SECURE: only the account's own property counts, never an inherited
    // one. This still works if pollution happened earlier, before the switch.
    isPremium = Object.hasOwn(account, 'isPremium') && account.isPremium === true;
  }

  if (!isPremium) {
    return res.status(403).render('error', {
      title: 'Premium members only',
      message: "This page is for accounts with isPremium set, and yours doesn't have it. Premium membership is coming soon.",
    });
  }

  res.render('premium', { title: 'Premium', flag: getFlag('proto-settings') });
});

module.exports = router;
