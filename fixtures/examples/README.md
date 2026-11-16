# Example data

Invented data for the demo (WP-026); unlike `fixtures/seeds/`, nothing here is real. Every person, institution, site and number is
fictional and says so. The data follows the app: when the form or record model changes, update it in the same package (Q109).

| File | Content | Loaded by |
|---|---|---|
| `kur-example.json` | Public documentation project `kur-example` with two documentation records of the KuR form `0.3` and the records they link (object, sample, instruments, person, organisations; condition assessments, examinations, sampling, intervention with treatments, monitoring as linked lists): an early medieval disc brooch with garnet inlays (full conservation biography: receipt, two condition assessments, X-radiography, XRF, fibre sampling, conservation concept and intervention, risk, preventive conservation, monitoring) and a glass bead necklace from the same grave (mandatory fields only). Terms from the seeded thesaurus where a field is bound to it; Getty AAT for object types. | `manage.py seed_example` (part of `make demo`) |

One entry per record, created in file order: `page` = the word of its page (absent: the default page), `data` = the record data
following the record structure generated from that page (`GET /api/projects/kur-example/records/schema`). Records are linked by
address (`{"ref": "object/EX-2026-0112"}`); a record whose address is a generated id gets a `key`, and `{"ref": "#key"}` stands for its
address. The seed command validates every record like the app does and stops on structure errors.
