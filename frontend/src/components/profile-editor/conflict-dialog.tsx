import { useTranslation } from "react-i18next"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"

/** A save based on an old revision was refused (409, WP-022 E2): reload the current profile or keep editing; no merge. */
export function ConflictDialog({ onReload, onKeepEditing }: { onReload: () => void; onKeepEditing: () => void }) {
  const { t } = useTranslation()
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onKeepEditing() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("designer.conflictTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("designer.conflictDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onKeepEditing}>{t("designer.keepEditing")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onReload}>{t("designer.reload")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
