import { defineConfig } from "vitest/config";

// Only the explicit preflight command may contact the live API.
export default defineConfig({
  test: { include: ["src/readonly.live.ts"], testTimeout: 60000 },
});
