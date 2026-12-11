import { execFileSync } from "node:child_process"
import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const SEEDS = path.resolve(import.meta.dirname, "../../fixtures/seeds")
const RUN = Date.now().toString(36)
/** A second ORCID test user (ORCID's documented checksum example), created on first use by `e2e_session`. */
const VIEWER_ORCID = "0000-0002-1694-233X"

/** A session cookie for another user, made the same way as the global setup's (`manage.py e2e_session`). */
function sessionCookie(orcid: string, name: string) {
  const value = execFileSync("uv", ["run", "python", "manage.py", "e2e_session", "--orcid", orcid, "--name", name], {
    cwd: path.resolve(import.meta.dirname, "../../backend"),
    env: { ...process.env, E2E: "1", DATABASE_URL: process.env.E2E_DATABASE_URL },
    encoding: "utf8",
  }).trim()
  return {
    name: "conserfairy_sessionid",
    value,
    domain: "127.0.0.1",
    path: "/",
    expires: -1,
    httpOnly: true,
    secure: false,
    sameSite: "Lax" as const,
  }
}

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
  await importStep(page, "kur-ontologie.ttl", slugs.ontology, /Ready to import: 34 classes and 90 properties/)
  await page.getByRole("button", { name: "Next" }).click()
  await importStep(page, "kur-shapes.ttl", slugs.profile, /Ready to import: 155 fields in 20 sections/)
}

/** A documentation project created in one step with its form version (WP-071 B5); it opens on its records. */
/** "New record" → one page of the KuR form (WP-172 D1: several pages, none comes first). */
async function newRecord(page: Page, kind: "documentation record" | "object identification") {
  await page.getByRole("button", { name: "New record" }).click()
  await page.getByRole("menuitem", { name: `New ${kind}` }).click()
}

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
    await expect(page.getByRole("combobox", { name: "Version" })).toHaveText("0.4")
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
  const slugs = {
    vocabulary: `e2e-rthes-${RUN}`,
    ontology: `e2e-rkur-${RUN}`,
    profile: `e2e-rshapes-${RUN}`,
    documentation: `e2e-doc-${RUN}`,
  }
  await importSeeds(page, slugs)
  await createDocumentation(page, slugs.documentation, "E2E documentation")

  await newRecord(page, "documentation record")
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
  const slugs = {
    vocabulary: `e2e-pthes-${RUN}`,
    ontology: `e2e-pkur-${RUN}`,
    profile: `e2e-pshapes-${RUN}`,
    copy: `e2e-pcopy-${RUN}`,
    documentation: `e2e-pdoc-${RUN}`,
  }
  const copyTitle = `E2E adapted form ${RUN}`
  await importSeeds(page, slugs)

  await page.goto(`/p/${slugs.profile}`)
  await page.getByRole("button", { name: "Make my own copy" }).click()
  await page.getByRole("combobox", { name: "Version to copy" }).click()
  await page.getByRole("option", { name: "0.4" }).click()
  await page.getByLabel("Short name", { exact: true }).fill(slugs.copy)
  await page.getByLabel("Title (English)").fill(copyTitle)
  await page.getByRole("button", { name: "Make copy" }).click()
  await expect(page).toHaveURL(new RegExp(`/p/${slugs.copy}/form$`))

  await page.getByRole("button", { name: "documentation record", exact: true }).click() // the chapter with "language"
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

  await createDocumentation(page, slugs.documentation, "E2E adapted documentation", {
    title: copyTitle,
    version: "0.4",
  })
  await newRecord(page, "documentation record")
  const language = page.locator("[data-pointer]").filter({ has: page.getByText("language", { exact: true }) })
  await expect(language.getByText("Required", { exact: true })).toBeVisible()
})

test("record with a term from the thesaurus, completeness check and linked-data download", async ({ page }) => {
  const slugs = {
    vocabulary: `e2e-tthes-${RUN}`,
    ontology: `e2e-tkur-${RUN}`,
    profile: `e2e-tshapes-${RUN}`,
    documentation: `e2e-tdoc-${RUN}`,
  }
  await importSeeds(page, slugs)
  await createDocumentation(page, slugs.documentation, "E2E terms")
  await newRecord(page, "object identification")
  await page.getByLabel("identification number", { exact: true }).fill(`TERM-${RUN}`)
  await page.getByRole("checkbox", { name: "Recommended" }).check()
  const storage = page.getByRole("group", { name: /^previous environmental conditions/ }).first()
  await storage.getByRole("button", { name: "Add" }).first().click() // a storage period …
  await storage.getByRole("button", { name: "Add" }).first().click() // … and its first term
  await storage.getByRole("button", { name: "Choose a term…" }).click()
  await page.getByPlaceholder("Search labels…").fill("excavated")
  await page.getByRole("option", { name: /freshly excavated find/ }).click()
  await expect(storage.getByText("freshly excavated find")).toBeVisible()
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Saved.")).toBeVisible() // an object record is named by a generated code

  await page.getByRole("button", { name: "Check this record" }).click()
  const check = page.getByRole("region", { name: "Completeness check" })
  await expect(check.getByText(/^\d+ results?$|^Everything the form asks for is filled in\.$/)).toBeVisible()

  await page.getByRole("button", { name: "More actions" }).last().click()
  const turtle = page.getByRole("menuitem", { name: "as linked data (Turtle)" })
  const href = await turtle.getAttribute("href")
  const response = await page.request.get(href!)
  expect(response.status()).toBe(200)
  expect(await response.text()).toContain("https://www.w3id.org/archlink/terms/conservationthesaurus/C7C3B7")
})

test("a viewer reads a documentation project but cannot change it", async ({ page, browser }) => {
  const slugs = {
    vocabulary: `e2e-vthes-${RUN}`,
    ontology: `e2e-vkur-${RUN}`,
    profile: `e2e-vshapes-${RUN}`,
    documentation: `e2e-vdoc-${RUN}`,
  }
  const viewer = sessionCookie(VIEWER_ORCID, "E2E Viewer")
  await importSeeds(page, slugs)
  await createDocumentation(page, slugs.documentation, "E2E shared documentation")
  await newRecord(page, "documentation record")
  await page.getByLabel("record identifier", { exact: true }).fill(`VIEW-${RUN}`)
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByRole("heading", { name: `VIEW-${RUN}` })).toBeVisible()
  await expect(page.getByText("Saved.")).toBeVisible() // also after the first save of a new record

  await page.getByRole("link", { name: "Members" }).click()
  await page.getByRole("button", { name: "Add member" }).click()
  await page.getByLabel("ORCID iD").fill(VIEWER_ORCID) // new members start as viewers
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByText("E2E Viewer")).toBeVisible()

  const context = await browser.newContext({ storageState: { cookies: [viewer], origins: [] } })
  const other = await context.newPage()
  await other.goto(`/p/${slugs.documentation}`)
  await expect(other.getByRole("link", { name: `VIEW-${RUN}` })).toBeVisible()
  await expect(other.getByRole("button", { name: "New record" })).toHaveCount(0)
  await expect(other.getByText("My projects")).toBeVisible() // the shared project is one of theirs (a membership)
  await other.getByRole("link", { name: `VIEW-${RUN}` }).click()
  await expect(other.getByText("You can read this record but not edit it.")).toBeVisible()
  await expect(other.getByRole("button", { name: "Save" })).toHaveCount(0)
  await context.close()
})
