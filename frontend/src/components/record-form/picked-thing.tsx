import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { usePickerScope } from "@/components/record-form/form-context"
import { Button } from "@/components/ui/button"
import { useRecord, useRecordAt } from "@/hooks/use-records"
import { pickLang, type LangMap } from "@/lib/lang"
import { recordTitle } from "@/lib/records"
import { safeHttpUrl } from "@/lib/urls"

/** A picked thing: a record of this project (`ref`), or one elsewhere with the name it had when linked (`uri`, `label`). */
export type PickedValue = { ref: string } | { uri: string; label?: LangMap }

function OwnRecord({ address, project }: { address: string; project?: string }) {
  const { t } = useTranslation()
  const { slug } = usePickerScope(project)
  const record = useRecord(slug, address)
  return (
    <span className="font-medium">
      {record.data ? recordTitle(record.data, t) : record.isError ? address : t("common.loading")}
    </span>
  )
}

/**
 * A thing elsewhere by its stored name (ADR-0028 § 7): a link to its page when it is a record of a project the user may read, else
 * to the address itself; nothing claims whether the address exists (human, 2026-11-17).
 */
function ElsewhereRecord({ uri, label }: { uri: string; label?: LangMap }) {
  const { i18n } = useTranslation()
  const target = useRecordAt(uri)
  const name = pickLang(label, i18n.language)?.text ?? uri
  const href = safeHttpUrl(uri)
  if (target) {
    return (
      <>
        <Link
          to={`/p/${target.project.slug}/records/${target.address}`}
          className="font-medium underline underline-offset-2"
        >
          {name}
        </Link>
        <span className="text-xs text-muted-foreground">{pickLang(target.project.title, i18n.language)?.text}</span>
      </>
    )
  }
  if (!href) return <span className="font-medium">{name}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
      {name}
    </a>
  )
}

/** The picked thing by its name, with "Change" to pick another; `slug` outside a record form. */
export function PickedThing({ value, onClear, slug }: { value: PickedValue; onClear?: () => void; slug?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {"ref" in value ? (
        <OwnRecord address={value.ref} project={slug} />
      ) : (
        <ElsewhereRecord uri={value.uri} label={value.label} />
      )}
      {onClear && (
        <Button type="button" size="sm" variant="ghost" onClick={onClear}>
          {t("recordForm.changePick")}
        </Button>
      )}
    </div>
  )
}
