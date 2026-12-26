/**
 * A guest has no account, so a trial attempt is tied to a key the browser keeps
 * in localStorage and sends with every request. Nothing else about the guest is
 * stored, and a guest attempt never reaches student results, averages or grades.
 */
const GUEST_KEY = /^[A-Za-z0-9_-]{8,64}$/;

function guestKeyOf(req) {
  const raw = String((req && req.headers && req.headers['x-guest-key']) || '').trim();
  return GUEST_KEY.test(raw) ? raw : null;
}

module.exports = { guestKeyOf };
