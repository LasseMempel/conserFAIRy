import { useQuery } from "@tanstack/react-query"
import { listSourcesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { SourceOut } from "@/api/app/types.gen"
import { sameIri, type Binding } from "@/components/vocabulary-picker/types"

export type ResolvedBinding = { binding: Binding; source: SourceOut | null }
export type UsableBinding = { binding: Binding; source: SourceOut }

export function isUsable(resolved: ResolvedBinding): resolved is UsableBinding {
  return resolved.source !== null
}

/** Each binding with the source the caller may use: the named one, else the visible source of its scheme (Q33-D3), else none. */
export function resolveBindings(bindings: Binding[], sources: SourceOut[]): ResolvedBinding[] {
  return bindings.map((binding) => ({
    binding,
    source:
      binding.source != null
        ? (sources.find((s) => s.id === binding.source) ?? null)
        : (sources.find((s) => sameIri(s.scheme_uri, binding.scheme)) ?? null),
  }))
}

export function useBindingSources(bindings: Binding[]) {
  const sources = useQuery({ ...listSourcesOptions(), staleTime: 5 * 60_000 })
  return {
    resolved: resolveBindings(bindings, sources.data ?? []),
    isLoading: sources.isLoading,
    error: sources.error,
  }
}
