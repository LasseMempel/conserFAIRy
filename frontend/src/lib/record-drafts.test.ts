import { afterEach, describe, expect, it } from "vitest"
import { RecordDraftStore } from "@/lib/record-drafts"

describe("RecordDraftStore", () => {
  afterEach(() => window.localStorage.clear())

  it("keeps a draft per record", () => {
    const store = new RecordDraftStore("doc", "r1")
    store.write({ name: "x" }, null)
    expect(store.read()?.data).toEqual({ name: "x" })
    expect(store.read()).not.toHaveProperty("base")
    expect(new RecordDraftStore("doc", "r2").read()).toBeNull()
  })

  it("keeps the saved version the draft is based on (WP-074)", () => {
    const store = new RecordDraftStore("doc", "r1")
    store.write({ name: "mine" }, { data: { name: "A" }, updatedAt: "2026-11-10T10:00:00.000Z" })
    expect(store.read()).toMatchObject({
      data: { name: "mine" },
      base: { data: { name: "A" }, updatedAt: "2026-11-10T10:00:00.000Z" },
    })
  })

  it("still reads drafts of the old format and ignores a broken base", () => {
    window.localStorage.setItem(
      "conserfairy.record-draft.doc.r1",
      JSON.stringify({ data: { name: "old" }, savedAt: "2026-11-01T00:00:00Z" })
    )
    expect(new RecordDraftStore("doc", "r1").read()).toEqual({ data: { name: "old" }, savedAt: "2026-11-01T00:00:00Z" })
    window.localStorage.setItem(
      "conserfairy.record-draft.doc.r2",
      JSON.stringify({ data: {}, base: { data: null }, savedAt: "x" })
    )
    expect(new RecordDraftStore("doc", "r2").read()).toEqual({ data: {}, savedAt: "x" })
  })

  it("clears every draft but nothing else (logout)", () => {
    new RecordDraftStore("doc", "r1").write({ name: "x" }, { data: {}, updatedAt: "t1" })
    new RecordDraftStore("other", "new:object").write({ name: "y" }, null)
    window.localStorage.setItem("theme", "dark")
    RecordDraftStore.clearAll()
    expect(new RecordDraftStore("doc", "r1").read()).toBeNull()
    expect(new RecordDraftStore("other", "new:object").read()).toBeNull()
    expect(window.localStorage.getItem("theme")).toBe("dark")
  })
})
