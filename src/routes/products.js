const express = require('express');

const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { parseId } = require('../utils/validation');
const { isVulnerable, getFlag } = require('../middleware/challenges');

const router = express.Router();

const listProducts = db.prepare('SELECT id, name, description, price_cents FROM products ORDER BY id');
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

// The ? placeholders are sent to SQLite separately from the SQL text. SQLite
// reads the SQL first and fixes what it means; the search text arrives later
// as plain data, so nothing in it can change the query.
// '\\' in a JavaScript string is one backslash, so SQLite sees ESCAPE '\'.
const searchProducts = db.prepare(
  `SELECT id, name, description, price_cents
   FROM products
   WHERE name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'
   ORDER BY name`
);

const MAX_QUERY_LENGTH = 100;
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

function renderProductPage(res, product, { status = 200, errors = [], values = {} } = {}) {
  const reviews = listReviews.all(product.id);
  res.status(status).render('products/show', {
    title: product.name,
    product,
    reviews,
    average: averageRating(reviews),
    errors,
    values,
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
  renderProductPage(res, product);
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

  // The review is stored exactly as typed. Making it safe to show is the
  // template's job (<%= escapes it), so the original text is never lost or mangled.
  insertReview.run(product.id, req.user.id, Number(ratingText), body);

  // Redirect after a successful POST, so refreshing the page loads it again
  // instead of asking the browser to submit the review a second time.
  res.redirect(`/products/${product.id}#reviews`);
});

router.get('/search', (req, res) => {
  // A query string can repeat a key (?q=a&q=b), which arrives as an array.
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, MAX_QUERY_LENGTH) : '';

  let results = [];
  if (q !== '') {
    const pattern = `%${escapeLike(q)}%`;
    results = searchProducts.all(pattern, pattern);
  }

  res.render('products/search', { title: 'Search', q, results });
});

module.exports = router;
