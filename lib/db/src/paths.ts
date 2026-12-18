import fs from "node:fs";
import path from "node:path";

/**
 * Resolves the root of packages/lib/db safely in both ESM (tsx/dev/tests)
 * and bundled CJS production builds without relying on import.meta.dirname.
 */
export function resolveDbPackageRoot(): string {
  let current = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    const monorepoCandidate = path.join(current, "lib", "db");
    if (fs.existsSync(path.join(monorepoCandidate, "migrations"))) {
      return monorepoCandidate;
    }
    if (
      fs.existsSync(path.join(current, "migrations")) &&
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
    if (fs.existsSync(path.join(fromDirname, "migrations"))) {
      return fromDirname;
    }
    const directParent = path.resolve(__dirname, "..");
    if (fs.existsSync(path.join(directParent, "migrations"))) {
      return directParent;
    }
  }

  return path.resolve(process.cwd(), "lib", "db");
}
