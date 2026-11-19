import { defineConfig } from "tsup";

export default defineConfig({
  // server.js: local `pnpm start` (connects, then listens).
  // app.js: Vercel (only exports the Express app; Vercel handles the requests).
  entry: ["src/server.ts", "src/app.ts"],
  // One self-contained file per entry, no shared chunk files.
  splitting: false,
  format: ["esm"],
  target: ["esnext"],
  platform: "node",
  outDir: "dist",
  // Empty dist/ first so no stale files from earlier builds get deployed.
  clean: true,
  bundle: true,
  minify: true,
  // Bundled CommonJS packages still call require(); ESM has no require, so create one.
  banner: {
    js: `import { createRequire } from "module";
const require = createRequire(import.meta.url);`,
  },
});
