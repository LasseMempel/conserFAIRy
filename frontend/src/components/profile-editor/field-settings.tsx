import { useId } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { BindingEditor } from "@/components/profile-editor/binding-editor"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { LangInputs } from "@/components/profile-editor/lang-inputs"
import { OptionsEditor } from "@/components/profile-editor/options-editor"
import { RelationInfo } from "@/components/profile-editor/relation-info"
import { FieldTechnicalDetails } from "@/components/profile-editor/field-technical-details"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { pickLang } from "@/lib/lang"
import { fieldKey, fittingWidgets, type Obligation, type ProfileField } from "@/lib/profile-draft"

const LEVELS: Obligation[] = ["mandatory", "conditional", "recommended", "optional"]
const NO_GROUP = "\u0000none"

/** The settings of the selected field in plain language; semantic details only in the closed technical panel (WP-022). */
export function FieldSettings() {
  const { t } = useTranslation()
  const { draft, selected, select } = useDesigner()
  const field = selected ? draft.find(selected) : undefined
  return (
    <Sheet
      open={Boolean(field)}
      onOpenChange={(open) => {
        if (!open) select(null)
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("designer.settings")}</SheetTitle>
          <SheetDescription>{t("designer.settingsHint")}</SheetDescription>
        </SheetHeader>
        {field && <SettingsBody key={fieldKey(field)} field={field} />}
      </SheetContent>
    </Sheet>
  )
}

function SettingsBody({ field }: { field: ProfileField }) {
  const { t, i18n } = useTranslation()
  const { draft, change, editable, widgets } = useDesigner()
  const id = useId()
  const key = fieldKey(field)
  const set = (patch: Partial<ProfileField>) => change(draft.update(key, patch))
  const fitting = fittingWidgets(field, widgets)
  const topLevel = draft.parentOf(field) === null
  const literalChoices = ["text", "number", "date"].includes(field.value_kind)
  return (
    <div className="grid gap-6 px-4 pb-6">
      <LangInputs
        legend={t("designer.label")}
        value={field.label}
        disabled={!editable}
        onChange={(label) => set({ label })}
      />
      <LangInputs
        legend={t("designer.help")}
        value={field.description}
        multiline
        disabled={!editable}
        onChange={(description) => set({ description })}
      />
      {field.value_kind === "entity" && <RelationInfo field={field} />}
      {editable ? (
        <ChoiceGroup
          legend={t("designer.obligation")}
          value={field.obligation}
          onChange={(obligation) => set({ obligation })}
          choices={LEVELS.map((level) => ({
            value: level,
            label: t(`recordForm.levels.${level}`),
            description: t(`designer.levelHelp.${level}`),
          }))}
        />
      ) : (
        <p className="text-sm">
          {t("designer.obligation")}: {t(`recordForm.levels.${field.obligation}`)}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-repeat`}
          checked={field.repeat_at != null}
          disabled={!editable}
          onCheckedChange={(checked) => set({ repeat_at: checked === true ? field.path.length - 1 : null })}
        />
        <Label htmlFor={`${id}-repeat`} className="font-normal">
          {t("designer.repeatable")}
        </Label>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-widget`}>{t("designer.inputType")}</Label>
        <Select
          value={field.widget}
          disabled={!editable || fitting.length < 2}
          onValueChange={(widget) => set({ widget: widget as ProfileField["widget"] })}
        >
          <SelectTrigger id={`${id}-widget`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[...new Set([field.widget, ...fitting])].map((w) => (
              <SelectItem key={w} value={w}>
                {t(`designer.widget.${w}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {topLevel && (
        <div className="grid gap-1">
          <Label htmlFor={`${id}-group`}>{t("designer.group")}</Label>
          <Select
            value={field.group ?? NO_GROUP}
            disabled={!editable}
            onValueChange={(g) => set({ group: g === NO_GROUP ? null : g })}
          >
            <SelectTrigger id={`${id}-group`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_GROUP}>{t("designer.noGroup")}</SelectItem>
              {draft.groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {pickLang(g.label, i18n.language)?.text ?? t("designer.unnamed")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {(literalChoices || field.value_kind === "uri" || Boolean(field.options?.length)) && (
        <OptionsEditor
          options={field.options ?? []}
          iri={!literalChoices}
          disabled={!editable}
          onChange={(options) =>
            set({
              options,
              ...(!options.length && field.widget === "select" ? { widget: fitting.find((w) => w !== "select") } : {}),
            })
          }
        />
      )}
      {field.value_kind === "concept" && (
        <BindingEditor
          bindings={field.bindings ?? []}
          disabled={!editable}
          onChange={(bindings) => set({ bindings })}
        />
      )}
      <FieldTechnicalDetails field={field} />
    </div>
  )
}
