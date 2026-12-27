// Finds or starts what the browser tests drive.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Software drawing, so the 3D parts also run on machines without a graphics card. CHROMIUM_PATH uses a browser that is already installed. */
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });

const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

/** Starts the built Nuxt server and waits until it answers. */
export const startNuxt = async (folder = ".output", wantedPort) => {
  const entry = resolve(root, folder, "server/index.mjs");
  if (!existsSync(entry)) throw new Error('Run "npm run build" first');
  const port = wantedPort ?? (await freePort());
  const server = spawn(process.execPath, [entry], {
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const origin = `http://localhost:${port}`;
  for (let attempt = 0; attempt < 100; attempt++) {
    const isUp = await fetch(`${origin}/robots.txt`).then(
      (response) => response.ok,
      () => false,
    );
    if (isUp) return { origin, port, close: () => server.kill() };
    await new Promise((done) => setTimeout(done, 100));
  }
  server.kill();
  throw new Error("The server did not start");
};

export const openTarget = async (kind) => {
  if (process.env.APP_URL)
    return { address: process.env.APP_URL, close: () => undefined };
  if (kind === "nuxt") {
    const { origin, close } = await startNuxt();
    return { address: `${origin}/practice`, close };
  }
  const file = resolve(root, "dist-single/index.html");
  if (!existsSync(file)) throw new Error('Run "npm run build:single" first');
  return { address: pathToFileURL(file).href, close: () => undefined };
};
