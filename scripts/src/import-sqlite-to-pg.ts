import { createDatabaseConnection } from "@workspace/db";
import { importSqliteToPostgres } from "@workspace/db/sqlite-importer";

function parseArgs(argv: string[]) {
  let sourcePath = "";
  let confirm = false;
  let targetUrl = process.env["DATABASE_URL"];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--source" && argv[i + 1]) {
      sourcePath = argv[i + 1];
      i += 1;
    } else if (arg === "--confirm") {
      confirm = true;
    } else if (arg === "--database-url" && argv[i + 1]) {
      targetUrl = argv[i + 1];
      i += 1;
    }
  }

  return { sourcePath, confirm, targetUrl };
}

async function main() {
  const { sourcePath, confirm, targetUrl } = parseArgs(process.argv.slice(2));
  if (!sourcePath) {
    console.error(
      "Usage: tsx ./src/import-sqlite-to-pg.ts --source <path-to-sqlite.db> [--database-url <postgres-url>] [--confirm]",
    );
    console.error("Defaults to --dry-run unless --confirm is explicitly provided.");
    process.exit(1);
  }

  const conn = await createDatabaseConnection({
    databaseUrl: targetUrl,
    nodeEnv: targetUrl ? "production" : "development",
  });

  try {
    const report = await importSqliteToPostgres({
      sqlitePath: sourcePath,
      target: conn,
      confirmWrite: confirm,
    });
    console.log(JSON.stringify(report, null, 2));
    if (!report.dryRun && (!report.auditIntegrityVerified || report.tables.some((t) => !t.matched))) {
      process.exitCode = 1;
    }
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
