// Must be loaded before any route is defined.
require("./logging");
const config = require("config");

module.exports = function (app) {
  app.set("trust proxy", Number(config.get("trustProxy")));

  require("./prod")(app);
  require("./cors")(app);
  require("./validation")();
  require("./routes")(app);
}
