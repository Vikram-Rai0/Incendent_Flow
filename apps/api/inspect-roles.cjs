const { Client } = require("pg");

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();

    const result = await client.query(`
      SELECT
        role::text AS role,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE "disabledAt" IS NULL) AS active
      FROM "User"
      GROUP BY role
      ORDER BY role
    `);

    console.table(result.rows);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
