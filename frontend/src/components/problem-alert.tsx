import { useTranslation } from "react-i18next"
import { AlertCircleIcon } from "lucide-react"
import { TechnicalDetails } from "@/components/technical-details"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { ApiProblem } from "@/lib/api-errors"

/**
 * An API error as text: the translated sentence and its details, or a generic message (never the raw body). The English server
 * text of a translated error is shown only inside "Technical details" (ADR-0023, ADR-0027).
 */
export function ProblemAlert({ problem }: { problem: ApiProblem }) {
  const { t } = useTranslation()
  return (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertTitle>{problem.message ?? t("errors.generic")}</AlertTitle>
      {(problem.details.length > 0 || problem.technical.length > 0) && (
        <AlertDescription className="grid gap-2">
          {problem.details.length > 0 && (
            <ul className="list-disc pl-4">
              {problem.details.map((detail, index) => (
                <li key={index}>{detail}</li>
              ))}
            </ul>
          )}
          {problem.technical.length > 0 && (
            <TechnicalDetails>
              <ul className="list-disc pl-4 font-mono text-xs break-all">
                {problem.technical.map((text, index) => (
                  <li key={index}>{text}</li>
                ))}
              </ul>
            </TechnicalDetails>
          )}
        </AlertDescription>
      )}
    </Alert>
  )
}
