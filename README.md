# Doc-Trace System

Document traceability system for medical device lifecycle management. Tracks **188 documents** across **314 relationships**, organized into 7 themes and 5 DHF phases, covering ISO 13485, ISO 14971, IEC 62304, IEC 62366, and 21 CFR 820 requirements.

## Quick Start

Open `index.html` in any modern browser — no server or dependencies required.

### Interactive Graph

A force-directed network graph (vis.js) shows all documents as nodes colored by theme, with edges styled by relationship type. The graph stabilizes automatically and then stops.

### Graph Interactions

- **Hover a node** → tooltip with document ID, title, type, phase, and theme
- **Click a node** → opens detail panel with metadata, relationships, and edit/delete buttons
- **Double-click a node** → focus mode — shows only that node and its immediate neighbors
- **Drag a node** → reposition it
- **Scroll** → zoom in/out
- **Drag background** → pan the view
- **Fit** button → fits the entire graph into view
- **Physics** toggle → enable/disable force-directed layout
- **Layout** toggle → switch between free-form and hierarchical (tree) layout

### Sidebar Filters

Four filter sections in the left sidebar let you focus on specific lifecycle stages:

- **Themes** — toggle chips for each of the 7 themes (A–G), color-coded to match the data. "Toggle all" switches between all-on and all-off.
- **DHF Phase** — toggle chips for Phase 1–5 and QMS (documents with no phase). "Toggle all" switches between all-on and all-off.
- **Order Range** — dual-handle slider to select documents by lifecycle order (10–170). Documents with no order value (e.g. Design Reviews) are always shown regardless of slider position.
- **Relationships shown** — toggle visibility of each relationship type (Input/Output, Reference, Impact).

Filters combine as an intersection — a document must pass all active filters (theme, phase, and order range) to appear in the graph and file list. The header shows a live count of visible files and links.

### File List

Below the filters, a scrollable file list shows all documents matching the current filters. Click any file to select it in the graph and open the detail panel.

### CRUD Operations

- **+ File** — add a new document with System ID, title, theme, type, phase, order, and link ID
- **+ Relationship** — add a new relationship between two documents
- **Relationship types** — edit relationship type names, colors, line styles, arrows, and widths
- **Detail panel** — click any node to view/edit its metadata and relationships; add, edit, or delete relationships from the panel

### Import / Export

- **Export** — download the full workspace as JSON, or export items and relationships as separate CSV files
- **Import** — load a JSON workspace (replaces everything) or merge files from a CSV
- **Reset** — discard all local changes and reload from the seed data

All changes are persisted in localStorage, so edits survive page refreshes.

## Data

| File | Description |
|------|-------------|
| `data/seed-data.js` | Corrected data loaded by the viewer — 188 items, 314 relationships |
| `data/doctrace-original.json` | Original export from Excel — 188 items, 277 relationships |
| `data/doctrace-corrected.json` | Expert-reviewed version — 3 reversed, 37 added, 22 data fixes (314 total relationships) |
| `scripts/apply-corrections.js` | Reproducible script that generates the corrected JSON from the original |

### Running the Correction Script

```bash
node scripts/apply-corrections.js
```

This reads `data/doctrace-original.json`, applies all 62 corrections, and writes `data/doctrace-corrected.json`.

## Themes

| ID | Name | Color |
|----|------|-------|
| A | System (QMS Journey) | 🔵 |
| B | Design | 🔴 |
| C | Design V&V | 🟢 |
| D | Human Factors and Clinical | 🟣 |
| E | Operations | 🟡 |
| F | Risk Management | 🟣 |
| G | Support | 🟢 |

## Relationship Types

| Type | Style | Description |
|------|-------|-------------|
| Input/Output | Solid green arrow | Direct dependency — output of one document is input to another |
| Reference | Dashed red bidirectional | Cross-reference without direct dependency |
| Impact (Not Direct Output) | Dotted blue arrow | Indirect influence or checkpoint relationship |
