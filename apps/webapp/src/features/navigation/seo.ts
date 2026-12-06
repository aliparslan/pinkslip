import { CANONICAL_ORIGIN } from "../../server/routing";

const DEFAULT_IMAGE = { url: `${CANONICAL_ORIGIN}/og-image.png`, alt: "Pinkslip: early-career jobs, straight from the source", width: "1200", height: "630" };

export interface PublicHead {
  title: string;
  shareTitle?: string;
  description: string;
  path: string;
  type?: "website" | "article";
  structuredData?: Record<string, unknown>;
  shareDescription?: string;
  image?: { url: string; alt: string };
}

export function publicHead({ title, shareTitle = title, description, shareDescription = description, path, type = "website", structuredData, image }: PublicHead) {
  const url = `${CANONICAL_ORIGIN}${path}`;
  const preview = image ? { ...DEFAULT_IMAGE, ...image } : DEFAULT_IMAGE;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:site_name", content: "Pinkslip" },
      { property: "og:type", content: type },
      { property: "og:url", content: url },
      { property: "og:title", content: shareTitle },
      { property: "og:description", content: shareDescription },
      { property: "og:image", content: preview.url },
      { property: "og:image:alt", content: preview.alt },
      { property: "og:image:width", content: preview.width },
      { property: "og:image:height", content: preview.height },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: shareTitle },
      { name: "twitter:description", content: shareDescription },
      { name: "twitter:image", content: preview.url },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: structuredData
      ? [{ type: "application/ld+json", children: JSON.stringify(structuredData).replace(/</g, "\\u003c") }]
      : [],
  };
}

/** The card's design version: bump it when the page cards change, so chats
 * and the edge cache fetch the new ones (server/page-card.ts). */
export const PAGE_CARD_VERSION = "1";

export function pageCardImage(name: "home" | "jobs" | "companies" | "search" | "about" | "support" | "privacy" | "terms", alt: string) {
  return { url: `${CANONICAL_ORIGIN}/og/pages/${name}.png?v=${PAGE_CARD_VERSION}`, alt };
}
