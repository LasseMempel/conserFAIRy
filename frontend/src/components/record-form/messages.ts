import type { TFunction } from "i18next"
import type en from "@/i18n/en.json"

type IssueCode = keyof typeof en.issues

/** The text of a stored issue: its i18n key (`issues.<code>`, backend `RecordValidator`), or the raw code for unknown ones. */
export function issueText(t: TFunction, message: string, code: string): string {
  const key = message.startsWith("issues.") ? (message.slice("issues.".length) as IssueCode) : null
  return key ? t(`issues.${key}`, { defaultValue: code }) : code
}
