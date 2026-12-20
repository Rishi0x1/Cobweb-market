// The cart and checkout. Mounted at /cart behind requireLogin in app.js,
// so req.user is always set here.

const express = require('express');

const db = require('../db');
const { field, parseId } = require('../utils/validation');

const router = express.Router();

const MAX_QUANTITY = 99;
const MAX_DELIVERY_NOTE_LENGTH = 200;

// Every query below includes "user_id = ?" filled with the logged-in user's own
// id. That's what keeps each cart private: there is no way to name someone
// else's cart, because the user id never comes from the request.
const listCartItems = db.prepare(
  `SELECT cart_items.product_id, cart_items.quantity, products.name, products.price_cents
   FROM cart_items
   JOIN products ON products.id = cart_items.product_id
   WHERE cart_items.user_id = ?
   ORDER BY cart_items.id`
);
const findProduct = db.prepare('SELECT id FROM products WHERE id = ?');
// ON CONFLICT handles "this product is already in the cart" inside one
// statement, using the UNIQUE (user_id, product_id) constraint. MIN() caps the
// total, so adding the same product many times can't go past the limit.
const addToCart = db.prepare(
  `INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)
   ON CONFLICT (user_id, product_id)
   DO UPDATE SET quantity = MIN(quantity + excluded.quantity, ${MAX_QUANTITY})`
);
const setQuantity = db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?');
const removeItem = db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?');
const clearCart = db.prepare('DELETE FROM cart_items WHERE user_id = ?');

const findActiveCoupon = db.prepare('SELECT id, code, percent_off FROM coupons WHERE code = ? AND active = 1');
const findRedemption = db.prepare('SELECT id FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?');
const insertOrder = db.prepare(
  `INSERT INTO orders (user_id, coupon_id, subtotal_cents, discount_cents, total_cents, delivery_note)
   VALUES (?, ?, ?, ?, ?, ?)`
);
const insertOrderItem = db.prepare(
  'INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES (?, ?, ?, ?)'
);
const insertRedemption = db.prepare(
  'INSERT INTO coupon_redemptions (coupon_id, user_id, order_id) VALUES (?, ?, ?)'
);

// Accepts only a whole number from 1 to 99, written as plain digits.
function parseQuantity(value) {
  return typeof value === 'string' && /^[1-9][0-9]?$/.test(value) ? Number(value) : null;
}

function cartSubtotal(items) {
  return items.reduce((sum, item) => sum + item.price_cents * item.quantity, 0);
}

function renderCart(req, res, { status = 200, error = null, values = {} } = {}) {
  const items = listCartItems.all(req.user.id);
  res.status(status).render('cart', {
    title: 'Your cart',
    items,
    subtotal: cartSubtotal(items),
    error,
    values,
  });
}

// The whole checkout runs inside one transaction: either every step happens
// (order saved, items saved, coupon recorded, cart emptied) or none of them do.
// db.transaction() turns this function into one that runs between BEGIN and
// COMMIT, and rolls everything back if it throws.
//
// better-sqlite3 is synchronous and this function never awaits, so no other
// request can run in the middle of it. The coupon check and the coupon record
// happen with nothing in between, which is what stops a coupon being used twice.
const placeOrder = db.transaction((userId, couponCode, deliveryNote) => {
  // Prices come from the products table, right now. Nothing price-related is
  // read from the request, so editing a request in Burp can't change what you pay.
  const items = listCartItems.all(userId);
  if (items.length === 0) {
    return { error: 'Your cart is empty.' };
  }

  const subtotal = cartSubtotal(items);

  let coupon = null;
  let discount = 0;
  if (couponCode !== '') {
    coupon = findActiveCoupon.get(couponCode);
    if (!coupon) {
      return { error: 'That coupon code is not valid.' };
    }
    if (findRedemption.get(coupon.id, userId)) {
      return { error: 'You have already used that coupon.' };
    }
    // Whole cents, rounded to the nearest cent.
    discount = Math.round((subtotal * coupon.percent_off) / 100);
  }

  const total = subtotal - discount;
  const order = insertOrder.run(userId, coupon ? coupon.id : null, subtotal, discount, total, deliveryNote);
  const orderId = order.lastInsertRowid;

  for (const item of items) {
    // A copy of today's price, so the order keeps it even if the price changes later.
    insertOrderItem.run(orderId, item.product_id, item.quantity, item.price_cents);
  }

  if (coupon) {
    insertRedemption.run(coupon.id, userId, orderId);
  }

  clearCart.run(userId);

  return { orderId };
});

router.get('/', (req, res) => {
  renderCart(req, res);
});

router.post('/items', (req, res, next) => {
  const productId = parseId(field(req.body, 'product_id'));
  const quantity = parseQuantity(field(req.body, 'quantity'));

  if (productId === null || !findProduct.get(productId)) {
    return next();
  }
  if (quantity === null) {
    return res.redirect(`/products/${productId}`);
  }

  addToCart.run(req.user.id, productId, quantity);
  res.redirect('/cart');
});

router.post('/items/:productId', (req, res) => {
  const productId = parseId(req.params.productId);
  const quantity = parseQuantity(field(req.body, 'quantity'));

  if (productId === null || quantity === null) {
    return renderCart(req, res, { status: 400, error: `Quantities must be whole numbers from 1 to ${MAX_QUANTITY}.` });
  }

  setQuantity.run(quantity, req.user.id, productId);
  res.redirect('/cart');
});

router.post('/items/:productId/remove', (req, res) => {
  const productId = parseId(req.params.productId);
  if (productId !== null) {
    removeItem.run(req.user.id, productId);
  }
  res.redirect('/cart');
});

router.post('/checkout', (req, res) => {
  const couponCode = field(req.body, 'coupon');
  const deliveryNote = field(req.body, 'delivery_note');

  if (deliveryNote.length > MAX_DELIVERY_NOTE_LENGTH) {
    return renderCart(req, res, {
      status: 400,
      error: `Delivery notes can be at most ${MAX_DELIVERY_NOTE_LENGTH} characters.`,
      values: { coupon: couponCode, delivery_note: deliveryNote },
    });
  }

  const result = placeOrder(req.user.id, couponCode, deliveryNote);

  if (result.error) {
    return renderCart(req, res, {
      status: 400,
      error: result.error,
      values: { coupon: couponCode, delivery_note: deliveryNote },
    });
  }

  res.redirect(`/orders/${result.orderId}`);
});

module.exports = router;
