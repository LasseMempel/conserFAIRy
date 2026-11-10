import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const SEEDS = path.resolve(import.meta.dirname, "../../fixtures/seeds")
const RUN = Date.now().toString(36)

/** One wizard step: choose the seed file, set a unique slug, check, import. */
async function importStep(page: Page, file: string, slug: string, reportLabel: string) {
  await page.getByLabel("File").setInputFiles(path.join(SEEDS, file))
  await page.getByLabel("Short name (slug)").fill(slug)
  await page.getByRole("button", { name: "Check file" }).click()
  await expect(page.getByRole("region", { name: "Import report" }).getByText(reportLabel, { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Import", exact: true }).click()
  await expect(page.getByText(slug, { exact: true })).toBeVisible()
}

test("three-file setup with the seeds", async ({ page }) => {
  const slugs = { vocabulary: `e2e-thes-${RUN}`, ontology: `e2e-kur-${RUN}`, profile: `e2e-shapes-${RUN}` }
  await page.goto("/setup")

  await importStep(page, "conservationthesaurus.ttl", slugs.vocabulary, "Concepts")
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-ontologie.ttl", slugs.ontology, "Classes")
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-shapes.ttl", slugs.profile, "Fields")
  await page.getByRole("button", { name: "Next" }).click()
  await expect(page.getByText("Setup finished. The imported projects:")).toBeVisible()

  await page.goto("/")
  for (const slug of Object.values(slugs)) {
    await expect(page.getByRole("cell", { name: slug, exact: true })).toBeVisible()
  }
})
