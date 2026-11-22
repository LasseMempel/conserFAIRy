import type { UseQueryResult } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { AddMemberDialog } from "@/components/members/add-member-dialog"
import type { MemberControls, MemberRow, RoleName } from "@/components/members/member-types"
import { MemberTable } from "@/components/members/member-table"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { toProblem } from "@/lib/api-errors"

/** The member list with its controls; the project and organisation wrappers give the data, mutations and roles (WP-184). */
export function MemberSection<R extends RoleName>({
  query,
  ...controls
}: MemberControls<R> & { query: UseQueryResult<MemberRow<R>[]> }) {
  const { t } = useTranslation()
  if (query.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (query.error) return <ProblemAlert problem={toProblem(query.error)} />
  return (
    <section className="grid gap-4">
      {controls.manage && (
        <div className="flex justify-end">
          <AddMemberDialog add={controls.mutations.add} scope={controls.scope} />
        </div>
      )}
      <MemberTable members={query.data ?? []} {...controls} />
    </section>
  )
}
