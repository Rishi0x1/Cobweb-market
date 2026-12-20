// Addresses of the fake internal services from services/internal-api, and
// the hand-over of the ssrf-avatar flag to them.

const { getFlag } = require('./middleware/challenges');

// The internal stock service. The app itself only uses it to hand over the
// flag. With npm it's on this computer; in Docker it's only on the lab network.
const INTERNAL_API_URL = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4100';

// The only place the secure avatar import may fetch from.
const IMAGE_CDN_ORIGIN = process.env.IMAGE_CDN_ORIGIN || 'http://127.0.0.1:4101';

// Sends the current flag to the internal service. It's called before every
// avatar import rather than once at startup, so it works whichever process
// starts first, and a reseed's new flag arrives on the next import.
// Failure isn't an error: the service may simply not be running.
async function sendFlagToInternalApi() {
  try {
    await fetch(`${INTERNAL_API_URL}/lab/flag`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flag: getFlag('ssrf-avatar') }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Ignored on purpose; the import will report that the service is down.
  }
}

module.exports = { INTERNAL_API_URL, IMAGE_CDN_ORIGIN, sendFlagToInternalApi };
