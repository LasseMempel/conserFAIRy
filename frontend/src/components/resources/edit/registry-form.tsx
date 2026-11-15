import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ConflictDialog } from "@/components/conflict-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-guard"
import { FieldInput } from "@/components/resources/edit/field-input"
import { useRegistryForm, type RegistryFormState } from "@/components/resources/edit/use-registry-form"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { needsAlert } from "@/lib/api-errors"

/** Texts that name what is edited (an entry, the description of a vocabulary …). */
export type FormTexts = {
  title: string
  refreshed: string
  unsavedDescription: string
  conflictTitle: string
  conflictDescription: string
}

/** `notice`: shown below the save's error (e.g. the way out of a refused change). */
type Props<T> = RegistryFormState<T> & { texts: FormTexts; header?: ReactNode; notice?: ReactNode; saving: boolean }

/**
 * A form generated from the property registry (ADR-0012/0016). A newer stored version arriving while the form is open replaces a
 * clean form with a notice and leaves a changed one on its old base, so its save meets the conflict dialog (ADR-0024 A2).
 */
export function RegistryForm<T>({ texts, header, notice, saving, ...state }: Props<T>) {
  const { t } = useTranslation()
  const label = usePropertyLabel()
  const form = useRegistryForm(state)
  const { problem, conflict } = form
  return (
    <form onSubmit={form.submit} className="grid gap-4" aria-label={texts.title}>
      {header}
      {form.refreshed && (
        <p role="status" className="text-sm text-muted-foreground">
          {texts.refreshed}
        </p>
      )}
      {form.fields.map((field) => (
        <FieldInput
          key={field.name}
          field={field}
          label={label(field.name)}
          value={form.values[field.name]}
          error={problem?.fields[field.name]}
          onChange={(value) => form.change(field.name, value)}
        />
      ))}
      {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
      {notice}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background py-2">
        <Button type="submit" disabled={saving || (state.stored !== null && !form.dirty)}>
          {t("resources.form.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => form.finish(null)}>
          {t("common.cancel")}
        </Button>
        {form.dirty && (
          <span role="status" className="text-sm text-muted-foreground">
            {t("resources.form.unsaved")}
          </span>
        )}
      </div>
      {conflict && (
        <ConflictDialog
          title={texts.conflictTitle}
          description={texts.conflictDescription}
          onKeepEditing={state.onReset}
          onReload={() => form.reload(conflict)}
        />
      )}
      <UnsavedChangesDialog blocker={form.guard.blocker} description={texts.unsavedDescription} />
    </form>
  )
}
