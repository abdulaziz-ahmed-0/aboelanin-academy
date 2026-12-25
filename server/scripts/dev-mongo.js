const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
  const server = await MongoMemoryServer.create({ instance: { port: 27017, dbName: 'aboelanin' } });
  console.log('[dev-db] mongodb://127.0.0.1:27017/aboelanin');
  console.log('[dev-db] keep this running in its own terminal');
  const stop = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})();
