import { describe, expect, it } from "vitest"
import type { ReleaseClassOut } from "@/api/app/types.gen"
import { outsideParents, releaseTree, searchModels, type BasedOnModel, type LoadedModel } from "@/lib/based-on"

const entry = (uri: string, label: string | null, parents: string[] = [], definition = ""): ReleaseClassOut => ({
  uri,
  label: label ? { en: label } : {},
  definition: definition ? { en: definition } : {},
  parents,
})
const model = (key: string): BasedOnModel => ({
  key,
  release: { project: key, version: "1" },
  title: { en: key.toUpperCase() },
  organisation: null,
  owners: [],
  builtOn: false,
})
const loaded = (key: string, entries: ReleaseClassOut[]): LoadedModel => ({
  model: model(key),
  tree: releaseTree(entries, "en"),
  entries: new Map(entries.map((e) => [e.uri, e])),
})

const A = "https://a.example/"
const B = "https://b.example/"
const MODEL_A = [
  entry(`${A}Thing`, "Thing"),
  entry(`${A}Object`, "Object", [`${A}Thing`, `${A}Item`]),
  entry(`${A}Item`, "Item"),
]
const MODEL_B = [
  entry(`${B}Sample`, "Sample", [`${A}Object`, "https://elsewhere.example/X"], "Taken for analysis"),
  entry(`${B}Self`, null, [`${B}Self`]),
]

describe("releaseTree", () => {
  it("puts an entry under each parent inside the release; outside parents and itself make it a root", () => {
    const tree = releaseTree(MODEL_A, "en")
    expect(tree.roots).toEqual([`${A}Item`, `${A}Thing`])
    expect(tree.parents.get(`${A}Object`)).toEqual([`${A}Thing`, `${A}Item`])
    const other = releaseTree(MODEL_B, "en")
    expect(other.roots).toEqual([`${B}Sample`, `${B}Self`])
    expect(other.nodes.get(`${B}Self`)?.label).toBe("Self") // no name: the address's last part
  })

  it("is built once per response and language", () => {
    expect(releaseTree(MODEL_A, "en")).toBe(releaseTree(MODEL_A, "en"))
    expect(releaseTree(MODEL_A, "de")).not.toBe(releaseTree(MODEL_A, "en"))
  })
})

describe("searchModels and outsideParents", () => {
  const models = [loaded("a", MODEL_A), loaded("b", MODEL_B)]

  it("finds names and definitions in every model, in the models' order, up to the limit", () => {
    expect(searchModels(models, "analysis", "en").map((h) => [h.model.key, h.id])).toEqual([["b", `${B}Sample`]])
    expect(searchModels(models, " ", "en")).toEqual([])
    expect(searchModels(models, "e", "en", 2)).toHaveLength(2)
  })

  it("names a root's parents found in another listed model, not unknown addresses or parents inside", () => {
    expect(outsideParents(models, models[1], `${B}Sample`)).toEqual([{ label: "Object", model: models[0].model }])
    expect(outsideParents(models, models[0], `${A}Object`)).toEqual([])
  })
})
