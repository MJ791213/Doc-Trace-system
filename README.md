# Doc-Trace — QMS File Relationship System

An offline, browser-based tool for mapping and visualising the relationships
between medical-device quality documents — QMS, DHF, DMR and the rest. Show how
every controlled file connects to the others: **upstream (input)**,
**downstream (output)**, **related** and **reference** links, each drawn with its
own colour, line style and arrow. Any file can link to many files.

The file list is seeded from your Excel workbook (`All File Review_2026-08-08.xlsx`)
— 185 files across 7 themes — and both the list and the relationships are fully
editable inside the app.

![Doc-Trace overview](docs/screenshot.png)

## Quick start

No install, no server, no internet needed.

1. Open **`index.html`** in a modern browser (Chrome, Edge, Firefox, Safari) —
   just double-click it.
2. The 185 QMS files load automatically, coloured by theme.
3. Click **+ Relationship** to link two files; the graph updates live.
4. Your work autosaves to the browser. Use **Export** to save a shareable file.

> Everything is stored locally in your browser (`localStorage`). To move your
> work to another machine or back it up, use **Export** → **Import**.

## Core concepts

| Concept | Meaning |
| --- | --- |
| **File (node)** | A controlled document. Has a **System ID** (e.g. `B-0012`), a **Title**, a **Theme**, plus Type / DHF Phase / Order / Link ID. |
| **Theme** | The document family, derived from the System ID prefix letter (`A`–`G`). Each theme has its own node colour. |
| **Relationship (edge)** | A directed link **From → To** of a chosen **relationship type**. |
| **Relationship type** | Defines how a link looks: name, colour, line style (solid / dashed / dotted), arrow (→ / ← / ↔ / none) and width. |

The four seeded relationship types map to what you asked for:

| Type | Direction | Default style |
| --- | --- | --- |
| **Upstream / Input** | source feeds the target | solid blue, arrow → |
| **Downstream / Output** | source produces for the target | solid teal, arrow → |
| **Related** | peer association | dashed purple, no arrow |
| **Reference** | one file cites another | dotted orange, arrow → |

All four are just starting points — rename them, restyle them, or add your own
via **Relationship types**.

## Working with the app

### See relationships
- **Click** a file (in the list or the graph) to open its detail panel: every
  link it has, grouped by type, with the direction shown (`→` outgoing,
  `←` incoming).
- **Double-click** a node (or use **Focus**) to isolate it and its immediate
  neighbours. Focus again / **Show all** to return.
- Use the **theme chips** and **Relationships shown** toggles in the sidebar to
  filter what's on the canvas.
- **Search** by System ID or title; press Enter to jump to the first match.

### Update the list of files
- **+ File** to add one (System ID, Title, Theme, Type, Phase, Order, Link ID).
- Select a file → **Edit file** / **Delete** (deleting a file removes its links).
- To bulk-update, **Import** a CSV with a `System ID` column (see below).

### Update relationships
- **+ Relationship**, or **+ Add** inside a file's detail panel, to create a
  link. A file can have any number of links.
- Select an edge, or use **Edit** / **✕** in the detail panel, to change or
  remove a link.

### Define how relationships look
- **Relationship types** opens the style editor. Change a type's **colour**,
  **line** (solid / dashed / dotted), **arrow** and **width**, add new types, or
  remove unused ones. Changes apply everywhere instantly — graph and legend.

### Layout
- **Physics** toggles the auto-arranging force layout (turn it off to pin nodes
  where you drag them).
- **Layout: Free / Tree** switches between free-form and a left-to-right
  hierarchical (directed) layout — handy for tracing input→output chains.
- **Fit** re-centres the graph.

## Import / Export

Open **Import** for all data in/out options:

- **Export JSON** — the entire workspace (files, relationships, themes, types).
  This is the full backup / share format.
- **Export items CSV** / **Export relationships CSV** — flat lists for Excel.
- **Import full workspace (JSON)** — replaces everything with a previous export.
- **Merge / update files from CSV** — matches on **System ID**; existing IDs are
  updated, new IDs are added, relationships are left untouched. Accepted columns:
  `System ID, Title, Theme, Type, Order, DHF Phase, Link ID` (only `System ID`
  is required; Theme defaults to the ID prefix).

## Re-seeding from the Excel workbook

The initial file list is generated from the workbook by a script. Re-run it
whenever the master Excel list changes:

```bash
pip install openpyxl
python3 scripts/import_excel.py "All File Review_2026-08-08.xlsx"
```

This rewrites `data/seed-data.js` (loaded by the app) and `data/seed-data.json`.
It refreshes the **file list and themes only** — relationships live in the app
and your exports, so they are never overwritten by re-seeding. To adopt the new
seed in the app, use **Reset** (which discards local changes and reloads the
seed), after exporting anything you want to keep.

## Project layout

```
index.html                 The app (open this)
js/app.js                  All application logic
vendor/vis-network.min.js  Graph rendering library (vendored, offline)
data/seed-data.js          Generated file list + themes + default types
data/seed-data.json        Same payload as plain JSON
scripts/import_excel.py    Regenerates the seed data from the Excel workbook
All File Review_*.xlsx      The source QMS file list
```

## Notes

- Runs entirely client-side; no data leaves your machine.
- The graph library ([vis-network](https://visjs.github.io/vis-network/)) is
  vendored locally so the tool works with no internet connection.
- **Reset** clears your local changes and reloads the Excel seed — export first
  if you want a backup.

