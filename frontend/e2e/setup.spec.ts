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

test("document a record with the KuR profile", async ({ page }) => {
  const slugs = { vocabulary: `e2e-rthes-${RUN}`, ontology: `e2e-rkur-${RUN}`, profile: `e2e-rshapes-${RUN}`, documentation: `e2e-doc-${RUN}` }
  await page.goto("/setup")
  await importStep(page, "conservationthesaurus.ttl", slugs.vocabulary, "Concepts")
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-ontologie.ttl", slugs.ontology, "Classes")
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-shapes.ttl", slugs.profile, "Fields")

  await page.goto("/")
  await page.getByRole("button", { name: "New project" }).click()
  await page.getByLabel("Short name (slug)").fill(slugs.documentation)
  await page.getByLabel("Title (English)").fill("E2E documentation")
  await page.getByRole("button", { name: "Create" }).click()
  await expect(page).toHaveURL(new RegExp(`/p/${slugs.documentation}$`))

  await page.getByRole("button", { name: "Pin profile" }).click()
  await page.getByRole("combobox", { name: "Profile" }).click()
  await page.getByRole("option", { name: new RegExp(`\\(${slugs.profile}\\)`) }).click()
  await page.getByRole("combobox", { name: "Release" }).click()
  await page.getByRole("option", { name: "0.3" }).click()
  await page.getByRole("button", { name: "Pin", exact: true }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.getByText("0.3", { exact: true })).toBeVisible()

  await page.getByRole("link", { name: "Records" }).click()
  await page.getByRole("link", { name: "New record" }).click()
  await page.getByRole("button", { name: "Save" }).click()
  const badge = page.getByText(/^\d+ warnings$/)
  await expect(badge).toBeVisible()
  const before = Number((await badge.textContent())!.split(" ")[0])

  await page.getByLabel("record identifier", { exact: true }).fill(`E2E-${RUN}`)
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Saved.")).toBeVisible()
  await expect(page.getByText(`${before - 1} warnings`, { exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: `E2E-${RUN}` })).toBeVisible()
})


test("adapt the profile in the form designer and document with it (WP-022)", async ({ page }) => {
  const slugs = { vocabulary: `e2e-pthes-${RUN}`, ontology: `e2e-pkur-${RUN}`, profile: `e2e-pshapes-${RUN}`, copy: `e2e-pcopy-${RUN}`,
    documentation: `e2e-pdoc-${RUN}` }
  await page.goto("/setup")
  await importStep(page, "conservationthesaurus.ttl", slugs.vocabulary, "Concepts")
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-ontologie.ttl", slugs.ontology, "Classes")
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-shapes.ttl", slugs.profile, "Fields")

  await page.goto(`/p/${slugs.profile}`)
  await page.getByRole("button", { name: "Make my own copy" }).click()
  await page.getByRole("combobox", { name: "Version to copy" }).click()
  await page.getByRole("option", { name: "0.3" }).click()
  await page.getByLabel("Short name (slug)").fill(slugs.copy)
  await page.getByRole("button", { name: "Make copy" }).click()
  await expect(page).toHaveURL(new RegExp(`/p/${slugs.copy}/form$`))

  await page.getByRole("button", { name: "Edit field: language" }).click()
  const panel = page.getByRole("dialog", { name: "Field settings" })
  await panel.getByRole("radio", { name: /^Mandatory\s*Must be filled in\./ }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible()

  await page.getByRole("link", { name: "Releases" }).click()
  await page.getByRole("button", { name: "Publish version" }).click()
  await page.getByRole("dialog").getByLabel("Version", { exact: true }).fill("0.4")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("cell", { name: "0.4", exact: true })).toBeVisible()

  await page.goto("/")
  await page.getByRole("button", { name: "New project" }).click()
  await page.getByLabel("Short name (slug)").fill(slugs.documentation)
  await page.getByLabel("Title (English)").fill("E2E adapted documentation")
  await page.getByRole("button", { name: "Create" }).click()
  await page.getByRole("button", { name: "Pin profile" }).click()
  await page.getByRole("combobox", { name: "Profile" }).click()
  await page.getByRole("option", { name: new RegExp(`\\(${slugs.copy}\\)`) }).click()
  await page.getByRole("combobox", { name: "Release" }).click()
  await page.getByRole("option", { name: "0.4" }).click()
  await page.getByRole("button", { name: "Pin", exact: true }).click()
  await page.getByRole("link", { name: "Records" }).click()
  await page.getByRole("link", { name: "New record" }).click()
  const language = page.locator("[data-pointer='/P72_has_language']")
  await expect(language.getByText("Mandatory", { exact: true })).toBeVisible()
})
