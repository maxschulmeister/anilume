import { spawn } from "node:child_process";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { expect, onTestFinished, test } from "vitest";

const SERVER = fileURLToPath(new URL("../src/server/server.ts", import.meta.url));
const PORT = 3091;

test("after SIGTERM, a request that does not end cannot keep the server open", async () => {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "inherit"] });
  onTestFinished(() => void child.kill("SIGKILL"));
  await new Promise<void>((resolve) => child.stdout.once("data", () => resolve()));
  // A POST that says 1000 bytes and sends 1.
  const socket = connect(PORT, "127.0.0.1");
  await new Promise<void>((resolve) => socket.once("connect", () => resolve()));
  socket.write("POST /api/theme HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{");
  socket.on("error", () => {});
  await new Promise((resolve) => setTimeout(resolve, 300));
  const start = Date.now();
  child.kill("SIGTERM");
  await new Promise((resolve) => child.once("exit", resolve));
  socket.destroy();
  // The server waits 3 s for requests in work. Docker waits 10 s, then kills the process.
  expect(Date.now() - start).toBeLessThan(5000);
}, 20_000);
