process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
// the reset limiter is exercised on its own app in reset.test.js; the shared app
// must not throttle the rest of the suite
process.env.RESET_MAX_PER_IP = '1000';
process.env.RESET_MAX_PER_EMAIL = '1000';
process.env.RESET_MAX_PER_IP_RESET = '1000';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});
