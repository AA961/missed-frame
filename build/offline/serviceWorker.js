// Filled in by modules/offline.ts. Only this app's own files are ever requested or stored.
const CACHE = "execution-lab-__VERSION__";
/** Everything the trainer needs, as addresses. Pages are stored under their address without a slash at the end. */
// eslint-disable-next-line no-undef
const FILES = __FILES__;
const FALLBACK = "/practice";
const PARALLEL = 6;

/** A page that was reached through a redirect may not answer a navigation, so it is stored as a plain copy. */
const withoutRedirect = async (response) =>
  response.redirected
    ? new Response(await response.blob(), { headers: response.headers })
    : response;

const store = async (cache, path) => {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  await cache.put(path, await withoutRedirect(response));
};
const fill = async () => {
  const cache = await caches.open(CACHE);
  const waiting = [...FILES];
  const work = async () => {
    for (let path = waiting.shift(); path; path = waiting.shift())
      await store(cache, path);
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
};

// A new version waits until every tab of the old one is closed, or until the player agrees. Nothing changes during practice.
self.addEventListener("install", (event) => event.waitUntil(fill()));
self.addEventListener("message", (event) => {
  if (event.data === "use-new-version") void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const dropOld = async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith("execution-lab-") && name !== CACHE)
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
  };
  event.waitUntil(dropOld());
});

const openPage = async (request) => {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(CACHE);
    const path = new URL(request.url).pathname.replace(/(.)\/+$/, "$1");
    return (
      (await cache.match(path)) ??
      (await cache.match(FALLBACK)) ??
      Response.error()
    );
  }
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(openPage(request));
    return;
  }
  event.respondWith(
    caches
      .match(request, { ignoreVary: true })
      .then((hit) => hit ?? fetch(request)),
  );
});
