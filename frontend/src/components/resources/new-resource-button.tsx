import { useTranslation } from "react-i18next"
import { PlusIcon } from "lucide-react"
import type { ProjectOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import type { NewItem } from "@/hooks/use-selected-item"
import { kindOf, mayEditResource } from "@/lib/resources"

/** The tab's primary action "New term / class / property" (ADR-0023: one per page); hidden for readers and fixed projects. */
export function NewResourceButton({
  project,
  type,
  onCreate,
}: {
  project: ProjectOut
  type: string
  onCreate: (item: NewItem) => void
}) {
  const { t } = useTranslation()
  if (!mayEditResource(project, null)) return null
  return (
    <Button size="sm" onClick={() => onCreate({ type, parent: null })}>
      <PlusIcon />
      {t(`resources.new.${kindOf(type)}`)}
    </Button>
  )
}
