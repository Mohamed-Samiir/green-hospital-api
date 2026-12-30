const createBaseResponse = require('../startup/baseResponse');

module.exports = function (err, req, res, next) {
  if (res.headersSent) return next(err);

  // Errors such as malformed JSON carry their own 4xx status.
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);

  // Details stay in the server log; the client gets a generic message.
  const message = status === 500 ? "حدث خطأ في الخادم" : "طلب غير صالح";
  res.status(status).send(createBaseResponse(null, false, status, 0, null, message));
}
