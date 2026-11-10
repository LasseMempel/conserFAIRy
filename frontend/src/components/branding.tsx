import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { theme as buildTheme, type Publisher, type Theme } from "@/themes"

/** The publishers' logos side by side, with clear space between them (design README § Logos and layout). */
export function PublisherLogos({ publishers = buildTheme.publishers, className }: { publishers?: Publisher[]; className?: string }) {
  const { t } = useTranslation()
  if (publishers.length === 0) return null
  return (
    <ul aria-label={t("branding.publishers")} className={cn("flex flex-wrap items-center justify-center gap-x-12 gap-y-4", className)}>
      {publishers.map((publisher) => (
        <li key={publisher.name}>
          <a href={publisher.url} target="_blank" rel="noopener noreferrer" className="block rounded-sm p-2">
            <img src={publisher.logo.light} alt={t("branding.logoAlt", { name: publisher.name })}
              className={cn(publisher.height, "w-auto dark:hidden")} />
            <img src={publisher.logo.dark} alt={t("branding.logoAlt", { name: publisher.name })}
              className={cn(publisher.height, "hidden w-auto dark:block")} />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** "A service of NFDI4Objects" under the navigation; nothing in themes without a consortium. */
export function ServiceOf({ current = buildTheme }: { current?: Theme }) {
  const { t } = useTranslation()
  if (!current.serviceOf) return null
  return (
    <p className="px-2 text-xs text-sidebar-foreground">
      {t("branding.serviceOf")}{" "}
      <a href={current.serviceOf.url} target="_blank" rel="noopener noreferrer" className="font-bold underline-offset-2 hover:underline">
        {current.serviceOf.name}
      </a>
    </p>
  )
}

/** The app logo as a white tile with its caption (the NFDI4Objects service tile, style guide p. 34). */
export function AppTile({ current = buildTheme }: { current?: Theme }) {
  const { t } = useTranslation()
  return (
    <figure className="grid w-40 gap-2 rounded-lg border bg-card p-3 text-card-foreground">
      <div className="flex aspect-square items-center justify-center rounded-sm border p-3">
        <img src={current.appLogo} alt={t("app.logoAlt")} className="max-h-full w-auto" />
      </div>
      <figcaption className="text-center text-sm font-bold">{t("app.name")}</figcaption>
    </figure>
  )
}
