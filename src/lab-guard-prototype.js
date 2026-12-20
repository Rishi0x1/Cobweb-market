// The prototype lab guard: it limits what the proto-settings challenge can do
// to the server, in BOTH modes. It's not part of the challenge.
//
// Polluting Object.prototype is real and global here, as it would be on a real
// server. But some libraries (template engines among them) read options from
// plain objects, and known "gadgets" turn a polluted STRING, array or function
// into code running on the server. The project rules forbid that, so this guard
// only lets the merge put true/false values on Object.prototype. That's enough
// to show the bug, and every known code-execution gadget needs more than a
// boolean.
//
// It also never lets the merge:
// - overwrite anything Object.prototype already had (toString, hasOwnProperty...),
//   which would break every page;
// - write onto functions (like Object itself, reached through "constructor")
//   or other built-in prototypes such as Array.prototype.

// Everything Object.prototype has when the server starts.
const ORIGINAL_KEYS = new Set(Reflect.ownKeys(Object.prototype));

const MAX_POLLUTED_KEYS = 20;

const OTHER_BUILT_IN_PROTOTYPES = new Set([
  Function.prototype, Array.prototype, String.prototype, Number.prototype,
  Boolean.prototype, Symbol.prototype, BigInt.prototype, Date.prototype,
  RegExp.prototype, Error.prototype, Promise.prototype, Map.prototype,
  Set.prototype, WeakMap.prototype, WeakSet.prototype,
  Object.getPrototypeOf(Uint8Array.prototype),
]);

// The keys that have been added to Object.prototype since startup.
function listPollution() {
  return Reflect.ownKeys(Object.prototype)
    .filter((key) => !ORIGINAL_KEYS.has(key))
    .map(String);
}

// Called by the merge before every write: target[key] = value.
function labGuardAllowsWrite(target, key, value) {
  if (typeof target === 'function' || OTHER_BUILT_IN_PROTOTYPES.has(target)) {
    return false;
  }
  if (target !== Object.prototype) {
    // An ordinary object, such as the user's own settings: always fine.
    return true;
  }
  if (ORIGINAL_KEYS.has(key)) {
    return false;
  }
  if (typeof value !== 'boolean') {
    return false;
  }
  if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)) {
    return false;
  }
  const alreadyThere = Object.hasOwn(Object.prototype, key);
  return alreadyThere || listPollution().length < MAX_POLLUTED_KEYS;
}

// Removes everything added to Object.prototype since startup, so you can undo
// the pollution without restarting the server.
function cleanUpPollution() {
  const removed = listPollution();
  for (const key of removed) {
    delete Object.prototype[key];
  }
  return removed;
}

module.exports = { labGuardAllowsWrite, listPollution, cleanUpPollution };
