// Puts the number of items in the visitor's cart on res.locals, so the header
// can show it on every page, like the basket badge on a real shop.

const db = require('../db');

// "user_id = ?" is filled from the login token, never from the request, so
// the badge can only ever count your own cart.
const countCartItems = db.prepare(
  'SELECT COALESCE(SUM(quantity), 0) AS count FROM cart_items WHERE user_id = ?'
);

function cartCount(req, res, next) {
  res.locals.cartCount = req.user ? countCartItems.get(req.user.id).count : 0;
  next();
}

module.exports = { cartCount };
