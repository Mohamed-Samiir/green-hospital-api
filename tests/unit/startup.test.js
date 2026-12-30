const { execFileSync, spawnSync } = require('child_process');
const path = require('path');
const { assertSafeToSeed } = require('../../seeds/adminUsers');

const root = path.join(__dirname, '../..');
const start = (env) => spawnSync(process.execPath, ['index.js'], {
  cwd: root, encoding: 'utf8', timeout: 20000,
  env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: '0', ...env }
});

describe('server start', () => {
  it('refuses to start without a strong JWT key or a database address', () => {
    expect(start({}).stderr).toContain('JWT_PRIVATE_KEY');
    expect(start({ JWT_PRIVATE_KEY: 'short' }).stderr).toContain('JWT_PRIVATE_KEY');
    expect(start({ JWT_PRIVATE_KEY: 'x'.repeat(64) }).stderr).toContain('MONGODB_URI');
  });

  it('exits without printing the database password when it cannot connect', () => {
    const result = start({
      JWT_PRIVATE_KEY: 'x'.repeat(64),
      MONGODB_URI: 'mongodb://someone:hunter2secret@127.0.0.1:1/x?serverSelectionTimeoutMS=500'
    });
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain('hunter2secret');
  }, 30000);
});

it('has no credentials in the committed files', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(f => /^config\//.test(f));
  const text = files.map(f => require('fs').existsSync(path.join(root, f)) ? require('fs').readFileSync(path.join(root, f), 'utf8') : '').join('');
  expect(text).not.toMatch(/mongodb(\+srv)?:\/\/[^"\s]*@/);
});

describe('seeding', () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });

  it('refuses weak passwords and remote databases', () => {
    const local = 'mongodb://localhost:27017/x', remote = 'mongodb+srv://u:p@cluster.example.net/';
    delete process.env.SEED_ADMIN_PASSWORD;
    expect(() => assertSafeToSeed(local)).toThrow('SEED_ADMIN_PASSWORD');
    process.env.SEED_ADMIN_PASSWORD = 'long-enough-password';
    expect(() => assertSafeToSeed(local)).not.toThrow();
    expect(() => assertSafeToSeed(remote)).toThrow('remote');
    expect(() => assertSafeToSeed('mongodb://localhost.evil.example/x')).toThrow('remote');
  });
});

it('leaves index.js as the only file a host can pick as the Express entry', () => {
  const fs = require('fs');
  const candidates = ['', 'src/'].flatMap(dir => ['app', 'index', 'server'].map(name => `${dir}${name}.js`))
    .filter(file => fs.existsSync(path.join(root, file)));
  expect(candidates).toEqual(['index.js']);
  expect(fs.readFileSync(path.join(root, 'index.js'), 'utf8')).toMatch(/require\(["']express["']\)/);
});

it('lets a host that loads index.js as a module start the server itself', () => {
  const launcher = `
    const server = require('./index.js');
    if (server.listening) throw new Error('already listening');
    server.listen(0, '127.0.0.1', async () => {
      const url = 'http://127.0.0.1:' + server.address().port + '/api/branches/getBranches';
      const headers = { origin: 'https://green-hospital.vercel.app' };
      for (let i = 0; i < 2; i++) {
        const res = await fetch(url, { headers });
        console.log('status', res.status, res.headers.get('access-control-allow-origin'));
      }
      process.exit(0);
    });`;
  const result = spawnSync(process.execPath, ['-e', launcher], {
    cwd: root, encoding: 'utf8', timeout: 30000,
    env: { PATH: process.env.PATH, NODE_ENV: 'production', JWT_PRIVATE_KEY: 'x'.repeat(64), MONGODB_URI: 'mongodb://someone:hunter2secret@127.0.0.1:1/x' }
  });
  expect(result.stderr).not.toContain('ERR_SERVER_ALREADY_LISTEN');
  // With the database down it answers, with CORS headers, and stays alive.
  expect(result.stdout.match(/status 503 https:\/\/green-hospital\.vercel\.app/g)).toHaveLength(2);
  expect(result.stdout + result.stderr).not.toContain('hunter2secret');
}, 40000);
