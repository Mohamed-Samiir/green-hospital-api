// Express 4 does not catch rejected async route handlers. This patch forwards
// them to middleware/error.js. It must be loaded before any route is defined.
require('express-async-errors');
