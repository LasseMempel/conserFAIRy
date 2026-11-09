import { useQuery } from "@tanstack/react-query"
import { healthOptions } from "@/api/app/@tanstack/react-query.gen"

/** Backend health through the generated client; `isOnline` is true once `/api/health` answered `ok`. */
export function useHealth() {
  const query = useQuery({ ...healthOptions(), refetchInterval: 60_000 })
  return { isOnline: query.data?.status === "ok", isLoading: query.isLoading, isError: query.isError }
}
