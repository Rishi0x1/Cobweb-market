// The request catcher: a place inside the lab where players receive data
// their attacks send out, such as a cookie stolen by XSS. Real attackers use
// their own server for this; here it's part of the app, so nothing ever has
// to leave your computer, and the admin bot can't reach anywhere else anyway.
//
// Any request to /catcher/<anything> is recorded. /catcher shows the record.

const express = require('express');

const { sendBotVisit } = require('../bot');
const { field } = require('../utils/validation');

const router = express.Router();

const MAX_ENTRIES = 50;
const MAX_BODY_CHARACTERS = 2048;

// Kept in memory only: it empties when the server restarts, which is fine
// for a scratch log and means nothing caught is ever written to disk.
const entries = [];

// Only these headers are recorded. In particular, the Cookie header is never
// recorded. A script running in the admin bot's page that calls
// fetch('/catcher/...') makes the browser attach the bot's cookies, including
// the HttpOnly session cookie. Logging that header would hand out the admin's
// session and defeat the whole point of HttpOnly.
const RECORDED_HEADERS = ['user-agent', 'referer', 'origin', 'content-type'];

function bodyAsText(req) {
  if (req.body === undefined) {
    return '';
  }
  // express.urlencoded already turned form posts into an object.
  return typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
}

const BOT_MESSAGES = {
  sent: 'The bot is on its way. Reload this page in about 5 seconds.',
  'rate-limited': 'The bot has had too many visits this minute. Try again shortly.',
  unreachable: 'The bot isn\'t running. Start it with `npm run bot` in another terminal.',
  refused: 'The bot refused the job.',
};

router.get('/catcher', (req, res) => {
  const botStatus = typeof req.query.bot === 'string' && BOT_MESSAGES[req.query.bot] ? req.query.bot : null;
  res.render('catcher', {
    title: 'Request catcher',
    // Newest first.
    entries: [...entries].reverse(),
    botMessage: botStatus ? BOT_MESSAGES[botStatus] : null,
  });
});

router.post('/catcher', async (req, res) => {
  const action = field(req.body, 'action');

  if (action === 'clear') {
    entries.length = 0;
    return res.redirect('/catcher');
  }

  if (action === 'test-visit') {
    // A visit with no flag, just to show the bot working end to end.
    const result = await sendBotVisit('/catcher/bot-test?hello=from-the-admin-bot', null);
    return res.redirect(`/catcher?bot=${result.ok ? 'sent' : result.reason}`);
  }

  res.redirect('/catcher');
});

// '*rest' matches everything after /catcher/, including more slashes.
// express.text reads any other body as plain text, so whatever a payload
// sends shows up as it was sent.
router.all('/catcher/*rest', express.text({ type: () => true, limit: '10kb' }), (req, res) => {
  const headers = {};
  for (const name of RECORDED_HEADERS) {
    if (req.get(name)) {
      headers[name] = req.get(name);
    }
  }

  const questionMark = req.originalUrl.indexOf('?');
  const entry = {
    time: new Date().toISOString(),
    method: req.method,
    path: req.path,
    query: questionMark === -1 ? '' : req.originalUrl.slice(questionMark + 1),
    headers,
    body: bodyAsText(req).slice(0, MAX_BODY_CHARACTERS),
  };

  entries.push(entry);
  if (entries.length > MAX_ENTRIES) {
    entries.shift();
  }

  console.log(`[catcher] ${entry.method} ${req.originalUrl} (${headers['user-agent'] || 'no user agent'})`);
  res.type('text/plain').send('Caught.');
});

module.exports = router;
