import { useHead, useRoute, useRuntimeConfig, useSeoMeta } from "#imports";

const SITE_NAME = "Tekken Execution Lab";

interface PublicPage {
  title: string;
  description: string;
  /** Names and addresses from the start page to here, for search results. */
  trail?: readonly { name: string; path: string }[];
  /** More structured data about this page. */
  data?: Record<string, unknown>;
}

/** Title, description, sharing data and the canonical address of a public page. Without a known domain no address is claimed. */
export const usePublicPage = ({
  title,
  description,
  trail,
  data,
}: PublicPage): void => {
  const { siteUrl } = useRuntimeConfig().public;
  const path = useRoute().path.replace(/(.)\/+$/, "$1");
  const url = siteUrl ? `${siteUrl}${path}` : undefined;
  const image = siteUrl ? `${siteUrl}/icons/512.png` : undefined;
  useSeoMeta({
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogType: path === "/" ? "website" : "article",
    ogSiteName: SITE_NAME,
    ogUrl: url,
    ogImage: image,
    twitterCard: "summary",
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: image,
  });
  const graphs = [
    ...(data
      ? [{ "@context": "https://schema.org", ...data, ...(url ? { url } : {}) }]
      : []),
    ...(trail && siteUrl
      ? [
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: trail.map((item, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: item.name,
              item: `${siteUrl}${item.path}`,
            })),
          },
        ]
      : []),
  ];
  useHead({
    link: url ? [{ rel: "canonical", href: url }] : [],
    script: graphs.map((graph) => ({
      type: "application/ld+json",
      innerHTML: JSON.stringify(graph),
    })),
  });
};
