// "Report a problem": a visitor sends a link to a page on this site, and the
// admin (the bot) opens it to have a look, carrying the xss-dom flag.
//
// Real sites have features like this too: "report this post", support
// tickets with links, moderation queues. They're exactly how a malicious link
// reaches someone with more privileges than the attacker.

const express = require('express');

const { sendBotVisit } = require('../bot');
const { field } = require('../utils/validation');

const router = express.Router();

const MAX_LINK_LENGTH = 2000;

const RESULT_MESSAGES = {
  'rate-limited': 'The admin has had too many reports this minute. Please try again shortly.',
  unreachable: "The admin isn't available right now. Start the bot with `npm run bot`.",
  refused: 'The admin could not open that link.',
};

// Turns what the visitor pasted into a path on this site, or null.
// Accepts both a full link (http://127.0.0.1:3000/search?q=silk) and a path
// (/search?q=silk). Only the path, query and fragment are kept, because the
// bot reaches the app at a different address inside Docker (http://app:3000).
function toOwnPath(link, req) {
  const ownOrigin = `${req.protocol}://${req.get('host')}`;
  let url;
  try {
    // new URL() resolves the link the way a browser would, so tricks such as
    // //other.example or https://other.example end up with a different origin.
    url = new URL(link, ownOrigin);
  } catch {
    return null;
  }
  if (url.origin !== ownOrigin) {
    return null;
  }
  return url.pathname + url.search + url.hash;
}

function renderReport(res, { status = 200, error = null, message = null, value = '' } = {}) {
  res.status(status).render('report', { title: 'Report a problem', error, message, value });
}

router.get('/report', (req, res) => {
  renderReport(res);
});

router.post('/report', async (req, res) => {
  const link = field(req.body, 'url').slice(0, MAX_LINK_LENGTH);
  const path = link === '' ? null : toOwnPath(link, req);

  if (!path) {
    return renderReport(res, {
      status: 400,
      error: 'Paste a link to a page on this site, such as /search?q=silk',
      value: link,
    });
  }

  const result = await sendBotVisit(path, 'xss-dom');
  if (!result.ok) {
    return renderReport(res, { status: 503, error: RESULT_MESSAGES[result.reason], value: link });
  }

  renderReport(res, { message: 'Thanks! The admin will open your link in a few seconds.' });
});

module.exports = router;
