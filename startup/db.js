const mongoose = require('mongoose');
const config = require('config');

// Never log the connection string: it contains the database password.
module.exports = async function () {
  await mongoose.connect(config.get('db'));
  console.log('Connected to MongoDB.');
}
