import { screen } from "@testing-library/react"

/** The class graph is lazy-loaded (`ClassBrowser`), which can take more than the default second under load (Q162). An open detail
 * panel is modal, so the graph behind it is looked up with `hidden`. */
export const findClassGraph = () =>
  screen.findByRole("region", { name: "Graph of classes", hidden: true }, { timeout: 5000 })
