import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { PickFieldsDialog } from "@/components/profile-editor/pick-fields"
import { Button } from "@/components/ui/button"
import { FormsDraft, MODES, type Mode } from "@/lib/forms-draft"
import { type FieldPick, fieldKey, type ProfileField } from "@/lib/profile-draft"

/** The English (else any) label of a class, for the word of a class form added on the way (Q117). */
function wordLabel(label: Record<string, string>): string {
  return label.en ?? Object.values(label)[0] ?? ""
}

/**
 * How a relation is filled (WP-156, ADR-0028 § 3), in plain words: part of this record, a linked list, or pick existing. A linked
 * list adds the form part of its target if missing and a field there pointing back (D3); "pick existing" offers to add that form
 * part. A section with fields inside keeps its mode until they are removed. A form part added on the way asks for its fields first
 * (WP-136): a linked list adds it at once and then offers its fields; "add the form part" adds it with the picked fields.
 */
export function RelationMode({ field }: { field: ProfileField }) {
  const { t } = useTranslation()
  const { forms, formClass, draft, editable, changeForms, show, className, classLabel } = useDesigner()
  const target = field.target_class!
  const mode = field.nesting ?? "inline"
  const locked = mode === "inline" && draft.childrenOf(field).length > 0
  const offered = MODES.filter((m) => m !== "list" || m === mode || FormsDraft.canList(field))
  const [picking, setPicking] = useState(false)
  const set = (next: Mode) => {
    if (next === "list" && !forms.form(target)) setPicking(true)
    changeForms(
      forms.setMode(formClass, fieldKey(field), next, {
        child: wordLabel(classLabel(target)),
        back: classLabel(formClass),
      })
    )
  }
  const addPicked = (picks: FieldPick[]) =>
    changeForms(
      forms.form(target) ? forms.addFields(target, picks) : forms.addForm(target, wordLabel(classLabel(target)), picks)
    )
  const name = className(target)
  return (
    <div className="grid gap-2">
      {editable && !locked ? (
        <ChoiceGroup
          legend={t("designer.mode.legend", { name })}
          value={mode}
          onChange={set}
          choices={offered.map((m) => ({
            value: m,
            label: t(`designer.mode.${m}`),
            description: t(`designer.mode.${m}Help`),
          }))}
        />
      ) : (
        <p className="text-sm">
          {t("designer.mode.legend", { name })} {t(`designer.mode.${mode}`)}
        </p>
      )}
      {editable && locked && <p className="text-xs text-muted-foreground">{t("designer.mode.locked")}</p>}
      {mode === "list" && <p className="text-xs text-muted-foreground">{t("designer.mode.listBack", { name })}</p>}
      {mode !== "inline" &&
        (forms.form(target) ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="justify-self-start px-0"
            onClick={() => show(target)}
          >
            {t("designer.mode.openTarget", { name })}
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
              {t("designer.mode.addTarget", { name })}
            </Button>
          )
        ))}
      <PickFieldsDialog cls={target} open={picking} onOpenChange={setPicking} onAdd={addPicked} />
    </div>
  )
}
