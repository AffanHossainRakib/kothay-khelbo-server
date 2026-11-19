import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("T12: unreachable database logs the error and exits with code 1", async () => {
  const serverFile = fileURLToPath(
    new URL("../src/server.ts", import.meta.url),
  );
  // Port 1 on localhost: nothing listens there, so the connection is refused at once.
  const child = spawn(process.execPath, ["--import", "tsx", serverFile], {
    env: {
      ...process.env,
      DATABASE_URL: "postgresql://x:y@127.0.0.1:1/none",
      PORT: "0",
    },
  });

  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });

  const code = await new Promise((resolve) => child.on("exit", resolve));
  assert.equal(code, 1);
  assert.match(output, /Error starting the server/);
  assert.doesNotMatch(output, /listening/);
});
