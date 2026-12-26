/**
 * v42: the demo seed must not wipe a live database, and both seed commands must say
 * which database they are about to write to.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const mongoose = require('mongoose');
const { api, makeUser, makeTree } = require('./helpers');
const target = require('../src/seed/target');
const User = require('../src/models/User');

function memoryUri() {
  const { host, port, name } = mongoose.connection;
  return `mongodb://${host}:${port}/${name}`;
}

function runScript(script, args) {
  return spawnSync(process.execPath, [script, ...(args || [])], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      MONGODB_URI: memoryUri(),
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret',
    },
    encoding: 'utf8',
    timeout: 60000,
  });
}

describe('the demo seed refuses a database that has data', () => {
  test('an empty database is allowed', async () => {
    const guard = await target.guardDemoSeed();
    expect(guard.blocked).toBe(false);
    expect(guard.counts.any).toBe(false);
  });

  test('one account is enough to stop it', async () => {
    await makeUser({ email: 'v42-a@test.dev' });
    const guard = await target.guardDemoSeed();
    expect(guard.blocked).toBe(true);
    expect(guard.counts.users).toBe(1);
  });

  test('content alone is enough to stop it', async () => {
    await makeTree();
    const guard = await target.guardDemoSeed();
    expect(guard.blocked).toBe(true);
    expect(guard.counts.grades).toBeGreaterThan(0);
    expect(guard.counts.lessons).toBeGreaterThan(0);
  });

  test('--force lets it through', async () => {
    await makeTree();
    await makeUser({ email: 'v42-b@test.dev' });
    const guard = await target.guardDemoSeed({ force: true });
    expect(guard.blocked).toBe(false);
  });

  test('the refusal is Arabic and names the right command', async () => {
    await makeUser({ email: 'v42-c@test.dev' });
    const counts = await target.countsInDatabase();
    const message = target.refusalMessage(counts);
    expect(message).toContain('مرفوض');
    expect(message).toContain('npm run seed:import');
    expect(message).toContain('--force');
    // no English sentence for the teacher
    expect(message).not.toMatch(/error|delete all|confirm/i);
  });
});

describe('both seed commands print the database they write to', () => {
  test('the target names the database and the host', () => {
    const described = target.describeTarget();
    expect(described.database).toBe(mongoose.connection.name);
    expect(described.host).toBeTruthy();
    expect(['محلي', 'Atlas']).toContain(described.kind);
  });

  test('npm run seed stops with the refusal and changes nothing', async () => {
    const { user } = await makeUser({ email: 'v42-keep@test.dev' });
    const result = runScript('src/seed/run.js');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('الداتابيز:');
    expect(result.stderr).toContain('مرفوض');
    expect(result.stderr).toContain('npm run seed:import');

    // the account that was there is still there: nothing was deleted
    const still = await User.findById(user._id);
    expect(still).not.toBeNull();
    expect(still.email).toBe('v42-keep@test.dev');
  });

  test('the import command prints its target too', async () => {
    const file = path.join(os.tmpdir(), `v42-content-${Date.now()}.json`);
    fs.writeFileSync(
      file,
      JSON.stringify([
        { slug: 'prep-1', title: 'الصف الأول الإعدادي', stage: 'prep', stageTitle: 'المرحلة الإعدادية', order: 1, subjects: [] },
      ]),
    );
    try {
      const result = runScript('src/seed/import.js', [file]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('الداتابيز:');
      expect(result.stdout).toContain(mongoose.connection.name);
    } finally {
      fs.unlinkSync(file);
    }
  });
});
