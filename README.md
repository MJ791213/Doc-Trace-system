# Doc-Trace System

Document traceability system for medical device lifecycle management. Tracks **188 documents** across **314 relationships**, organized into 7 themes and 5 DHF phases, covering ISO 13485, ISO 14971, IEC 62304, IEC 62366, and 21 CFR 820 requirements.

## Quick Start

Open `index.html` in any modern browser — no server or dependencies required.

### Interactive Viewer

The viewer offers two modes, toggled from the header:

| View | Description |
|------|-------------|
| **📋 Cards** | Grid of document cards grouped by theme, with a scrollable relationship list below |
| **🕸️ Graph** | Force-directed network graph — nodes colored by theme, edges by relationship type |

### Filtering

Three filter controls in the sticky top bar let you focus on specific lifecycle stages:

- **Order Range** — dual-handle slider (10–170) to select documents by lifecycle order. Documents with no order value (e.g. Design Reviews) are always shown.
- **DHF Phase** — toggle chips for Phase 1–5 and QMS. Multi-select with All/None shortcuts.
- **Theme** — toggle chips for each of the 7 themes (A–G), color-coded to match the data.

Filters combine as an intersection — a document must pass all three to be fully visible. Cross-phase relationships where one endpoint is filtered out appear **faded** rather than hidden, so you never lose context on how filtered documents connect to the rest of the system.

A live counter shows: *"Showing X of 188 documents · Y of 314 relationships (Z faded)"*

### Card View Interactions

- **Click a card** → highlights its relationships in the list below and pulses connected cards
- **Click again** → deselects

### Graph View Interactions

- **Hover a node** → tooltip with document ID, title, type, phase, order, and connection count
- **Click a node** → locks it in place (click again to unlock)
- **Drag a node** → reposition it
- **Scroll** → zoom in/out
- **Drag background** → pan the view

## Data

| File | Description |
|------|-------------|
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
