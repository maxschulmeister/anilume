import { spawn } from "node:child_process";
import { once } from "node:events";
import { connect, createServer, type AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { expect, onTestFinished, test } from "vitest";

const SERVER = fileURLToPath(new URL("../src/server/server.ts", import.meta.url));

/** A port that is free now: the system selects it. */
async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address() as AddressInfo;
  probe.close();
  return port;
}

test("after SIGTERM, a request in work gets 3 s, then the server closes it and stops normally", async () => {
  const port = await freePort();
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  onTestFinished(() => void child.kill("SIGKILL"));
  await new Promise<void>((resolve, reject) => {
    child.stdout.once("data", () => resolve());
    child.once("exit", (code) => reject(new Error(`The server stopped before it started (code ${code}).`)));
  });
  // A POST that says 1000 bytes and sends 1.
  const socket = connect(port, "127.0.0.1");
  onTestFinished(() => void socket.destroy());
  await once(socket, "connect");
  socket.on("error", () => {}); // The server resets the connection.
  socket.write("POST /api/theme HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{");
  await sleep(300);
  const start = Date.now();
  child.kill("SIGTERM");
  const [code, signal] = await once(child, "exit");
  const elapsed = Date.now() - start;
  expect({ code, signal }).toEqual({ code: 0, signal: null });
  // Docker waits 10 s, then kills the process.
  expect(elapsed).toBeGreaterThanOrEqual(2900);
  expect(elapsed).toBeLessThan(5000);
}, 20_000);
