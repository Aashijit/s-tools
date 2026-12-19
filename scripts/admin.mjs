// Grants or revokes admin. The account must already exist (sign up first).
// Usage: node scripts/admin.mjs list | grant <email> | revoke <email>
// On the server: docker compose exec app node scripts/admin.mjs grant you@example.com
import pg from "pg";

const [cmd, email] = process.argv.slice(2);
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  if (cmd === "list") {
    const { rows } = await client.query("SELECT email, name FROM users WHERE is_admin ORDER BY email");
    console.log(rows.length ? rows.map((r) => `${r.email} (${r.name})`).join("\n") : "No admins.");
  } else if ((cmd === "grant" || cmd === "revoke") && email) {
    const { rows } = await client.query(
      "UPDATE users SET is_admin = $1 WHERE lower(email) = lower($2) RETURNING email",
      [cmd === "grant", email.trim()],
    );
    if (!rows.length) {
      console.error(`No account with email ${email}. Sign up on the site first.`);
      process.exitCode = 1;
    } else {
      console.log(`${cmd === "grant" ? "Granted" : "Revoked"} admin: ${rows[0].email}`);
    }
  } else {
    console.error("Usage: node scripts/admin.mjs list | grant <email> | revoke <email>");
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
