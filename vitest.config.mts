import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      all: true,
      include: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}", "middleware.ts"],
      exclude: ["**/*.d.ts"],
      reporter: ["text-summary", "json-summary", "html"],
    },
  },
  resolve: { alias: { "@": resolve(process.cwd()) }, preserveSymlinks: true },
});
