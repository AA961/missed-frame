import type { H3Event } from "h3";

/** The configured domain, or the one this request came in on. */
export const publicOrigin = (event: H3Event): string =>
  useRuntimeConfig(event).public.siteUrl ||
  getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin;
