import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { conceptAncestorsOptions } from "@/api/app/@tanstack/react-query.gen"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CopyButton } from "@/components/values/copy-button"
import { ExternalLink } from "@/components/values/external-link"
import { LangText } from "@/components/values/lang-text"
import { refLabel } from "@/components/vocabulary-picker/concept-label"
import { isFreeText, type ConceptValue } from "@/components/vocabulary-picker/types"
import type { UsableBinding } from "@/components/vocabulary-picker/use-binding-sources"

/** The ancestors of a picked concept as a breadcrumb (from the first usable source; nothing if it does not know the URI). */
function ConceptPath({ uri, source }: { uri: string; source?: UsableBinding["source"] }) {
  const { t, i18n } = useTranslation()
  const path = useQuery({
    ...conceptAncestorsOptions({ path: { source_id: source?.id ?? 0 }, query: { uri } }),
    enabled: Boolean(source),
    retry: false,
  })
  if (!path.data?.length) return null
  return (
    <ol aria-label={t("picker.path")} className="flex flex-wrap gap-1 text-xs text-muted-foreground">
      {path.data.map((ref) => (
        <li key={ref.uri} className="after:ml-1 after:content-['›']">
          {refLabel(ref, i18n.language.split("-")[0])}
        </li>
      ))}
    </ol>
  )
}

function UriActions({ uri }: { uri: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="font-mono text-xs break-all">{uri}</span>
      <CopyButton value={uri} />
      <ExternalLink href={uri}>
        <span className="sr-only">{uri}</span>
      </ExternalLink>
    </span>
  )
}

/** ADR-0008 § Value display: label as main text, URI on hover with copy and open; unverified URIs and free text are marked. */
export function ValueDisplay({ value, source }: { value: ConceptValue; source?: UsableBinding["source"] }) {
  const { t } = useTranslation()
  if (isFreeText(value)) {
    return (
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <span lang={value.lang}>{value.text}</span>
        <Badge variant="outline">{t("picker.freeTextMarker")}</Badge>
      </span>
    )
  }
  if (value.unverified) {
    return (
      <span className="flex flex-wrap items-center gap-2 text-sm">
        {value.label && Object.keys(value.label).length > 0 && <LangText value={value.label} />}
        <UriActions uri={value.uri} />
        <Badge variant="outline">{t("picker.unverified")}</Badge>
      </span>
    )
  }
  return (
    <span className="grid gap-0.5 text-sm">
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="w-fit underline decoration-dotted underline-offset-2">
            <LangText value={value.label} />
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <UriActions uri={value.uri} />
        </TooltipContent>
      </Tooltip>
      <ConceptPath uri={value.uri} source={source} />
    </span>
  )
}
