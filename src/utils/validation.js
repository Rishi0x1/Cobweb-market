// Small checks used by more than one route, kept in one place so every route
// applies the same rules.

// Form fields and query parameters usually arrive as text, but a request can be
// crafted to repeat a field (?q=a&q=b), which arrives as an array. Treating
// anything that isn't a string as empty means routes only ever see strings.
function field(source, name) {
  const value = source[name];
  return typeof value === 'string' ? value.trim() : '';
}

// Route parameters are always text, and "/orders/abc" or "/orders/-1" reach
// a route just as easily as "/orders/3". Accept only a positive whole number.
function parseId(value) {
  return /^[1-9][0-9]{0,9}$/.test(value) ? Number(value) : null;
}

// Only a basic shape check: something@something.something. Fully validating
// email addresses is famously hard; real sites send a confirmation link instead.
function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

module.exports = { field, parseId, isValidEmail };
