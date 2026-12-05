import type { LegalPage as LegalContent } from "@pinkslip/domain/legal";
import { pageCardImage, publicHead } from "./navigation/seo";
import styles from "../styles/Legal.module.css";

/** Privacy and support pages in the app's own type and colors. The body is
 * static, repository-owned HTML shared with the Hono Worker's copy. */
export function LegalPage({ page }: { page: LegalContent }) {
  return <article className={styles.page}>
    <header className={styles.header}>
      <p className={styles.eyebrow}>Pinkslip</p>
      <h1 className={styles.title}>{page.title}</h1>
      <p className={styles.subtitle}>{page.subtitle}</p>
    </header>
    <div className={styles.body} dangerouslySetInnerHTML={{ __html: page.bodyHtml }} />
  </article>;
}

export function legalHead(page: LegalContent) {
  const card = page.path === "/privacy" ? "privacy" : page.path === "/terms" ? "terms" : page.path === "/support" ? "support" : null;
  return publicHead({ title: `${page.title} · Pinkslip`, shareTitle: page.title, description: page.description, path: page.path,
    image: card ? pageCardImage(card, page.title) : undefined });
}
