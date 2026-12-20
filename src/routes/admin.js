const express = require('express');

const { SESSION_COOKIE, verifySignedToken } = require('../auth/tokens');
const { getFlag } = require('../middleware/challenges');

const router = express.Router();

// This router is mounted behind requireAdmin in app.js, so every route added
// here is protected without having to remember it on each one.
router.get('/', (req, res) => {
  // The jwt-none flag. Only admins should ever see this page.
  res.render('admin', { title: 'Admin', flag: getFlag('jwt-none') });
});

// The vault checks the token itself, again, with the signature always
// required. requireAdmin trusts whatever loadUser decided, and in jwt-none's
// vulnerable mode loadUser accepts unsigned tokens. The vault doesn't, so the
// only way in is a token signed with the real signing key.
router.get('/vault', (req, res) => {
  const payload = verifySignedToken(req.cookies[SESSION_COOKIE]);

  if (!payload || String(payload.sub) !== String(req.user.id)) {
    return res.status(403).render('error', {
      title: 'The vault is sealed',
      message: 'The vault only opens for an admin token with a valid signature.',
    });
  }

  // The jwt-weak-secret flag.
  res.render('admin-vault', { title: 'Vault', flag: getFlag('jwt-weak-secret') });
});

module.exports = router;
