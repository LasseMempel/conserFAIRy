import { useTranslation } from "react-i18next"
import type { RecordOut, Ref } from "@/api/app/types.gen"
import type { PickedValue } from "@/components/record-form/picked-thing"
import { RecordPicker } from "@/components/record-form/record-picker"
import { DeprecateResourceDialog } from "@/components/resources/deprecate-resource-dialog"
import { Label } from "@/components/ui/label"
import { ANY_CLASS, useRecordDeprecation } from "@/hooks/use-records"

const PICKER = "deprecate-replaced-by"

/** A stored replacement as the picker shows it, and a pick as `replaced_by` stores it (no name: ADR-0004 `{ref}` | `{uri}`). */
const picked = (ref: Ref | null): PickedValue | undefined =>
  ref?.ref ? { ref: ref.ref } : ref?.uri ? { uri: ref.uri } : undefined
const stored = (value: PickedValue | undefined): Ref | null =>
  !value ? null : "ref" in value ? { ref: value.ref } : { uri: value.uri }

/** The shared deprecate dialog for a record (ADR-0031 § 4): "replaced by" is picked like a linked thing, of any class. */
export function DeprecateRecordDialog({
  slug,
  record,
  onClose,
}: {
  slug: string
  record: RecordOut
  onClose: () => void
}) {
  const { t } = useTranslation()
  const deprecate = useRecordDeprecation(slug, record.id)
  return (
    <DeprecateResourceDialog
      initial={{ replacedBy: (record.replaced_by as Ref | null | undefined) ?? null, updatedAt: record.updated_at }}
      deprecate={deprecate}
      onClose={onClose}
    >
      {(value, onChange) => (
        <>
          <Label htmlFor={PICKER} className="sr-only">
            {t("resources.deprecate.replacement")}
          </Label>
          <RecordPicker
            id={PICKER}
            slug={slug}
            targetClass={ANY_CLASS}
            value={picked(value)}
            onChange={(next) => onChange(stored(next))}
          />
        </>
      )}
    </DeprecateResourceDialog>
  )
}
