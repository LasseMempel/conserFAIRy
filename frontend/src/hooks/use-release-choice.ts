import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ReleaseRef } from "@/api/app/types.gen"
import { useProjects } from "@/hooks/use-projects"

/**
 * The choice of a published version of a readable data model: the first released one and its newest version are preselected until
 * the user picks another. `exclude`: data models that cannot be chosen (e.g. the ones already built on).
 */
export function useReleaseChoice(initial: ReleaseRef | null = null, exclude: string[] = []) {
  const ontologies = useProjects("ontology")
  const released = (ontologies.data ?? []).filter((p) => p.status === "released" && !exclude.includes(p.slug))
  const [model, setModel] = useState(initial?.project ?? "")
  const project = model || released[0]?.slug || ""
  const releases = useQuery({ ...listReleasesOptions({ path: { slug: project } }), enabled: Boolean(project) })
  const [chosenVersion, setChosenVersion] = useState(initial?.version ?? "")
  const version = chosenVersion || releases.data?.at(-1)?.version || ""
  return {
    loading: ontologies.isLoading,
    released,
    project,
    version,
    releases: releases.data ?? [],
    /** The chosen release, or null while nothing can be chosen. */
    value: project && version ? { project, version } : null,
    chooseProject: (next: string) => {
      setModel(next)
      setChosenVersion("")
    },
    chooseVersion: setChosenVersion,
  }
}

export type ReleaseChoice = ReturnType<typeof useReleaseChoice>
