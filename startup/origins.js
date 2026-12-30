const config = require('config');

// Shared by the REST API and Socket.IO so the two lists cannot drift apart.
module.exports = function () {
  return config.get('corsOrigins').split(',').map(origin => origin.trim()).filter(Boolean);
}
