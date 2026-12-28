const express = require('express');
const { formToken, requireFormToken } = require('../middleware/csrf');
const { isVulnerable, getFlag } = require('../middleware/challenges');

const router = express.Router();

// Fictional inputs for a top-level form POST with an explicit SameSite=Lax
// cookie belonging to the shop. No request goes to any of these hosts.
const pages = [
  { id: 'shop', host: 'shop.example.test', sameSite: true, shopForm: true },
  { id: 'news', host: 'news.example.test', sameSite: true, shopForm: false },
  { id: 'other', host: 'other.test', sameSite: false, shopForm: false },
];

function simulate(page, signedIn, vulnerable) {
  const hasSession = signedIn && page.sameSite;
  const hasValidToken = signedIn && page.shopForm;
  let accepted;
  if (vulnerable) {
    // VULNERABLE: a session alone authorizes the fictional change.
    accepted = hasSession;
  } else {
    // SECURE: the simulated shop also checks the form token.
    accepted = hasSession && hasValidToken;
  }
  return { hasSession, hasValidToken, accepted };
}

function renderLab(req, res, page, signedIn, runSimulation = false) {
  const vulnerable = isVulnerable('csrf-profile');
  const outcome = runSimulation ? simulate(page, signedIn, vulnerable) : null;
  res.render('csrf-lab', {
    title: 'Unwanted Gift', pages, page, signedIn, vulnerable, outcome,
    csrfToken: formToken(req),
    flag: outcome?.accepted && !page.shopForm ? getFlag('csrf-profile') : null,
  });
}

router.get('/', (req, res) => renderLab(req, res, pages[0], true));

router.post('/', requireFormToken, (req, res) => {
  const page = pages.find((item) => item.id === req.body.page);
  if (!page || !['yes', 'no'].includes(req.body.signedIn)) {
    return res.sendStatus(400);
  }
  renderLab(req, res, page, req.body.signedIn === 'yes', true);
});

module.exports = router;
