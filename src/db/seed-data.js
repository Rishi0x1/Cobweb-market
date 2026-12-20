// Sample data that seed.js loads into a fresh database.
// Rows refer to each other by name (a product's name, a user's username)
// instead of by id, because ids only exist once the rows are inserted.

// alice's and bob's passwords are lab logins, printed after every seed so you
// can use them. They are not secrets. The admin has no password here: seed.js
// gives it a long random one that nobody ever sees.
const users = [
  { username: 'admin', email: 'admin@cobweb.test', role: 'admin' },
  { username: 'alice', email: 'alice@cobweb.test', role: 'user', password: 'alice-loves-spiders' },
  { username: 'bob', email: 'bob@cobweb.test', role: 'user', password: 'bob-builds-webs' },
];

// Prices are in cents: 2499 is $24.99.
const products = [
  {
    name: "Spider's Silk",
    description: 'A spool of ultra-fine thread, stronger than steel of the same weight.',
    price_cents: 2499,
  },
  {
    name: 'Cobweb Duster',
    description: 'Extendable duster for reaching the corners where cobwebs gather.',
    price_cents: 1299,
  },
  {
    name: 'Orb Weaver Wall Clock',
    description: 'A round wall clock with a spiral web pattern on its face.',
    price_cents: 3499,
  },
  {
    name: 'Eight-Leg Hiking Socks',
    description: 'Four pairs of wool socks, one pair for every two legs.',
    price_cents: 1599,
  },
  {
    name: "Web Designer's Notebook",
    description: 'A dotted notebook for sketching layouts, page flows and webs.',
    price_cents: 899,
  },
  {
    name: 'Dewdrop Glass Ornament',
    description: 'Hand-blown glass that catches the light like dew on a web at sunrise.',
    price_cents: 1999,
  },
  {
    name: 'Tarantula Plush',
    description: 'A soft, fuzzy and entirely harmless tarantula, 30 cm across.',
    price_cents: 2299,
  },
  {
    name: 'Silk Thread Hammock',
    description: 'A woven hammock for one, rated to 150 kg.',
    price_cents: 5999,
  },
  {
    name: 'Midnight Lantern',
    description: 'A battery lantern with a warm glow for late-night web spinning.',
    price_cents: 2799,
  },
  {
    name: 'Fly-Catcher Sticky Notes',
    description: 'Six pads of sticky notes shaped like flies.',
    price_cents: 399,
  },
  {
    name: 'Arachnid Field Guide',
    description: 'An illustrated guide to over 300 spider species.',
    price_cents: 1899,
  },
  {
    name: 'Spinneret Knitting Kit',
    description: 'Needles, three balls of yarn and a pattern for a web-patterned scarf.',
    price_cents: 3299,
  },
  {
    name: 'Funnel-Web Coffee Filter',
    description: 'A reusable steel pour-over filter shaped like a funnel web.',
    price_cents: 699,
  },
  {
    name: 'Jumping Spider Desk Lamp',
    description: 'An adjustable lamp with two big round lights for eyes.',
    price_cents: 4599,
  },
  {
    name: "Widow's Peak Hat",
    description: 'A black felt hat with a pointed brim.',
    price_cents: 2599,
  },
];

const reviews = [
  { product: "Spider's Silk", user: 'alice', rating: 5, body: 'Unbelievably strong. I used it to hang a picture frame.' },
  { product: "Spider's Silk", user: 'bob', rating: 4, body: 'Great thread, but the spool is tiny.' },
  { product: 'Cobweb Duster', user: 'bob', rating: 3, body: 'Does the job. The extension feels a bit wobbly.' },
  { product: 'Tarantula Plush', user: 'alice', rating: 5, body: 'My cat is terrified of it. I love it.' },
  { product: 'Orb Weaver Wall Clock', user: 'alice', rating: 4, body: 'Beautiful, though it ticks quite loudly.' },
  { product: 'Silk Thread Hammock', user: 'bob', rating: 5, body: 'Best nap of my life.' },
  { product: 'Fly-Catcher Sticky Notes', user: 'bob', rating: 2, body: "Funny idea, but the notes don't stick well." },
  { product: "Widow's Peak Hat", user: 'alice', rating: 4, body: 'Dramatic and warm. Runs slightly large.' },
];

// None of these use a coupon, so every user can still try WELCOME50 for the first time.
const orders = [
  {
    user: 'alice',
    delivery_note: 'Please leave it with the neighbour if nobody is home.',
    items: [
      { product: "Spider's Silk", quantity: 2 },
      { product: 'Tarantula Plush', quantity: 1 },
    ],
  },
  {
    user: 'alice',
    delivery_note: '',
    items: [{ product: 'Orb Weaver Wall Clock', quantity: 1 }],
  },
  {
    user: 'bob',
    delivery_note: 'Ring the bell twice.',
    items: [
      { product: 'Silk Thread Hammock', quantity: 1 },
      { product: 'Fly-Catcher Sticky Notes', quantity: 3 },
    ],
  },
  {
    user: 'admin',
    delivery_note: 'Deliver to the back office.',
    items: [
      { product: 'Jumping Spider Desk Lamp', quantity: 1 },
      { product: 'Arachnid Field Guide', quantity: 1 },
    ],
  },
];

const coupons = [
  { code: 'WELCOME50', percent_off: 50, active: 1 },
  // A switched-off coupon, so the checkout has a case to reject.
  { code: 'SUMMER10', percent_off: 10, active: 0 },
];

module.exports = { users, products, reviews, orders, coupons };
