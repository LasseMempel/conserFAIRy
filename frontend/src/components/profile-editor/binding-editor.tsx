import { useId } from "react"
import { useQuery } from "@tanstack/react-query"
import { Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { getConceptOptions } from "@/api/app/@tanstack/react-query.gen"
import type { SourceOut } from "@/api/app/types.gen"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { VocabularyPicker } from "@/components/vocabulary-picker/vocabulary-picker"
import { isFreeText, sameIri, type Binding } from "@/components/vocabulary-picker/types"
import { resolveBindings } from "@/components/vocabulary-picker/use-binding-sources"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pickLang } from "@/lib/lang"

/** Name of a starting term in the UI language (looked up in its vocabulary), never its web address. */
function TermName({ source, uri }: { source: SourceOut | null; uri: string }) {
  const { t, i18n } = useTranslation()
  const concept = useQuery({
    ...getConceptOptions({ path: { source_id: source?.id ?? 0 }, query: { uri } }),
    enabled: Boolean(source),
  })
  return <span title={uri}>{pickLang(concept.data?.labels, i18n.language)?.text ?? t("designer.unnamed")}</span>
}

/** "Starting at": the branches of the vocabulary a binding offers (none: the whole vocabulary), each removable, and a picker to add one. */
function BindingRoots({
  binding,
  source,
  onChange,
  disabled,
}: {
  binding: Binding
  source: SourceOut | null
  onChange: (next: Binding) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const roots = binding.roots ?? []
  return (
    <div className="grid gap-1 text-sm">
      <span className="text-xs text-muted-foreground">{t("designer.startingAt")}</span>
      {!roots.length && <span>{t("designer.wholeVocabulary")}</span>}
      <ul className="grid gap-1">
        {roots.map((root) => (
          <li key={root} className="flex items-center gap-2">
            <TermName source={source} uri={root} />
            {!disabled && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                onClick={() => onChange({ ...binding, roots: roots.filter((r) => r !== root) })}
              >
                {t("designer.removeBranch")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!disabled && source && (
        <div className="grid gap-1">
          <Label htmlFor={`${id}-root`} className="text-xs font-normal text-muted-foreground">
            {t("designer.addBranch")}
          </Label>
          <VocabularyPicker
            id={`${id}-root`}
            value={undefined}
            disabled={false}
            bindings={[{ scheme: binding.scheme, roots: [], select: "any", allow_manual: false }]}
            onChange={(value) => {
              if (value && !isFreeText(value) && !roots.includes(value.uri))
                onChange({ ...binding, roots: [...roots, value.uri] })
            }}
          />
        </div>
      )}
    </div>
  )
}

/**
 * "Terms from [vocabulary] starting at [terms]" for one binding (ADR-0008). The scheme is stored; the local source id only when
 * several vocabularies share the scheme (copies, WP-072 D6), so the picked one stays picked.
 */
function BindingRow({
  binding,
  onChange,
  onRemove,
  disabled,
}: {
  binding: Binding
  onChange: (next: Binding) => void
  onRemove: () => void
  disabled: boolean
}) {
  const { t, i18n } = useTranslation()
  const { sources } = useDesigner()
  const id = useId()
  const usable = sources.filter((s) => s.scheme_uri)
  const source = resolveBindings([binding], usable)[0].source
  return (
    <div className="grid gap-3 rounded-md border p-2">
      <div className="grid gap-1">
        <Label htmlFor={`${id}-source`} className="text-xs font-normal text-muted-foreground">
          {t("designer.termsFrom")}
        </Label>
        <div className="flex gap-2">
          <Select
            value={source ? String(source.id) : ""}
            disabled={disabled}
            onValueChange={(next) => {
              const picked = usable.find((s) => String(s.id) === next)
              if (!picked?.scheme_uri) return
              const shared = usable.filter((s) => sameIri(s.scheme_uri, picked.scheme_uri)).length > 1
              onChange({ ...binding, source: shared ? picked.id : null, scheme: picked.scheme_uri, roots: [] })
            }}
          >
            <SelectTrigger id={`${id}-source`} className="min-w-0 flex-1">
              <SelectValue placeholder={t("designer.chooseVocabulary")} />
            </SelectTrigger>
            <SelectContent>
              {usable.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {pickLang(s.title, i18n.language)?.text ?? s.scheme_uri}
                  {s.published === false && (
                    <span className="text-muted-foreground"> · {t("designer.notPublished")}</span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!disabled && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("designer.removeVocabulary")}
              onClick={onRemove}
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
        {source?.published === false && (
          <p className="text-xs text-muted-foreground">{t("designer.notPublishedHint")}</p>
        )}
      </div>
      <BindingRoots binding={binding} source={source} onChange={onChange} disabled={disabled} />
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-leaf`}
          checked={binding.select === "leaf"}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ ...binding, select: checked === true ? "leaf" : "any" })}
        />
        <Label htmlFor={`${id}-leaf`} className="font-normal">
          {t("designer.leafOnly")}
        </Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-manual`}
          checked={binding.allow_manual !== false}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ ...binding, allow_manual: checked === true })}
        />
        <Label htmlFor={`${id}-manual`} className="font-normal">
          {t("designer.allowOther")}
        </Label>
      </div>
    </div>
  )
}

/** The vocabularies a term field takes its terms from. */
export function BindingEditor({
  bindings,
  onChange,
  disabled,
  legend,
}: {
  bindings: Binding[]
  onChange: (next: Binding[]) => void
  disabled: boolean
  /** Default: "Terms"; the default vocabularies of a page name the kind of term (WP-158). */
  legend?: string
}) {
  const { t } = useTranslation()
  const { sources } = useDesigner()
  const first = sources.find((s) => s.scheme_uri)
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">{legend ?? t("designer.terms")}</legend>
      {bindings.map((binding, i) => (
        <BindingRow
          key={`${binding.scheme}-${i}`}
          binding={binding}
          disabled={disabled}
          onChange={(next) => onChange(bindings.map((b, j) => (j === i ? next : b)))}
          onRemove={() => onChange(bindings.filter((_, j) => j !== i))}
        />
      ))}
      {!disabled && first?.scheme_uri && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() =>
            onChange([...bindings, { scheme: first.scheme_uri!, roots: [], select: "any", allow_manual: true }])
          }
        >
          {t("designer.addVocabulary")}
        </Button>
      )}
    </fieldset>
  )
}
