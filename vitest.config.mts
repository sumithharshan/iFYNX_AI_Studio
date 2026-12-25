import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      all: true,
      thresholds: { lines: 60.01, branches: 60.01, functions: 60.01, statements: 60.01 },
      include: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}", "middleware.ts"],
      exclude: ["**/*.d.ts"],
      reporter: ["text-summary", "json-summary", "html"],
    },
  },
  resolve: { alias: { "@": resolve(process.cwd()) }, preserveSymlinks: true },
});
