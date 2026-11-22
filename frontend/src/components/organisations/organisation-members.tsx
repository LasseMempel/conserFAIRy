import { useTranslation } from "react-i18next"
import type { OrganisationDetailOut } from "@/api/app/types.gen"
import { MemberSection } from "@/components/members/member-section"
import { ORGANISATION_SCOPE, useOrganisationMemberMutations, useOrganisationMembers } from "@/hooks/use-organisations"
import { useSession } from "@/hooks/use-session"

/** The members of an organisation, shown to its admins only, who add, change and remove them (WP-184). */
export function OrganisationMembers({ organisation }: { organisation: OrganisationDetailOut }) {
  const { t } = useTranslation()
  const { user } = useSession()
  const admin = organisation.role === "admin"
  const query = useOrganisationMembers(organisation.segment, admin)
  const mutations = useOrganisationMemberMutations(organisation.segment)
  if (!admin) return null
  return (
    <section aria-labelledby="organisation-members-h" className="grid gap-2">
      <h2 id="organisation-members-h" className="text-lg font-semibold">
        {t("organisations.members")}
      </h2>
      <MemberSection
        query={query}
        mutations={mutations}
        scope={ORGANISATION_SCOPE}
        manage={admin}
        ownOrcid={user?.orcid ?? null}
      />
    </section>
  )
}
