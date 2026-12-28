// Authentication: who is making this request? (loadUser)
// Authorisation: are they allowed to do this? (requireLogin, requireAdmin)

const db = require('../db');
const { SESSION_COOKIE, verifyToken } = require('../auth/tokens');

// Only the columns pages need. The password hash never leaves this query.
const findUserById = db.prepare('SELECT id, username, email, role FROM users WHERE id = ?');

// Runs on every request. It never blocks anything: it only works out who the
// visitor is, and leaves decisions to requireLogin and requireAdmin.
function loadUser(req, res, next) {
  req.user = null;

  const token = req.cookies[SESSION_COOKIE];
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      // The token may be valid while the user no longer exists, for example
      // after a reseed. `|| null` treats that the same as not logged in.
      req.user = findUserById.get(payload.sub) || null;
    }
  }

  // res.locals is available in every template, which is how the navbar knows who you are.
  res.locals.user = req.user;
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) {
    return res.redirect(req.baseUrl === '/csrf-lab' ? '/login?next=csrf-lab' : '/login');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.redirect('/login');
  }
  // 403 Forbidden means "we know who you are, and you're not allowed".
  // It's different from 401, which means "we don't know who you are".
  if (req.user.role !== 'admin') {
    return res.status(403).render('error', {
      title: 'Access denied',
      message: "You don't have permission to see this page.",
    });
  }
  next();
}

module.exports = { loadUser, requireLogin, requireAdmin };
