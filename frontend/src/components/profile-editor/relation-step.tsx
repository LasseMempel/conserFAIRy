import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export type Relation = "section" | "term"

/** A relation's second step: fill it as a section with its own fields or as a vocabulary term (D2). */
export function RelationStep({
  label,
  available,
  onBack,
  onAdd,
}: {
  label: string
  available: Relation[]
  onBack: () => void
  onAdd: (how: Relation) => void
}) {
  const { t } = useTranslation()
  const [how, setHow] = useState<Relation>(available[0])
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.addTitle")}</DialogTitle>
        <DialogDescription>{label}</DialogDescription>
      </DialogHeader>
      <ChoiceGroup
        legend={t("designer.howToFill", { label })}
        value={how}
        onChange={setHow}
        choices={available.map((r) => ({
          value: r,
          label: t(r === "section" ? "designer.asSection" : "designer.asTerm"),
          description: t(r === "section" ? "designer.asSectionHelp" : "designer.asTermHelp"),
        }))}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          {t("designer.back")}
        </Button>
        <Button type="button" onClick={() => onAdd(how)}>
          {t("designer.add")}
        </Button>
      </DialogFooter>
    </>
  )
}
