import { useTranslation } from "react-i18next"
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

/** A save based on an old version was refused (409, ADR-0024 A2): reload the current data or keep editing; no merge. */
export function ConflictDialog({
  title,
  description,
  onReload,
  onKeepEditing,
}: {
  title: string
  description: string
  onReload: () => void
  onKeepEditing: () => void
}) {
  const { t } = useTranslation()
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onKeepEditing()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onKeepEditing}>{t("conflict.keepEditing")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onReload}>
            {t("conflict.reload")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
