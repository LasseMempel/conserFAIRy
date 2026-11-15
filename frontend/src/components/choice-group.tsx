import { useId } from "react"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

export type Choice<T extends string> = { value: T; label: string; description?: string }

/** A question with a few exclusive answers (radio group with a legend). */
export function ChoiceGroup<T extends string>({
  legend,
  value,
  choices,
  onChange,
}: {
  legend: string
  value: T
  choices: Choice<T>[]
  onChange: (value: T) => void
}) {
  const id = useId()
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <RadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
        {choices.map((choice) => (
          <div key={choice.value} className="flex items-start gap-2">
            <RadioGroupItem id={`${id}-${choice.value}`} value={choice.value} className="mt-0.5" />
            <Label htmlFor={`${id}-${choice.value}`} className="grid gap-0.5 font-normal">
              <span>{choice.label}</span>
              {choice.description && <span className="text-xs text-muted-foreground">{choice.description}</span>}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  )
}
