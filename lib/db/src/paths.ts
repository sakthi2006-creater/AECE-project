import fs from "node:fs";
import path from "node:path";

/**
 * Resolves the root of lib/db safely in both ESM (tsx/dev/tests)
 * and bundled CJS production builds without relying on import.meta.dirname.
 */
export function resolveDbPackageRoot(): string {
  let current = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    const monorepoCandidate = path.join(current, "lib", "db");
    if (fs.existsSync(path.join(monorepoCandidate, "migrations-pg"))) {
      return monorepoCandidate;
    }
    if (
      fs.existsSync(path.join(current, "migrations-pg")) &&
      fs.existsSync(path.join(current, "drizzle.config.ts"))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  if (typeof __dirname === "string") {
    const fromDirname = path.resolve(__dirname, "..", "..", "..", "lib", "db");
    if (fs.existsSync(path.join(fromDirname, "migrations-pg"))) {
      return fromDirname;
    }
    const directParent = path.resolve(__dirname, "..");
    if (fs.existsSync(path.join(directParent, "migrations-pg"))) {
      return directParent;
    }
  }

  return path.resolve(process.cwd(), "lib", "db");
}

export function resolvePgMigrationsDir(): string {
  const candidates = [
    path.resolve(resolveDbPackageRoot(), "migrations-pg"),
    path.resolve(process.cwd(), "lib", "db", "migrations-pg"),
    path.resolve(process.cwd(), "migrations-pg"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
  }

  throw new Error(
    `AECE PostgreSQL migrations directory not found. Checked: ${candidates.join(", ")}`,
  );
}
