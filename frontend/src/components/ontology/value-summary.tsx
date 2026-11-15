import { Fragment } from "react"
import { useTranslation } from "react-i18next"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import type { TermClasses } from "@/hooks/use-term-classes"
import type { Ref } from "@/lib/resource-form"
import { refId, TERM_ROOTS, valueTypeOf } from "@/lib/value-types"

type Entry = { type: string; data: Record<string, unknown> }

function ClassList({ classes, refs }: { classes: Ref[]; refs: RefHandler }) {
  return (
    <>
      {classes.map((ref, index) => (
        <Fragment key={index}>
          {index > 0 && ", "}
          <PropertyValue value={ref} refs={refs} compact />
        </Fragment>
      ))}
    </>
  )
}

/** What a property's value is, in plain words ("date", "a term from Material", "Factory"); the address stays in technical details. */
export function ValueSummary({ property, terms, refs }: { property: Entry; terms: TermClasses; refs: RefHandler }) {
  const { t } = useTranslation()
  const id = valueTypeOf(property, terms.terms)
  const range = Array.isArray(property.data.range) ? (property.data.range as Ref[]) : []
  const classes = range.filter((ref) => !TERM_ROOTS.includes(refId(ref) ?? ""))
  if (id === "term") {
    if (classes.length === 0) return <span>{t("valueTypes.summary.anyTerm")}</span>
    return (
      <span>
        {t("valueTypes.summary.termFrom")} <ClassList classes={classes} refs={refs} />
      </span>
    )
  }
  if (id === "thing")
    return classes.length ? (
      <span>
        <ClassList classes={classes} refs={refs} />
      </span>
    ) : (
      <span>{t("valueTypes.summary.everyThing")}</span>
    )
  return <span>{t(`valueTypes.summary.${id}`)}</span>
}
