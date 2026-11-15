import { useTranslation } from "react-i18next"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { PageHeader } from "@/components/page-header"
import { parseIsoDate } from "@/lib/dates"
import { safeLinkUrl } from "@/lib/urls"
import type { PrivacyBlock, PrivacyLink, PrivacyText as Text } from "@/themes/privacy"

/** A plain anchor for a vetted http(s)/mailto address; anything else stays text (ADR-0018). */
function TextLink({ link }: { link: PrivacyLink }) {
  const href = safeLinkUrl(link.href)
  if (!href) return <span>{link.label}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
      {link.label}
    </a>
  )
}

function Block({ block }: { block: PrivacyBlock }) {
  const { t } = useTranslation()
  switch (block.type) {
    case "paragraph":
      return <p>{block.text}</p>
    case "list":
      return (
        <ul className="list-disc space-y-1 pl-5">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )
    case "links":
      return (
        <ul className="space-y-1">
          {block.links.map((link) => (
            <li key={link.href}>
              <TextLink link={link} />
            </li>
          ))}
        </ul>
      )
    case "placeholder":
      return (
        <p className="rounded-md border border-dashed border-destructive p-2 text-destructive" data-placeholder>
          <span className="font-semibold">{t("privacy.placeholder")}</span> {block.text}
        </p>
      )
  }
}

function ApprovalNote({ approvedOn }: { approvedOn: string | null }) {
  const { t, i18n } = useTranslation()
  const date = parseIsoDate(approvedOn ?? undefined)
  if (!date) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t("privacy.draft")}</AlertDescription>
      </Alert>
    )
  }
  const formatted = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "long" }).format(date)
  return <p className="text-sm text-muted-foreground">{t("privacy.approvedOn", { date: formatted })}</p>
}

/** The privacy notice of the instance, mapped element by element from its JSON (WP-108); no HTML from the text is ever rendered. */
export function PrivacyText({ text }: { text: Text }) {
  return (
    <article className="grid max-w-prose gap-6">
      <PageHeader title={text.title} meta={<ApprovalNote approvedOn={text.approvedOn} />} />
      {text.sections.map((section) => (
        <section key={section.heading} className="grid gap-2 text-sm">
          <h2 className="text-base font-semibold">{section.heading}</h2>
          {section.blocks.map((block, index) => (
            <Block key={index} block={block} />
          ))}
        </section>
      ))}
    </article>
  )
}
