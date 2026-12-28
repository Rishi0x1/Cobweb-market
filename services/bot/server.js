// The admin bot: a headless browser that visits pages of the app as the admin.
// The XSS challenges need a victim whose browser runs the player's script;
// this is that victim.
//
// It's a separate service so a browser never runs inside the app's process,
// and so in Docker it can live on a private network nobody else can reach.

const http = require('node:http');
const { chromium } = require('playwright-core');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 4000;

// The only site the bot will ever visit. In Docker this is http://shop.test:3000,
// the app's name on the private network; when run directly it's the app on loopback.
const APP_ORIGIN = new URL(process.env.APP_URL || 'http://127.0.0.1:3000').origin;

const VISIT_MILLISECONDS = 4000;
const PAGE_LOAD_TIMEOUT_MILLISECONDS = 10000;
const MAX_QUEUE_LENGTH = 10;
const MAX_REQUEST_BYTES = 10 * 1024;

let browser = null;
const queue = [];
let working = false;

// Starting a browser takes about a second, so one is started and reused for
// every job. Each job still gets its own fresh context (see visit()).
async function getBrowser() {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({ headless: true });
  }
  return browser;
}

async function visit(job) {
  const activeBrowser = await getBrowser();

  // A browser context is like a brand-new browser profile: no cookies,
  // storage or history from any earlier job. One player's script can't leave
  // anything behind for the next visit.
  const context = await activeBrowser.newContext();

  try {
    const cookies = [
      {
        // The admin's login. HttpOnly, exactly like a real login cookie, so
        // page JavaScript can't read it even when the player's script runs.
        name: 'session',
        value: job.sessionToken,
        url: APP_ORIGIN,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ];
    if (job.flag) {
      cookies.push({
        // NOT HttpOnly on purpose: document.cookie can read this one. It's
        // the prize for getting a script to run in the admin's browser.
        name: 'flag',
        value: job.flag,
        url: APP_ORIGIN,
        httpOnly: false,
        sameSite: 'Lax',
      });
    }
    await context.addCookies(cookies);

    // Every request the page makes (images, scripts, fetch calls, redirects)
    // passes through here first. Anything not aimed at our app is blocked, so
    // a player's script can't send stolen data out of the lab or make the bot
    // browse the internet. Stolen data has to go to the app's /catcher.
    await context.route('**/*', (route) => {
      const origin = new URL(route.request().url()).origin;
      if (origin === APP_ORIGIN) {
        return route.continue();
      }
      console.log(`[bot] blocked a request to ${origin}`);
      return route.abort();
    });

    const page = await context.newPage();
    console.log(`[bot] visiting ${job.url}`);
    try {
      await page.goto(job.url, { waitUntil: 'load', timeout: PAGE_LOAD_TIMEOUT_MILLISECONDS });
    } catch (err) {
      // A page that never finishes loading is still a visit: scripts on it
      // may already have run. Note it and carry on waiting.
      console.log(`[bot] page did not finish loading: ${err.message.split('\n')[0]}`);
    }
    // Stay on the page for a few seconds, like a person reading it, so
    // scripts that run late or on a timer get their chance.
    await page.waitForTimeout(VISIT_MILLISECONDS);
  } finally {
    // Always runs, even after an error, so contexts never pile up in memory.
    await context.close();
  }
}

// Jobs run one at a time. A browser uses a lot of memory, so running many at
// once would let anyone slow down or crash the bot by sending lots of jobs.
async function workThroughQueue() {
  if (working) {
    return;
  }
  working = true;
  while (queue.length > 0) {
    const job = queue.shift();
    try {
      await visit(job);
    } catch (err) {
      console.error('[bot] visit failed:', err.message);
    }
  }
  working = false;
}

// Checks a job and turns it into the URL to visit. Returns null if it's not acceptable.
function parseJob(data) {
  if (!data || typeof data.path !== 'string' || typeof data.sessionToken !== 'string') {
    return null;
  }
  if (data.flag !== undefined && typeof data.flag !== 'string') {
    return null;
  }

  // The job only names a path; the bot adds the app's origin itself. Then it
  // checks the origin again, because new URL() follows the rules of links:
  // a "path" such as //evil.example or https://evil.example would replace
  // the origin entirely.
  let url;
  try {
    url = new URL(data.path, APP_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== APP_ORIGIN) {
    return null;
  }

  return { url: url.href, sessionToken: data.sessionToken, flag: data.flag };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, { ok: true, queued: queue.length });
  }
  if (req.method !== 'POST' || req.url !== '/visit') {
    return sendJson(res, 404, { error: 'Not found' });
  }

  // Read the request body ourselves, stopping if it gets too big, so nobody
  // can make the bot hold a huge request in memory.
  let body = '';
  let tooLarge = false;
  req.setEncoding('utf8');
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > MAX_REQUEST_BYTES) {
      tooLarge = true;
      req.destroy();
    }
  });
  req.on('end', () => {
    if (tooLarge) {
      return;
    }

    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return sendJson(res, 400, { error: 'The body must be JSON.' });
    }

    const job = parseJob(data);
    if (!job) {
      return sendJson(res, 400, { error: `Jobs must be a path on ${APP_ORIGIN} with a session token.` });
    }

    // 429 Too Many Requests: the queue is full, try again later.
    if (queue.length >= MAX_QUEUE_LENGTH) {
      return sendJson(res, 429, { error: 'The bot is busy. Try again in a minute.' });
    }

    queue.push(job);
    // 202 Accepted: the job is queued, but the visit hasn't happened yet.
    sendJson(res, 202, { queued: true, position: queue.length });
    workThroughQueue();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[bot] listening on http://${HOST}:${PORT}, visiting only ${APP_ORIGIN}`);
});

// Docker sends SIGTERM to stop a container. Closing the browser first means
// no Chromium processes are left behind.
process.on('SIGTERM', async () => {
  if (browser) {
    await browser.close();
  }
  process.exit(0);
});
