/** Jump links to the sections of a long form (record form, form designer); sticky beside the content on wide screens. */
export function SectionNav({ label, sections }: { label: string; sections: { anchor: string; label: string }[] }) {
  return (
    <nav aria-label={label} className="lg:sticky lg:top-4 lg:self-start">
      <ul className="grid gap-1 text-sm">
        {sections.map((section) => (
          <li key={section.anchor}>
            <a href={`#${section.anchor}`} className="text-muted-foreground underline-offset-2 hover:underline">
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
