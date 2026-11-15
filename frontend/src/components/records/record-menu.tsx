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
import { useRecordMutations } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { linkedDataDownloads, recordExportUrl } from "@/lib/export-urls"

/** The record's secondary actions (ADR-0023): linked-data downloads and, for editors, delete after confirmation. */
export function RecordMenu({
  slug,
  id,
  editable,
  onDeleted,
}: {
  slug: string
  id: string
  editable: boolean
  onDeleted: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { remove } = useRecordMutations(slug)
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("records.menu")}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {linkedDataDownloads((format) => recordExportUrl(slug, id, format), t).map((download) => (
            <DropdownMenuItem key={download.href} asChild>
              <a href={download.href} download>
                {download.label}
              </a>
            </DropdownMenuItem>
          ))}
          {editable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                {t("records.delete")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={deleting}
        onOpenChange={(next) => {
          remove.reset()
          setDeleting(next)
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
