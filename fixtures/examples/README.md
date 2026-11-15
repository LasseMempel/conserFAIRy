# Example data

Invented data for the demo (WP-026); unlike `fixtures/seeds/`, nothing here is real. Every person, institution, site and number is
fictional and says so. The data follows the app: when the form or record model changes, update it in the same package (Q109).

| File | Content | Loaded by |
|---|---|---|
| `kur-example.json` | Public documentation project `kur-example` with two records documented with the KuR form `0.3`: an early medieval disc brooch with garnet inlays (full conservation biography: receipt, two condition assessments, X-radiography, XRF, fibre sampling, conservation concept and intervention, risk, preventive conservation, monitoring) and a glass bead necklace from the same grave (mandatory fields only). Terms from the seeded thesaurus where a field is bound to it; Getty AAT for object types. | `manage.py seed_example` (part of `make demo`) |

The record data follows the record structure generated from the form (`GET /api/projects/kur-example/records/schema`); the seed command
validates it like the app does and stops on structure errors.
