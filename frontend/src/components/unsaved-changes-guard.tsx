import { useTranslation } from "react-i18next"
import type { useBlocker } from "react-router-dom"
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

/** The dialog of `useUnsavedChangesGuard`: stay on the page or leave without saving. */
export function UnsavedChangesDialog({
  blocker,
  description,
}: {
  blocker: ReturnType<typeof useBlocker>
  description?: string
}) {
  const { t } = useTranslation()
  if (blocker.state !== "blocked") return null
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) blocker.reset()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("unsaved.title")}</AlertDialogTitle>
          <AlertDialogDescription>{description ?? t("unsaved.description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => blocker.reset()}>{t("unsaved.stay")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => blocker.proceed()}>
            {t("unsaved.leave")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
