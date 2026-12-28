const crypto = require('node:crypto');
const { SESSION_COOKIE } = require('../auth/tokens');

// A separate key keeps form protection independent of the JWT lessons.
// Restarting the app invalidates open forms. Reloading gets a fresh token.
const formKey = crypto.randomBytes(32);

// Only use this after requireLogin. Bind the form to the exact signed-in session.
function formToken(req) {
  return crypto.createHmac('sha256', formKey)
    .update(req.cookies[SESSION_COOKIE])
    .digest('hex');
}

function requireFormToken(req, res, next) {
  const supplied = req.body?._csrf;
  if (Object.hasOwn(req.body || {}, '_csrf') && typeof supplied === 'string'
      && /^[a-f0-9]{64}$/.test(supplied)
      && crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(formToken(req)))) {
    return next();
  }
  return res.status(403).render('error', {
    title: 'Form verification failed',
    message: 'Reload the form and try again.',
  });
}

module.exports = { formToken, requireFormToken };
