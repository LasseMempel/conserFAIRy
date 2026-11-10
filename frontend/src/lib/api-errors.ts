/**
 * Error bodies of the app API as the generated client throws them: `{detail, errors?}` from service errors
 * (core/api/__init__.py) or `{detail: [{loc, msg}]}` from request validation. Anything else (HTML from a proxy,
 * network errors) has no message; the UI then shows a generic text and never renders the raw body.
 */
export type ApiProblem = { message: string | null; details: string[]; fields: Record<string, string> }

type ValidationItem = { loc?: unknown[]; msg?: unknown }

export function toProblem(error: unknown): ApiProblem {
  const problem: ApiProblem = { message: null, details: [], fields: {} }
  if (!error || typeof error !== "object" || !("detail" in error)) return problem
  const { detail, errors } = error as { detail: unknown; errors?: unknown }
  if (typeof detail === "string") problem.message = detail
  if (Array.isArray(errors)) problem.details = errors.filter((e): e is string => typeof e === "string")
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
