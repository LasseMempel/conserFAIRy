import { PublisherLogos } from "@/components/branding"
import { theme as buildTheme, type Publisher } from "@/themes"

/** Thin footer with the publishers (bottom, centred, free space around: NFDI4Objects style guide p. 17/25); none in neutral builds. */
export function AppFooter({ publishers = buildTheme.publishers }: { publishers?: Publisher[] }) {
  if (publishers.length === 0) return null
  return (
    <footer className="mt-auto border-t bg-secondary px-4 py-4">
      <PublisherLogos publishers={publishers} />
    </footer>
  )
}
