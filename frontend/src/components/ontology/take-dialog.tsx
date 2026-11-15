import { useId, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import type { ImportedRelease } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { searchBuiltOn, useTakeElements, type BuiltOn, type ElementKind } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"

type Props = {
  slug: string
  from: ImportedRelease
  kind: ElementKind
  builtOn: BuiltOn
  taken: (uri: string) => boolean
  onClose: () => void
}

/** "Take from …": search the classes or properties of one built-on release, choose several and take them in (WP-053: a class
 * brings its superclasses). Elements already in this data model are shown, but cannot be chosen again. */
export function TakeDialog({ slug, from, kind, builtOn, taken, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [query, setQuery] = useState("")
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const take = useTakeElements(slug)
  const title = pickLang(from.title, i18n.language)?.text ?? from.project
  const own = builtOn.elements.filter((e) => e.from.project === from.project)
  const hits = searchBuiltOn(own, query, kind, i18n.language, 200)
  const toggle = (uri: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current)
      if (on) next.add(uri)
      else next.delete(uri)
      return next
    })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    take.mutate({ source: from.project, uris: [...chosen] }, { onSuccess: onClose })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("buildsOn.takeTitle", { title, version: from.version })}</DialogTitle>
            <DialogDescription>{t(`buildsOn.takeDescription.${kind}`)}</DialogDescription>
          </DialogHeader>
          <Input
            type="search"
            aria-label={t("buildsOn.search")}
            placeholder={t("buildsOn.search")}
            value={query}
            maxLength={200}
            onChange={(e) => setQuery(e.target.value)}
          />
          {builtOn.isLoading && <Spinner aria-label={t("common.loading")} />}
          {builtOn.error && <ProblemAlert problem={toProblem(builtOn.error)} />}
          {!builtOn.isLoading && !hits.length && (
            <p className="text-sm text-muted-foreground">{t("buildsOn.noMatches")}</p>
          )}
          <ul className="grid max-h-80 gap-1 overflow-y-auto" aria-label={t("buildsOn.choices")}>
            {hits.map((element, index) => {
              const already = taken(element.uri)
              const definition = pickLang(element.definition, i18n.language)?.text
              return (
                <li key={element.uri} className="flex items-start gap-2 rounded-md border p-2">
                  <Checkbox
                    id={`${id}-${index}`}
                    className="mt-0.5"
                    disabled={already}
                    checked={already || chosen.has(element.uri)}
                    onCheckedChange={(on) => toggle(element.uri, on === true)}
                  />
                  <Label htmlFor={`${id}-${index}`} className="grid gap-0.5 font-normal">
                    <span className="font-medium">{pickLang(element.label, i18n.language)?.text ?? element.uri}</span>
                    {already && <span className="text-xs text-muted-foreground">{t("buildsOn.taken")}</span>}
                    {definition && <span className="line-clamp-2 text-xs text-muted-foreground">{definition}</span>}
                  </Label>
                </li>
              )
            })}
          </ul>
          {take.error && <ProblemAlert problem={toProblem(take.error)} />}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={!chosen.size || take.isPending}>
              {t("buildsOn.takeSubmit", { count: chosen.size })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
