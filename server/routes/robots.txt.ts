import { publicOrigin } from "../utils/publicOrigin";

/** Everything may be read. Personal pages say `noindex` themselves, which a crawler only sees when it may open them. */
export default defineEventHandler((event) => {
  setHeader(event, "content-type", "text/plain; charset=utf-8");
  return `User-agent: *\nAllow: /\n\nSitemap: ${publicOrigin(event)}/sitemap.xml\n`;
});
