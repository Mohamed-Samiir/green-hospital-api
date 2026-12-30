const http = require("http");
const config = require("config");

require("./startup/config")();
const app = require("./app");
const server = http.createServer(app);
require("./startup/socket")(server, app);

require("./startup/db")().catch((ex) => {
  console.error("Could not connect to MongoDB:", ex.message);
  process.exit(1);
});

const port = config.get("port");
server.listen(port, () => console.log(`Listening on port ${port}...`));

module.exports = server;
