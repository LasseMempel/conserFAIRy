import { useTranslation } from "react-i18next"
import { CONCEPTS, type ConceptRef, label } from "./fixtures/stubs"

/** Picker slot (WP-019 stub): the real VocabularyPicker (tree, search, bindings) plugs in here with the same props. */
export function ConceptPicker({ id, value, onChange }: { id: string; value?: ConceptRef; onChange: (v?: ConceptRef) => void }) {
  const { t, i18n } = useTranslation()
  return (
    <select
      id={id}
      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      value={value?.uri ?? ""}
      onChange={(e) => onChange(CONCEPTS.find((c) => c.uri === e.target.value))}
    >
      <option value="">{t("form.pickConcept")}</option>
      {CONCEPTS.map((c) => (
        <option key={c.uri} value={c.uri}>
          {label(c.label, i18n.language)}
        </option>
      ))}
    </select>
  )
}
