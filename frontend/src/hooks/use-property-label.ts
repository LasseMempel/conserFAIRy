import { useTranslation } from "react-i18next"

/**
 * The plain label of a registry property (`prefLabel` → "Term", D1 of WP-114), the same in the detail view and the edit form.
 * A property without a label yet (new in the registry) shows its name.
 */
export function usePropertyLabel(): (name: string) => string {
  const { t, i18n } = useTranslation()
  return (name) => {
    const key = `resources.properties.${name}`
    return i18n.exists(key) ? (t(key as never) as unknown as string) : name
  }
}
