import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { MenuAction } from "@/components/graph/context-menu"
import { CLASS, HIERARCHY } from "@/hooks/use-resources"
import type { BuiltOn, ReusingProject } from "@/hooks/use-reuse"
import type { NewItem } from "@/hooks/use-selected-item"
import { MOVABLE } from "@/lib/move"
import { isForeign, mayEditResource } from "@/lib/resources"
import { canEdit } from "@/lib/roles"

/** The entry the actions are for: its code and type. */
export type Entry = { localId: string; type: string }
/** The dialog an action opened; `reusedFrom`: removing a copy taken from that built-on data model (WP-119). */
export type EntryDialog = { kind: "move" | "deprecate" | "delete"; localId: string; reusedFrom?: string }

type Options = {
  project: ReusingProject
  builtOn?: BuiltOn | null
  /** "Move to…" needs the hierarchy. */
  movable: boolean
  onCreate?: (item: NewItem) => void
  onNewProperty?: (values: Record<string, unknown>) => void
  /** Actions that link something to the entry wait while this is true for it (its form has unsaved changes, WP-118). */
  busy?: (localId: string) => boolean
}

/** The data model a read-only copy was taken from (only editors may remove it again), else null. */
function takenFrom(project: ReusingProject, builtOn: BuiltOn | null | undefined, localId: string): string | null {
  if (!builtOn || !canEdit(project) || !isForeign(project, localId)) return null
  return builtOn.sourceOf(localId) ?? (builtOn.imports.length === 1 ? builtOn.imports[0].project : null)
}

/**
 * One action list per entry (WP-191 D1), read by the graph's menus and the detail panel: new entry below, move, no longer in use,
 * delete for the user's own entries (for a class: add property first, new entry below and move as a second group, WP-129); only
 * "Remove from this data model" for a taken copy; nothing for viewers and foreign entries (the API checks again). The dialogs the actions open are `EntryDialogs`.
 */
export function useEntryActions({ project, builtOn, movable, onCreate, onNewProperty, busy }: Options) {
  const { t } = useTranslation()
  const [dialog, setDialog] = useState<EntryDialog | null>(null)
  const actionsFor = ({ localId, type }: Entry): MenuAction[] => {
    const reusedFrom = takenFrom(project, builtOn, localId)
    if (reusedFrom) {
      const run = () => setDialog({ kind: "delete", localId, reusedFrom })
      return [{ id: "remove", label: t("buildsOn.remove.menu"), run, group: "manage", destructive: true }]
    }
    if (!mayEditResource(project, localId)) return []
    const waiting = busy?.(localId) ?? false
    const open = (kind: EntryDialog["kind"]) => () => setDialog({ kind, localId })
    // A class's main action is adding a property; a new class below and its parents come second (WP-129 task 5).
    const structure = type === CLASS ? "structure" : null
    const newChild = Boolean(onCreate && HIERARCHY[type]) && {
      id: "newChild",
      label: t("resources.newChild"),
      run: () => onCreate!({ type, parent: localId }),
      group: structure ?? "create",
      disabled: waiting,
    }
    const actions: (MenuAction | false)[] = [
      !structure && newChild,
      Boolean(onNewProperty && type === CLASS) && {
        id: "addProperty",
        label: t("valueTypes.addProperty"),
        run: () => onNewProperty!({ domain: [{ ref: localId }] }),
        group: "create",
        disabled: waiting,
      },
      Boolean(structure) && newChild,
      movable &&
        Boolean(MOVABLE[type]) && {
          id: "move",
          label: t("resources.move.menu"),
          run: open("move"),
          group: structure ?? "manage",
          disabled: waiting,
        },
      { id: "deprecate", label: t("resources.deprecate.menu"), run: open("deprecate"), group: "manage" },
      { id: "delete", label: t("resources.delete.menu"), run: open("delete"), group: "manage", destructive: true },
    ]
    return actions.filter((a): a is MenuAction => a !== false)
  }
  return { actionsFor, dialog, close: () => setDialog(null) }
}
