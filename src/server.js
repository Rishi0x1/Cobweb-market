const { isDatabaseEmpty, seedDatabase } = require('./db/seed');
const { syncChallenges } = require('./middleware/challenges');
const migrate = require('./db/migrations');

// A brand-new install, such as the first `docker compose up`, has no tables yet,
// and every page that reads the database would crash. Seeding here means the
// app works from the first start. It never runs again once tables exist, so it
// can't wipe your data; only `npm run seed` resets an existing database.
if (isDatabaseEmpty()) {
  console.log('No database found, so creating one with sample data.');
  seedDatabase();
}

migrate();

// Challenges added to the config since the last seed get their flag now,
// without wiping anyone's progress on the others.
syncChallenges();

// Loaded only after seeding: some files prepare their SQL statements as soon as
// they're loaded, and SQLite refuses to prepare a statement for a table that
// doesn't exist yet.
const app = require('./app');

// Default to the loopback address so a plain `npm run dev` can only be reached
// from this computer, never from other machines on the same network.
// Docker sets HOST=0.0.0.0 because it can't forward traffic otherwise; there,
// docker-compose provides the protection by publishing the port on loopback only.
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, HOST, (err) => {
  // A common cause is another program already using the port.
  // Exiting with an error code makes the failure obvious instead of hanging.
  if (err) {
    console.error(`Could not start the server on ${HOST}:${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Cobweb Market is running at http://${HOST}:${PORT}`);
});
