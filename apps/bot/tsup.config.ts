import { defineConfig } from "tsup";

// Preserve the directory tree: commands and events are discovered at runtime.
export default defineConfig({
  entry: ["src/**/*.ts", "!src/**/*.d.ts", "!src/seed.ts"],
  outDir: "dist", format: ["cjs"], target: "node22",
  bundle: false, splitting: false, clean: true, sourcemap: true,
});
