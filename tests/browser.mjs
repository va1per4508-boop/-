import { createServer } from "vite";
import { spawn } from "node:child_process";
const suites = process.argv.slice(2);
const names = suites.length
  ? suites
  : ["ui", "admin-ui", "legacy-ui", "ux", "preferences-ui", "workspace-ui"];
const server = await createServer({
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, strictPort: true },
});
await server.listen();
const url = "http://127.0.0.1:" + server.httpServer.address().port;
try {
  for (const suite of names) {
    const code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ["tests/" + suite + ".mjs"], {
        stdio: "inherit",
        env: { ...process.env, TEST_URL: url },
      });
      child.once("error", reject);
      child.once("exit", resolve);
    });
    if (code !== 0) throw new Error(suite + " failed with exit code " + code);
  }
} finally {
  await server.close();
}
