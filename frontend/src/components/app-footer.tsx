import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { PublisherLogos } from "@/components/branding"
import { PrivacyLink } from "@/components/privacy/privacy-link"
import { theme as buildTheme, themePrivacy, type Theme } from "@/themes"

const SEP = (
  <span aria-hidden className="whitespace-pre">
    {" "}
    |{" "}
  </span>
)
const LINK = "whitespace-nowrap underline-offset-2 hover:underline"

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
    </a>
  )
}

/**
 * Footer on every page (WP-073): publisher logos (bottom centre with free space: NFDI4Objects style guide p. 17/25), then license and
 * holder, authors, legal links (imprint: the instance's external page; privacy: the own page when the theme has a text, WP-108).
 * Each segment stays whole, so narrow screens wrap only between segments.
 */
export function AppFooter({ current = buildTheme }: { current?: Theme }) {
  const { t } = useTranslation()
  const { publishers, credits } = current
  const { authors, imprint } = credits
  const privacy = themePrivacy(current)
  return (
    <footer className="mt-auto grid justify-items-center gap-1 border-t bg-secondary px-4 py-4 text-center text-xs text-secondary-foreground">
      <PublisherLogos publishers={publishers} className="mb-2" />
      <p className="font-bold">
        <External href={credits.license.url}>{credits.license.name}</External>
        {SEP}
        <span className="whitespace-nowrap">
          {credits.holder} {credits.years}
        </span>
      </p>
      {authors && (
        <p className="font-bold">
          {authors.map((author, index) => (
            <span key={author} className="whitespace-nowrap">
              {author}
              {index < authors.length - 1 && ", "}
            </span>
          ))}
        </p>
      )}
      <p>
        {imprint || privacy ? (
          <>
            {imprint && <External href={imprint}>{t("footer.imprint")}</External>}
            {imprint && privacy && SEP}
            <PrivacyLink current={current} className={LINK}>
              {t(privacy?.internal ? "privacy.footerLink" : "footer.privacy")}
            </PrivacyLink>
          </>
        ) : (
          <External href={credits.source}>{t("footer.source")}</External>
        )}
      </p>
    </footer>
  )
}
