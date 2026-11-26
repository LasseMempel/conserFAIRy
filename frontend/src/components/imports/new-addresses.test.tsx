import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { NewAddresses } from "@/components/imports/new-addresses"
import "@/i18n"

const REPORT = { addresses: [{ old: "https://example.org/v/a", notation: "b2c3d4" }] }

afterEach(() => vi.restoreAllMocks())

describe("NewAddresses", () => {
  it("renders nothing for reports without moved entries (older reports, kept addresses)", () => {
    const { container } = render(<NewAddresses report={{ concepts: 3 }} namespace="https://c.example/v/" slug="v" />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    [REPORT, "old_address,new_address\r\nhttps://example.org/v/a,https://c.example/v/b2c3d4\r\n"],
    [
      {
        addresses: [
          { ...REPORT.addresses[0], file_code: "a-1" },
          { old: "https://example.org/v/b", notation: "c3d4e5" },
        ],
      },
      "old_address,new_address,file_code\r\nhttps://example.org/v/a,https://c.example/v/b2c3d4,a-1\r\n" +
        "https://example.org/v/b,https://c.example/v/c3d4e5,\r\n",
    ],
  ])("downloads old → new as CSV built in the browser, with the kept file codes (WP-225)", async (report, csv) => {
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return "blob:x"
    })
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    render(<NewAddresses report={report} namespace="https://c.example/v/" slug="v" />)
    fireEvent.click(screen.getByRole("button", { name: "Download old and new addresses (CSV)" }))
    expect(click).toHaveBeenCalledOnce()
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("v-addresses.csv")
    expect(await blobs[0].text()).toBe(csv)
  })
})
