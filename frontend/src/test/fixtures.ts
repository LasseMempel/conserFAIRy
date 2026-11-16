import type { ProjectDetailOut } from "@/api/app/types.gen"
import type { ClassForm } from "@/lib/class-forms"
import type { ProfileField, ProfileGroup } from "@/lib/profile-draft"

/** A project as the API returns it; override what the test needs. */
export function projectFixture(patch: Partial<ProjectDetailOut> = {}): ProjectDetailOut {
  return {
    slug: "kur",
    kind: "ontology",
    origin: "frozen",
    title: { de: "KuR-Ontologie", en: "KuR ontology" },
    description: {},
    visibility: "private",
    status: "released",
    languages: ["de", "en"],
    license: "",
    namespace: null,
    uri: null,
    effective_namespace: "https://example.org/kur/",
    effective_uri: "https://example.org/kur",
    role: "owner",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
    import_report: null,
    ...patch,
  }
}

/** A session as `useSession` returns it. */
export function sessionFixture(isAuthenticated: boolean) {
  return {
    user: isAuthenticated ? { id: "1", name: "Jane Doe", email: null, orcid: "0000-0002-1825-0097" } : null,
    isAuthenticated,
    isLoading: false,
    error: null,
    refetch: () => Promise.resolve(),
  }
}

/** Profile content with one class form of `cls` (WP-134), as the API returns it. */
export function oneForm(cls: string, form: { fields: ProfileField[]; groups: ProfileGroup[] }) {
  const classForm: ClassForm = { class: cls, word: "doc", identifier_field: null, vocabulary_defaults: [], ...form }
  return { default_class: cls, class_forms: [classForm] }
}

/** The fields of the default class form in a profile save body. */
export const savedFields = (body: { class_forms: unknown[] }) => (body.class_forms[0] as ClassForm).fields
