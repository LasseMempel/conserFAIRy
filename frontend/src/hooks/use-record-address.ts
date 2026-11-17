import { useState } from "react"
import { useNavigate } from "react-router-dom"
import type { RecordOut } from "@/api/app/types.gen"
import type { JsonObject } from "@/components/record-form/schema"
import { useRecordMutations } from "@/hooks/use-records"
import { keepIdentifier } from "@/lib/record-address"

/** The address a released record keeps and the one its changed identifier asked for (409 `record.address_released`). */
export type AddressRefusal = { address: string; wanted: string }

/** The refusal in an error body, if the error is one. */
export function addressReleased(error: unknown): AddressRefusal | null {
  if (!error || typeof error !== "object") return null
  const { code, params } = error as { code?: unknown; params?: { address?: unknown; wanted?: unknown } }
  if (code !== "record.address_released" || typeof params?.wanted !== "string") return null
  return { address: String(params.address ?? ""), wanted: params.wanted }
}

/**
 * Where a saved record lives (WP-163): a new or renamed record moves to its address (`follow`, replacing the history entry, the
 * "saved" notice comes along); a released record whose identifier changed asks first (`refusal`): `correct` replaces it by a new
 * record and opens that one, `keep` puts the saved identifier back into the form. `leave`: lets the page go (draft, guard).
 */
export function useRecordAddress(
  slug: string,
  record: RecordOut | null,
  form: { saved: JsonObject; updatedAt: string | null; data: JsonObject; set: (data: JsonObject) => void },
  leave: () => void
) {
  const navigate = useNavigate()
  const { replace } = useRecordMutations(slug)
  const [refusal, setRefusal] = useState<AddressRefusal | null>(null)
  const open = (id: string, inPlace: boolean) => {
    leave()
    navigate(`/p/${slug}/records/${id}`, { replace: inPlace, state: { saved: true } })
  }
  return {
    refusal,
    follow: (result: RecordOut) => {
      if (result.id !== record?.id) open(result.id, true)
    },
    /** True when `error` was the refusal (the dialog shows it instead of an error message). */
    refuse: (error: unknown) => {
      const found = addressReleased(error)
      if (found) setRefusal(found)
      return Boolean(found)
    },
    correct: () => {
      if (!record || !form.updatedAt) return
      const body = { id: record.id, data: form.data, updatedAt: form.updatedAt }
      replace.mutate(body, { onSuccess: (result) => open(result.id, false) })
    },
    keep: () => {
      if (refusal) form.set(keepIdentifier(form.data, form.saved, refusal.wanted) as JsonObject)
      setRefusal(null)
      replace.reset()
    },
    pending: replace.isPending,
    error: replace.error,
  }
}

export type RecordAddress = ReturnType<typeof useRecordAddress>
