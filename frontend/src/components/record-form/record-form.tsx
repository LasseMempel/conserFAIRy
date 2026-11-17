import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { FormContext, type FormState, type StoredIssue } from "@/components/record-form/form-context"
import { Container, NodeField } from "@/components/record-form/node-field"
import { ObligationFilter } from "@/components/record-form/obligation-filter"
import { SameAsSection } from "@/components/record-form/same-as-section"
import {
  children,
  childUi,
  langText,
  nodeAt,
  setAt,
  type Json,
  type Obligation,
  type Path,
  type RootUi,
  type Schema,
} from "@/components/record-form/schema"
import { groupOf, loadLevels, saveLevels } from "@/components/record-form/visibility"
import { SectionNav } from "@/components/section-nav"
import { Button } from "@/components/ui/button"

export type RecordFormProps = {
  slug: string
  structure: Schema
  ui: RootUi
  data: Json
  onChange: (data: Json) => void
  /** Pointers with structure errors and missing values (`useRecordFindings`). */
  errors: ReadonlySet<string>
  missing: ReadonlySet<string>
  issues?: StoredIssue[]
  readOnly?: boolean
}

type Group = { id: string; label: string; keys: string[] }

/** Root fields by profile group, in group order; fields without a group come last. */
function groups(ui: RootUi, lang: string, other: string): Group[] {
  const known = [...(ui["ui:groups"] ?? [])].sort((a, b) => a.order - b.order)
  const byGroup = new Map<string, string[]>()
  for (const key of children(ui)) {
    const group = groupOf(childUi(ui, key)) ?? ""
    byGroup.set(group, [...(byGroup.get(group) ?? []), key])
  }
  const result = known
    .filter((g) => byGroup.has(g.id))
    .map((g) => ({ id: g.id, label: langText(g.label, lang), keys: byGroup.get(g.id)! }))
  const rest = [...byGroup.entries()].filter(([id]) => !known.some((g) => g.id === id)).flatMap(([, keys]) => keys)
  return rest.length ? [...result, { id: "", label: other, keys: rest }] : result
}

function groupAnchor(index: number): string {
  return `record-group-${index}`
}

const SAME_AS_ANCHOR = "record-same-as"

/** The record form generated from the pinned profile (own renderer, ADR-0003): groups, obligation filter, drill-down (ADR-0022);
 * "The same thing elsewhere" last, around the generated part (its keys are no class form fields, WP-162). */
export function RecordForm({
  slug,
  structure,
  ui,
  data,
  onChange,
  errors,
  missing,
  issues = [],
  readOnly = false,
}: RecordFormProps) {
  const { t, i18n } = useTranslation()
  const [levels, setLevels] = useState<Obligation[]>(loadLevels)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [focusPath, setFocusPath] = useState<Path | null>(null)
  const byPointer = useMemo(() => {
    const map = new Map<string, StoredIssue[]>()
    for (const issue of issues) map.set(issue.path, [...(map.get(issue.path) ?? []), issue])
    return map
  }, [issues])
  const state: FormState = {
    data,
    readOnly,
    slug,
    errors,
    missing,
    issues: byPointer,
    expanded,
    levels: new Set(levels),
    set: (path, value) => onChange(setAt(data, path, value)),
    toggleExpanded: (at) =>
      setExpanded((prev) => {
        const next = new Set(prev)
        if (!next.delete(at)) next.add(at)
        return next
      }),
    focus: setFocusPath,
  }
  const changeLevels = (next: Obligation[]) => {
    setLevels(next)
    saveLevels(next)
  }
  const sections = groups(ui, i18n.language, t("recordForm.otherGroup"))
  const sameAs = Boolean(structure.properties?.sameAs)
  const nav = sections.map((group, index) => ({ anchor: groupAnchor(index), label: group.label }))
  return (
    <FormContext.Provider value={state}>
      <div className="grid gap-4">
        <ObligationFilter levels={levels} onChange={changeLevels} />
        {focusPath ? (
          <FocusView structure={structure} ui={ui} path={focusPath} onBack={() => setFocusPath(null)} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[12rem_1fr]">
            <SectionNav
              label={t("recordForm.groups")}
              sections={sameAs ? [...nav, { anchor: SAME_AS_ANCHOR, label: t("sameAs.title") }] : nav}
            />
            <div className="grid gap-8">
              {sections.map((group, index) => (
                <section
                  key={group.id || "other"}
                  id={groupAnchor(index)}
                  aria-labelledby={`${groupAnchor(index)}-h`}
                  className="grid gap-4"
                >
                  <h2 id={`${groupAnchor(index)}-h`} className="text-lg font-semibold">
                    {group.label}
                  </h2>
                  <Container
                    path={[]}
                    schema={structure}
                    ui={{ ...ui, "ui:order": group.keys }}
                    depth={0}
                    scope={`group:${group.id}`}
                  />
                </section>
              ))}
              {sameAs && <SameAsSection anchor={SAME_AS_ANCHOR} />}
            </div>
          </div>
        )}
      </div>
    </FormContext.Provider>
  )
}

/** A section beyond inline level 3 on its own (ADR-0022), with the path back to the record. */
function FocusView({ structure, ui, path, onBack }: { structure: Schema; ui: RootUi; path: Path; onBack: () => void }) {
  const { t, i18n } = useTranslation()
  const trail = path
    .map((_, i) => nodeAt(structure, ui, path.slice(0, i + 1)).ui)
    .filter((node) => node["ui:nesting"] === "inline")
  const node = nodeAt(structure, ui, path)
  return (
    <div className="grid gap-4">
      <nav
        aria-label={t("recordForm.breadcrumb")}
        className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground"
      >
        <Button type="button" variant="link" size="sm" className="px-0" onClick={onBack}>
          {t("recordForm.backToRecord")}
        </Button>
        {trail.map((step, i) => (
          <span key={i}>› {langText(step["ui:title"], i18n.language)}</span>
        ))}
      </nav>
      <NodeField path={path} schema={node.schema} ui={node.ui} depth={0} />
    </div>
  )
}
