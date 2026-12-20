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

// Any made-up origin works here: it only lets new URL() read a bare path.
const PLACEHOLDER_ORIGIN = 'http://cobweb.invalid';

// Turns what the visitor pasted into a path on this site, or null.
// Accepts a full link (http://127.0.0.1:3000/search?q=silk) or just a path
// (/search?q=silk), and keeps only the path, query and fragment.
//
// The host part of a full link is thrown away rather than compared with ours.
// Comparing used to break in Codespaces: the browser sees
// https://<name>-3000.app.github.dev, but the app sits behind GitHub's proxy
// and sees plain http, so every pasted link looked like a different site.
// Dropping the host is just as safe, because the bot always adds the app's
// own origin to the path, so a link to another site simply becomes the same
// path on this site.
function toOwnPath(link) {
  let url;
  try {
    url = new URL(link, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
  // Only web links. This turns away javascript:, data: and file: links,
  // whose "path" isn't a page on any site.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }
  const path = url.pathname + url.search + url.hash;
  // A path that starts with // (from a link such as http://x//other.example)
  // would be read as a link to another host. The bot refuses those too; this
  // check just gives the visitor a clear message instead.
  if (new URL(path, PLACEHOLDER_ORIGIN).origin !== PLACEHOLDER_ORIGIN) {
    return null;
  }
  return path;
}

function renderReport(res, { status = 200, error = null, message = null, value = '' } = {}) {
  res.status(status).render('report', { title: 'Report a problem', error, message, value });
}

router.get('/report', (req, res) => {
  renderReport(res);
});

router.post('/report', async (req, res) => {
  const link = field(req.body, 'url').slice(0, MAX_LINK_LENGTH);
  const path = link === '' ? null : toOwnPath(link);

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
