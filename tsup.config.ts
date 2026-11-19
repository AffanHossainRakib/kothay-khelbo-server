import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: ["esnext"],
  platform: "node",
  outDir: "dist",
  bundle: true,
  minify: true,
  // Bundled CommonJS packages still call require(); ESM has no require, so create one.
  banner: {
    js: `import { createRequire } from "module";
const require = createRequire(import.meta.url);`,
  },
});
