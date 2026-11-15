import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import { CheckIcon, PencilIcon, XIcon } from "lucide-react"
import type { PropertyOut } from "@/api/app/types.gen"
import { ConflictDialog } from "@/components/conflict-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { FieldInput } from "@/components/resources/edit/field-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { TableCell } from "@/components/ui/table"
import { ConceptValue, type CellProps } from "@/components/vocabulary/concept-cell"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { HIERARCHY, invalidateResources, staleResource, useUpdateResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import { languageName, type LangMap } from "@/lib/lang"
import { formFields, fromData, placeHierarchyError, toData, type FormField } from "@/lib/resource-form"
import { cellClass, isInline } from "@/lib/table-view"

type Props = CellProps & { slug: string; properties: PropertyOut[] }
type EditorProps = Props & { field: FormField; name: string; label: string; trigger: ReactNode; onClose: () => void }

type InlineProps = {
  field: FormField
  lang: string
  label: string
  value: unknown
  onChange: (next: unknown) => void
  pending: boolean
  onSave: () => void
  onCancel: () => void
}

/** A text typed in the cell: the column's language of a language text, or a plain value; Enter saves, Esc cancels. */
function InlineInput({ field, lang, label, value, onChange, pending, onSave, onCancel }: InlineProps) {
  const { t } = useTranslation()
  const text = field.lang ? ((value as LangMap)[lang] ?? "") : (value as string)
  return (
    <div className="flex items-center gap-1">
      <Input
        autoFocus
        lang={field.lang ? lang : undefined}
        type={field.kind === "uri" ? "url" : "text"}
        value={text}
        aria-label={label}
        disabled={pending}
        onChange={(e) => onChange(field.lang ? { ...(value as LangMap), [lang]: e.target.value } : e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            onSave()
          }
          if (e.key === "Escape") {
            e.preventDefault()
            onCancel()
          }
        }}
      />
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        aria-label={t("resources.form.save")}
        disabled={pending}
        onClick={onSave}
      >
        <CheckIcon />
      </Button>
      <Button type="button" size="icon-xs" variant="ghost" aria-label={t("common.cancel")} onClick={onCancel}>
        <XIcon />
      </Button>
    </div>
  )
}

/**
 * One cell being edited: it keeps the whole entry as it was when editing started, with its `updated_at` (ADR-0024 A1), and saves the
 * entry with only this field changed. A newer entry meets the conflict dialog (A2); the table is fetched again meanwhile.
 */
function CellEditor({
  concept,
  slug,
  properties,
  field,
  name,
  label,
  lang,
  tree,
  refs,
  trigger,
  onClose,
}: EditorProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const update = useUpdateResource(slug)
  const [copy] = useState(() => ({ ...fromData(formFields(properties), concept.data), base: concept.updated_at }))
  const [value, setValue] = useState(copy.values[field.name])
  const conflict = staleResource(update.error)
  const problem =
    update.error && !conflict
      ? placeHierarchyError(toProblem(update.error), update.error, HIERARCHY[concept.type])
      : null
  const fieldError = problem?.fields[field.name]
  const save = () =>
    update.mutate(
      {
        localId: concept.local_id ?? "",
        data: toData(formFields(properties), { ...copy.values, [field.name]: value }, copy.rest),
        updatedAt: copy.base,
      },
      {
        onSuccess: onClose,
        onError: (error) => {
          if (staleResource(error)) return invalidateResources(queryClient, slug)
        },
      }
    )
  const feedback = (
    <>
      {fieldError && <p className="text-xs whitespace-normal text-destructive">{fieldError}</p>}
      {problem && (problem.message || problem.details.length > 0 || !fieldError) && <ProblemAlert problem={problem} />}
      {conflict && (
        <ConflictDialog
          title={t("resources.form.conflictTitle")}
          description={t("resources.table.conflictDescription")}
          onKeepEditing={() => update.reset()}
          onReload={onClose}
        />
      )}
    </>
  )
  if (isInline(field)) {
    return (
      <div className="grid gap-1">
        <InlineInput
          field={field}
          lang={lang}
          label={label}
          value={value}
          onChange={setValue}
          pending={update.isPending}
          onSave={save}
          onCancel={onClose}
        />
        {feedback}
      </div>
    )
  }
  return (
    <Popover
      open
      onOpenChange={(open) => {
        if (!open && !conflict) onClose()
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="grid w-96 gap-3" aria-label={label}>
        <FieldInput
          field={field}
          label={name}
          value={value}
          onChange={setValue}
          context={{ languages: [lang], tree, refs, self: concept.local_id ?? null }}
        />
        {feedback}
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="button" size="sm" disabled={update.isPending} onClick={save}>
            {t("resources.form.save")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** A cell an editor can change (WP-123): the value with an edit button; a text is typed in the cell (Enter saves, Esc cancels), a
 * reference is searched by label and lists are edited in a popover, with the same inputs as the edit form (WP-114). */
export function EditableCell(props: Props & { field: FormField }) {
  const { t, i18n } = useTranslation()
  const propertyLabel = usePropertyLabel()
  const [editing, setEditing] = useState(false)
  const { field, lang } = props
  const name = propertyLabel(field.name)
  const label = field.lang ? `${name} (${languageName(lang, i18n.language)})` : name
  const editButton = (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      aria-label={t("resources.table.editCell", { label })}
      onClick={() => setEditing(true)}
      className="shrink-0 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100"
    >
      <PencilIcon />
    </Button>
  )
  const inline = editing && isInline(field)
  return (
    <TableCell className={inline ? "min-w-64" : cellClass(props.property)} onDoubleClick={() => setEditing(true)}>
      {inline ? (
        <CellEditor {...props} name={name} label={label} trigger={null} onClose={() => setEditing(false)} />
      ) : (
        <div className="flex min-w-0 items-center gap-1">
          <span className="min-w-0 flex-1 truncate">
            <ConceptValue {...props} />
          </span>
          {editing ? (
            <CellEditor {...props} name={name} label={label} trigger={editButton} onClose={() => setEditing(false)} />
          ) : (
            editButton
          )}
        </div>
      )}
    </TableCell>
  )
}
