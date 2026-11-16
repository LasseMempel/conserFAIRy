import { useTranslation } from "react-i18next"
import { ChevronDownIcon } from "lucide-react"
import { Link } from "react-router-dom"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { classForms, classLabel, newRecordPath } from "@/lib/record-classes"

/**
 * The page's main action "New <default class>" and, as a secondary menu, the other class forms of the pinned form (WP-135,
 * ADR-0028 § 4). A class form without a word has no route of its own, so only the default one can start without it.
 */
export function NewRecordMenu({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  const [first, ...rest] = classForms(project)
  const others = rest.filter((form) => form.word)
  const name = first ? classLabel(first, i18n.language) : t("records.label")
  return (
    <>
      {others.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              {t("records.newOther")}
              <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {others.map((form) => (
              <DropdownMenuItem key={form.uri} asChild>
                <Link to={newRecordPath(project.slug, form.word)}>
                  {t("records.newOf", { name: classLabel(form, i18n.language) })}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button asChild>
        <Link to={newRecordPath(project.slug)}>{t("records.newOf", { name })}</Link>
      </Button>
    </>
  )
}
