import i18n from "@/i18n"
import { languageName, pickLang, type LangMap } from "@/lib/lang"

/**
 * Error bodies of the app API as the generated client throws them: `{detail, errors?, field?, code?, params?, items?}` from service
 * errors (core/api/__init__.py; `field` names the input it belongs to, Q39; codes: ADR-0027) or `{detail: [{type, loc, msg, ctx}]}`
 * from request validation. A code becomes the sentence `errors.<code>` in the UI language; the English server text then goes to
 * `technical` (shown only in "Technical details"). Without a code the server text is shown as before. Anything else (HTML from a
 * proxy, network errors) has no message; the UI then shows a generic text and never renders the raw body.
 */
export type ApiProblem = {
  message: string | null
  details: string[]
  fields: Record<string, string>
  technical: string[]
}

type ValidationItem = { loc?: unknown[]; msg?: unknown; type?: unknown; ctx?: unknown }
type ListedItem = { code?: unknown; params?: unknown; text?: unknown }
type Line = { shown: string; raw: string; coded: boolean }

const CODE = /^[a-z]+(\.[a-z_]+)+$/
/** Request validation types of pydantic with a sentence of their own (same table as `PYDANTIC_CODES` in core/services/errors.py). */
const PYDANTIC_CODES: Record<string, string> = {
  missing: "validation.missing",
  string_too_long: "validation.string_too_long",
  string_pattern_mismatch: "validation.string_pattern_mismatch",
  extra_forbidden: "validation.extra_forbidden",
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

/** A param as text: language maps in the UI language, lists joined, everything else as is (React renders it as text). */
function paramText(value: unknown, lang: string): unknown {
  if (Array.isArray(value)) return value.map((item) => paramText(item, lang)).join(", ")
  if (isRecord(value)) return pickLang(value as LangMap, lang)?.text ?? ""
  return value
}

/** `errors.<code>` with its params in the UI language, or null when the code is missing or unknown here. */
export function translateCode(code: unknown, params: unknown): string | null {
  if (typeof code !== "string" || !CODE.test(code) || !i18n.exists(`errors.${code}`)) return null
  const lang = i18n.language
  const values: Record<string, unknown> = Object.fromEntries(
    Object.entries(isRecord(params) ? params : {}).map(([key, value]) => [key, paramText(value, lang)])
  )
  if (typeof values.lang === "string") values.language = languageName(values.lang, lang)
  const text = i18n.t(`errors.${code}` as never, values) as unknown as string
  return typeof values.subject === "string" && values.subject
    ? i18n.t("errors.about", { subject: values.subject, text })
    : text
}

function line(raw: string, code: unknown, params: unknown): Line {
  const shown = translateCode(code, params)
  return { shown: shown ?? raw, raw, coded: shown !== null }
}

/** The listed errors: coded `items` when the server sends them, else the plain `errors` texts. */
function listed(items: unknown, errors: unknown): Line[] {
  if (Array.isArray(items)) {
    return (items as ListedItem[])
      .filter((item) => typeof item?.text === "string")
      .map((item) => line(item.text as string, item.code, item.params))
  }
  return Array.isArray(errors)
    ? errors.filter((e): e is string => typeof e === "string").map((e) => line(e, null, null))
    : []
}

function fromValidation(detail: ValidationItem[], problem: ApiProblem): ApiProblem {
  for (const item of detail) {
    const field = item.loc?.at(-1)
    const raw = typeof item.msg === "string" ? item.msg : ""
    const type = typeof item.type === "string" ? item.type : ""
    const { shown, coded } = line(raw, type.includes(".") ? type : PYDANTIC_CODES[type], item.ctx)
    if (!shown) continue
    if (coded && raw) problem.technical.push(raw)
    if (typeof field === "string") problem.fields[field] = shown
    else problem.details.push(shown)
  }
  return problem
}

export function toProblem(error: unknown): ApiProblem {
  const problem: ApiProblem = { message: null, details: [], fields: {}, technical: [] }
  if (!error || typeof error !== "object" || !("detail" in error)) return problem
  const { detail, errors, field, code, params, items } = error as Record<string, unknown>
  if (Array.isArray(detail)) return fromValidation(detail as ValidationItem[], problem)
  const raw = typeof detail === "string" ? detail : null
  const coded = typeof code === "string"
  const message = coded ? (translateCode(code, params) ?? i18n.t("errors.generic")) : raw
  const lines = listed(items, errors)
  problem.details = lines.map((l) => l.shown)
  problem.technical = [...(coded && raw ? [raw] : []), ...lines.filter((l) => l.coded).map((l) => l.raw)]
  if (message !== null && typeof field === "string") {
    problem.fields[field] = [message, ...problem.details].join(" ")
    problem.details = []
    return problem
  }
  problem.message = message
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

/** The ADR-0027 code of an API error body (`profile.missing`), or null. */
export function errorCode(error: unknown): string | null {
  const code = isRecord(error) ? error.code : null
  return typeof code === "string" && CODE.test(code) ? code : null
}

/** The coded `items` of an API error body with their input (`params.field`, e.g. `class_forms.0.fields`) and sentence (ADR-0027). */
export function codedItems(error: unknown): { code: string; field: string | null; text: string }[] {
  const items = isRecord(error) && Array.isArray(error.items) ? (error.items as ListedItem[]) : []
  return items.flatMap((item) => {
    const text = translateCode(item.code, item.params)
    if (text === null || typeof item.code !== "string") return []
    const field = isRecord(item.params) && typeof item.params.field === "string" ? item.params.field : null
    return [{ code: item.code, field, text }]
  })
}
