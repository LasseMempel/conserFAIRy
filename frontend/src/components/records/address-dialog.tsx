import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { RecordAddress } from "@/hooks/use-record-address"
import { toProblem } from "@/lib/api-errors"

/**
 * A published record's identifier changed, so its address would change (409 `record.address_released`, WP-163): create a
 * corrected record that replaces it, or keep the old address (the identifier goes back; closing the dialog does the same).
 */
export function AddressDialog({ address }: { address: Pick<RecordAddress, "pending" | "error" | "correct" | "keep"> }) {
  const { t } = useTranslation()
  const { pending, error, correct, keep } = address
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) keep()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("records.address.title")}</DialogTitle>
          <DialogDescription>{t("records.address.description")}</DialogDescription>
        </DialogHeader>
        {Boolean(error) && <ProblemAlert problem={toProblem(error)} />}
        <DialogFooter>
          <Button variant="ghost" onClick={keep}>
            {t("records.address.keep")}
          </Button>
          <Button disabled={pending} onClick={correct}>
            {t("records.address.correct")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
