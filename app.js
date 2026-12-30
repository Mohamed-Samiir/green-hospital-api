require("./startup/logging");
const express = require("express");
const config = require("config");

const app = express();
app.set("trust proxy", Number(config.get("trustProxy")));

require("./startup/prod")(app);
require("./startup/cors")(app);
require("./startup/validation")();
require("./startup/routes")(app);

module.exports = app;
