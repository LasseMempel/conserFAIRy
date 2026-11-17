import { useTranslation } from "react-i18next"
import { useFormState } from "@/components/record-form/form-context"
import type { PickedValue } from "@/components/record-form/picked-thing"
import { RecordPicker } from "@/components/record-form/record-picker"
import { getAt } from "@/components/record-form/schema"
import { ANY_CLASS } from "@/hooks/use-records"
import { LINK_KEYS, type LinkKey } from "@/lib/records"

/** One repeatable list of picks: each stored link (with "Change" to drop it), then an empty picker to add one. */
function LinkList({ linkKey }: { linkKey: LinkKey }) {
  const { t } = useTranslation()
  const { data, set, readOnly } = useFormState()
  const stored = getAt(data, [linkKey])
  const items = Array.isArray(stored) ? (stored as PickedValue[]) : []
  const id = `same-as-${linkKey}`
  const change = (next: PickedValue[]) => set([linkKey], next.length ? next : undefined)
  return (
    <div role="group" aria-labelledby={`${id}-h`} className="grid gap-2">
      <label id={`${id}-h`} htmlFor={`${id}-new`} className="text-sm font-medium">
        {t(`sameAs.${linkKey}`)}
      </label>
      <ul className="grid gap-1">
        {items.map((item, index) => (
          <li key={`${index}:${JSON.stringify(item)}`}>
            <RecordPicker
              id={`${id}-${index}`}
              value={item}
              targetClass={ANY_CLASS}
              onChange={() => change(items.filter((_, other) => other !== index))}
            />
          </li>
        ))}
      </ul>
      {(!readOnly || items.length === 0) && (
        <RecordPicker
          key={items.length}
          id={`${id}-new`}
          value={undefined}
          targetClass={ANY_CLASS}
          describedBy="same-as-hint"
          onChange={(value) => value && change([...items, value])}
        />
      )}
    </div>
  )
}

/**
 * "The same thing elsewhere" (ADR-0028 § 11–12, WP-162): the record's `sameAs` and `seeAlso` links, the last section of the
 * record form. They are saved with the record; the linked records are never changed.
 */
export function SameAsSection({ anchor }: { anchor: string }) {
  const { t } = useTranslation()
  return (
    <section id={anchor} aria-labelledby={`${anchor}-h`} className="grid gap-4">
      <div className="grid gap-1">
        <h2 id={`${anchor}-h`} className="text-lg font-semibold">
          {t("sameAs.title")}
        </h2>
        <p id="same-as-hint" className="text-sm text-muted-foreground">
          {t("sameAs.hint")}
        </p>
      </div>
      {LINK_KEYS.map((key) => (
        <LinkList key={key} linkKey={key} />
      ))}
    </section>
  )
}
