// Order history. Mounted at /orders behind requireLogin in app.js,
// so req.user is always set here.

const express = require('express');

const db = require('../db');
const { parseId } = require('../utils/validation');
const { isVulnerable, getFlag } = require('../middleware/challenges');

const router = express.Router();

const listOrders = db.prepare(
  `SELECT orders.id, orders.total_cents, orders.created_at,
          (SELECT SUM(quantity) FROM order_items WHERE order_items.order_id = orders.id) AS item_count
   FROM orders
   WHERE orders.user_id = ?
   ORDER BY orders.id DESC`
);

const ORDER_COLUMNS = `orders.id, orders.subtotal_cents, orders.discount_cents, orders.total_cents,
          orders.delivery_note, orders.created_at, coupons.code AS coupon_code`;

// VULNERABLE: finds an order by its id alone. Nothing in the query says whose
// order it has to be, so any logged-in user gets any order they ask for.
const findAnyOrder = db.prepare(
  `SELECT ${ORDER_COLUMNS}
   FROM orders
   LEFT JOIN coupons ON coupons.id = orders.coupon_id
   WHERE orders.id = ?`
);

// SECURE: "AND user_id = ?" is the ownership check. The id in the URL only
// says which order you're asking for; this condition makes sure it's one of
// yours. The user id comes from the login token, never from the request.
const findOwnOrder = db.prepare(
  `SELECT ${ORDER_COLUMNS}
   FROM orders
   LEFT JOIN coupons ON coupons.id = orders.coupon_id
   WHERE orders.id = ? AND orders.user_id = ?`
);
const listOrderItems = db.prepare(
  `SELECT order_items.quantity, order_items.unit_price_cents, products.id AS product_id, products.name
   FROM order_items
   JOIN products ON products.id = order_items.product_id
   WHERE order_items.order_id = ?
   ORDER BY order_items.id`
);

// The most times this user has redeemed any one coupon. Every coupon is meant
// to be used once per customer, so anything above 1 means the race was won.
const mostRedemptionsOfOneCoupon = db.prepare(
  `SELECT COALESCE(MAX(times), 0) AS times FROM (
     SELECT COUNT(*) AS times FROM coupon_redemptions WHERE user_id = ? GROUP BY coupon_id
   )`
);

router.get('/', (req, res) => {
  const { times } = mostRedemptionsOfOneCoupon.get(req.user.id);
  res.render('orders/index', {
    title: 'Your orders',
    orders: listOrders.all(req.user.id),
    // The race-coupon flag, for anyone who used a one-time coupon more than once.
    loyaltyFlag: times > 1 ? getFlag('race-coupon') : null,
    couponUses: times,
  });
});

router.get('/:id', (req, res, next) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return next();
  }

  let order;
  if (isVulnerable('idor-orders')) {
    // VULNERABLE: the user is logged in (authentication), so the code assumes
    // they may see whatever order the URL names. Nobody checks authorisation:
    // is this order theirs?
    order = findAnyOrder.get(id);
  } else {
    // SECURE: the order must belong to the logged-in user.
    order = findOwnOrder.get(id, req.user.id);
  }

  // Someone else's order gets exactly the same 404 as an order that doesn't
  // exist. A 403 would confirm that the order exists, which is already a leak.
  if (!order) {
    return next();
  }

  res.render('orders/show', {
    title: `Order #${order.id}`,
    order,
    items: listOrderItems.all(order.id),
  });
});

module.exports = router;
