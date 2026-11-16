import { useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { ClassChooser } from "@/components/projects/form-base-field"
import { Badge } from "@/components/ui/badge"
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

/** "Add a form part": a class of the data model gets its own (empty) class form, which is then shown (WP-156). */
function AddClassFormDialog() {
  const { t } = useTranslation()
  const { ontology, forms, changeForms, show, classLabel } = useDesigner()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const add = () => {
    if (!chosen) return
    const label = classLabel(chosen)
    changeForms(forms.addForm(chosen, label.en ?? Object.values(label)[0] ?? ""))
    show(chosen)
    setOpen(false)
    setChosen(null)
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Plus aria-hidden />
          {t("designer.addClassForm")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("designer.addClassForm")}</DialogTitle>
          <DialogDescription>{t("designer.addClassFormHint")}</DialogDescription>
        </DialogHeader>
        {open && (
          <ClassChooser ontology={ontology.project} version={ontology.version} chosen={chosen} onChoose={setChosen} />
        )}
        <DialogFooter>
          <Button type="button" onClick={add} disabled={!chosen}>
            {chosen && forms.form(chosen) ? t("designer.showClassForm") : t("designer.add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The class forms of the form, default first; one is shown at a time, editors add more (WP-156). */
export function ClassFormTabs() {
  const { t } = useTranslation()
  const { forms, formClass, show, editable, className } = useDesigner()
  return (
    <nav aria-label={t("designer.classForms")} className="flex flex-wrap items-center gap-2">
      {forms.forms.map((form) => (
        <Button
          key={form.class}
          type="button"
          size="sm"
          variant={form.class === formClass ? "secondary" : "ghost"}
          aria-pressed={form.class === formClass}
          onClick={() => show(form.class)}
        >
          {className(form.class)}
          {form.class === forms.defaultClass && <Badge variant="outline">{t("designer.defaultClassForm")}</Badge>}
        </Button>
      ))}
      {editable && <AddClassFormDialog />}
    </nav>
  )
}
