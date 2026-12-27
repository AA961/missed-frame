import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CHARACTER_SLUGS, TECHNIQUE_SLUGS } from "@/techniques/slugs";
import { TECHNIQUES } from "@/techniques/library";

const output = fileURLToPath(new URL("../../.output", import.meta.url));
const SHELLS = [
  "/practice",
  "/controller-lab",
  "/challenges",
  "/replays",
  "/analytics",
  "/settings",
];
const PUBLIC = [
  "/",
  "/techniques",
  "/characters",
  "/mechanics",
  ...TECHNIQUE_SLUGS.map((slug) => `/techniques/${slug}`),
  ...CHARACTER_SLUGS.map((slug) => `/characters/${slug}`),
];

let server: ChildProcess;
let origin = "";
let problems = "";

const freePort = (): Promise<number> =>
  new Promise((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => done(port));
    });
  });
const get = (path: string, init: RequestInit = {}): Promise<Response> =>
  fetch(origin + path, {
    redirect: "manual",
    headers: { accept: "text/html" },
    ...init,
  });
/** What a reader without JavaScript sees. */
const wordsOf = (html: string): string =>
  html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

beforeAll(async () => {
  if (!existsSync(`${output}/server/index.mjs`))
    throw new Error('Run "npm run build" first');
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [`${output}/server/index.mjs`], {
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr?.on("data", (data: Buffer) => (problems += data.toString()));
  await vi.waitFor(
    async () => expect((await fetch(`${origin}/robots.txt`)).ok).toBe(true),
    { timeout: 15000, interval: 100 },
  );
}, 20000);
afterAll(() => server?.kill());

describe("public pages", () => {
  it("answers every public address with text that needs no JavaScript", async () => {
    for (const path of PUBLIC) {
      const response = await get(path);
      expect(response.status, path).toBe(200);
      const html = await response.text();
      expect(html, path).toMatch(/<h1[^>]*>[^<]+<\/h1>/);
      expect(html.match(/<title>/g), path).toHaveLength(1);
      expect(html, path).toMatch(/<meta name="description" content="[^"]{50,}/);
      expect(wordsOf(html).length, path).toBeGreaterThan(500);
    }
  });
  it("says what the trainer does and links to it from the start page", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain('href="/practice"');
    for (const word of [
      "Korean backdash",
      "Wavedash",
      "Electric Wind God Fist",
      "Keyboard",
      "Controller Lab",
      "Offline",
    ])
      expect(wordsOf(html)).toContain(word);
  });
  it("writes the guides from the technique library", async () => {
    const words = wordsOf(
      await (await get("/techniques/electric-wind-god-fist")).text(),
    );
    const technique = TECHNIQUES.find((item) => item.id === "ewgf")!;
    expect(words).toContain(technique.purpose);
    for (const text of technique.mistakes) expect(words).toContain(text);
    expect(words).toContain(
      "Press D and I together. Keep S held, on the same frame",
    );
    expect(words).toContain("Roll to ↘ and press △ together");
  });
  it("lists every technique with a working link", async () => {
    const html = await (await get("/techniques")).text();
    for (const slug of TECHNIQUE_SLUGS)
      expect(html).toContain(`href="/techniques/${slug}"`);
  });
  it("keeps sources and limits on the mechanics page", async () => {
    const words = wordsOf(await (await get("/mechanics")).text());
    for (const text of [
      "Values in use",
      "Community tested",
      "Waiting for a second source",
      "Not connected to Bandai Namco",
    ])
      expect(words).toContain(text);
  });
  it("does not send the trainer or the 3D engine along with a guide", async () => {
    const html = await (await get("/techniques/korean-backdash")).text();
    const scripts = [
      ...html.matchAll(
        /(?:modulepreload"[^>]*href|<script[^>]*src)="(\/_nuxt\/[^"]+\.js)"/g,
      ),
    ].map((match) => match[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts)
      expect(
        readFileSync(`${output}/public${script}`, "utf8"),
        script,
      ).not.toMatch(/WebGLRenderer|getGamepads/);
  });
});

describe("addresses", () => {
  it("answers unknown guides with a real 404 page", async () => {
    for (const path of [
      "/techniques/no-such-move",
      "/characters/no-such-fighter",
      "/no-such-page",
    ]) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect(await response.text()).toContain(
        "There is nothing at this address",
      );
    }
  });
  it("leads short names to the full address", async () => {
    for (const [from, to] of [
      ["/techniques/kbd", "/techniques/korean-backdash"],
      ["/techniques/ewgf", "/techniques/electric-wind-god-fist"],
      ["/techniques/sidestep", "/techniques/sidestep-to-the-background"],
      ["/characters/devilJin", "/characters/devil-jin"],
    ]) {
      const response = await get(from);
      expect([response.status, response.headers.get("location")]).toEqual([
        301,
        to,
      ]);
    }
  });
  it("gives the trainer pages an empty shell, also with a query", async () => {
    for (const path of [...SHELLS, "/practice?technique=kbd&side=p2"]) {
      const response = await get(path);
      expect(response.status, path).toBe(200);
      expect(await response.text(), path).toContain('<div id="__nuxt"></div>');
    }
  });
  it("keeps personal pages out of search engines and public ones in", async () => {
    for (const path of ["/replays", "/analytics", "/settings"])
      expect((await get(path)).headers.get("x-robots-tag"), path).toBe(
        "noindex",
      );
    for (const path of ["/", "/techniques", "/mechanics"])
      expect((await get(path)).headers.get("x-robots-tag"), path).toBeNull();
  });
  it("lists exactly the public pages in the sitemap", async () => {
    const xml = await (await get("/sitemap.xml")).text();
    expect(
      [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
        .map((match) => new URL(match[1]).pathname)
        .sort(),
    ).toEqual([...PUBLIC].sort());
    expect(await (await get("/robots.txt")).text()).toContain("/sitemap.xml");
  });
});

describe("server safety", () => {
  it("shares nothing between visitors and never holds personal state", async () => {
    const page = "/techniques/not-prerendered";
    await Promise.all(
      Array.from({ length: 20 }, (_, index) => get(`${page}-${index}`)),
    );
    const html = await (await get("/techniques")).text();
    expect(html).not.toMatch(/"(attempts|recordings|profiles|bests)"/);
    expect(html).toMatch(/__NUXT_DATA__/);
  });
  it("runs without a single browser-only error", () => {
    expect(problems).not.toMatch(
      /is not defined|only exists? in the browser|Hydration/i,
    );
  });
});

describe("offline copy", () => {
  it("knows every page and every file of this build", () => {
    const worker = readFileSync(`${output}/public/sw.js`, "utf8");
    const files = new Set(
      JSON.parse(worker.match(/const FILES = (\[.*\])/)![1]) as string[],
    );
    for (const path of [...PUBLIC, ...SHELLS])
      expect(files.has(path), path).toBe(true);
    for (const name of readdirSync(`${output}/public/_nuxt`))
      if (/\.(js|css|woff2)$/.test(name))
        expect(files.has(`/_nuxt/${name}`), name).toBe(true);
  });
  it("names neither this computer nor its folders", () => {
    const folder = `${output}/public/_nuxt`;
    const project = fileURLToPath(new URL("../..", import.meta.url)).replace(
      /[\\/]$/,
      "",
    );
    for (const name of readdirSync(folder).filter((item) =>
      item.endsWith(".js"),
    )) {
      const code = readFileSync(`${folder}/${name}`, "utf8");
      expect(
        code.includes(project) ||
          code.includes(JSON.stringify(project).slice(1, -1)),
        name,
      ).toBe(false);
      expect(code, name).not.toMatch(/localhost:\d+/);
    }
  });
});
