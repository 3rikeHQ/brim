import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/api/test/**/*.test.ts"],
    // These hit a real database and hash passwords, which is slow on a busy machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
