import { afterEach, describe, expect, it } from "vitest"
import { RecordDraftStore } from "@/lib/record-drafts"

describe("RecordDraftStore", () => {
  afterEach(() => window.localStorage.clear())

  it("keeps a draft per record", () => {
    const store = new RecordDraftStore("doc", "r1")
    store.write({ name: "x" })
    expect(store.read()?.data).toEqual({ name: "x" })
    expect(new RecordDraftStore("doc", "r2").read()).toBeNull()
  })

  it("clears every draft but nothing else (logout)", () => {
    new RecordDraftStore("doc", "r1").write({ name: "x" })
    new RecordDraftStore("other", undefined).write({ name: "y" })
    window.localStorage.setItem("theme", "dark")
    RecordDraftStore.clearAll()
    expect(new RecordDraftStore("doc", "r1").read()).toBeNull()
    expect(new RecordDraftStore("other", undefined).read()).toBeNull()
    expect(window.localStorage.getItem("theme")).toBe("dark")
  })
})
