import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: [],
    include: ["src/**/*.test.ts"],
    pool: "forks",
  },
});
