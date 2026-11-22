import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import type { MemberMutations, MemberScope, RoleName } from "@/components/members/member-types"
import { RoleSelect } from "@/components/members/role-select"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { isValidOrcid } from "@/lib/orcid"

/** Add a member by ORCID iD (project owners, organisation admins). The person must have logged in once; the API answers 404
 * otherwise. */
export function AddMemberDialog<R extends RoleName>({
  add,
  scope,
}: {
  add: MemberMutations<R>["add"]
  scope: MemberScope<R>
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [orcid, setOrcid] = useState("")
  const [role, setRole] = useState<R>(scope.defaultRole)
  const problem = add.error ? withoutFields(toProblem(add.error), ["orcid"]) : null
  const trimmed = orcid.trim()
  const formatError = trimmed && !isValidOrcid(trimmed) ? t("members.orcidInvalid") : undefined
  const orcidError = problem?.fields.orcid ?? formatError
  const reset = () => {
    setOrcid("")
    setRole(scope.defaultRole)
    add.reset()
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    add.mutate(
      { orcid: trimmed, role },
      {
        onSuccess: () => {
          setOpen(false)
          reset()
        },
      }
    )
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">{t("members.add")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("members.addTitle")}</DialogTitle>
            <DialogDescription>{t("members.addDescription")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1">
            <Label htmlFor="member-orcid">{t("members.orcid")}</Label>
            <Input
              id="member-orcid"
              value={orcid}
              placeholder="0000-0000-0000-0000"
              aria-invalid={Boolean(orcidError)}
              onChange={(e) => setOrcid(e.target.value)}
            />
            {orcidError && <p className="text-xs text-destructive">{orcidError}</p>}
          </div>
          <div className="grid gap-1">
            <Label htmlFor="member-role">{t("members.role")}</Label>
            <RoleSelect id="member-role" roles={scope.roles} value={role} onChange={setRole} />
          </div>
          {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
          <DialogFooter>
            <Button type="submit" disabled={!isValidOrcid(trimmed) || add.isPending}>
              {t("members.addSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
