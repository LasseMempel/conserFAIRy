import { useTranslation } from "react-i18next"
import { OrganisationIdentifiers } from "@/components/organisations/organisation-identifiers"
import { OrganisationMembers } from "@/components/organisations/organisation-members"
import { OrganisationProjects } from "@/components/organisations/organisation-projects"
import { PageHeader } from "@/components/page-header"
import { CreateProjectDialog } from "@/components/projects/create-project-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { TechnicalDetails } from "@/components/technical-details"
import { Spinner } from "@/components/ui/spinner"
import { LangText } from "@/components/values/lang-text"
import { useOrganisation } from "@/hooks/use-organisations"
import { toProblem } from "@/lib/api-errors"
import { NotFoundPage } from "@/pages/NotFoundPage"

/** An organisation's page, public (WP-184): name, entries in other registers, public projects; members for its admins. Its
 * members start a project that belongs to it from here (WP-204). */
export function OrganisationView({ segment }: { segment: string }) {
  const { t } = useTranslation()
  const organisation = useOrganisation(segment)
  if (organisation.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (organisation.error) return <ProblemAlert problem={toProblem(organisation.error)} />
  const data = organisation.data
  if (!data) return <NotFoundPage />
  return (
    <>
      <PageHeader
        title={<LangText value={data.name} />}
        meta={t("organisations.label")}
        actions={data.role && <CreateProjectDialog organisation={data.segment} />}
      />
      <OrganisationIdentifiers identifiers={data.identifiers} />
      <OrganisationProjects projects={data.projects ?? []} />
      <OrganisationMembers organisation={data} />
      <TechnicalDetails
        rows={[
          { label: t("organisations.technicalUri"), value: data.uri, copy: data.uri, mono: true },
          {
            label: t("organisations.technicalIdentifiers"),
            value: data.identifiers.length ? data.identifiers.join("\n") : null,
            mono: true,
          },
        ]}
      />
    </>
  )
}
