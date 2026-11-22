import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { RecordHit } from "@/api/app/types.gen"
import { AddressInput } from "@/components/record-form/address-input"
import { CreateRecordDialog } from "@/components/record-form/create-record-dialog"
import { usePickerScope } from "@/components/record-form/form-context"
import { PickedThing, type PickedValue } from "@/components/record-form/picked-thing"
import { ThingResults, type Group } from "@/components/record-form/thing-results"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useProject } from "@/hooks/use-projects"
import { useThingSearch } from "@/hooks/use-records"
import { formOfType } from "@/lib/record-classes"
import { notationUnder } from "@/lib/records"

type PickerProps = {
  id: string
  value: PickedValue | undefined
  targetClass?: string
  onChange: (value: PickedValue | undefined) => void
  describedBy?: string
  /** The project, for a picker outside a record form (the deprecate dialog of a record). */
  slug?: string
}

/** The language a picked name is stored under: the UI language (the hit's name carries none, WP-160 Result). */
const nameLang = (language: string) => /^[a-z]{2,3}/.exec(language)?.[0] ?? "en"

/**
 * *Pick existing* (WP-135, WP-160, ADR-0028 § 3, 6–7): search things of the target class in this project, the user's other
 * projects and public ones; pick one (own: `{ref}`, elsewhere: `{uri, label}`), enter a web address by hand (`{uri}`), or create
 * one with the target class form in a dialog (own project only, when the pinned form has that class form).
 */
export function RecordPicker({ id, value, targetClass, onChange, describedBy, slug: outside }: PickerProps) {
  const { t, i18n } = useTranslation()
  const { slug, readOnly } = usePickerScope(outside)
  const [text, setText] = useState("")
  const [byHand, setByHand] = useState(false)
  const search = useThingSearch(slug, targetClass, text, !value && !readOnly && !byHand)
  const project = useProject(slug)
  const form = project.data ? formOfType(project.data, targetClass) : undefined
  const version = project.data?.pinned_profile?.version
  const pick = (group: Group, hit: RecordHit) => {
    const own = group === "project" && project.data ? notationUnder(project.data.effective_namespace, hit.uri) : null
    onChange(own ? { ref: own } : { uri: hit.uri, label: { [nameLang(i18n.language)]: hit.label } })
  }
  if (value)
    return <PickedThing value={value} slug={outside} onClear={readOnly ? undefined : () => onChange(undefined)} />
  if (readOnly) return <p className="text-xs text-muted-foreground">{t("common.none")}</p>
  if (byHand) {
    const done = (uri: string) => {
      setByHand(false)
      onChange({ uri })
    }
    return <AddressInput id={id} describedBy={describedBy} onPick={done} onCancel={() => setByHand(false)} />
  }
  const groups = search.data ?? []
  const found = groups.some((group) => group.hits.length > 0)
  return (
    <div className="grid gap-2">
      <Input
        id={id}
        value={text}
        aria-describedby={describedBy}
        placeholder={t("recordForm.searchRecords")}
        onChange={(e) => setText(e.target.value)}
      />
      {found && <ThingResults groups={groups} onPick={pick} />}
      {search.data && !found && <p className="text-xs text-muted-foreground">{t("recordForm.noRecordsFound")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setByHand(true)}>
          {t("recordForm.enterAddress")}
        </Button>
        {form && version && (
          <CreateRecordDialog slug={slug} version={version} form={form} onCreated={(ref) => onChange({ ref })} />
        )}
      </div>
    </div>
  )
}
