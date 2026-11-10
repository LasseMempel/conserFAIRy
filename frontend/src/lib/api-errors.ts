/**
 * Error bodies of the app API as the generated client throws them: `{detail, errors?, field?}` from service errors
 * (core/api/__init__.py; `field` names the input it belongs to, Q39) or `{detail: [{loc, msg}]}` from request validation. Anything else (HTML from a proxy,
 * network errors) has no message; the UI then shows a generic text and never renders the raw body.
 */
export type ApiProblem = { message: string | null; details: string[]; fields: Record<string, string> }

type ValidationItem = { loc?: unknown[]; msg?: unknown }

export function toProblem(error: unknown): ApiProblem {
  const problem: ApiProblem = { message: null, details: [], fields: {} }
  if (!error || typeof error !== "object" || !("detail" in error)) return problem
  const { detail, errors, field } = error as { detail: unknown; errors?: unknown; field?: unknown }
  const listed = Array.isArray(errors) ? errors.filter((e): e is string => typeof e === "string") : []
  if (typeof detail === "string" && typeof field === "string") {
    problem.fields[field] = [detail, ...listed].join(" ")
    return problem
  }
  if (typeof detail === "string") problem.message = detail
  problem.details = listed
  if (Array.isArray(detail)) {
    for (const item of detail as ValidationItem[]) {
      const field = item.loc?.at(-1)
      const msg = typeof item.msg === "string" ? item.msg : ""
      if (typeof field === "string" && msg) problem.fields[field] = msg
      else if (msg) problem.details.push(msg)
    }
  }
  return problem
}

/** Whether a form needs the alert: a message or details to show, or nothing at all at its inputs (generic error). */
export function needsAlert(problem: ApiProblem): boolean {
  return problem.message !== null || problem.details.length > 0 || Object.keys(problem.fields).length === 0
}

/** The problem for a form that shows `shown` fields at its inputs: every other field error becomes a detail, so none is dropped. */
export function withoutFields(problem: ApiProblem, shown: string[]): ApiProblem {
  const fields: Record<string, string> = {}
  const details = [...problem.details]
  for (const [field, msg] of Object.entries(problem.fields)) {
    if (shown.includes(field)) fields[field] = msg
    else details.push(`${field}: ${msg}`)
  }
  return { ...problem, details, fields }
}
