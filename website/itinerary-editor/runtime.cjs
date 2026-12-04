// Adapters for the unchanged Node validators. No I/O or validation bypasses.
function ok(value, message = 'Validation failed') {
  if (!value) {
    if (message instanceof Error) throw message;
    const error = new Error(message); error.code = 'ERR_ASSERTION'; throw error;
  }
}
// Runtime/crypto argument failures are not rejected scheduling candidates.
function runtimeOk(value, message) { if (!value) throw new Error(message); }
function same(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]));
}
const assert = { ok, equal: (a,b,m) => ok(Object.is(a,b),m), notEqual: (a,b,m) => ok(!Object.is(a,b),m),
  deepEqual: (a,b,m) => ok(same(a,b),m), match: (s,re,m) => ok(typeof s === 'string' && re.test(s),m) };
const path = { sep: '/', join: (...parts) => {
  const result = [];
  for (const part of parts.join('/').split('/')) { if (part === '..') result.pop(); else if (part && part !== '.') result.push(part); }
  return '/' + result.join('/');
} };
const fs = { existsSync: file => EDITOR_ASSETS.includes(file.replace(/^\/website\/dist/, '')) };
const crypto = { createHash: algorithm => {
  runtimeOk(algorithm === 'sha256', 'Unsupported digest'); let content = '';
  return { update(value) { runtimeOk(typeof value === 'string', 'Expected text digest'); content += value; return this; },
    digest(format) { runtimeOk(format === 'hex', 'Expected hex digest'); return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
      content, Utilities.Charset.UTF_8).map(n => ((n + 256) % 256).toString(16).padStart(2,'0')).join(''); } };
}, randomUUID: () => Utilities.getUuid() };
module.exports = { assert, path, fs, crypto, util: {isDeepStrictEqual:same} };
