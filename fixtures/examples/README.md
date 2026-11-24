# Example data

Invented data for the demo (WP-026); unlike `fixtures/seeds/`, nothing here is real. Every person, institution, site and number is
fictional and says so. The data follows the app: when the form or record model changes, update it in the same package (Q109).

| File | Content | Loaded by |
|---|---|---|
| `kur-example.json` | Public documentation project `kur-example` of the invented demo organisation `werkstatt` (`"organisation"`, created by `seed_demo`, WP-185; its records live at `BASE_URI/werkstatt/kur-example/<notation>`) with two objects of the KuR form `0.4` (the object is the default page, WP-182) and the records about them (documentation records, condition assessments, examinations, sampling with its sample, conservation concepts, risk assessment, intervention with treatments, monitoring as linked lists of the object; instruments, person, organisations picked): an early medieval disc brooch with garnet inlays (full conservation biography: production and receipt as sections of the object, two condition assessments, X-radiography, XRF, fibre sampling with a microscopic examination of the sample, conservation concept and the intervention that follows it, risk, preventive conservation, monitoring) and a glass bead necklace from the same grave (mandatory fields only). Terms from the seeded thesaurus where a field is bound to it; Getty AAT for object types. | `manage.py seed_example` (part of `make demo`) |

One entry per record, created in file order: `class` = the class IRI of its page (absent: the default page, the object), `data` = the record data
following the record structure generated from that page (`GET /api/projects/kur-example/records/schema`). Records get generated
notations (ADR-0031), so a record that others link to gets a `key`, and `{"ref": "#key"}` stands for its notation. The seed command validates every record like the app does and stops on structure errors.
