import postgres from "postgres";

const email = process.argv[2]?.trim();
const databaseUrl = process.env.DATABASE_URL;

if (!email) {
  console.error("Usage: ./scripts/grant-staff <email>");
  process.exit(1);
}

if (!databaseUrl) {
  console.error("Missing DATABASE_URL.");
  process.exit(1);
}

const sql = postgres(databaseUrl, {
  max: 1,
  prepare: false
});

try {
  const rows = await sql<
    Array<{
      id: string;
      email: string;
      staff: boolean;
    }>
  >`
    UPDATE app.auth_user
    SET staff = true,
        updated_at = now()
    WHERE email = ${email}
    RETURNING id, email, staff
  `;

  const user = rows[0];
  if (!user) {
    console.error(`No auth user found for email: ${email}`);
    process.exitCode = 1;
  } else {
    console.log(`Granted staff access: ${user.email} (${user.id}) staff=${user.staff}`);
  }
} finally {
  await sql.end();
}
