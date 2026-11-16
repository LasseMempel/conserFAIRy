import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { withoutCode } from "@/lib/forms-draft"
import { pickLang } from "@/lib/lang"
import type { FieldPick } from "@/lib/profile-draft"

/**
 * A relation's second step (WP-094 D2, WP-136): which of its value classes the field documents and how. A class that is not a term
 * class becomes a section with its own fields; a term class (or, without one, the relation itself) a term from a vocabulary.
 */
export function RelationStep({
  label,
  options,
  onBack,
  onAdd,
}: {
  label: string
  options: FieldPick[]
  onBack: () => void
  onAdd: (pick: FieldPick) => void
}) {
  const { t, i18n } = useTranslation()
  const { classLabel } = useDesigner()
  const [chosen, setChosen] = useState("0")
  const several = options[0].property.ranges.length > 1
  const name = (uri: string, given: Record<string, string> | undefined) =>
    withoutCode(pickLang(given, i18n.language)?.text ?? pickLang(classLabel(uri), i18n.language)?.text ?? "") ||
    t("designer.unnamed")
  const labelOf = (pick: FieldPick) => {
    const range = pick.range ? pick.property.ranges.find((r) => r.uri === pick.range) : undefined
    const of = range ? name(range.uri, range.label) : ""
    if (pick.choice === "section") return several ? t("designer.asSectionOf", { name: of }) : t("designer.asSection")
    return range && several ? t("designer.asTermOf", { name: of }) : t("designer.asTerm")
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.addTitle")}</DialogTitle>
        <DialogDescription>{label}</DialogDescription>
      </DialogHeader>
      <ChoiceGroup
        legend={t("designer.howToFill", { label })}
        value={chosen}
        onChange={setChosen}
        choices={options.map((pick, i) => ({
          value: String(i),
          label: labelOf(pick),
          description: t(pick.choice === "section" ? "designer.asSectionHelp" : "designer.asTermHelp"),
        }))}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          {t("designer.back")}
        </Button>
        <Button type="button" onClick={() => onAdd(options[Number(chosen)])}>
          {t("designer.add")}
        </Button>
      </DialogFooter>
    </>
  )
}
