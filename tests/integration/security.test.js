const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('config');
const app = require('../helpers/app');
const db = require('../helpers/db');
const { User } = require('../../models/user');
const { Shortcut } = require('../../models/shortcut');
const { Branch } = require('../../models/branch');

const newUser = (extra) => ({
  name: 'New User', email: 'new@example.com', password: 'long-enough', isActive: true, isAdmin: true, ...extra
});

let admin, user;

beforeAll(db.connect, 120000);
afterAll(db.disconnect);
beforeEach(async () => {
  await db.clear();
  admin = await db.createUser({ isAdmin: true, email: 'admin@example.com' });
  user = await db.createUser({ email: 'user@example.com' });
});
afterEach(() => jest.restoreAllMocks());

describe('every endpoint except login', () => {
  // Read from the app itself, so a new unprotected route fails this test.
  const endpoints = [];
  app._router.stack.filter(layer => layer.name === 'router').forEach(mount => {
    const base = mount.regexp.source.replace('^\\/', '/').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
    mount.handle.stack.filter(layer => layer.route).forEach(({ route }) =>
      Object.keys(route.methods).forEach(method => {
        const path = base + route.path.replace(/:\w+/g, '5f0000000000000000000000');
        if (!path.startsWith('/api/auth')) endpoints.push([method, path]);
      }));
  });

  it('is discovered', () => expect(endpoints.length).toBeGreaterThan(35));

  it.each(endpoints)('%s %s needs a token', async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);
  });
});

describe('user management', () => {
  const calls = {
    addUser: (t) => request(app).post('/api/users/addUser').set('x-auth-token', t).send(newUser()),
    editUser: (t) => request(app).post('/api/users/editUser').set('x-auth-token', t).send(newUser({ email: 'admin@example.com' })),
    getUsers: (t) => request(app).get('/api/users/getUsers').set('x-auth-token', t),
    deleteUser: (t) => request(app).delete(`/api/users/deleteUser/${admin.user._id}`).set('x-auth-token', t)
  };

  it.each(Object.keys(calls))('%s is refused for a normal user', async (name) => {
    expect((await calls[name](user.token)).status).toBe(403);
    expect(await User.countDocuments()).toBe(2);
  });

  it('lets an admin add a user who can then log in', async () => {
    const res = await calls.addUser(admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty('password');
    expect(res.headers).not.toHaveProperty('x-auth-token');
    const login = await request(app).post('/api/auth').send({ email: 'new@example.com', password: 'long-enough' });
    expect(login.status).toBe(200);
  });

  it('never returns password hashes', async () => {
    const list = await calls.getUsers(admin.token);
    expect(list.body.data).toHaveLength(2);
    const removed = await request(app).delete(`/api/users/deleteUser/${user.user._id}`).set('x-auth-token', admin.token);
    expect(removed.status).toBe(200);
    expect(JSON.stringify([list.body, removed.body])).not.toMatch(/\$2[aby]\$|password/);
  });

  it('keeps the old password when an admin edits without one', async () => {
    const res = await request(app).post('/api/users/editUser').set('x-auth-token', admin.token)
      .send(newUser({ email: 'user@example.com', password: null, isAdmin: false }));
    expect(res.status).toBe(200);
    const login = await request(app).post('/api/auth').send({ email: 'user@example.com', password: 'correct-password' });
    expect(login.status).toBe(200);
  });

  it.each([null, 'short'])('rejects password %p for a new user', async (password) => {
    const res = await request(app).post('/api/users/addUser').set('x-auth-token', admin.token).send(newUser({ password }));
    expect(res.status).toBe(400);
  });
});

describe('tokens', () => {
  const get = (t) => request(app).get('/api/branches/getBranches').set('x-auth-token', t);
  const sign = (options, key = config.get('jwtPrivateKey')) =>
    jwt.sign({ _id: admin.user._id, isAdmin: true }, key, options);

  it('work when valid and expire after 12 hours', async () => {
    expect((await get(user.token)).status).toBe(200);
    const { iat, exp } = jwt.decode(user.token);
    expect(exp - iat).toBe(12 * 60 * 60);
  });

  it('are rejected when expired, without expiry, forged or unsigned', async () => {
    const bad = [
      sign({ expiresIn: -1 }),
      sign({}),
      sign({ expiresIn: '1h' }, 'attacker-key'),
      jwt.sign({ _id: admin.user._id }, '', { algorithm: 'none', expiresIn: '1h' }),
      'garbage'
    ];
    for (const token of bad) expect((await get(token)).status).toBe(401);
  });

  it('stop working once the account is deactivated or deleted', async () => {
    await User.updateOne({ _id: user.user._id }, { isActive: false });
    expect((await get(user.token)).status).toBe(401);
    await User.deleteOne({ _id: admin.user._id });
    expect((await get(admin.token)).status).toBe(401);
  });

  it('lose admin rights as soon as the account is demoted', async () => {
    await User.updateOne({ _id: admin.user._id }, { isAdmin: false });
    expect((await request(app).get('/api/users/getUsers').set('x-auth-token', admin.token)).status).toBe(403);
  });
});

describe('login', () => {
  const login = (email, password) => request(app).post('/api/auth').send({ email, password });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await login('user@example.com', 'wrong-password');
    const unknown = await login('nobody@example.com', 'wrong-password');
    expect([wrong.status, unknown.status]).toEqual([400, 400]);
    expect(wrong.text).toBe(unknown.text);
  });

  it('refuses a deactivated account', async () => {
    await db.createUser({ email: 'off@example.com', isActive: false });
    expect((await login('off@example.com', 'correct-password')).status).toBe(403);
  });

  it('rejects query operators instead of an email', async () => {
    expect((await login({ $gt: '' }, 'correct-password')).status).toBe(400);
  });

  it('blocks an account after 10 failures without blocking others', async () => {
    await db.createUser({ email: 'victim@example.com' });
    for (let i = 0; i < 10; i++)
      expect((await login('victim@example.com', 'wrong-password')).status).toBe(400);
    expect((await login('victim@example.com', 'correct-password')).status).toBe(429);
    expect((await login('admin@example.com', 'correct-password')).status).toBe(200);
  });
});

