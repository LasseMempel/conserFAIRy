import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const SEEDS = path.resolve(import.meta.dirname, "../../fixtures/seeds")
const RUN = Date.now().toString(36)

/** One wizard step: choose the seed file, set a unique short name (under "Advanced"), check, read the summary, import. */
async function importStep(page: Page, file: string, slug: string, summary: RegExp) {
  await page.getByLabel("File").setInputFiles(path.join(SEEDS, file))
  await page.getByRole("button", { name: "Advanced" }).click()
  await page.getByLabel("Short name", { exact: true }).fill(slug)
  await page.getByRole("button", { name: "Check file" }).click()
  await expect(page.getByRole("region", { name: "Import report" }).getByText(summary)).toBeVisible()
  await page.getByRole("button", { name: "Import", exact: true }).click()
  await expect(page.getByRole("main").locator(`a[href="/p/${slug}"]`)).toBeVisible()
}

async function importSeeds(page: Page, slugs: { vocabulary: string; ontology: string; profile: string }) {
  await page.goto("/setup")
  await importStep(page, "conservationthesaurus.ttl", slugs.vocabulary, /Ready to import: 1024 terms/)
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-ontologie.ttl", slugs.ontology, /Ready to import: 30 classes and 41 properties/)
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-shapes.ttl", slugs.profile, /Ready to import: 150 fields in 29 sections/)
}

/** A documentation project created in one step with its form version (WP-071 B5); it opens on its records. */
async function createDocumentation(page: Page, slug: string, title: string, form?: { title: string; version: string }) {
  await page.goto("/")
  await page.getByRole("button", { name: "New project" }).click()
  await page.getByLabel("Title", { exact: true }).fill(title)
  await page.getByRole("button", { name: "Advanced" }).click()
  await page.getByLabel("Short name", { exact: true }).fill(slug)
  if (form) {
    await page.getByRole("combobox", { name: "Form" }).click()
    await page.getByRole("option", { name: form.title }).click()
    await page.getByRole("combobox", { name: "Version" }).click()
    await page.getByRole("option", { name: form.version }).click()
  } else {
    await expect(page.getByRole("combobox", { name: "Version" })).toHaveText("0.3")
  }
  await page.getByRole("button", { name: "Create and start documenting" }).click()
  await expect(page).toHaveURL(new RegExp(`/p/${slug}/records$`))
}

test("three-file setup with the seeds", async ({ page }) => {
  const slugs = { vocabulary: `e2e-thes-${RUN}`, ontology: `e2e-kur-${RUN}`, profile: `e2e-shapes-${RUN}` }
  await importSeeds(page, slugs)
  await page.getByRole("button", { name: "Next" }).click()
  await expect(page.getByText("Setup finished. The imported projects:")).toBeVisible()

  await page.goto("/")
  for (const slug of Object.values(slugs)) {
    await expect(page.getByRole("main").locator(`a[href="/p/${slug}"]`)).toBeVisible()
  }
})

test("document a record with the KuR form", async ({ page }) => {
  const slugs = { vocabulary: `e2e-rthes-${RUN}`, ontology: `e2e-rkur-${RUN}`, profile: `e2e-rshapes-${RUN}`, documentation: `e2e-doc-${RUN}` }
  await importSeeds(page, slugs)
  await createDocumentation(page, slugs.documentation, "E2E documentation")

  await page.getByRole("link", { name: "New record" }).click()
  await page.getByRole("button", { name: "Save" }).click()
  const badge = page.getByText(/^\d+ needs? attention$/)
  await expect(badge).toBeVisible()
  const before = Number((await badge.textContent())!.split(" ")[0])

  await page.getByLabel("record identifier", { exact: true }).fill(`E2E-${RUN}`)
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Saved.")).toBeVisible()
  await expect(page.getByText(new RegExp(`^${before - 1} needs? attention$`))).toBeVisible()
  await expect(page.getByRole("heading", { name: `E2E-${RUN}` })).toBeVisible()
})

test("adapt the form in the form designer and document with it (WP-022)", async ({ page }) => {
  const slugs = { vocabulary: `e2e-pthes-${RUN}`, ontology: `e2e-pkur-${RUN}`, profile: `e2e-pshapes-${RUN}`, copy: `e2e-pcopy-${RUN}`,
    documentation: `e2e-pdoc-${RUN}` }
  const copyTitle = `E2E adapted form ${RUN}`
  await importSeeds(page, slugs)

  await page.goto(`/p/${slugs.profile}`)
  await page.getByRole("button", { name: "Make my own copy" }).click()
  await page.getByRole("combobox", { name: "Version to copy" }).click()
  await page.getByRole("option", { name: "0.3" }).click()
  await page.getByLabel("Short name", { exact: true }).fill(slugs.copy)
  await page.getByLabel("Title (English)").fill(copyTitle)
  await page.getByRole("button", { name: "Make copy" }).click()
  await expect(page).toHaveURL(new RegExp(`/p/${slugs.copy}/form$`))

  await page.getByRole("button", { name: "Edit field: language" }).click()
  const panel = page.getByRole("dialog", { name: "Field settings" })
  await panel.getByRole("radio", { name: /^Required\s*Must be filled in\./ }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible()

  await page.getByRole("link", { name: "Versions" }).click()
  await page.getByRole("button", { name: "Publish version" }).click()
  await page.getByRole("dialog").getByLabel("Version", { exact: true }).fill("0.4")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("cell", { name: "0.4", exact: true })).toBeVisible()

  await createDocumentation(page, slugs.documentation, "E2E adapted documentation", { title: copyTitle, version: "0.4" })
  await page.getByRole("link", { name: "New record" }).click()
  const language = page.locator("[data-pointer='/P72_has_language']")
  await expect(language.getByText("Required", { exact: true })).toBeVisible()
})
