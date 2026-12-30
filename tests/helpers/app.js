const express = require('express');

const app = express();
require('../../startup/app')(app);

module.exports = app;
