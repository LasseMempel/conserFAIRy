import { useId } from "react"
import { useTranslation } from "react-i18next"
import { TechnicalDetails } from "@/components/technical-details"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { errorCode, toProblem } from "@/lib/api-errors"

export type CodeInput = { value: string; onChange: (value: string) => void; error: unknown }

/** The refusal of a typed code in plain words: taken, or not a valid code (with the rule). */
function useCodeMessage(error: unknown): string | null {
  const { t } = useTranslation()
  if (!error) return null
  if (errorCode(error) === "resource.exists") return t("records.codeTaken")
  const problem = toProblem(error)
  return [problem.message, ...problem.details].filter(Boolean).join(" ")
}

/**
 * The optional code of a new record (glossary: notation, ADR-0031 § 1) in the closed technical details: empty = generated. A
 * refusal opens the panel and shows next to the input. Existing records have no input: their code is fixed (§ 2).
 */
export function RecordCodeInput({ value, onChange, error, disabled }: CodeInput & { disabled?: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const message = useCodeMessage(error)
  return (
    <TechnicalDetails key={message ? "refused" : "closed"} defaultOpen={Boolean(message)}>
      <div className="grid gap-1">
        <Label htmlFor={id}>{t("records.code")}</Label>
        <Input
          id={id}
          value={value}
          maxLength={100}
          disabled={disabled}
          className="max-w-48 font-mono"
          aria-invalid={Boolean(message)}
          aria-describedby={`${id}-hint${message ? ` ${id}-error` : ""}`}
          onChange={(e) => onChange(e.target.value)}
        />
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {t("records.codeHint")}
        </p>
        {message && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {message}
          </p>
        )}
      </div>
    </TechnicalDetails>
  )
}
