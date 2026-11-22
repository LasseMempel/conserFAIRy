import { useParams } from "react-router-dom"
import { OrganisationView } from "@/components/organisations/organisation-view"

/** `/o/:segment` (WP-184 D1), public. */
export function OrganisationPage() {
  const { segment = "" } = useParams()
  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <OrganisationView segment={segment} />
    </div>
  )
}
