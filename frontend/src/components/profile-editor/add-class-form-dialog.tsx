import { useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { PickFields } from "@/components/profile-editor/pick-fields"
import { ClassChooser } from "@/components/projects/form-base-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import type { FieldPick } from "@/lib/profile-draft"

/**
 * "Add a form part" (WP-156, WP-136): a class of the data model; a class without a class form goes on to "pick fields" with its own
 * properties ticked, then gets its class form with those fields and is shown. A class that has one is just shown.
 */
export function AddClassFormDialog() {
  const { t } = useTranslation()
  const { ontology, forms, changeForms, show, classLabel } = useDesigner()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const close = (next: boolean) => {
    setOpen(next)
    setChosen(null)
    setPicking(false)
  }
  const finish = (cls: string, picks: FieldPick[] = []) => {
    const label = classLabel(cls)
    changeForms(forms.addForm(cls, label.en ?? Object.values(label)[0] ?? "", picks))
    show(cls)
    close(false)
  }
  const existing = Boolean(chosen && forms.form(chosen))
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Plus aria-hidden />
          {t("designer.addClassForm")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && chosen && picking ? (
          <PickFields cls={chosen} onBack={() => setPicking(false)} onAdd={(picks) => finish(chosen, picks)} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("designer.addClassForm")}</DialogTitle>
              <DialogDescription>{t("designer.addClassFormHint")}</DialogDescription>
            </DialogHeader>
            {open && (
              <ClassChooser
                ontology={ontology.project}
                version={ontology.version}
                chosen={chosen}
                onChoose={setChosen}
              />
            )}
            <DialogFooter>
              <Button type="button" disabled={!chosen} onClick={() => (existing ? finish(chosen!) : setPicking(true))}>
                {existing ? t("designer.showClassForm") : t("designer.next")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
