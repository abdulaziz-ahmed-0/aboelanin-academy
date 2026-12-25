const crypto = require('crypto');

function token(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

module.exports = { token };
