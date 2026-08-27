# SOP & Standards Reference Traceability

Interactive network graph for visualizing and managing cross-references between SOPs, work instructions, standards, and other quality-system documents.

## Features

- **Color-coded dots** by document type (SOP, WI, SFM, SWI, Standard/Regulation — each with its own colour)
- **Full CRUD** — add, edit, delete documents, references, and document types in the browser
- **Custom document types** — create new types with user-chosen colours
- **Detail panel** — click any node to see outgoing references and incoming "referenced by" list
- **Focus mode** — double-click a node to isolate it and its immediate neighbours
- **Search & filter** — filter by type, search by ID/title
- **Export/Import** — full JSON workspace backup and restore
- **localStorage persistence** — edits survive page reloads

## Usage

Open `sop-references.html` in any browser. No server or build step required — works directly from `file://`.

## Files

| File | Purpose |
|------|---------|
| `sop-references.html` | Main application page |
| `js/sop-references-app.js` | Application logic |
| `data/sop-references-data.js` | Seed data (initial dataset) |
| `vendor/vis-network.min.js` | vis.js network library (vendored) |
