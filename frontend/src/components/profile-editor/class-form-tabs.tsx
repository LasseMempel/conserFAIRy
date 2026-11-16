import { useTranslation } from "react-i18next"
import { AddClassFormDialog } from "@/components/profile-editor/add-class-form-dialog"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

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
