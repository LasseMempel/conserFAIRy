import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { type EntityRef, PEOPLE } from "./fixtures/stubs"

/** `reference` field (ADR-0003): choose an existing resource or create one in a dialog (WP-019 stub, no backend). */
export function ReferencePicker({ id, value, onChange }: { id: string; value?: EntityRef; onChange: (v?: EntityRef) => void }) {
  const { t } = useTranslation()
  const [people, setPeople] = useState(PEOPLE)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")

  const create = () => {
    const ref = `NEW${people.length + 1}`
    setPeople([...people, { ref, name }])
    onChange({ ref })
    setOpen(false)
    setName("")
  }

  return (
    <div className="flex gap-2">
      <select
        id={id}
        className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm"
        value={value?.ref ?? ""}
        onChange={(e) => onChange(e.target.value ? { ref: e.target.value } : undefined)}
      >
        <option value="">{t("form.pickEntity")}</option>
        {people.map((p) => (
          <option key={p.ref} value={p.ref}>
            {p.name}
          </option>
        ))}
      </select>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        {t("form.createNew")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("form.createNew")}</DialogTitle>
          </DialogHeader>
          <Label htmlFor={`${id}-new`}>{t("form.name")}</Label>
          <Input id={`${id}-new`} value={name} onChange={(e) => setName(e.target.value)} />
          <DialogFooter>
            <Button type="button" disabled={!name.trim()} onClick={create}>
              {t("form.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
