#!/usr/bin/env python3
"""
Import the QMS "All File Review" Excel workbook into the Doc-Trace system.

It reads the workbook and produces two files consumed by the web app:

  data/seed-data.js    -> defines window.DOC_TRACE_SEED (loaded via <script>,
                          works when opening index.html directly with file://)
  data/seed-data.json  -> the same payload as plain JSON (for tooling / diffing)

The workbook is expected to contain:
  * a sheet with the file list (default: "All Files Order") whose columns are
      System ID | Required Procedure Name(s) | Type | Order (using QMS List)
      | DHF Phase | Link ID to Product for template
  * a "Theme" sheet mapping a single-letter prefix to a theme name:
      System Theme | ID

The Theme of each item is derived from the first letter of its System ID
(e.g. "B-0012" -> theme "B"). Relationships are NOT stored in the workbook;
they are authored inside the web app and live in the exported JSON. Running
this script only refreshes the *item list and themes* and preserves nothing
about relationships (those come from the app's export / localStorage).

Usage:
    python3 scripts/import_excel.py [path/to/workbook.xlsx]
"""
import datetime as _dt
import json
import sys
from pathlib import Path

try:
    import openpyxl
except ImportError:
    sys.exit("openpyxl is required. Install with: pip install openpyxl")

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_XLSX = "All File Review_2026-08-08.xlsx"

# Distinct, print-friendly palette assigned to themes in Theme-sheet order.
THEME_PALETTE = [
    "#2E7CE4",  # blue
    "#E4572E",  # orange-red
    "#17A398",  # teal
    "#B5179E",  # magenta
    "#F1A208",  # amber
    "#6A4C93",  # purple
    "#5C946E",  # green
    "#D64550",  # red
    "#3A6EA5",  # steel
    "#8C6D31",  # bronze
]

ITEM_SHEET_CANDIDATES = ["All Files Order", "All Files", "Files"]
THEME_SHEET = "Theme"


def find_item_sheet(wb):
    for name in ITEM_SHEET_CANDIDATES:
        if name in wb.sheetnames:
            return wb[name]
    # fall back to the first sheet that is not the Theme sheet
    for ws in wb.worksheets:
        if ws.title != THEME_SHEET:
            return ws
    return wb.worksheets[0]


def norm(v):
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    if isinstance(v, (_dt.datetime, _dt.date, _dt.time)):
        return v.isoformat()
    return v


def build_themes(wb):
    themes = []
    if THEME_SHEET in wb.sheetnames:
        ws = wb[THEME_SHEET]
        rows = list(ws.iter_rows(values_only=True))
        for row in rows[1:]:  # skip header
            name = norm(row[0]) if len(row) > 0 else None
            tid = norm(row[1]) if len(row) > 1 else None
            if not tid or not name:
                continue
            themes.append({"id": str(tid).strip(), "name": str(name)})
    # assign colors by order
    for i, t in enumerate(themes):
        t["color"] = THEME_PALETTE[i % len(THEME_PALETTE)]
    return themes


def build_items(ws):
    rows = list(ws.iter_rows(values_only=True))
    header = [str(h).strip() if h is not None else "" for h in rows[0]]

    def col(*names):
        for n in names:
            for i, h in enumerate(header):
                if h.lower() == n.lower():
                    return i
        return None

    c_id = col("System ID")
    c_name = col("Required Procedure Name(s)", "Name", "Title")
    c_type = col("Type")
    c_order = col("Order (using QMS List)", "Order")
    c_phase = col("DHF Phase", "Phase")
    c_link = col("Link ID to Product for tempalte",
                 "Link ID to Product for template", "Link ID")

    items = []
    for row in rows[1:]:
        sid = norm(row[c_id]) if c_id is not None else None
        if not sid:
            continue
        sid = str(sid).strip()
        theme = sid.split("-")[0].strip() if "-" in sid else sid[:1]
        item = {
            "id": sid,
            "title": str(norm(row[c_name]) or "") if c_name is not None else "",
            "theme": theme,
            "type": (str(norm(row[c_type])) if c_type is not None and norm(row[c_type]) else ""),
            "order": norm(row[c_order]) if c_order is not None else None,
            "phase": (str(norm(row[c_phase])) if c_phase is not None and norm(row[c_phase]) else ""),
            "linkId": norm(row[c_link]) if c_link is not None else None,
        }
        items.append(item)
    return items


def default_relationship_types():
    """The four relationship categories the app ships with. Fully editable
    inside the app; this is only the starting set."""
    return [
        {"id": "input", "name": "Upstream / Input", "color": "#2E7CE4",
         "dashes": False, "arrow": "to", "width": 2},
        {"id": "output", "name": "Downstream / Output", "color": "#17A398",
         "dashes": False, "arrow": "to", "width": 2},
        {"id": "related", "name": "Related", "color": "#6A4C93",
         "dashes": [6, 6], "arrow": "none", "width": 2},
        {"id": "reference", "name": "Reference", "color": "#E4572E",
         "dashes": [2, 4], "arrow": "to", "width": 1.5},
    ]


def main():
    xlsx = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / DEFAULT_XLSX
    if not xlsx.exists():
        sys.exit(f"Workbook not found: {xlsx}")

    wb = openpyxl.load_workbook(xlsx, data_only=True)
    themes = build_themes(wb)
    items = build_items(find_item_sheet(wb))

    payload = {
        "meta": {
            "source": xlsx.name,
            "generator": "scripts/import_excel.py",
            "itemCount": len(items),
            "themeCount": len(themes),
        },
        "themes": themes,
        "relationshipTypes": default_relationship_types(),
        "items": items,
        "relationships": [],  # authored in-app; kept empty in the seed
    }

    data_dir = ROOT / "data"
    data_dir.mkdir(exist_ok=True)

    json_path = data_dir / "seed-data.json"
    json_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False))

    js_path = data_dir / "seed-data.js"
    js_path.write_text(
        "/* AUTO-GENERATED by scripts/import_excel.py - do not edit by hand. */\n"
        "window.DOC_TRACE_SEED = " +
        json.dumps(payload, indent=2, ensure_ascii=False) +
        ";\n"
    )

    print(f"Wrote {json_path.relative_to(ROOT)} and {js_path.relative_to(ROOT)}")
    print(f"  items:  {len(items)}")
    print(f"  themes: {len(themes)}  ({', '.join(t['id'] + '=' + t['name'] for t in themes)})")


if __name__ == "__main__":
    main()
