const express = require('express');

const router = express.Router();

// This router is mounted behind requireAdmin in app.js, so every route added
// here later is protected without having to remember it on each one.
router.get('/', (req, res) => {
  res.render('admin', { title: 'Admin' });
});

module.exports = router;
