import { screen } from "@testing-library/react"

/** The class graph is lazy-loaded (`OntologySplitView`), which can take more than the default second under load (Q162); it is looked
 * up with `hidden`, so a dialog in front of it does not hide it from the query. */
export const findClassGraph = () =>
  screen.findByRole("region", { name: "Graph of classes", hidden: true }, { timeout: 5000 })
