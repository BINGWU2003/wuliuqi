import { globSync, rmSync } from "node:fs";

const caches = globSync([
  ".turbo",
  "apps/*/.next",
  "apps/*/.turbo",
  "packages/*/.turbo",
]);

for (const cache of caches) {
  rmSync(cache, { recursive: true, force: true, maxRetries: 3 });
  console.log(`Removed ${cache}`);
}
