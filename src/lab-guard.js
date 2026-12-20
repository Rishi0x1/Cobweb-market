// The lab guard: every request the app makes to a URL a player chose goes
// through here, in BOTH modes of every challenge. It's not part of any
// challenge. It's what keeps a deliberately vulnerable app from being used to
// reach the real internet, your home network or a cloud metadata service.
//
// How it works:
// 1. Look up the host name's IP addresses ourselves, with DNS.
// 2. Check every address against a short allowlist (the lab's own networks).
//    Addresses are checked, not names, because a name like "evil.example"
//    can point at any address, and "127.1" or "2130706433" are spellings of
//    127.0.0.1 that a text check would miss.
// 3. Connect to exactly the address we checked. Otherwise the HTTP library
//    would do its own second DNS lookup, and a hostile DNS server could
//    answer "safe" the first time and "metadata" the second ("DNS rebinding").
// 4. Never follow redirects: a lab address could redirect us anywhere.
// 5. Give up after a few seconds and a megabyte.

const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns');
const net = require('node:net');

const TIMEOUT_MS = 5000;
const MAX_BYTES = 1024 * 1024;

// Which networks count as "the lab". With npm that's only this computer's
// loopback addresses, never your home network. docker-compose sets it to the
// lab network's own subnet.
const ALLOWED_CIDRS = (process.env.LAB_ALLOWED_CIDRS || '127.0.0.0/8,::1/128')
  .split(',')
  .map((cidr) => cidr.trim())
  .filter(Boolean);

const allowed = new net.BlockList();
for (const cidr of ALLOWED_CIDRS) {
  const [address, prefix] = cidr.split('/');
  allowed.addSubnet(address, Number(prefix), net.isIPv6(address) ? 'ipv6' : 'ipv4');
}

// Refused even if someone adds them to LAB_ALLOWED_CIDRS by mistake.
// 169.254.0.0/16 is "link-local": cloud providers serve instance metadata
// (including temporary credentials) at 169.254.169.254. fe80::/10 is the IPv6
// equivalent, and fd00:ec2::254 is AWS's IPv6 metadata address. 0.0.0.0/8
// means "this host" and can reach local services on some systems.
const alwaysRefused = new net.BlockList();
alwaysRefused.addSubnet('169.254.0.0', 16, 'ipv4');
alwaysRefused.addSubnet('0.0.0.0', 8, 'ipv4');
alwaysRefused.addSubnet('fe80::', 10, 'ipv6');
alwaysRefused.addAddress('fd00:ec2::254', 'ipv6');

class LabGuardError extends Error {}

// "::ffff:169.254.169.254" is an IPv4 address written as IPv6, and the URL
// parser rewrites it as "::ffff:a9fe:a9fe". Convert both forms back to IPv4,
// so they're checked against the IPv4 rules and can't slip past them.
function normalise(address, family) {
  if (family !== 6) {
    return { address, family };
  }
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (dotted) {
    return { address: dotted[1], family: 4 };
  }
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(address);
  if (hex) {
    const high = parseInt(hex[1], 16);
    const low = parseInt(hex[2], 16);
    return { address: [high >> 8, high & 255, low >> 8, low & 255].join('.'), family: 4 };
  }
  return { address, family };
}

function isLabAddress(address, family) {
  const ip = normalise(address, family);
  const type = ip.family === 6 ? 'ipv6' : 'ipv4';
  return !alwaysRefused.check(ip.address, type) && allowed.check(ip.address, type);
}

// Resolves a host name and returns one checked address, or throws.
async function resolveLabAddress(hostname) {
  // URL keeps IPv6 literals in brackets: "[::1]".
  const host = hostname.replace(/^\[|\]$/g, '');
  let results;
  try {
    results = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new LabGuardError(`Could not find the host "${host}".`);
  }
  // Every address must be allowed, not just the first one, or a name with
  // one lab address and one public address could be used to sneak out.
  for (const { address, family } of results) {
    if (!isLabAddress(address, family)) {
      const where = net.isIP(host) ? address : `${host} resolves to ${address}, which`;
      throw new LabGuardError(
        `Lab guard: ${where} is outside the lab. ` +
        'This app only ever connects to addresses inside the lab.',
      );
    }
  }
  return results[0];
}

// Fetches a URL through the guard. Resolves to { status, contentType, body },
// where body is a Buffer of at most MAX_BYTES. Throws LabGuardError when the
// guard refuses, and a normal Error when the request itself fails.
async function guardedGet(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new LabGuardError('That is not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new LabGuardError('Only http:// and https:// links are allowed.');
  }

  const checked = await resolveLabAddress(url.hostname);
  const client = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const req = client.get(url, {
      // Replaces the library's own DNS lookup, so it connects to the address
      // we just checked and nothing else. Node may ask for one address or for
      // a list (options.all), so both forms are answered.
      lookup(_hostname, options, callback) {
        if (options && options.all) {
          callback(null, [{ address: checked.address, family: checked.family }]);
        } else {
          callback(null, checked.address, checked.family);
        }
      },
      headers: { 'User-Agent': 'CobwebMarket-AvatarImporter/1.0' },
    });

    req.setTimeout(TIMEOUT_MS, () => {
      req.destroy(new Error('The request timed out.'));
    });

    req.on('response', (res) => {
      // http.get never follows redirects on its own; we just report them.
      if (res.statusCode >= 300 && res.statusCode < 400) {
        res.resume();
        return reject(new LabGuardError('Lab guard: redirects are never followed.'));
      }

      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_BYTES) {
          req.destroy(new Error('The response was larger than 1 MB.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          contentType: res.headers['content-type'] || '',
          body: Buffer.concat(chunks),
        });
      });
      res.on('error', reject);
    });

    req.on('error', reject);
  });
}

module.exports = { guardedGet, isLabAddress, LabGuardError };
