import { useTranslation } from "react-i18next"
import { BindingEditor } from "@/components/profile-editor/binding-editor"
import { useDesigner } from "@/components/profile-editor/designer-context"
import type { ClassForm } from "@/lib/class-forms"
import type { FormSettings } from "@/lib/forms-draft"
import { pickLang } from "@/lib/lang"

type Props = { form: ClassForm; set: (patch: FormSettings) => void }

function VocabularyDefaults({ form, set, terms }: Props & { terms: string[] }) {
  const { t, i18n } = useTranslation()
  const { editable, classLabel, labelOf } = useDesigner()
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

/** The settings of the page (class form) on screen (WP-158): default vocabularies; nothing without term fields. */
export function ClassFormSettings() {
  const { t } = useTranslation()
  const { forms, formClass, changeForms } = useDesigner()
  const form = forms.form(formClass)
  const terms = forms.termClasses(formClass)
  if (!form || !terms.length) return null
  const set = (patch: FormSettings) => changeForms(forms.withSettings(formClass, patch))
  return (
    <section aria-labelledby="class-form-settings-h" className="grid gap-4 rounded-md border p-4">
      <h2 id="class-form-settings-h" className="text-lg font-semibold">
        {t("designer.pageSettings")}
      </h2>
      <VocabularyDefaults form={form} set={set} terms={terms} />
    </section>
  )
}
