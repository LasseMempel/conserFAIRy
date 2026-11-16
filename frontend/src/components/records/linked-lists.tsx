import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import type { UiList } from "@/components/record-form/schema"
import { Button } from "@/components/ui/button"
import { pickLang } from "@/lib/lang"
import { addToListPath } from "@/lib/linked-lists"
import { classLabel, formOfType } from "@/lib/record-classes"

/** One linked list of a record: its linked records by name, each a link to its page, and "+ add" with the link preset. */
function LinkedList({
  project,
  record,
  list,
  editable,
}: {
  project: ProjectDetailOut
  record: RecordOut
  list: UiList
  editable: boolean
}) {
  const { t, i18n } = useTranslation()
  const form = formOfType(project, list["ui:targetClass"])
  const items = record.linked?.[list.key] ?? []
  const title =
    pickLang(list["ui:title"], i18n.language)?.text ?? (form ? classLabel(form, i18n.language) : t("records.label"))
  const id = `linked-${list.key}`
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h3 id={id} className="font-semibold">
        {title}
      </h3>
      {items.length ? (
        <ul className="grid gap-1">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={`/p/${project.slug}/records/${item.id}`} className="underline underline-offset-2">
                {item.label ?? t("records.untitled", { id: item.id })}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("records.linked.empty")}</p>
      )}
      {editable && form && (
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <Link
            to={addToListPath(project.slug, form.word, list.back, record.id)}
            aria-label={t("records.linked.addTo", { name: title })}
          >
            <Plus aria-hidden />
            {t("records.linked.add")}
          </Link>
        </Button>
      )}
    </section>
  )
}

/** The linked lists of a record's class form (WP-156, ADR-0028 § 4): shown under the record, read from `RecordOut.linked`. */
export function LinkedLists({
  project,
  record,
  lists,
  editable,
}: {
  project: ProjectDetailOut
  record: RecordOut
  lists: UiList[]
  editable: boolean
}) {
  return lists.map((list) => (
    <LinkedList key={list.key} project={project} record={record} list={list} editable={editable} />
  ))
}
