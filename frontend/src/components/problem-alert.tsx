import { useTranslation } from "react-i18next"
import { AlertCircleIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { ApiProblem } from "@/lib/api-errors"

/** An API error as text: the server message and its details, or a generic message (never the raw body). */
export function ProblemAlert({ problem }: { problem: ApiProblem }) {
  const { t } = useTranslation()
  return (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertTitle>{problem.message ?? t("errors.generic")}</AlertTitle>
      {problem.details.length > 0 && (
        <AlertDescription>
          <ul className="list-disc pl-4">
            {problem.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        </AlertDescription>
      )}
    </Alert>
  )
}
