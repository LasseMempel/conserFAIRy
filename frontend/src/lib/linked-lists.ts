import { refKind, type JsonObject, type Schema, type Ui } from "@/components/record-form/schema"
import { newRecordPath } from "@/lib/record-classes"

/** The route of "+ add" in a linked list (WP-156): the child's class form with its back reference (`back`) preset to `to`. */
export function addToListPath(slug: string, word: string, back: string, to: string): string {
  return `${newRecordPath(slug, word)}?${new URLSearchParams({ link: back, to })}`
}

/**
 * The data a new record starts with when it is added from a linked list: `{ref: to}` at the back reference `link` (a `/`-joined
 * record key path), wrapped in an array where the structure repeats. Nothing when the key path is no reference of this class form.
 */
export function linkPreset(structure: Schema, ui: Ui, link: string | null, to: string | null): JsonObject {
  if (!link || !to || to.length > 2000) return {}
  return build(structure, ui, link.split("/"), { ref: to }) ?? {}
}

function build(schema: Schema, ui: Ui, keys: string[], value: JsonObject): JsonObject | undefined {
  const [key, ...rest] = keys
  const node = schema.properties?.[key]
  const nodeUi = ui[key] as Ui | undefined
  if (!node || !nodeUi) return undefined
  const many = node.type === "array"
  const item = many ? (node.items ?? {}) : node
  const itemUi = (many ? nodeUi.items : undefined) ?? nodeUi
  const inner = rest.length
    ? build(item, itemUi, rest, value)
    : nodeUi["ui:nesting"] === "reference" && refKind(item) === "reference"
      ? value
      : undefined
  if (inner === undefined) return undefined
  return { [key]: many ? [inner] : inner }
}
