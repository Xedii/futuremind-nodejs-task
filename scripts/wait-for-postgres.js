const { Client } = require('pg');

const host = process.env.POSTGRES_HOST ?? 'localhost';
const port = Number(process.env.POSTGRES_PORT ?? '5432');
const database = process.env.POSTGRES_DB ?? 'postgres';
const user = process.env.POSTGRES_USER ?? 'postgres';
const password = process.env.POSTGRES_PASSWORD ?? 'postgres';
const timeoutMs = Number(process.env.POSTGRES_WAIT_TIMEOUT_MS ?? '30000');
const retryDelayMs = Number(process.env.POSTGRES_WAIT_RETRY_DELAY_MS ?? '1000');

async function waitForPostgres() {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const client = new Client({
      host,
      port,
      database,
      user,
      password,
    });

    try {
      await client.connect();
      await client.end();
      console.log(`PostgreSQL is reachable at ${host}:${port}/${database}`);
      return;
    } catch (error) {
      await client.end().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }

  console.error(
    `Timed out waiting for PostgreSQL at ${host}:${port}/${database}`,
  );
  process.exit(1);
}

waitForPostgres().catch((error) => {
  console.error(error);
  process.exit(1);
});
