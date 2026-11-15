import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { LangInputs } from "@/components/profile-editor/lang-inputs"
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
import type { ProfileGroup } from "@/lib/profile-draft"

/** Add, rename (de + en), reorder and delete the sections (profile groups) of the form; a section in use cannot be deleted. */
export function GroupsDialog({ namespace }: { namespace: string }) {
  const { t } = useTranslation()
  const { draft, change } = useDesigner()
  const groups = [...draft.groups].sort((a, b) => a.order - b.order)
  const save = (next: ProfileGroup[]) => change(draft.setGroups(next))
  const swap = (i: number, j: number) => {
    const next = [...groups]
    ;[next[i], next[j]] = [next[j], next[i]]
    save(next)
  }
  const add = () => {
    const taken = new Set(groups.map((g) => g.id))
    let n = groups.length + 1
    while (taken.has(`${namespace}group-${n}`)) n++
    save([...groups, { id: `${namespace}group-${n}`, label: {}, order: groups.length + 1 }])
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t("designer.manageGroups")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("designer.groupsTitle")}</DialogTitle>
          <DialogDescription>{t("designer.groupsHint")}</DialogDescription>
        </DialogHeader>
        <ol className="grid gap-3">
          {groups.map((group, i) => (
            <li key={group.id} className="grid gap-2 rounded-md border p-2">
              <LangInputs
                legend={t("designer.groupName")}
                value={group.label}
                onChange={(label) => save(groups.map((g) => (g.id === group.id ? { ...g, label } : g)))}
              />
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={i === 0}
                  aria-label={t("designer.moveUp")}
                  onClick={() => swap(i, i - 1)}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={i === groups.length - 1}
                  aria-label={t("designer.moveDown")}
                  onClick={() => swap(i, i + 1)}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={draft.isGroupUsed(group.id)}
                  aria-label={t("designer.deleteGroup")}
                  onClick={() => save(groups.filter((g) => g.id !== group.id))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        <DialogFooter className="justify-between sm:justify-between">
          <Button type="button" variant="outline" onClick={add}>
            {t("designer.addGroup")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
