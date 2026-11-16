import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PinnedClassForm } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { RecordForm } from "@/components/record-form/record-form"
import type { Json } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useRecordMutations, useRecordSchemas, type RecordSchemas } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { classLabel } from "@/lib/record-classes"

type Created = (address: string) => void

/** The empty form of the class and its save; structure errors block saving, hints do not (ADR-0017). */
function NewRecordForm({
  slug,
  form,
  schemas,
  onCreated,
}: {
  slug: string
  form: PinnedClassForm
  schemas: RecordSchemas
  onCreated: Created
}) {
  const { t } = useTranslation()
  const [raw, setRaw] = useState<Json>({})
  const findings = useRecordFindings(schemas.structure, schemas.conformance, raw)
  const { create } = useRecordMutations(slug)
  const save = () =>
    create.mutate({ data: findings.data, cls: form.uri }, { onSuccess: (record) => onCreated(record.id) })
  return (
    <>
      <div className="max-h-[60vh] overflow-y-auto">
        <RecordForm
          slug={slug}
          structure={schemas.structure}
          ui={schemas.ui}
          data={raw}
          onChange={setRaw}
          errors={findings.errors}
          missing={findings.missing}
        />
      </div>
      {create.error && <ProblemAlert problem={toProblem(create.error)} />}
      <DialogFooter>
        <Button type="button" onClick={save} disabled={findings.errors.size > 0 || create.isPending}>
          {t("recordForm.createAndPick")}
        </Button>
      </DialogFooter>
    </>
  )
}

/**
 * "Create new …" of a *pick existing* field (WP-135, ADR-0028 § 3): the target class form in a dialog; the saved record is
 * picked. No browser draft: the dialog is short-lived, the record it creates is saved at once.
 */
export function CreateRecordDialog({
  slug,
  version,
  form,
  onCreated,
}: {
  slug: string
  version: string
  form: PinnedClassForm
  onCreated: Created
}) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const schemas = useRecordSchemas(slug, open ? version : undefined, form.uri)
  const name = classLabel(form, i18n.language)
  const created = (address: string) => {
    setOpen(false)
    onCreated(address)
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        {t("records.newOf", { name })}
      </Button>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("records.newOf", { name })}</DialogTitle>
        </DialogHeader>
        {schemas.error && <ProblemAlert problem={toProblem(schemas.error)} />}
        {schemas.data ? (
          <NewRecordForm slug={slug} form={form} schemas={schemas.data} onCreated={created} />
        ) : (
          !schemas.error && <Spinner aria-label={t("common.loading")} />
        )}
      </DialogContent>
    </Dialog>
  )
}
