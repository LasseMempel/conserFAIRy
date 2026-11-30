import { useState } from "react"
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { AddFieldDialog } from "@/components/profile-editor/add-field-dialog"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { RemoveFieldDialog } from "@/components/profile-editor/remove-field-dialog"
import { resolveBindings } from "@/components/vocabulary-picker/use-binding-sources"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { pickLang } from "@/lib/lang"
import { fieldKey, isSection, type ProfileField } from "@/lib/profile-draft"
import { cn } from "@/lib/utils"

/** The fields of one level (top-level group or section), as cards in form order. */
export function FieldCards({ fields }: { fields: ProfileField[] }) {
  const { t } = useTranslation()
  if (!fields.length) return <p className="text-sm text-muted-foreground">{t("designer.emptySection")}</p>
  return (
    <ul className="grid gap-2">
      {fields.map((f) => (
        <li key={fieldKey(f)}>
          <FieldCard field={f} />
        </li>
      ))}
    </ul>
  )
}

/** One field as the person adapting the form sees it: label, input type, importance; a section shows its fields inside. */
function FieldCard({ field }: { field: ProfileField }) {
  const { t, i18n } = useTranslation()
  const { draft, editable, selected, select, change, labelOf, sources } = useDesigner()
  const section = isSection(field, draft.pages)
  const inside = section ? draft.childrenOf(field) : []
  const [open, setOpen] = useState(() => editable && section && !inside.length) // a new section opens at its "Add field"
  const key = fieldKey(field)
  const label = labelOf(field)
  const vocabularies = resolveBindings(field.bindings ?? [], sources)
    .map((r) => (r.source ? pickLang(r.source.title, i18n.language)?.text : null))
    .filter(Boolean)
  return (
    <div className={cn("rounded-md border bg-card p-3", selected === key && "ring-2 ring-ring")} data-field={key}>
      <div className="flex flex-wrap items-center gap-2">
        {section && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-expanded={open}
            aria-label={open ? t("designer.closeSection") : t("designer.openSection")}
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
          </Button>
        )}
        <button
          type="button"
          className="min-w-0 flex-1 text-left font-medium underline-offset-2 hover:underline"
          aria-label={`${t("designer.edit")}: ${label}`}
          onClick={() => select(key)}
        >
          {label}
        </button>
        <Badge variant="outline">{t(`designer.widget.${field.widget}`)}</Badge>
        {field.obligation !== "optional" && (
          <Badge variant={field.obligation === "mandatory" ? "default" : "secondary"}>
            {t(`recordForm.levels.${field.obligation}`)}
          </Badge>
        )}
        {field.repeat_at != null && <Badge variant="secondary">{t("designer.moreThanOnce")}</Badge>}
        {vocabularies.map((name) => (
          <Badge key={name} variant="secondary">
            {t("designer.vocabulary", { name })}
          </Badge>
        ))}
        {section && (
          <span className="text-xs text-muted-foreground">{t("designer.fieldsInside", { count: inside.length })}</span>
        )}
        {editable && (
          <span className="flex items-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={`${t("designer.moveUp")}: ${label}`}
              onClick={() => change(draft.move(key, -1))}
            >
              <ArrowUp aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={`${t("designer.moveDown")}: ${label}`}
              onClick={() => change(draft.move(key, 1))}
            >
              <ArrowDown aria-hidden />
            </Button>
            <RemoveFieldDialog
              label={label}
              section={section}
              onConfirm={() => {
                change(draft.remove(key))
                if (selected === key) select(null)
              }}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`${t("designer.remove")}: ${label}`}
              >
                <Trash2 aria-hidden />
              </Button>
            </RemoveFieldDialog>
          </span>
        )}
      </div>
      {section && open && (inside.length > 0 || editable) && (
        <div className="mt-3 grid gap-2 border-l pl-3">
          <FieldCards fields={inside} />
          {editable && <AddFieldDialog section={field} group={null} sectionName={label} />}
        </div>
      )}
    </div>
  )
}
