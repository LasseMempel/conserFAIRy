import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { ChevronDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ImportDialog } from "@/components/imports/import-dialog"
import type { ImportKind } from "@/hooks/use-import"

const KINDS: ImportKind[] = ["profile", "vocabulary", "ontology"]

/** "Import from file": one secondary menu for the single-file imports and the step-by-step setup (ADR-0023: one primary action). */
export function ImportMenu() {
  const { t } = useTranslation()
  const [kind, setKind] = useState<ImportKind | null>(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            {t("imports.menu")}
            <ChevronDownIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {KINDS.map((k) => (
            <DropdownMenuItem key={k} onSelect={() => setKind(k)}>
              {t(`imports.trigger.${k}`)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/setup">{t("setup.trigger")}</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {kind && (
        <ImportDialog
          kind={kind}
          open
          onOpenChange={(open) => {
            if (!open) setKind(null)
          }}
        />
      )}
    </>
  )
}
