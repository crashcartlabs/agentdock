import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["packages/shared/src/**/*.test.ts", "apps/api/tests/**/*.test.ts"],
    exclude: ["tests/e2e/**", "**/node_modules/**", "dist/**", ".next/**"],
    testTimeout: 30_000
  }
});
