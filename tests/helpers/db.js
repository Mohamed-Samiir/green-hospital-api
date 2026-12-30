const mongoose = require('mongoose');
const { User } = require('../../models/user');

let memoryServer;

// Uses an in-memory MongoDB, or TEST_MONGODB_URI if set. Tests delete data, so
// anything other than a local database is refused.
exports.connect = async function () {
  let uri = process.env.TEST_MONGODB_URI;
  if (uri && !/^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(uri))
    throw new Error('TEST_MONGODB_URI must point to a local database.');
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }
  await mongoose.connect(uri, { dbName: 'shifa-automated-tests' });
}

exports.clear = async function () {
  for (const model of Object.values(mongoose.models)) await model.deleteMany({});
}

exports.disconnect = async function () {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

exports.createUser = async function (overrides = {}) {
  const bcrypt = require('bcrypt');
  const { password = 'correct-password', ...rest } = overrides;
  const user = await new User({
    name: 'Test User',
    email: `${new mongoose.Types.ObjectId()}@example.com`,
    password: await bcrypt.hash(password, 4),
    isAdmin: false,
    isActive: true,
    ...rest
  }).save();
  return { user, token: user.generateAuthToken() };
}
