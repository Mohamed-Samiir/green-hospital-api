// Hosts such as Vercel start the first root file named app, index or server that
// loads Express. Keep this the only one, or the database and sockets never start.
const express = require("express");
const http = require("http");
const path = require("path");

// The explicit path also tells Vercel to ship the config folder, which it would
// otherwise leave out. Must be set before "config" is first loaded.
process.env.NODE_CONFIG_DIR ||= path.join(__dirname, "config");
const config = require("config");

require("./startup/config")();
const app = express();
require("./startup/app")(app);
const server = http.createServer(app);
require("./startup/socket")(server, app);

// Vercel loads this file as a module and calls listen on the exported server
// itself. Listening here as well would make that second call fail.
if (require.main === module) {
  // An always-on server should fail at launch if the database is unreachable.
  require("./startup/db")().catch((ex) => {
    console.error("Could not connect to MongoDB:", ex.message);
    process.exit(1);
  });

  const port = config.get("port");
  server.listen(port, () => console.log(`Listening on port ${port}...`));
}

module.exports = server;
