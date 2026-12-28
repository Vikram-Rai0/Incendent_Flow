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
        name,
        email,
        role,
        "createdAt",
        "disabledAt",
        "emailVerifiedAt"
      FROM "User"
      WHERE role::text = 'ADMIN'
      ORDER BY "createdAt" DESC
    `);

    console.table(result.rows);
    console.log("Total admin accounts:", result.rows.length);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
