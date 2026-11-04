# Conservation Knowledge Management & FAIRification Tool

A web-based application for creating, validating, visualizing, and sharing hierarchical terminology systems (controlled vocabularies/thesauri) for conservation and restoration professionals.

---

## Quick Start

### Upload a Hierarchical Vocabulary

1. Prepare a CSV, Excel (.xlsx), or OpenDocument (.ods) file with these required columns:
   - `identifier`: Unique concept ID
   - `prefLabel`: Preferred term/label
   - `parent`: Parent concept ID (use "top" for root concepts)

2. Upload via "Lokale Tabelle laden" → "Tabelle visualisieren"

3. Review validation feedback and fix any errors

---

## Core Features

### 1. Hierarchical Vocabulary Creation & Validation

**What it does**: Validate tabular data against a schema and check for structural issues.

**Validation checks**:
- Missing or duplicate identifiers (must be unique)
- Orphan concepts (no parent defined or explicitly excluded with "top")
- Missing parent references (parent must exist in table)

**Supported columns**:
- Required: `identifier`, `prefLabel`, `parent`
- Optional: `altLabel`, `translation`, `description`, `related`, `source`, `creator`, `closeMatch`, `relatedMatch`, `seeAlso`, `photo`

---

### 2. Interactive Hierarchical Visualization

**What it does**: Visualize validated vocabularies in 8 interactive tree formats.

**Visualization types**:
- Indented Tree
- Tidy Tree
- Cluster Tree
- Radial Tidy Tree
- Radial Cluster Tree
- Collapsible Tree
- Sunburst
- Icicle

**Interactions**:
- Click nodes to view detailed concept information
- Download visualization as SVG

---

### 3. Concept Details & Metadata

**What it does**: View comprehensive metadata for each concept.

**Information displayed**:
- Unique identifier
- Preferred label
- Alternative labels
- Translations with language tags
- Descriptions
- Related concepts (with links)
- Source references
- Creator information
- External matches (SKOS closeMatch/relatedMatch(exactMatch))
- Images (from URLs)

---

### 4. Collaborative Commenting System

**What it does**: Add discussion threads and annotations to concepts.

**How it works**:
1. Log in with username (top-right corner)
2. Click a concept node to open details modal
3. Add comments with timestamps
4. Comments stored in Solid POD: `https://restaurierungsvokabular.solidweb.org/`

**Features**:
- Timestamped comments linked to specific concepts
- Comments visible in concept details and "last comments" sidebar
- Jump to concept from any comment in history

---

### 5. Load Online Vocabularies

**What it does**: Load pre-published vocabularies from external URLs.

**Usage**:
1. Select from dropdown of available thesauri
2. Click "Vokabular laden" to load and validate
3. New vocabularies can be registered via "Neue Tabelle anlegen"

---

### 6. Export as SKOS/RDF

**What it does**: Export validated vocabularies as formal SKOS/RDF for reuse.

**Export process**:
1. Validate vocabulary
2. Click "Thesaurus herunterladen"
3. Fill in concept scheme metadata:
   - Namespace
   - Title
   - Creator(s)/Publisher/Contributor(s)
   - Subject(s)
   - Description
4. Choose format: Turtle (.ttl) or JSON-LD (.json)
5. Download generated file

**Output includes**:
- SKOS ConceptScheme with metadata
- All concepts as SKOS Concepts
- Hierarchical relationships (skos:broader)
- Alternative labels, translations, descriptions
- Related concepts
- External matches
- Source references
- Images

---

## User Workflows

### Create Vocabulary from Scratch
1. Prepare CSV/Excel file with required schema
2. Upload and validate
3. Review hierarchical visualization
4. Export as SKOS RDF

### Collaborative Development
1. Team uploads vocabulary versions
2. Visualize and validate structure
3. Add comments for discussion (clarifications, suggestions, translations)
4. Iterate based on feedback
5. Export final version

### Use Existing Vocabularies
1. Select from available online vocabularies
2. Review hierarchy and concepts
3. Add comments/corrections
4. Export for local use

---

## Technical Details

**Client-side**: Pure HTML/CSS/JavaScript (no server required)

**Visualizations**: D3.js tree layouts

**File handling**: SheetJS (xlsx) for Excel parsing

**RDF handling**: rdflib.js for SKOS export

**Storage**: Solid POD for annotations/comments

**Auto-sync**: GitHub Actions fetches latest annotations every 6 hours

