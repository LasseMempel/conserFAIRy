import { useTranslation } from "react-i18next"
import { CheckIcon } from "lucide-react"
import { SETUP_STEPS, type SetupStep } from "@/components/imports/setup-flow"
import { cn } from "@/lib/utils"

/** Progress of the three-file setup. */
export function SetupSteps({ current }: { current: SetupStep }) {
  const { t } = useTranslation()
  const index = SETUP_STEPS.indexOf(current)
  return (
    <ol className="flex flex-wrap gap-4 text-sm">
      {SETUP_STEPS.map((step, i) => (
        <li
          key={step}
          aria-current={step === current ? "step" : undefined}
          className={cn("flex items-center gap-1", step === current ? "font-medium" : "text-muted-foreground")}
        >
          {i < index ? <CheckIcon className="size-4" aria-hidden /> : <span aria-hidden>{i + 1}.</span>}
          {t(`setup.steps.${step}`)}
        </li>
      ))}
    </ol>
  )
}
