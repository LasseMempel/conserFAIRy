import { useState } from "react"
import { EllipsisIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { ProblemAlert } from "@/components/problem-alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { RecordOut } from "@/api/app/types.gen"
import { DeprecateRecordDialog } from "@/components/records/deprecate-record-dialog"
import { useRecordMutations } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { entryRdfUrl, linkedDataDownloads } from "@/lib/export-urls"

/** The record's secondary actions (ADR-0023): linked-data downloads and, for editors, "no longer in use" (ADR-0031 § 4) and
 * delete after confirmation. */
export function RecordMenu({
  slug,
  record,
  editable,
  onDeleted,
}: {
  slug: string
  record: RecordOut
  editable: boolean
  onDeleted: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { remove } = useRecordMutations(slug)
  const [open, setOpen] = useState<"deprecate" | "delete" | null>(null)
  const id = record.id
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("records.menu")}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {linkedDataDownloads((format) => entryRdfUrl(slug, { record: id }, format), t).map((download) => (
            <DropdownMenuItem key={download.href} asChild>
              <a href={download.href} download>
                {download.label}
              </a>
            </DropdownMenuItem>
          ))}
          {editable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setOpen("deprecate")}>{t("resources.deprecate.menu")}</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setOpen("delete")}>
                {t("records.delete")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {open === "deprecate" && <DeprecateRecordDialog slug={slug} record={record} onClose={() => setOpen(null)} />}
      <AlertDialog
        open={open === "delete"}
        onOpenChange={(next) => {
          remove.reset()
          setOpen(next ? "delete" : null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("records.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("records.deleteDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          {remove.error && <ProblemAlert problem={toProblem(remove.error)} />}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault()
                remove.mutate(id, {
                  onSuccess: () => {
                    onDeleted()
                    navigate(`/p/${slug}/records`)
                  },
                })
              }}
            >
              {t("records.deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