describe('errors and headers', () => {
  it('answers malformed JSON instead of hanging', async () => {
    const res = await request(app).post('/api/auth').set('Content-Type', 'application/json').send('{bad').timeout(3000);
    expect(res.status).toBe(400);
  });

  it('answers a failed database call without leaking details', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => { });
    const { Question } = require('../../models/question');
    jest.spyOn(Question, 'countDocuments').mockRejectedValue(new Error('secret-host refused'));
    const res = await request(app).get('/api/questions/getQuestions').set('x-auth-token', user.token).timeout(3000);
    expect(res.status).toBe(500);
    expect(res.text).not.toContain('secret-host');
  });

  it('sends security headers and allows only known origins', async () => {
    const get = (origin) => request(app).get('/api/users/me').set('Origin', origin);
    const good = await get('https://green-hospital.netlify.app');
    expect(good.headers['access-control-allow-origin']).toBe('https://green-hospital.netlify.app');
    expect(good.headers).toHaveProperty('strict-transport-security');
    expect(good.headers).not.toHaveProperty('x-powered-by');
    expect((await get('https://evil.example')).headers).not.toHaveProperty('access-control-allow-origin');
  });
});

describe('normal use still works', () => {
  it('lets an admin add, edit and delete a branch', async () => {
    const call = (method, path) => request(app)[method](`/api/branches/${path}`).set('x-auth-token', admin.token);
    const added = await call('post', 'addBranch').send({ name: 'Main branch', address: 'Some street' });
    expect(added.status).toBe(200);
    const edited = await call('post', `editBranch/${added.body.data._id}`).send({ name: 'Renamed branch', address: 'Some street' });
    expect(edited.body.data.name).toBe('Renamed branch');
    expect((await call('delete', `deleteBranch/${added.body.data._id}`)).status).toBe(200);
    expect(await Branch.countDocuments()).toBe(0);
  });

  it.each([
    'users/me', 'users/getUsers', 'specializations/getSpecializations', 'specializations/getSubSpecializations',
    'doctors/getDoctors', 'doctors/getDoctorById', 'shortcuts/getUserShortcuts', 'questions/getQuestions',
    'procedures/getProcedures', 'departments/getDepartments', 'branches/getBranches', 'broadcasts/getMessages'
  ])('GET %s answers an admin', async (path) => {
    expect((await request(app).get(`/api/${path}`).set('x-auth-token', admin.token)).status).toBe(200);
  });

  it('only lets the owner delete a shortcut', async () => {
    const shortcut = await new Shortcut({ user: admin.user._id, name: 'Mine', route: '/main/x' }).save();
    const del = (t) => request(app).delete(`/api/shortcuts/deleteShortcut/${shortcut._id}`).set('x-auth-token', t);
    expect((await del(user.token)).status).toBe(400);
    expect(await Shortcut.countDocuments()).toBe(1);
    expect((await del(admin.token)).status).toBe(200);
  });
});
