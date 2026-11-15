import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { LangInputs } from "@/components/profile-editor/lang-inputs"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { RefInput } from "@/components/resources/edit/ref-input"
import { useCreateResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import type { LangMap } from "@/lib/lang"
import type { Ref } from "@/lib/resource-form"
import { isAbsoluteId } from "@/lib/resources"
import type { Tree } from "@/lib/tree"

/** The stored property whose form shows this input; its reverse side may be stored on the other property (ADR-0029 § 6). */
export type ReverseContext = { slug: string; resource: ResourceOut }

/** The data of a new reverse property: "applies to" and "value" swapped, `inverseOf` pointing back (WP-133 D1). */
function reverseData(resource: ResourceOut, label: LangMap): Record<string, unknown> {
  const { domain, range } = resource.data as { domain?: Ref[]; range?: Ref[] }
  return {
    label,
    ...(range?.length ? { domain: range } : {}),
    ...(domain?.length ? { range: domain } : {}),
    inverseOf: { ref: resource.local_id ?? "" },
  }
}

type Props = {
  label: string
  value: Ref | null
  onChange: (next: Ref | null) => void
  reverse: ReverseContext
  languages: string[]
  tree?: Tree
  refs: RefHandler
  self: string | null
}

/**
 * "Reverse name": pick an existing property (stored here), or create a new one with swapped lists that names this one
 * (stored there; one request, this entry is not written, D1). A reverse side stored on the other property is shown read-only.
 * Only a property of this project follows a change (WP-150), so only it gets the note.
 */
export function ReverseNameInput({ label, value, onChange, reverse, languages, tree, refs, self }: Props) {
  const { t } = useTranslation()
  const create = useCreateResource(reverse.slug)
  const [name, setName] = useState<LangMap>({})
  const [created, setCreated] = useState<string | null>(null)
  const stored = reverse.resource.data.inverseOf ? null : reverse.resource.inverse
  const derived = created ? { ref: created } : stored
  if (derived) {
    return (
      <p className="text-sm">
        <PropertyValue value={derived} refs={refs} />{" "}
        <span className="text-muted-foreground">{t("resources.reverse.storedThere")}</span>
        <span className="block text-xs text-muted-foreground">{t("resources.reverse.follows")}</span>
      </p>
    )
  }
  const submit = () => {
    create.mutateAsync({ type: reverse.resource.type, data: reverseData(reverse.resource, name) }).then(
      (saved) => setCreated(saved.local_id ?? null),
      () => {}
    )
  }
  return (
    <div className="grid gap-2">
      <RefInput
        label={label}
        value={value}
        multi={false}
        onChange={(next) => onChange(next as Ref | null)}
        tree={tree}
        refs={refs}
        self={self}
      />
      {value?.ref && !isAbsoluteId(value.ref) && (
        <p className="text-xs text-muted-foreground">{t("resources.reverse.follows")}</p>
      )}
      {!value && (
        <div className="grid gap-2 rounded-md border p-2">
          <LangInputs legend={t("resources.reverse.newName")} value={name} onChange={setName} languages={languages} />
          <p className="text-xs text-muted-foreground">{t("resources.reverse.swapped")}</p>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={create.isPending || !Object.keys(name).length}
              onClick={submit}
            >
              {t("resources.reverse.create")}
            </Button>
          </div>
          {create.error && <ProblemAlert problem={toProblem(create.error)} />}
        </div>
      )}
    </div>
  )
}
