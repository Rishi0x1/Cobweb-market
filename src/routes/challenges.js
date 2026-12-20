// The challenge list with its mode toggles, and the scoreboard.
//
// Neither needs a login. This is a single-player lab on your own computer, and
// several challenges break logging in on purpose. If the toggle needed a login,
// a broken login could lock you out of switching that challenge back to secure.

const express = require('express');

const { findChallenge, setVulnerable, submitFlag, listChallenges } = require('../middleware/challenges');
const { field } = require('../utils/validation');
const { listPollution, cleanUpPollution } = require('../lab-guard-prototype');

const router = express.Router();

const MAX_FLAG_LENGTH = 200;

router.get('/challenges', (req, res) => {
  res.render('challenges', {
    title: 'Challenges',
    challenges: listChallenges(),
    // Properties added to Object.prototype by the proto-settings challenge.
    pollution: listPollution(),
  });
});

// Undoes prototype pollution without restarting the server. Switching
// proto-settings to secure doesn't do this: the secure merge stops NEW
// pollution, but what's already on Object.prototype stays until removed.
router.post('/challenges/proto-settings/cleanup', (req, res) => {
  cleanUpPollution();
  res.redirect('/challenges#proto-settings');
});

router.post('/challenges/:id/mode', (req, res, next) => {
  // Only ids from the config are accepted, so the URL can't name anything else.
  const challenge = findChallenge(req.params.id);
  const mode = field(req.body, 'mode');

  if (!challenge || (mode !== 'vulnerable' && mode !== 'secure')) {
    return next();
  }

  setVulnerable(challenge.id, mode === 'vulnerable');
  res.redirect(`/challenges#${challenge.id}`);
});

function renderScoreboard(res, { status = 200, result = null } = {}) {
  const challenges = listChallenges();
  res.status(status).render('scoreboard', {
    title: 'Scoreboard',
    challenges,
    solvedCount: challenges.filter((challenge) => challenge.solvedAt).length,
    result,
  });
}

router.get('/scoreboard', (req, res) => {
  renderScoreboard(res);
});

router.post('/scoreboard', (req, res) => {
  const flag = field(req.body, 'flag').slice(0, MAX_FLAG_LENGTH);
  const outcome = flag === '' ? null : submitFlag(flag);

  if (!outcome) {
    return renderScoreboard(res, { status: 400, result: { type: 'wrong' } });
  }

  renderScoreboard(res, {
    result: { type: outcome.alreadySolved ? 'repeat' : 'correct', name: outcome.challenge.name },
  });
});

module.exports = router;
