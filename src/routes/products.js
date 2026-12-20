const express = require('express');

const db = require('../db');
const readonlyDb = require('../db/readonly');
const { requireLogin } = require('../middleware/auth');
const { parseId } = require('../utils/validation');
const { isVulnerable, getFlag } = require('../middleware/challenges');
const { sendBotVisit } = require('../bot');

const router = express.Router();

// Every product with its average star rating and number of reviews, for the
// product cards. LEFT JOIN keeps products that have no reviews yet: their
// average is NULL and their count is 0.
const listProducts = db.prepare(
  `SELECT products.id, products.name, products.description, products.price_cents,
          AVG(reviews.rating) AS average_rating, COUNT(reviews.id) AS review_count
   FROM products
   LEFT JOIN reviews ON reviews.product_id = products.id
   GROUP BY products.id
   ORDER BY products.id`
);

// How many other products to suggest under a product page.
const SUGGESTION_COUNT = 4;
const findProduct = db.prepare('SELECT id, name, description, price_cents FROM products WHERE id = ?');
const listReviews = db.prepare(
  `SELECT reviews.id, reviews.rating, reviews.body, reviews.created_at, users.username
   FROM reviews
   JOIN users ON users.id = reviews.user_id
   WHERE reviews.product_id = ?
   ORDER BY reviews.created_at DESC, reviews.id DESC`
);
const insertReview = db.prepare(
  'INSERT INTO reviews (product_id, user_id, rating, body) VALUES (?, ?, ?, ?)'
);

// SECURE: the ? placeholders are sent to SQLite separately from the SQL text.
// SQLite reads the SQL first and fixes what it means; the search text arrives
// later as plain data, so nothing in it can change the query.
// '\\' in a JavaScript string is one backslash, so SQLite sees ESCAPE '\'.
const searchProducts = db.prepare(
  `SELECT id, name, description, price_cents
   FROM products
   WHERE name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'
   ORDER BY name`
);

// VULNERABLE: builds the SQL text by pasting the search term into it. Whatever
// the user types becomes part of the SQL itself, so a quote in the search
// ends the string early and everything after it is read as SQL.
// It runs on the read-only connection, so even a successful injection can
// only read (see src/db/readonly.js).
function searchProductsUnsafely(q) {
  const sql = `SELECT id, name, description, price_cents
    FROM products
    WHERE name LIKE '%${q}%' OR description LIKE '%${q}%'
    ORDER BY name`;
  return readonlyDb.prepare(sql).all();
}

const MAX_QUERY_LENGTH = 200;
const MAX_REVIEW_LENGTH = 1000;

// In LIKE, % means "any text" and _ means "any one character". Putting a
// backslash in front of them (and of backslash itself) makes them ordinary
// characters, so searching for "50%" looks for "50%" instead of "50" followed by anything.
// This isn't about SQL injection, which the ? already prevents: it's about
// the search doing what the user meant.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

function averageRating(reviews) {
  if (reviews.length === 0) {
    return null;
  }
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  return total / reviews.length;
}

function renderProductPage(res, product, { status = 200, errors = [], values = {}, notice = null } = {}) {
  const reviews = listReviews.all(product.id);

  // Decides how show.ejs prints review text. Both versions are in that template.
  const rawReviewHtml = isVulnerable('xss-stored');

  if (!rawReviewHtml) {
    // SECURE (second layer): a Content Security Policy tells the browser which
    // scripts it may run. script-src 'self' allows only script files served
    // from our own site, so inline <script> blocks and onerror="..." style
    // attributes are refused. Even if a review ever slipped through unescaped,
    // its script wouldn't run. object-src 'none' blocks plugins, and
    // base-uri 'none' stops an injected <base> tag redirecting our script URLs.
    res.set('Content-Security-Policy', "script-src 'self'; object-src 'none'; base-uri 'none'");
  }

  // "You might also like": the next few products after this one, wrapping
  // round to the start, so every product page suggests different ones.
  const allProducts = listProducts.all();
  const position = allProducts.findIndex((item) => item.id === product.id);
  const suggestions = [];
  for (let step = 1; step <= SUGGESTION_COUNT && step < allProducts.length; step++) {
    suggestions.push(allProducts[(position + step) % allProducts.length]);
  }

  res.status(status).render('products/show', {
    title: product.name,
    product,
    reviews,
    suggestions,
    average: averageRating(reviews),
    errors,
    values,
    notice,
    rawReviewHtml,
  });
}

