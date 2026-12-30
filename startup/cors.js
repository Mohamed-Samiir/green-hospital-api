const cors = require("cors");
const getOrigins = require("./origins");

module.exports = function (app) {
  app.use(cors({ origin: getOrigins() }));
};
