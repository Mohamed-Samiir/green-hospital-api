const config = require('config');

const MIN_KEY_LENGTH = 32;

module.exports = function () {
  const key = config.get('jwtPrivateKey');
  if (!key || key.length < MIN_KEY_LENGTH) {
    throw new Error(`FATAL ERROR: JWT_PRIVATE_KEY must be set to at least ${MIN_KEY_LENGTH} characters.`);
  }
  if (!config.get('db')) {
    throw new Error('FATAL ERROR: MONGODB_URI is not set.');
  }
}
