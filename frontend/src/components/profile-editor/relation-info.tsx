import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { PickFieldsDialog } from "@/components/profile-editor/pick-fields"
import { Button } from "@/components/ui/button"
import { type FieldPick, type ProfileField, relationOf } from "@/lib/profile-draft"

/**
 * What a relation is (WP-227, ADR-0028 § 3), in plain words: nothing is chosen, the pages decide. A class without a page is a part
 * of this record; "add a page" gives it one (its fields here move there, D2), first asking for more fields (WP-136). A class with a
 * page links its records, stored here or, for a relation read the other way round, in those records; "open the page" shows it.
 */
export function RelationInfo({ field }: { field: ProfileField }) {
  const { t } = useTranslation()
  const { forms, editable, changeForms, show, className } = useDesigner()
  const [picking, setPicking] = useState(false)
  const target = field.target_class!
  const relation = relationOf(field, forms.pages) ?? "part"
  const name = className(target)
  const addPage = (picks: FieldPick[]) => changeForms(forms.addForm(target, picks))
  return (
    <div className="grid gap-2">
      <p className="text-sm">{t(`designer.relation.${relation}`, { name })}</p>
      {relation !== "part" ? (
        <Button type="button" variant="link" size="sm" className="justify-self-start px-0" onClick={() => show(target)}>
          {t("designer.relation.openTarget", { name })}
        </Button>
      ) : (
        editable && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => setPicking(true)}
          >
            {t("designer.relation.addTarget", { name })}
          </Button>
        )
      )}
      <PickFieldsDialog cls={target} open={picking} onOpenChange={setPicking} onAdd={addPage} />
    </div>
  )
}
