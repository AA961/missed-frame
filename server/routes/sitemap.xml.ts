import { CHARACTER_SLUGS, TECHNIQUE_SLUGS } from "../../app/techniques/slugs";
import { publicOrigin } from "../utils/publicOrigin";

const PATHS = [
  "/",
  "/techniques",
  "/characters",
  "/mechanics",
  ...TECHNIQUE_SLUGS.map((slug) => `/techniques/${slug}`),
  ...CHARACTER_SLUGS.map((slug) => `/characters/${slug}`),
];

const escape = (text: string): string =>
  text.replace(/[<>&'"]/g, (character) => `&#${character.charCodeAt(0)};`);

export default defineEventHandler((event) => {
  const origin = publicOrigin(event);
  setHeader(event, "content-type", "application/xml; charset=utf-8");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PATHS.map((path) => `  <url><loc>${escape(origin + path)}</loc></url>`).join("\n")}\n</urlset>\n`;
});
