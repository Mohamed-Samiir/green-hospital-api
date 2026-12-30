const socketIo = require('socket.io');
const getOrigins = require('./origins');
const { authenticate } = require('../middleware/auth');
const connect = require('./db');

const ADMINS_ROOM = 'admins';

module.exports = function (server, app) {
  const io = socketIo(server, {
    cors: { origin: getOrigins(), methods: ['GET', 'POST'], credentials: true }
  });

  // Identity comes from the signed token, never from data the client claims.
  io.use(async (socket, next) => {
    try {
      await connect();
      socket.data.user = await authenticate(socket.handshake.auth && socket.handshake.auth.token);
      next();
    } catch (ex) {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    if (user.isAdmin) socket.join(ADMINS_ROOM);

    // A socket must not outlive the token that opened it.
    const msLeft = user.exp * 1000 - Date.now();
    const timer = setTimeout(() => socket.disconnect(true), Math.min(msLeft, 2 ** 31 - 1));
    socket.on('disconnect', () => clearTimeout(timer));
  });

  app.set('io', io);
  return io;
}

module.exports.ADMINS_ROOM = ADMINS_ROOM;
