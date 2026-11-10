import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { PublisherLogos } from "@/components/branding"
import { theme as buildTheme, type Credits, type Publisher } from "@/themes"

const SEP = <span aria-hidden className="whitespace-pre"> | </span>

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap underline-offset-2 hover:underline">
      {children}
    </a>
  )
}

/**
 * Footer on every page (WP-073): publisher logos (bottom centre with free space: NFDI4Objects style guide p. 17/25), then license and
 * holder, authors, legal links. Each segment stays whole, so narrow screens wrap only between segments.
 */
export function AppFooter({ publishers = buildTheme.publishers, credits = buildTheme.credits }: { publishers?: Publisher[]; credits?: Credits }) {
  const { t } = useTranslation()
  const { authors, imprint, privacy } = credits
  return (
    <footer className="mt-auto grid justify-items-center gap-1 border-t bg-secondary px-4 py-4 text-center text-xs text-secondary-foreground">
      <PublisherLogos publishers={publishers} className="mb-2" />
      <p className="font-bold">
        <External href={credits.license.url}>{credits.license.name}</External>
        {SEP}
        <span className="whitespace-nowrap">{credits.holder} {credits.years}</span>
      </p>
      {authors && (
        <p className="font-bold">
          {authors.map((author, index) => (
            <span key={author} className="whitespace-nowrap">{author}{index < authors.length - 1 && ", "}</span>
          ))}
        </p>
      )}
      <p>
        {imprint && privacy ? (
          <>
            <External href={imprint}>{t("footer.imprint")}</External>
            {SEP}
            <External href={privacy}>{t("footer.privacy")}</External>
          </>
        ) : (
          <External href={credits.source}>{t("footer.source")}</External>
        )}
      </p>
    </footer>
  )
}
