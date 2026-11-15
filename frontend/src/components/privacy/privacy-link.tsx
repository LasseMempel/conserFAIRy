import type { ComponentProps } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { theme as buildTheme, themePrivacy, type Theme } from "@/themes"

type AnchorProps = Omit<ComponentProps<"a">, "href"> & { current?: Theme }

/**
 * A link to the privacy notice of the theme: the own page, else its external page; nothing when the theme names none.
 * Other props reach the anchor, so it can be a menu item (`asChild`).
 */
export function PrivacyLink({ current = buildTheme, ...props }: AnchorProps) {
  const target = themePrivacy(current)
  if (!target) return null
  if (target.internal) return <Link to={target.to} {...props} />
  return <a href={target.href} target="_blank" rel="noopener noreferrer" {...props} />
}

/** The privacy line next to the ORCID sign-in (Q6 P6). */
export function SignInPrivacyNotice({
  className = "text-xs text-muted-foreground underline underline-offset-2",
  ...props
}: AnchorProps) {
  const { t } = useTranslation()
  return (
    <PrivacyLink className={className} {...props}>
      {t("privacy.signInNotice")}
    </PrivacyLink>
  )
}
