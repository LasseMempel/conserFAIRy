import { useTranslation } from "react-i18next"
import { ExternalLink } from "@/components/values/external-link"
import { safeHttpUrl, shortUri } from "@/lib/urls"

/** How a reference to another resource of the same project is shown and opened. */
export type RefHandler = { label: (localId: string) => string | null; open: (localId: string) => void }

/** `compact`: URIs show their local part (full URI on hover), for narrow table cells. */
type Props = { value: unknown; refs: RefHandler; depth?: number; compact?: boolean }
const MAX_DEPTH = 3
const LANG_KEY = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isLangMap(value: Record<string, unknown>): boolean {
  const entries = Object.entries(value)
  return (
    entries.length > 0 &&
    entries.every(
      ([key, v]) =>
        LANG_KEY.test(key) && (typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string")))
    )
  )
}

function LangValues({ map }: { map: Record<string, unknown> }) {
  return (
    <ul className="grid gap-0.5">
      {Object.entries(map).map(([lang, text]) => (
        <li key={lang} lang={lang}>
          <span className="mr-1 font-mono text-xs text-muted-foreground">{lang}</span>
          {Array.isArray(text) ? text.join("; ") : String(text)}
        </li>
      ))}
    </ul>
  )
}

function ObjectValue({
  value,
  refs,
  depth,
  compact,
}: {
  value: Record<string, unknown>
  refs: RefHandler
  depth: number
  compact?: boolean
}) {
  if (typeof value.ref === "string") {
    const ref = value.ref
    return (
      <button type="button" className="text-left underline underline-offset-2" onClick={() => refs.open(ref)}>
        {refs.label(ref) ?? ref}
      </button>
    )
  }
  if (typeof value.uri === "string") {
    const uri = value.uri
    return compact ? (
      <span title={uri}>
        <ExternalLink href={uri}>{shortUri(uri)}</ExternalLink>
      </span>
    ) : (
      <ExternalLink href={uri} />
    )
  }
  if (isLangMap(value)) return <LangValues map={value} />
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2">
      {Object.entries(value).map(([key, inner]) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{key}</dt>
          <dd>
            <PropertyValue value={inner} refs={refs} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * A stored value of any registry property (domain model § Resource data format): language maps with their tags,
 * references (same project → opens it; URI → safe external link), lists, and plain values. Never raw HTML.
 */
export function PropertyValue({ value, refs, depth = 0, compact }: Props) {
  const { t } = useTranslation()
  if (value === null || value === undefined || value === "")
    return <span className="text-muted-foreground">{t("common.none")}</span>
  if (depth > MAX_DEPTH) return <span className="break-all">{JSON.stringify(value)}</span>
  if (Array.isArray(value)) {
    return (
      <ul className="grid gap-0.5">
        {value.map((item, index) => (
          <li key={index}>
            <PropertyValue value={item} refs={refs} depth={depth + 1} compact={compact} />
          </li>
        ))}
      </ul>
    )
  }
  if (isRecord(value)) return <ObjectValue value={value} refs={refs} depth={depth} compact={compact} />
  if (typeof value === "boolean") return <>{value ? t("common.yes") : t("common.no")}</>
  const text = String(value)
  return safeHttpUrl(text) ? <ExternalLink href={text} /> : <span className="break-words">{text}</span>
}
