const connect = require('../startup/db');
const createBaseResponse = require('../startup/baseResponse');

// Hosts such as Vercel pause the process between requests, so a connection
// started once at launch cannot be relied on.
module.exports = async function (req, res, next) {
  try {
    await connect();
  } catch (ex) {
    console.error('Could not connect to MongoDB:', ex.message);
    return res.status(503).send(createBaseResponse(null, false, 503, 0, null, "الخدمة غير متاحة حالياً، حاول مرة أخرى لاحقاً"));
  }
  next();
}
