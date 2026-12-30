const mongoose = require('mongoose');
const config = require('config');

const CONNECTED = 1;
let pending = null;

// Safe to call on every request: reuses the open connection, shares one attempt
// between simultaneous callers, and tries again after a failure.
// Never log the connection string: it contains the database password.
module.exports = async function connect() {
  if (mongoose.connection.readyState === CONNECTED) return;

  if (!pending) {
    pending = mongoose.connect(config.get('db'), { serverSelectionTimeoutMS: 8000 })
      .then(() => console.log('Connected to MongoDB.'))
      .finally(() => { pending = null; });
  }
  await pending;
}
