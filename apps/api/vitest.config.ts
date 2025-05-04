import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: "es6" },
      jsc: {
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: {
    environment: "node",
    globals: true,
    // Os arquivos compartilham o mesmo PostgreSQL e Redis.
    fileParallelism: false,
    // Muitas simulações saem do mesmo IP; o limite tem teste próprio.
    env: { SIMULATION_RATE_LIMIT_MAX_REQUESTS: "10000" },
    include: ["**/*.spec.ts", "**/*.test.ts"],
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "**/*.config.ts",
      "**/*.config.js",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "**/*.spec.ts",
        "**/*.test.ts",
        "**/*.config.*",
        "dist/**",
      ],
    },
  },
});