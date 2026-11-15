import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { FormBaseField } from "@/components/projects/form-base-field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { useStartProfile, type FormBase } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"
import { canEdit } from "@/lib/roles"

/**
 * A form project without a form yet (created before WP-112, or its creation was interrupted): editors choose what it builds on, the
 * same choice as in the create dialog; the designer then opens empty. Others only learn that the form has not been started.
 */
export function StartForm({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const [base, setBase] = useState<FormBase | null>(null)
  const start = useStartProfile(project.slug)
  if (!canEdit(project)) {
    return (
      <Alert>
        <AlertDescription>{t("formBase.notStarted")}</AlertDescription>
      </Alert>
    )
  }
  return (
    <div className="grid max-w-xl gap-4">
      <p className="text-sm text-muted-foreground">{t("formBase.startHint")}</p>
      <FormBaseField value={base} onChange={setBase} />
      {start.error && <ProblemAlert problem={toProblem(start.error)} />}
      <Button
        type="button"
        className="justify-self-start"
        disabled={!base || start.isPending}
        onClick={() => base && start.mutate(base)}
      >
        {t("formBase.start")}
      </Button>
    </div>
  )
}
