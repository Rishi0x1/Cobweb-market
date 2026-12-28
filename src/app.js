// This file builds the Express app but doesn't start listening.
// Keeping that in server.js means tests or scripts can load the app
// without opening a network port.

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');

const productRoutes = require('./routes/products');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/orders');
const profileRoutes = require('./routes/profile');
const challengeRoutes = require('./routes/challenges');
const catcherRoutes = require('./routes/catcher');
const reportRoutes = require('./routes/report');
const settingsRoutes = require('./routes/settings');
const csrfLabRoutes = require('./routes/csrf-lab');
const { UPLOADS_DIR } = require('./uploads');
const { loadUser, requireLogin, requireAdmin } = require('./middleware/auth');
const { isVulnerable } = require('./middleware/challenges');
const { cartCount } = require('./middleware/cart-count');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();
const version = require('../package.json').version;
const available = process.env.COBWEB_AVAILABLE || '';
app.locals.version = version;
app.locals.updateVersion = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(available)
  && available.localeCompare(version, 'en', { numeric: true }) > 0 ? available : null;

// By default Express adds "X-Powered-By: Express" to every response.
// It helps no visitor, but it tells an attacker which framework to research.
app.disable('x-powered-by');

app.set('view engine', 'ejs');
// An absolute path, so views are found no matter which folder the app is started from.
app.set('views', path.join(__dirname, 'views'));

// Anything on app.locals is available in every template.
// Money is stored and calculated in whole cents; it's only turned into
// dollars here, at the last moment, for display.
app.locals.formatPrice = (cents) => `$${(cents / 100).toFixed(2)}`;

// Product pictures are named after the product's id: /images/products/3.svg.
// The list of files is read once at startup. Anything without a picture,
// such as a row added to the search results through SQL injection, gets the
// placeholder instead of a broken image.
const PRODUCT_IMAGES = new Set(
  fs.readdirSync(path.join(__dirname, 'public', 'images', 'products'))
    .map((file) => path.basename(file, '.svg')),
);
app.locals.productImage = (id) => (
  /^[0-9]+$/.test(String(id)) && PRODUCT_IMAGES.has(String(id))
    ? `/images/products/${id}.svg`
    : '/images/products/placeholder.svg'
);

// Each product picture sits on one of five pastel tiles, chosen from its id,
// so neighbouring cards look different. Non-numeric ids get the first tile.
app.locals.tileClass = (id) => `tile-${(Number.parseInt(id, 10) || 0) % 5}`;

// The stars for a rating, rounded to the nearest whole star.
app.locals.starText = (rating) => {
  const full = Math.round(Number(rating) || 0);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
};

// Files in public/ (CSS, browser JavaScript, images) are sent as they are.
// This comes before the routes so a request for /css/style.css is answered
// here and never reaches the route handlers.
app.use(express.static(path.join(__dirname, 'public')));

// Uploaded files. express.static picks each file's Content-Type from its
// extension: .png is served as image/png, .html as text/html, .svg as
// image/svg+xml. That's why the extension of an uploaded file matters so much.
app.use('/uploads', express.static(UPLOADS_DIR, {
  // Never list a folder's contents.
  index: false,
  setHeaders(res) {
    if (isVulnerable('upload-avatar')) {
      // VULNERABLE: uploads are served like any other file from our site.
      // An uploaded HTML or SVG file opens as a normal page on our origin,
      // so its scripts can read our cookies and act on our pages.
      return;
    }
    // SECURE: use the Content-Type we send and never guess one from the
    // file's contents. Without this, some browsers could "sniff" HTML inside
    // a file and run it as a web page.
    res.set('X-Content-Type-Options', 'nosniff');
    // SECURE: if a file is ever opened as a page anyway, this allows nothing
    // to load or run, and sandbox treats it as coming from a separate, unknown
    // site, so it can't touch our cookies or pages.
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  },
}));

// Reads HTML form submissions into req.body.
// extended: false uses the simple parser, which can't build nested objects
// from field names like user[role]. We don't need nesting, so we don't allow it.
// The size limit stops someone tying up the server with a huge request body.
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// Reads the Cookie header into req.cookies.
app.use(cookieParser());

// Works out who is logged in, for every route below.
app.use(loadUser);

// The number on the cart badge in the header. Runs after loadUser, because it
// needs to know whose cart to count.
app.use(cartCount);

app.use('/', productRoutes);
app.use('/', authRoutes);
app.use('/', challengeRoutes);
app.use('/', catcherRoutes);
app.use('/', reportRoutes);
// Every route in the admin router sits behind requireAdmin, all in one place.
app.use('/admin', requireAdmin, adminRoutes);
// Each of these areas only makes sense for a logged-in user, so the login
// check is applied once to the whole router.
app.use('/cart', requireLogin, cartRoutes);
app.use('/orders', requireLogin, orderRoutes);
app.use('/profile', requireLogin, profileRoutes);
app.use('/csrf-lab', requireLogin, csrfLabRoutes);
// /settings and /premium. requireLogin is on each of its routes instead of
// here: mounted at the root, it would also catch unknown URLs and send them
// to the login page instead of a 404.
app.use('/', settingsRoutes);

// These must come last: Express runs middleware in the order it was added,
// so they only run if nothing above has already answered the request.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
