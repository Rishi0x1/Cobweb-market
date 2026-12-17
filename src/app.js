// This file builds the Express app but doesn't start listening.
// Keeping that in server.js means tests or scripts can load the app
// without opening a network port.

const path = require('node:path');
const express = require('express');

const homeRoutes = require('./routes/home');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

// By default Express adds "X-Powered-By: Express" to every response.
// It helps no visitor, but it tells an attacker which framework to research.
app.disable('x-powered-by');

app.set('view engine', 'ejs');
// An absolute path, so views are found no matter which folder the app is started from.
app.set('views', path.join(__dirname, 'views'));

// Files in public/ (CSS, browser JavaScript, images) are sent as they are.
// This comes before the routes so a request for /css/style.css is answered
// here and never reaches the route handlers.
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', homeRoutes);

// These must come last: Express runs middleware in the order it was added,
// so they only run if nothing above has already answered the request.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
