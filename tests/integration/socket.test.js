const http = require('http');
const jwt = require('jsonwebtoken');
const config = require('config');
const request = require('supertest');
const { io: connect } = require('socket.io-client');
const app = require('../helpers/app');
const attachSocket = require('../../startup/socket');
const db = require('../helpers/db');

let server, io, url, admin, user;
const clients = [];

const open = (auth) => new Promise((resolve) => {
  const client = connect(url, { auth, transports: ['websocket'], reconnection: false, forceNew: true });
  clients.push(client);
  client.on('connect', () => resolve({ client }));
  client.on('connect_error', (error) => resolve({ client, error }));
});
const next = (client, event) => new Promise(resolve => client.once(event, resolve));
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

beforeAll(async () => {
  await db.connect();
  server = http.createServer(app);
  io = attachSocket(server, app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
}, 120000);
afterAll(async () => {
  await io.close();
  await db.disconnect();
});
beforeEach(async () => {
  await db.clear();
  admin = await db.createUser({ isAdmin: true });
  user = await db.createUser();
});
afterEach(() => clients.splice(0).forEach(client => client.disconnect()));

it('refuses missing and invalid tokens', async () => {
  for (const auth of [undefined, {}, { token: 'garbage' }, { isAdmin: true }])
    expect((await open(auth)).error.message).toBe('Unauthorized');
});

it('delivers broadcasts to users, and read receipts to admins only', async () => {
  const { client: adminSocket } = await open({ token: admin.token });
  const { client: userSocket } = await open({ token: user.token });
  // Claiming to be an admin, as the old protocol allowed, must have no effect.
  userSocket.emit('authenticate', { isAdmin: true });

  const received = next(userSocket, 'newBroadcast');
  await request(server).post('/api/broadcasts/send').set('x-auth-token', admin.token).send({ message: 'hello' }).expect(200);
  const message = await received;
  expect(message.message).toBe('hello');

  let leaked = false;
  userSocket.on('messageRead', () => { leaked = true; });
  const receipt = next(adminSocket, 'messageRead');
  await request(server).post(`/api/broadcasts/markAsRead/${message._id}`).set('x-auth-token', user.token).expect(200);
  expect((await receipt).userEmail).toBe(user.user.email);
  await wait(200);
  expect(leaked).toBe(false);
});

it('disconnects when the token expires', async () => {
  const token = jwt.sign({ _id: user.user._id }, config.get('jwtPrivateKey'), { expiresIn: 2 });
  const { client } = await open({ token });
  expect(await next(client, 'disconnect')).toBe('io server disconnect');
});
