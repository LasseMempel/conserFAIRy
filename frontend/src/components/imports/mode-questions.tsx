import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ImportKind } from "@/hooks/use-import"
import { AddressesQuestion, CodesQuestion } from "@/components/imports/addresses-question"
import { asksAddresses, asksCodes, modeOf, withAnswers, type ModeAnswers } from "@/components/imports/import-mode"

function NamespaceInput({
  value,
  error,
  detected,
  onChange,
}: {
  value: string
  error?: string
  detected?: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-1">
      <Label htmlFor="import-namespace">{t("imports.namespace")}</Label>
      <Input
        id="import-namespace"
        value={value}
        placeholder={detected ?? t("imports.namespacePlaceholder")}
        aria-invalid={Boolean(error)}
        onChange={(e) => onChange(e.target.value)}
      />
      {detected && (
        <p className="text-xs text-muted-foreground">{t("imports.namespaceDetected", { namespace: detected })}</p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

/**
 * The ADR-0020 questions in plain words: "change it here?" with the recommended "no" preselected; the ontology's "whose work" follows
 * an editable answer; continued vocabularies and data models choose their addresses (WP-222). Namespace choices are technical:
 * they are passed to `advanced`, which places them under "Advanced".
 */
export function ModeQuestions({
  kind,
  answers,
  detected,
  error,
  onChange,
  advanced,
}: {
  kind: ImportKind
  answers: ModeAnswers
  detected?: string
  error?: string
  onChange: (answers: ModeAnswers) => void
  advanced: (namespaceQuestions: ReactNode) => ReactNode
}) {
  const { t } = useTranslation()
  const mode = modeOf(kind, answers)
  const set = (patch: Partial<ModeAnswers>) => onChange(withAnswers(kind, answers, patch))
  return (
    <div className="grid gap-4">
      <ChoiceGroup
        legend={t("imports.q1")}
        value={answers.editable ? "editable" : "frozen"}
        onChange={(v) => set({ editable: v === "editable" })}
        choices={[
          { value: "frozen", label: t("imports.frozen"), description: t("imports.frozenHint") },
          { value: "editable", label: t("imports.editable"), description: t("imports.editableHint") },
        ]}
      />
      {answers.editable && kind === "ontology" && (
        <ChoiceGroup
          legend={t("imports.q2")}
          value={answers.reuse ? "reuse" : "continue"}
          onChange={(v) => set({ reuse: v === "reuse" })}
          choices={[
            { value: "continue", label: t("imports.continue"), description: t("imports.continueHint") },
            { value: "reuse", label: t("imports.reuse"), description: t("imports.reuseHint") },
          ]}
        />
      )}
      {asksAddresses(kind, answers) && (
        <AddressesQuestion
          fileAddresses={answers.fileAddresses}
          example={answers.namespace.trim() || detected}
          onChange={(fileAddresses) => set({ fileAddresses })}
        />
      )}
      {asksCodes(kind, answers) && (
        <CodesQuestion fileCodes={answers.fileCodes} onChange={(fileCodes) => set({ fileCodes })} />
      )}
      {advanced(
        <>
          {mode === "reused" && (
            <ChoiceGroup
              legend={t("imports.q3")}
              value={answers.ownNamespace ? "own" : "conserfairy"}
              onChange={(v) => set({ ownNamespace: v === "own" })}
              choices={[
                { value: "conserfairy", label: t("imports.conserfairyNamespace") },
                { value: "own", label: t("imports.ownNamespace") },
              ]}
            />
          )}
          {kind !== "profile" && (mode === "continued" || (mode === "reused" && answers.ownNamespace)) && (
            <NamespaceInput
              value={answers.namespace}
              error={error}
              detected={mode === "continued" ? detected : undefined}
              onChange={(namespace) => set({ namespace })}
            />
          )}
        </>
      )}
    </div>
  )
}
