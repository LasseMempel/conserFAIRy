import { useState } from "react"
import { useTranslation } from "react-i18next"
import { langText, nodeAt, type RootUi, type Schema } from "@/components/record-form/schema"
import { ChoiceGroup } from "@/components/choice-group"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { MergeConflict } from "@/lib/record-merge"

/** A stored value as plain text for the comparison (concept labels, URIs, identifiers; never HTML). */
function show(value: unknown, lang: string, empty: string): string {
  if (value === undefined || value === null || value === "") return empty
  if (typeof value !== "object") return String(value)
  if (Array.isArray(value)) return value.map((v) => show(v, lang, empty)).join("; ")
  const v = value as { label?: Record<string, string>; uri?: string; text?: string; identifier?: string; ref?: string }
  return langText(v.label, lang) || v.uri || v.text || v.identifier || v.ref || JSON.stringify(value)
}

/** Fields both people changed (WP-024 D7): pick mine or theirs per field; the form then shows the result for review. */
export function MergeDialog({
  conflicts,
  structure,
  ui,
  onResolve,
}: {
  conflicts: MergeConflict[]
  structure: Schema
  ui: RootUi
  onResolve: (takeTheirs: Set<string>) => void
}) {
  const { t, i18n } = useTranslation()
  const [choice, setChoice] = useState<Record<string, "mine" | "theirs">>({})
  const empty = t("records.emptyValue")
  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("records.conflictTitle")}</DialogTitle>
          <DialogDescription>{t("records.conflictDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {conflicts.map((conflict) => (
            <ChoiceGroup
              key={conflict.pointer}
              legend={langText(nodeAt(structure, ui, conflict.path).ui["ui:title"], i18n.language) || conflict.pointer}
              value={choice[conflict.pointer] ?? "mine"}
              onChange={(side) => setChoice({ ...choice, [conflict.pointer]: side })}
              choices={[
                { value: "mine", label: t("records.mine"), description: show(conflict.mine, i18n.language, empty) },
                {
                  value: "theirs",
                  label: t("records.theirs"),
                  description: show(conflict.theirs, i18n.language, empty),
                },
              ]}
            />
          ))}
        </div>
        <DialogFooter>
          <Button
            type="button"
            onClick={() => onResolve(new Set(Object.keys(choice).filter((p) => choice[p] === "theirs")))}
          >
            {t("records.applyChoice")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
