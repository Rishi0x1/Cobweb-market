// Order history. Mounted at /orders behind requireLogin in app.js,
// so req.user is always set here.

const express = require('express');

const db = require('../db');
const { parseId } = require('../utils/validation');

const router = express.Router();

const listOrders = db.prepare(
  `SELECT orders.id, orders.total_cents, orders.created_at,
          (SELECT SUM(quantity) FROM order_items WHERE order_items.order_id = orders.id) AS item_count
   FROM orders
   WHERE orders.user_id = ?
   ORDER BY orders.id DESC`
);

// "AND user_id = ?" is the ownership check. The id in the URL only says which
// order you're asking for; this condition makes sure it's one of yours.
// Without it, any logged-in user could read any order by changing the number.
const findOwnOrder = db.prepare(
  `SELECT orders.id, orders.subtotal_cents, orders.discount_cents, orders.total_cents,
          orders.delivery_note, orders.created_at, coupons.code AS coupon_code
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

router.get('/', (req, res) => {
  res.render('orders/index', { title: 'Your orders', orders: listOrders.all(req.user.id) });
});

router.get('/:id', (req, res, next) => {
  const id = parseId(req.params.id);
  const order = id === null ? undefined : findOwnOrder.get(id, req.user.id);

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
