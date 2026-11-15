import { useState, type FormEvent } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getConceptOptions } from "@/api/app/@tanstack/react-query.gen"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { ConceptValue } from "@/components/vocabulary-picker/types"
import type { UsableBinding } from "@/components/vocabulary-picker/use-binding-sources"
import { toValue } from "@/components/vocabulary-picker/concept-label"
import { safeHttpUrl } from "@/lib/urls"

/** Look the URI up in the bound sources: found → a normal value with its label; otherwise `unverified` (ADR-0008/0021). */
async function resolve(
  uri: string,
  bindings: UsableBinding[],
  fetchConcept: (sourceId: number) => Promise<unknown>
): Promise<ConceptValue> {
  for (const { source } of bindings) {
    try {
      const ref = await fetchConcept(source.id)
      if (ref) return toValue(ref as Parameters<typeof toValue>[0])
    } catch {
      // Not in this source (404) or source unavailable: try the next one.
    }
  }
  return { uri, unverified: true }
}

export function ManualUriPanel({
  bindings,
  onPick,
}: {
  bindings: UsableBinding[]
  onPick: (value: ConceptValue) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [uri, setUri] = useState("")
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const safe = safeHttpUrl(uri.trim())
    setError(!safe)
    if (!safe) return
    setBusy(true)
    const value = await resolve(safe, bindings, (sourceId) =>
      queryClient.fetchQuery({
        ...getConceptOptions({ path: { source_id: sourceId }, query: { uri: safe } }),
        retry: false,
      })
    )
    setBusy(false)
    onPick(value)
  }
  return (
    <form onSubmit={submit} className="grid gap-2 p-2">
      <Input
        value={uri}
        onChange={(e) => {
          setUri(e.target.value)
          setError(false)
        }}
        placeholder={t("picker.uriPlaceholder")}
        aria-label={t("picker.manualUri")}
        aria-invalid={error}
      />
      {error && <p className="text-xs text-destructive">{t("picker.invalidUri")}</p>}
      <p className="text-xs text-muted-foreground">{t("picker.manualHint")}</p>
      <Button type="submit" size="sm" disabled={!uri.trim() || busy}>
        {t("picker.useUri")}
      </Button>
    </form>
  )
}