router.get('/', (req, res) => {
  let developerNote = null;

  if (isVulnerable('warmup-comment')) {
    // VULNERABLE: a note meant for the team is put into the page inside an
    // HTML comment. The browser doesn't display comments, but it still
    // receives them, so anyone who views the page source can read the note.
    developerNote = `TODO before launch: remove the test flag ${getFlag('warmup-comment')}`;
  } else {
    // SECURE: internal notes never go into the HTML at all. Anything sent to
    // the browser has to be treated as public.
    developerNote = null;
  }

  res.render('products/index', { title: 'Shop', products: listProducts.all(), developerNote });
});

router.get('/products/:id', (req, res, next) => {
  const id = parseId(req.params.id);
  const product = id === null ? undefined : findProduct.get(id);
  if (!product) {
    // next() with nothing passes the request on. No later route matches,
    // so it reaches the 404 handler.
    return next();
  }
  // ?review=posted only chooses a fixed message; its text is never shown.
  const notice = req.query.review === 'posted'
    ? 'Thanks! Your review is live. The shop admin reads every new review within a few seconds.'
    : null;
  renderProductPage(res, product, { notice });
});

router.post('/products/:id/reviews', requireLogin, (req, res, next) => {
  const id = parseId(req.params.id);
  const product = id === null ? undefined : findProduct.get(id);
  if (!product) {
    return next();
  }

  const ratingText = typeof req.body.rating === 'string' ? req.body.rating : '';
  const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';

  const errors = [];
  // Checking the text against exactly 1 to 5 rejects "4.5", "0", "6" and "five"
  // in one go. The database CHECK would also refuse them, but with an ugly error.
  if (!/^[1-5]$/.test(ratingText)) {
    errors.push('Choose a rating from 1 to 5.');
  }
  if (body.length === 0) {
    errors.push('Write something in your review.');
  }
  if (body.length > MAX_REVIEW_LENGTH) {
    errors.push(`Reviews can be at most ${MAX_REVIEW_LENGTH} characters.`);
  }

  if (errors.length > 0) {
    return renderProductPage(res, product, { status: 400, errors, values: { rating: ratingText, body } });
  }

  // The review is stored exactly as typed, in both modes. Making it safe to
  // show is the template's job, so the original text is never lost or mangled.
  insertReview.run(product.id, req.user.id, Number(ratingText), body);

  // The admin "reads" every new review: the bot opens this product page as the
  // admin, carrying the xss-stored flag in a readable cookie. This happens in
  // both modes; in secure mode the review just can't do anything to the admin.
  // Not awaited: the visitor shouldn't wait for the bot, and sendBotVisit
  // reports problems by itself rather than throwing.
  sendBotVisit(`/products/${product.id}`, 'xss-stored').catch((err) => console.error(err));

  // Redirect after a successful POST, so refreshing the page loads it again
  // instead of asking the browser to submit the review a second time.
  res.redirect(`/products/${product.id}?review=posted#reviews`);
});

router.get('/search', (req, res) => {
  // A query string can repeat a key (?q=a&q=b), which arrives as an array.
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, MAX_QUERY_LENGTH) : '';

  let results = [];
  let errorMessage = null;

  if (q !== '') {
    if (isVulnerable('sqli-search')) {
      try {
        // VULNERABLE: the search term is pasted into the SQL text.
        results = searchProductsUnsafely(q);
      } catch (err) {
        // VULNERABLE: the database's own error message is shown on the page.
        // It tells an attacker exactly how their input broke the query,
        // which turns guessing into a step-by-step guide.
        errorMessage = `Database error: ${err.message}`;
      }
    } else {
      try {
        // SECURE: the search term is a parameter, never part of the SQL.
        const pattern = `%${escapeLike(q)}%`;
        results = searchProducts.all(pattern, pattern);
      } catch (err) {
        // SECURE: the details go to the server log; the visitor learns nothing.
        console.error(err);
        errorMessage = 'Search is not working right now. Please try again.';
      }
    }
  }

  const highlightMode = isVulnerable('xss-dom') ? 'vulnerable' : 'secure';
  if (highlightMode === 'secure') {
    // SECURE (second layer): the same policy as product pages. Our own
    // js/search-highlight.js is still allowed, because it's a file from our
    // own site, but anything injected into the page can't run a script.
    res.set('Content-Security-Policy', "script-src 'self'; object-src 'none'; base-uri 'none'");
  }

  res.render('products/search', { title: 'Search', q, results, errorMessage, highlightMode });
});

module.exports = router;
