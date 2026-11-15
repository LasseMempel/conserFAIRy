import { useTranslation } from "react-i18next"
import { ChevronDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { Download } from "@/lib/export-urls"

/** One secondary "Download" menu (ADR-0023): plain links with `download`, never a fetch. */
export function DownloadMenu({
  downloads,
  label,
  variant = "outline",
}: {
  downloads: Download[]
  label?: string
  variant?: "outline" | "ghost"
}) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={variant} size="sm">
          {label ?? t("exports.download")}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {downloads.map((download) => (
          <DropdownMenuItem key={download.href} asChild>
            <a href={download.href} download>
              {download.label}
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
