import { fireEvent, screen } from "@testing-library/react"
import { writeView, type ViewOf } from "@/lib/view-preference"

/** The class graph is lazy-loaded (`OntologyViews`), which can take more than the default second under load (Q162); it is looked
 * up with `hidden`, so a dialog in front of it does not hide it from the query. */
export const findClassGraph = () =>
  screen.findByRole("region", { name: "Graph of classes", hidden: true }, { timeout: 5000 })

/** Remembers a data model view before render (WP-226: the graph is the default); the test file clears the storage afterwards. */
export const storeModelView = (slug: string, view: ViewOf<"model">) => writeView("model", slug, view)

/** Switches the classes or properties page to "Graph" or "Table"; `hidden`, as the detail panel may be open in front. */
export const switchModelView = (name: "Graph" | "Table") =>
  fireEvent.click(screen.getByRole("button", { name, hidden: true }))
