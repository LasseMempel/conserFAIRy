import { useState } from "react"
import { useQueries } from "@tanstack/react-query"
import {
  listReleasesOptions,
  releaseClassesOptions,
  releasePropertiesOptions,
} from "@/api/app/@tanstack/react-query.gen"
import type { ReleaseClassOut } from "@/api/app/types.gen"
import { useProjects } from "@/hooks/use-projects"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useMergedTree } from "@/hooks/use-resources"
import {
  mayBuildOn,
  useAddImport,
  useTakeElements,
  type BuiltOn,
  type ElementKind,
  type ReusingProject,
} from "@/hooks/use-reuse"
import { releaseTree, type BasedOnModel, type LoadedModel } from "@/lib/based-on"
import type { Ref } from "@/lib/resource-form"
import { withoutNodes } from "@/lib/tree"

const OWN_TYPES: Record<ElementKind, string[]> = { class: [CLASS], property: [OBJECT_PROPERTY, DATATYPE_PROPERTY] }

/** The models to pick from besides this one (D1): the versions this data model builds on, then the newest published version of
 * every other readable data model. None for a frozen ontology, which cannot build on others (ADR-0032 § 3). */
function useOtherModels(project: ReusingProject): { models: BasedOnModel[]; loading: boolean } {
  const ontologies = useProjects("ontology")
  const building = mayBuildOn(project)
  const imports = building ? (project.imports ?? []) : []
  const listed = building
    ? (ontologies.data ?? []).filter((p) => p.status === "released" && p.slug !== project.slug)
    : []
  const others = listed.filter((p) => !imports.some((i) => i.project === p.slug))
  const versions = useQueries({ queries: others.map((p) => listReleasesOptions({ path: { slug: p.slug } })) })
  const listing = (slug: string) => listed.find((p) => p.slug === slug)
  const organisation = (slug: string) => listing(slug)?.organisation?.name ?? null
  const owners = (slug: string) => listing(slug)?.owners ?? []
  const builtOn = imports.map(({ project: slug, version, title }) => ({
    key: `${slug}@${version}`,
    release: { project: slug, version },
    title,
    organisation: organisation(slug),
    owners: owners(slug),
    builtOn: true,
  }))
  const more = others.flatMap((p, index) => {
    const version = versions[index]?.data?.at(-1)?.version
    if (!version) return []
    const release = { project: p.slug, version }
    return [
      {
        key: `${p.slug}@${version}`,
        release,
        title: p.title,
        organisation: organisation(p.slug),
        owners: p.owners ?? [],
        builtOn: false,
      },
    ]
  })
  return { models: [...builtOn, ...more], loading: ontologies.isLoading || versions.some((v) => v.isLoading) }
}

/** Every model "Based on" offers for classes or properties, with its tree: this data model first (its own entries, without those
 * taken from others and those no longer in use), then the others in `useOtherModels` order. */
export function useBasedOnModels(
  project: ReusingProject,
  kind: ElementKind,
  builtOn: BuiltOn | undefined,
  lang: string
) {
  const own = useMergedTree(project.slug, OWN_TYPES[kind], lang)
  const others = useOtherModels(project)
  const options = kind === "class" ? releaseClassesOptions : releasePropertiesOptions
  const entries = useQueries({
    queries: others.models.map(({ release }) => ({
      ...options({ path: { slug: release!.project, version: release!.version } }),
      staleTime: Infinity,
    })),
  })
  const models: LoadedModel[] = []
  if (own.data) {
    const hide = (id: string) => own.data!.nodes.get(id)?.status === "deprecated" || Boolean(builtOn?.sourceOf(id))
    const model = { key: "own", release: null, title: project.title, organisation: null, owners: [], builtOn: false }
    models.push({ model, tree: withoutNodes(own.data, hide), entries: new Map() })
  }
  others.models.forEach((model, index) => {
    const data = entries[index]?.data as ReleaseClassOut[] | undefined
    if (data) models.push({ model, tree: releaseTree(data, lang), entries: new Map(data.map((e) => [e.uri, e])) })
  })
  const loading = own.isLoading || others.loading || entries.some((e) => e.isLoading)
  return { models, loading, error: own.error ?? entries.find((e) => e.error)?.error ?? null }
}

/** Picks an entry of a model as parent (WP-159 tasks 3, 4): an entry of another model is linked through this data model, as the
 * reference input does (WP-119): a model not built on yet is added first (`POST /imports`), an entry not taken yet is taken in;
 * the result is the `{ref}` the field stores. */
export function useBasedOnPick(slug: string, taken: (uri: string) => boolean) {
  const addImport = useAddImport(slug)
  const take = useTakeElements(slug)
  const [error, setError] = useState<unknown>(null)
  const pick = async (model: BasedOnModel, id: string): Promise<Ref | null> => {
    setError(null)
    try {
      if (model.release && !model.builtOn) await addImport.mutateAsync(model.release)
      if (model.release && !taken(id)) await take.mutateAsync({ source: model.release.project, uris: [id] })
      return { ref: id }
    } catch (failure) {
      setError(failure)
      return null
    }
  }
  return { pick, error, pending: addImport.isPending || take.isPending }
}
