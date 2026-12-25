const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const request = require('supertest');
const handler = require('../api/index');

const root = path.resolve(__dirname, '..');

describe('Deployment on Vercel', () => {
  test('the function entry answers the API the same way the server does', async () => {
    const res = await request(handler).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true });
  });

  test('a request that arrives as the function path still reaches its route', async () => {
    const { normaliseRequestUrl } = handler;
    const req = { url: '/api/index/api/health' };
    normaliseRequestUrl(req);
    expect(req.url).toBe('/api/health');

    const untouched = { url: '/api/lessons?page=2' };
    normaliseRequestUrl(untouched);
    expect(untouched.url).toBe('/api/lessons?page=2');
  });

  test('the API project sends every path to the one function', () => {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    expect(config.rewrites).toEqual([{ source: '/(.*)', destination: '/api' }]);
    expect(fs.existsSync(path.join(root, 'api/index.js'))).toBe(true);
  });

  test('the site project serves index.html for deep links and allows the video frame', () => {
    const config = JSON.parse(fs.readFileSync(path.join(root, '../web/vercel.json'), 'utf8'));
    expect(config.rewrites[0].destination).toBe('/index.html');
    const headers = config.headers[0].headers.reduce((acc, row) => ({ ...acc, [row.key]: row.value }), {});
    expect(headers['Content-Security-Policy']).toContain('frame-src https://www.youtube.com');
    expect(headers['Content-Security-Policy']).toContain('https://www.youtube-nocookie.com');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    const assetCache = config.headers.find((row) => row.source === '/assets/(.*)');
    expect(assetCache.headers[0].value).toContain('immutable');
  });

  test('a production boot refuses a weak or missing JWT secret', () => {
    const run = spawnSync(process.execPath, ['-e', "require('./src/config/env')"], {
      cwd: root,
      env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'short', VERCEL: '1', VERCEL_ENV: 'production' },
      encoding: 'utf8',
    });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('JWT_SECRET');
  });

  test('a production boot with a strong secret is accepted', () => {
    const run = spawnSync(process.execPath, ['-e', "const e=require('./src/config/env');console.log(e.isProduction, e.isServerless, e.trustProxy)"], {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        JWT_SECRET: 'a'.repeat(48),
        VERCEL: '1',
        VERCEL_ENV: 'production',
        CLIENT_ORIGIN: 'https://aboelanin.vercel.app',
      },
      encoding: 'utf8',
    });
    expect(run.status).toBe(0);
    expect(run.stdout.trim()).toBe('true true 1');
  });

  test('a hosting platform with NODE_ENV left at development stops at boot', () => {
    const run = spawnSync(process.execPath, ['-e', "require('./src/config/env')"], {
      cwd: root,
      env: { ...process.env, NODE_ENV: 'development', VERCEL: '1', VERCEL_ENV: 'production', JWT_SECRET: 'a'.repeat(48) },
      encoding: 'utf8',
    });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('NODE_ENV');
  });
});
