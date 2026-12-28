// Every challenge in Cobweb Market. Each one has a vulnerable and a secure
// version of some code, switched with isVulnerable('<id>'), and one random flag.
//
// difficulty: 1 (warm-up) to 4 (hard).
// Descriptions say where to look, never how to exploit it.

module.exports = [
  {
    id: 'warmup-comment',
    name: 'Hidden in plain sight',
    category: 'Information disclosure',
    difficulty: 1,
    description: 'A developer left something on the home page that was only meant for the team. What does the browser receive that it doesn\'t show you?',
  },
  {
    id: 'idor-orders',
    name: 'Order mix-up',
    category: 'Broken access control',
    difficulty: 1,
    description: 'Your orders are private, or so the shop says. The admin has placed an order too, with a delivery note you were never meant to read.',
  },
  {
    id: 'sqli-search',
    name: 'Search party',
    category: 'Injection',
    difficulty: 2,
    description: 'The shop keeps private notes in its database, in a table no page ever shows. The product search might be able to help you find them.',
  },
  {
    id: 'xss-stored',
    name: 'Review bomb',
    category: 'Cross-site scripting',
    difficulty: 2,
    description: 'The admin reads every new review as soon as it\'s posted, and carries this challenge\'s flag in a cookie while doing it. Run the admin bot (npm run bot) and use the request catcher.',
  },
  {
    id: 'xss-dom',
    name: 'Highlighter',
    category: 'Cross-site scripting',
    difficulty: 3,
    description: 'Search results can highlight a word for you. The server escapes everything it sends, so how could this go wrong? The admin opens every link reported on the "Report a problem" page.',
  },
  {
    id: 'upload-avatar',
    name: 'Picture perfect',
    category: 'File upload',
    difficulty: 3,
    description: 'Only PNG avatars are allowed, and the admin personally opens every new avatar to check it. How does the shop decide what counts as a PNG?',
  },
  {
    id: 'jwt-none',
    name: 'Unsigned and delivered',
    category: 'Authentication',
    difficulty: 2,
    description: 'Your login is a signed token in a cookie. The admin panel at /admin has a flag on it. Does the server really insist on that signature?',
  },
  {
    id: 'jwt-weak-secret',
    name: 'Crack the seal',
    category: 'Authentication',
    difficulty: 3,
    description: 'The vault at /admin/vault accepts nothing but a properly signed admin token. Properly signed with what, though?',
  },
  {
    id: 'ssrf-avatar',
    name: 'Long-distance relationship',
    category: 'Server-side request forgery',
    difficulty: 3,
    description: 'You can import your avatar from a link, and the shop fetches it for you. Somewhere on the shop\'s internal network, a stock service with an admin area trusts every request that comes from inside.',
  },
  {
    id: 'race-coupon',
    name: 'Double dip',
    category: 'Business logic',
    difficulty: 3,
    description: 'WELCOME50 is strictly one per customer, and the checkout checks. Our payment provider takes a moment to answer, though. Loyal customers who manage to use it twice get a reward on their orders page.',
  },
  {
    id: 'proto-settings',
    name: 'Inheritance',
    category: 'Prototype pollution',
    difficulty: 4,
    description: 'Your settings are saved as JSON and merged into what you had before. Nobody has been made a premium member yet, so how could anyone see the /premium page?',
  },
  {
    id: 'csrf-profile',
    name: 'Unwanted Gift',
    category: 'Cross-site request forgery',
    difficulty: 2,
    description: 'Can a page outside the shop change a fictional customer’s gift preference? Compare what the browser sends with what the shop checks.',
  },
];
