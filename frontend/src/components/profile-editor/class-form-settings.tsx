import { useId } from "react"
import { useTranslation } from "react-i18next"
import { BindingEditor } from "@/components/profile-editor/binding-editor"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useIdentifyingProperties } from "@/hooks/use-profile"
import { codedItems } from "@/lib/api-errors"
import type { ClassForm } from "@/lib/class-forms"
import type { FormSettings, FormsDraft } from "@/lib/forms-draft"
import { pickLang } from "@/lib/lang"

const NONE = "\u0000none"
type Props = { form: ClassForm; set: (patch: FormSettings) => void }

/** The server's message about the word of class form `cls` from the last save (ADR-0027), or null. */
function wordError(error: unknown, forms: FormsDraft, cls: string): string | null {
  const index = forms.forms.findIndex((f) => f.class === cls)
  const word = forms.form(cls)?.word
  const shared = forms.forms.filter((f) => f.word === word).length > 1
  const item = codedItems(error).find(
    (i) => i.field === `class_forms.${index}.word` || (i.code === "profile.word_twice" && shared)
  )
  return item?.text ?? null
}

function WordSetting({ form, set }: Props) {
  const { t } = useTranslation()
  const { forms, editable, saveError } = useDesigner()
  const id = useId()
  const error = wordError(saveError, forms, form.class)
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{t("designer.word")}</Label>
      <Input
        id={id}
        value={form.word}
        disabled={!editable}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onChange={(e) => set({ word: e.target.value })}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t("designer.wordHint")}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function IdentifierSetting({ form, set }: Props) {
  const { t } = useTranslation()
  const { forms, slug, editable, labelOf } = useDesigner()
  const options = forms.identifierOptions(form.class, useIdentifyingProperties(slug, form.class))
  const id = useId()
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{t("designer.identifierField")}</Label>
      <Select
        value={form.identifier_field ?? NONE}
        disabled={!editable}
        onValueChange={(value) => set({ identifier_field: value === NONE ? null : value })}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t("designer.identifierNone")}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.key} value={o.key}>
              {labelOf(o.field)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{t("designer.identifierHint")}</p>
    </div>
  )
}

function VocabularyDefaults({ form, set }: Props) {
  const { t, i18n } = useTranslation()
  const { forms, editable, classLabel, labelOf } = useDesigner()
  const terms = forms.termClasses(form.class)
  if (!terms.length) return null
  const defaults = form.vocabulary_defaults ?? []
  const bindingsOf = (term: string) => defaults.find((d) => d.term_class === term)?.bindings ?? []
  const nameOf = (term: string) =>
    pickLang(classLabel(term), i18n.language)?.text ??
    labelOf(form.fields.find((f) => f.value_kind === "concept" && f.target_class === term)!)
  const update = (term: string, bindings: ReturnType<typeof bindingsOf>) =>
    set({
      vocabulary_defaults: [
        ...defaults.filter((d) => d.term_class !== term),
        ...(bindings.length ? [{ term_class: term, bindings }] : []),
      ],
    })
  return (
    <div className="grid gap-3">
      <h3 className="text-sm font-medium">{t("designer.vocabularyDefaults")}</h3>
      <p className="text-xs text-muted-foreground">{t("designer.vocabularyDefaultsHint")}</p>
      {terms.map((term) => (
        <BindingEditor
          key={term}
          legend={nameOf(term)}
          bindings={bindingsOf(term)}
          disabled={!editable}
          onChange={(bindings) => update(term, bindings)}
        />
      ))}
    </div>
  )
}

/** The settings of the page (class form) on screen (WP-158): naming word, identifier of new records, default vocabularies. */
export function ClassFormSettings() {
  const { t } = useTranslation()
  const { forms, formClass, changeForms } = useDesigner()
  const form = forms.form(formClass)
  if (!form) return null
  const set = (patch: FormSettings) => changeForms(forms.withSettings(formClass, patch))
  return (
    <section aria-labelledby="class-form-settings-h" className="grid gap-4 rounded-md border p-4">
      <h2 id="class-form-settings-h" className="text-lg font-semibold">
        {t("designer.pageSettings")}
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        <WordSetting form={form} set={set} />
        <IdentifierSetting form={form} set={set} />
      </div>
      <VocabularyDefaults form={form} set={set} />
    </section>
  )
}
