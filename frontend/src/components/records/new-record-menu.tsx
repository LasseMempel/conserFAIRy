import { useTranslation } from "react-i18next"
import { ChevronDownIcon } from "lucide-react"
import { Link } from "react-router-dom"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { classForms, classLabel, newRecordPath } from "@/lib/record-classes"

/**
 * The page's main action (WP-172 D1, ADR-0028 § 4): "New record" opens the list of every page of the pinned form in page order;
 * with one page it is "New <that page>" directly. Each one starts at `records/new?class=<IRI>` (ADR-0031 § 3). No page comes first.
 */
export function NewRecordMenu({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  const forms = classForms(project)
  if (forms.length === 1)
    return (
      <Button asChild>
        <Link to={newRecordPath(project.slug, forms[0].uri)}>
          {t("records.newOf", { name: classLabel(forms[0], i18n.language) })}
        </Link>
      </Button>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          {t("records.newRecord")}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {forms.map((form) => (
          <DropdownMenuItem key={form.uri} asChild>
            <Link to={newRecordPath(project.slug, form.uri)}>
              {t("records.newOf", { name: classLabel(form, i18n.language) })}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** `records/new` without a page (WP-172 D1): the same list of pages as the "New record" menu, as a small page. */
export function NewRecordChooser({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  return (
    <nav aria-label={t("records.newRecord")} className="grid gap-2">
      <h2 className="text-lg font-semibold">{t("records.newRecord")}</h2>
      <p className="text-sm text-muted-foreground">{t("records.choosePage")}</p>
      <ul className="grid gap-1">
        {classForms(project).map((form) => (
          <li key={form.uri}>
            <Link to={newRecordPath(project.slug, form.uri)} className="text-sm underline underline-offset-2">
              {t("records.newOf", { name: classLabel(form, i18n.language) })}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
