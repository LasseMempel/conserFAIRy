import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { useItemKeys } from "@/components/record-form/use-item-keys"

describe("useItemKeys", () => {
  it("keeps the keys of the remaining entries when a middle one is removed", () => {
    const { result, rerender } = renderHook(({ length }) => useItemKeys(length), { initialProps: { length: 3 } })
    const [a, , c] = result.current.keys
    act(() => result.current.removed(1))
    rerender({ length: 2 })
    expect(result.current.keys).toEqual([a, c])
  })

  it("adds fresh keys when entries are added and drops surplus ones on outside changes", () => {
    const { result, rerender } = renderHook(({ length }) => useItemKeys(length), { initialProps: { length: 1 } })
    const [a] = result.current.keys
    rerender({ length: 3 })
    expect(result.current.keys[0]).toBe(a)
    expect(new Set(result.current.keys).size).toBe(3)
    rerender({ length: 1 })
    expect(result.current.keys).toEqual([a])
  })
})
