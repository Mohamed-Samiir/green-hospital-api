const config = require('config');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const createBaseResponse = require('../startup/baseResponse');

const options = {
  windowMs: 15 * 60 * 1000,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: createBaseResponse(null, false, 429, 0, null, "محاولات دخول كثيرة، حاول مرة أخرى بعد 15 دقيقة")
};

// Keyed by address and account, so colleagues sharing one office connection
// do not lock each other out.
const perAccount = rateLimit({
  ...options,
  limit: 10,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body && req.body.email).toLowerCase()}`
});

// Slows one address trying many accounts. Without TRUST_PROXY every visitor
// behind a proxy shares one address, so this would lock out everybody.
const perAddress = rateLimit({
  ...options,
  limit: 100,
  skip: () => Number(config.get('trustProxy')) < 1
});

module.exports = [perAddress, perAccount];
