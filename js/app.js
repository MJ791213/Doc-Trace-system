/* Doc-Trace — QMS File Relationship system
 * Pure front-end app (no build step, works from file://).
 * State model:
 *   { themes:[{id,name,color}], relationshipTypes:[{id,name,color,dashes,arrow,width}],
 *     items:[{id,title,theme,type,order,phase,linkId}],
 *     relationships:[{id,from,to,type}] }
 */
(function () {
  "use strict";

  const STORAGE_KEY = "docTraceState_v2";
  const $ = (sel, root) => (root || document).querySelector(sel);

  // ---------------------------------------------------------------- state ----
  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

  function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { return migrate(JSON.parse(raw)); } catch (e) { console.warn("bad saved state", e); }
    }
    return seedState();
  }
  function seedState() {
    if (!window.DOC_TRACE_SEED) {
      return { themes: [], relationshipTypes: [], items: [], relationships: [] };
    }
    return migrate(deepClone(window.DOC_TRACE_SEED));
  }
  function migrate(s) {
    s.themes = s.themes || [];
    s.relationshipTypes = s.relationshipTypes || [];
    s.items = s.items || [];
    s.relationships = s.relationships || [];
    return s;
  }
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { console.warn("save failed", e); }
  }

  let state = loadState();

  // -------------------------------------------------------------- helpers ----
  const themeById = {}, typeById = {}, itemById = {};
  function reindex() {
    for (const k in themeById) delete themeById[k];
    for (const k in typeById) delete typeById[k];
    for (const k in itemById) delete itemById[k];
    state.themes.forEach(t => themeById[t.id] = t);
    state.relationshipTypes.forEach(t => typeById[t.id] = t);
    state.items.forEach(it => itemById[it.id] = it);
  }
  const themeColor = id => (themeById[id] && themeById[id].color) || "#9aa5b1";
  const themeName = id => (themeById[id] && themeById[id].name) || id || "(none)";
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function uid(prefix) {
    return prefix + "-" + Math.abs(Math.floor((performance.now() * 1000)) ).toString(36)
      + "-" + Math.floor(performance.now() % 1 * 1e6).toString(36) + "-" + (uid._n = (uid._n || 0) + 1);
  }
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }
  function shade(hex, pct) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "");
    if (!m) return hex;
    let [r, g, b] = [1, 2, 3].map(i => parseInt(m[i], 16));
    const f = v => Math.max(0, Math.min(255, Math.round(v + (pct < 0 ? v : 255 - v) * pct / 100)));
    const h = v => f(v).toString(16).padStart(2, "0");
    return "#" + h(r) + h(g) + h(b);
  }

  // line style <-> dashes
  function dashesToStyle(d) {
    if (!d) return "solid";
    if (Array.isArray(d) && d[0] <= 2) return "dotted";
    return "dashed";
  }
  function styleToDashes(style) {
    return style === "dashed" ? [6, 6] : style === "dotted" ? [2, 4] : false;
  }
  function arrowsSpec(arrow) {
    switch (arrow) {
      case "from": return { from: { enabled: true, scaleFactor: 0.7 } };
      case "both": return { to: { enabled: true, scaleFactor: 0.7 }, from: { enabled: true, scaleFactor: 0.7 } };
      case "none": return {};
      default: return { to: { enabled: true, scaleFactor: 0.7 } };
    }
  }

  // filter state
  const activeThemes = new Set(state.themes.map(t => t.id));
  const visibleTypes = new Set(state.relationshipTypes.map(t => t.id));
  let focusId = null;
  let searchText = "";

  // phase filter — collect unique phases; use "QMS" label for empty-string phase
  const ALL_PHASES = (function () {
    const s = new Set(); state.items.forEach(it => s.add(it.phase || "")); return Array.from(s).sort();
  })();
  const activePhases = new Set(ALL_PHASES);

  // order range filter
  const ORDER_VALS = state.items.map(it => it.order).filter(v => v != null && v !== "");
  const ORDER_MIN = ORDER_VALS.length ? Math.min.apply(null, ORDER_VALS) : 10;
  const ORDER_MAX = ORDER_VALS.length ? Math.max.apply(null, ORDER_VALS) : 170;
  let orderLo = ORDER_MIN;
  let orderHi = ORDER_MAX;

  // phase chip colors — chosen to avoid all 7 theme node colors
  const PHASE_COLORS = {
    "": "#708090",           // QMS — slate gray
    "Phase 1": "#E8845C",    // salmon/peach
    "Phase 2": "#8DB844",    // lime green
    "Phase 3": "#4AABB3",    // cyan
    "Phase 4": "#C75B9B",    // orchid/rose
    "Phase 5": "#7B6CB0",    // lavender
  };

  // ---------------------------------------------------------------- vis ------
  const nodes = new vis.DataSet();
  const edges = new vis.DataSet();
  let network = null;
  let physicsOn = true;
  let hierarchical = false;

  function baseOptions() {
    return {
      nodes: {
        shape: "dot", size: 13,
        font: { size: 13, face: "inherit", color: "#1f2733", strokeWidth: 3, strokeColor: "#ffffff" },
        borderWidth: 1.5,
      },
      edges: {
        smooth: { enabled: true, type: hierarchical ? "cubicBezier" : "dynamic" },
        selectionWidth: 2, hoverWidth: 0.5,
      },
      interaction: { hover: true, tooltipDelay: 150, multiselect: false, navigationButtons: false },
      physics: {
        enabled: physicsOn,
        barnesHut: { gravitationalConstant: -9000, springLength: 130, springConstant: 0.03, damping: 0.5, avoidOverlap: 0.2 },
        stabilization: { iterations: 220 },
      },
      layout: hierarchical
        ? { hierarchical: { enabled: true, direction: "LR", sortMethod: "directed", levelSeparation: 190, nodeSpacing: 90 } }
        : { hierarchical: { enabled: false } },
    };
  }

  function nodeObject(it) {
    const c = themeColor(it.theme);
    return {
      id: it.id,
      label: it.id,
      title: it.id + " — " + (it.title || "") + (it.type ? "\nType: " + it.type : "")
        + "\nTheme: " + themeName(it.theme) + (it.phase ? "\nPhase: " + it.phase : ""),
      color: {
        background: c, border: shade(c, -25),
        highlight: { background: shade(c, 18), border: "#1f2733" },
        hover: { background: shade(c, 12), border: shade(c, -30) },
      },
    };
  }
  function edgeObject(rel) {
    const t = typeById[rel.type] || { color: "#8894a5", dashes: false, arrow: "to", width: 2, name: rel.type };
    return {
      id: rel.id, from: rel.from, to: rel.to,
      color: { color: t.color, highlight: shade(t.color, -15), hover: t.color, opacity: 0.95 },
      dashes: t.dashes || false, width: t.width || 2,
      arrows: arrowsSpec(t.arrow),
      title: t.name + ": " + rel.from + " → " + rel.to,
    };
  }

  function neighborsOf(id) {
    const s = new Set();
    for (const r of state.relationships) {
      if (!visibleTypes.has(r.type)) continue;
      if (r.from === id) s.add(r.to);
      if (r.to === id) s.add(r.from);
    }
    return s;
  }

  function passesOrderFilter(it) {
    return it.order == null || it.order === "" || (it.order >= orderLo && it.order <= orderHi);
  }
  function computeVisibleItemIds() {
    let base = state.items.filter(it =>
      activeThemes.has(it.theme) && activePhases.has(it.phase || "") && passesOrderFilter(it));
    let ids = new Set(base.map(it => it.id));
    if (focusId && itemById[focusId]) {
      const keep = new Set([focusId]);
      neighborsOf(focusId).forEach(n => keep.add(n)); // neighbors shown regardless of theme filter
      ids = new Set([...ids].filter(x => keep.has(x)));
      keep.forEach(k => ids.add(k));
    }
    return ids;
  }

  function refreshGraph() {
    reindex();
    const visIds = computeVisibleItemIds();
    // nodes
    const nodeArr = state.items.filter(it => visIds.has(it.id)).map(nodeObject);
    nodes.clear(); nodes.add(nodeArr);
    // edges
    const edgeArr = state.relationships
      .filter(r => visibleTypes.has(r.type) && visIds.has(r.from) && visIds.has(r.to)
        && itemById[r.from] && itemById[r.to])
      .map(edgeObject);
    edges.clear(); edges.add(edgeArr);

    const nShown = nodeArr.length;
    const eShown = edgeArr.length;
    const parts = [];
    if (nShown < state.items.length) parts.push("Showing " + nShown + " of " + state.items.length + " files");
    else parts.push(state.items.length + " files");
    parts.push(eShown + " of " + state.relationships.length + " links");
    if (focusId) parts.push("focused on " + focusId);
    $("#counts").textContent = parts.join(" · ");
    updateCountsSidebar(visIds.size, edgeArr.length);
  }

  function initNetwork() {
    network = new vis.Network($("#graph"), { nodes, edges }, baseOptions());
    network.on("click", params => {
      if (params.nodes.length) { showNodeDetail(params.nodes[0]); highlightFileInList(params.nodes[0]); }
      else if (params.edges.length) { showEdgeDetail(params.edges[0]); }
      else { closeDetail(); }
    });
    network.on("doubleClick", params => {
      if (params.nodes.length) { focusId = params.nodes[0]; refreshGraph(); showNodeDetail(focusId); toast("Focused on " + focusId); }
    });
  }

  // ----------------------------------------------------------- sidebar UI ----
  function renderThemeChips() {
    const host = $("#themeChips"); host.innerHTML = "";
    state.themes.forEach(t => {
      const el = document.createElement("div");
      el.className = "chip" + (activeThemes.has(t.id) ? "" : " off");
      el.innerHTML = '<span class="dot" style="background:' + t.color + '"></span>'
        + esc(t.id) + " · " + esc(t.name);
      el.title = "Show/hide theme";
      el.onclick = () => {
        if (activeThemes.has(t.id)) activeThemes.delete(t.id); else activeThemes.add(t.id);
        el.classList.toggle("off"); refreshGraph(); renderFileList();
      };
      host.appendChild(el);
    });
  }
  function renderRTypeList() {
    const host = $("#rtypeList"); host.innerHTML = "";
    state.relationshipTypes.forEach(t => {
      const row = document.createElement("div");
      row.className = "rtype-row" + (visibleTypes.has(t.id) ? "" : " off");
      const border = t.dashes ? (dashesToStyle(t.dashes) === "dotted" ? "dotted" : "dashed") : "solid";
      row.innerHTML = '<span class="swatch" style="border-top:3px ' + border + ' ' + t.color + '"></span>'
        + '<span>' + esc(t.name) + "</span>";
      row.title = "Show/hide these relationships";
      row.onclick = () => {
        if (visibleTypes.has(t.id)) visibleTypes.delete(t.id); else visibleTypes.add(t.id);
        row.classList.toggle("off"); refreshGraph();
      };
      host.appendChild(row);
    });
  }

  function renderPhaseChips() {
    const host = $("#phaseChips"); host.innerHTML = "";
    ALL_PHASES.forEach(p => {
      const el = document.createElement("div");
      el.className = "chip phase-chip" + (activePhases.has(p) ? "" : " off");
      const label = p || "QMS";
      el.innerHTML = '<span class="dot" style="background:' + (PHASE_COLORS[p] || '#708090') + '"></span>' + esc(label);
      el.title = "Show/hide " + label;
      el.onclick = () => {
        if (activePhases.has(p)) activePhases.delete(p); else activePhases.add(p);
        el.classList.toggle("off"); refreshGraph(); renderFileList();
      };
      host.appendChild(el);
    });
  }

  function renderOrderRange() {
    const lo = $("#orderMin"), hi = $("#orderMax"), fill = $("#orderFill"), readout = $("#orderReadout");
    lo.min = hi.min = ORDER_MIN; lo.max = hi.max = ORDER_MAX;
    lo.value = orderLo; hi.value = orderHi;
    function update() {
      let a = parseInt(lo.value, 10), b = parseInt(hi.value, 10);
      if (a > b) { const t = a; a = b; b = t; }
      orderLo = a; orderHi = b;
      const range = ORDER_MAX - ORDER_MIN || 1;
      const pctL = ((a - ORDER_MIN) / range) * 100;
      const pctR = ((b - ORDER_MIN) / range) * 100;
      fill.style.left = pctL + "%"; fill.style.width = (pctR - pctL) + "%";
      readout.textContent = a + " – " + b;
      refreshGraph(); renderFileList();
    }
    lo.oninput = update; hi.oninput = update;
    update();
  }

  function matchesSearch(it) {
    if (!searchText) return true;
    const q = searchText.toLowerCase();
    return it.id.toLowerCase().includes(q) || (it.title || "").toLowerCase().includes(q);
  }
  function renderFileList() {
    const host = $("#fileList"); host.innerHTML = "";
    const list = state.items
      .filter(it => activeThemes.has(it.theme) && activePhases.has(it.phase || "") && passesOrderFilter(it) && matchesSearch(it))
      .sort((a, b) => a.id.localeCompare(b.id));
    $("#fileCount").textContent = list.length + (list.length === state.items.length ? "" : " / " + state.items.length);
    const frag = document.createDocumentFragment();
    list.forEach(it => {
      const el = document.createElement("div");
      el.className = "file-item" + (focusId === it.id ? " active" : "");
      el.dataset.id = it.id;
      el.innerHTML = '<span class="fdot" style="background:' + themeColor(it.theme) + '"></span>'
        + '<span><span class="fid">' + esc(it.id) + '</span><br>'
        + '<span class="ftitle">' + esc(it.title || "") + "</span></span>";
      el.onclick = () => { selectFile(it.id); };
      frag.appendChild(el);
    });
    host.appendChild(frag);
  }
  function highlightFileInList(id) {
    $$("#fileList .file-item").forEach(e => e.classList.toggle("active", e.dataset.id === id));
    const el = $('#fileList .file-item[data-id="' + cssEsc(id) + '"]');
    if (el) el.scrollIntoView({ block: "nearest" });
  }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function cssEsc(s) { return String(s).replace(/["\\]/g, "\\$&"); }

  function selectFile(id) {
    if (!itemById[id]) return;
    if (network) {
      try { network.selectNodes([id]); network.focus(id, { scale: 1.0, animation: { duration: 400 } }); }
      catch (e) {/* node may be filtered out */}
    }
    showNodeDetail(id);
    highlightFileInList(id);
  }

  function updateCountsSidebar(nShown, eShown) {
    // reflected in header counts already; keep hook for future
  }

  function renderLegend() {
    const host = $("#legend"); host.innerHTML = "";
    let html = "<h4>Themes</h4>";
    state.themes.forEach(t => {
      html += '<div class="lg"><span class="dot" style="background:' + t.color + '"></span>' + esc(t.name) + "</div>";
    });
    html += "<h4>Relationships</h4>";
    state.relationshipTypes.forEach(t => {
      const border = t.dashes ? (dashesToStyle(t.dashes) === "dotted" ? "dotted" : "dashed") : "solid";
      const ar = t.arrow === "none" ? "" : (t.arrow === "from" ? "◄ " : t.arrow === "both" ? "◄► " : "► ");
      html += '<div class="lg"><span class="ln" style="border-top:3px ' + border + ' ' + t.color + '"></span>'
        + esc(t.name) + ' <span class="stat">' + ar + "</span></div>";
    });
    host.innerHTML = html;
  }

  // ------------------------------------------------------------ detail -------
  function relCategoriesFor(id) {
    // group relationships touching id by relationship type
    const groups = {};
    state.relationships.forEach(r => {
      if (r.from !== id && r.to !== id) return;
      (groups[r.type] = groups[r.type] || []).push(r);
    });
    return groups;
  }
  function showNodeDetail(id) {
    const it = itemById[id]; if (!it) return;
    const d = $("#detail"); d.classList.add("open");
    const c = themeColor(it.theme);
    $("#detailHead").innerHTML =
      '<span class="badge" style="background:' + c + '">' + esc(themeName(it.theme)) + "</span>"
      + '<h2 style="margin:8px 0 2px;font-size:18px">' + esc(it.id) + "</h2>"
      + '<div style="color:var(--muted)">' + esc(it.title || "") + "</div>";

    let body = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'
      + '<button class="small" data-act="editFile">Edit file</button>'
      + '<button class="small" data-act="focus">' + (focusId === id ? "Show all" : "Focus") + "</button>"
      + '<button class="small danger" data-act="delFile">Delete</button></div>';

    body += metaRow("Type", it.type) + metaRow("Theme", themeName(it.theme))
      + metaRow("DHF Phase", it.phase) + metaRow("Order", it.order) + metaRow("Link ID", it.linkId);

    const groups = relCategoriesFor(id);
    body += '<div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center">'
      + '<strong>Relationships</strong>'
      + '<button class="small primary" data-act="addRelHere">+ Add</button></div>';

    if (!Object.keys(groups).length) {
      body += '<div class="stat" style="margin-top:8px">No relationships yet. Use “+ Add”.</div>';
    }
    state.relationshipTypes.forEach(t => {
      const rels = groups[t.id]; if (!rels || !rels.length) return;
      const border = t.dashes ? (dashesToStyle(t.dashes) === "dotted" ? "dotted" : "dashed") : "solid";
      body += '<div class="rel-group"><h4><span class="ln" style="border-top:3px ' + border + " " + t.color + '"></span>'
        + esc(t.name) + ' <span class="stat">(' + rels.length + ")</span></h4>";

      var downstream = rels.filter(function(r) { return r.from === id; });
      var upstream   = rels.filter(function(r) { return r.to === id; });
      var hasBoth = downstream.length > 0 && upstream.length > 0;

      function relLine(r, arrow) {
        var otherId = arrow === "→" ? r.to : r.from;
        var other = itemById[otherId] || { id: otherId, title: "(missing)" };
        return '<div class="rel-line"><div class="rl-main" data-goto="' + esc(otherId) + '">'
          + '<span class="rl-id">' + arrow + " " + esc(otherId) + "</span>"
          + '<div class="rl-title">' + esc(other.title || "") + "</div></div>"
          + '<div style="display:flex;gap:4px"><button class="small" data-editrel="' + esc(r.id) + '">Edit</button>'
          + '<button class="small danger" data-delrel="' + esc(r.id) + '">✕</button></div></div>';
      }

      if (hasBoth) {
        if (downstream.length) {
          body += '<div class="rel-sub"><span class="rel-sub-label">Downstream → (' + downstream.length + ')</span>';
          downstream.forEach(function(r) { body += relLine(r, "→"); });
          body += '</div>';
        }
        if (upstream.length) {
          body += '<div class="rel-sub"><span class="rel-sub-label">Upstream ← (' + upstream.length + ')</span>';
          upstream.forEach(function(r) { body += relLine(r, "←"); });
          body += '</div>';
        }
      } else {
        rels.forEach(function(r) {
          var arrow = r.from === id ? "→" : "←";
          body += relLine(r, arrow);
        });
      }

      body += "</div>";
    });
    // relationships of unknown type
    Object.keys(groups).filter(tp => !typeById[tp]).forEach(tp => {
      body += '<div class="rel-group"><h4>' + esc(tp) + " (unknown type)</h4>";
      groups[tp].forEach(r => {
        const otherId = r.from === id ? r.to : r.from;
        body += '<div class="rel-line"><div class="rl-main" data-goto="' + esc(otherId) + '">' + esc(otherId)
          + '</div><button class="small danger" data-delrel="' + esc(r.id) + '">✕</button></div>';
      });
      body += "</div>";
    });

    const bodyEl = $("#detailBody"); bodyEl.innerHTML = body;
    bodyEl.querySelector('[data-act="editFile"]').onclick = () => openFileModal(it);
    bodyEl.querySelector('[data-act="delFile"]').onclick = () => deleteFile(id);
    bodyEl.querySelector('[data-act="focus"]').onclick = () => {
      focusId = (focusId === id ? null : id); refreshGraph(); renderFileList(); showNodeDetail(id);
    };
    bodyEl.querySelector('[data-act="addRelHere"]').onclick = () => openRelModal(null, id);
    bodyEl.querySelectorAll("[data-goto]").forEach(e => e.onclick = () => selectFile(e.dataset.goto));
    bodyEl.querySelectorAll("[data-editrel]").forEach(e => e.onclick = () => openRelModal(relById(e.dataset.editrel)));
    bodyEl.querySelectorAll("[data-delrel]").forEach(e => e.onclick = () => deleteRel(e.dataset.delrel, id));
  }
  function metaRow(k, v) {
    if (v == null || v === "") return "";
    return '<div class="meta-row"><span class="k">' + esc(k) + '</span><span>' + esc(v) + "</span></div>";
  }
  function showEdgeDetail(edgeId) {
    const r = relById(edgeId); if (!r) return;
    const t = typeById[r.type] || { name: r.type, color: "#888" };
    const d = $("#detail"); d.classList.add("open");
    $("#detailHead").innerHTML = '<span class="badge" style="background:' + (t.color || "#888") + '">' + esc(t.name) + "</span>"
      + '<h2 style="margin:8px 0 2px;font-size:16px">Relationship</h2>';
    const from = itemById[r.from] || { title: "" }, to = itemById[r.to] || { title: "" };
    $("#detailBody").innerHTML =
      metaRow("From", r.from + " — " + (from.title || "")) +
      metaRow("To", r.to + " — " + (to.title || "")) +
      metaRow("Type", t.name) +
      '<div style="display:flex;gap:6px;margin-top:12px">'
      + '<button class="small" data-e="edit">Edit</button>'
      + '<button class="small danger" data-e="del">Delete</button></div>';
    $("#detailBody").querySelector('[data-e="edit"]').onclick = () => openRelModal(r);
    $("#detailBody").querySelector('[data-e="del"]').onclick = () => deleteRel(r.id);
  }
  function closeDetail() { $("#detail").classList.remove("open"); if (network) network.unselectAll(); }
  function relById(id) { return state.relationships.find(r => r.id === id); }

  // -------------------------------------------------------------- modals -----
  function openModal(html) {
    $("#modalHost").innerHTML = html;
    $("#overlay").classList.add("open");
  }
  function closeModal() { $("#overlay").classList.remove("open"); $("#modalHost").innerHTML = ""; }
  $("#overlay").addEventListener("mousedown", e => { if (e.target.id === "overlay") closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

  function themeOptions(sel) {
    return state.themes.map(t => '<option value="' + esc(t.id) + '"' + (t.id === sel ? " selected" : "") + ">"
      + esc(t.id) + " · " + esc(t.name) + "</option>").join("");
  }
  function typeOptions(sel) {
    return state.relationshipTypes.map(t => '<option value="' + esc(t.id) + '"' + (t.id === sel ? " selected" : "") + ">"
      + esc(t.name) + "</option>").join("");
  }
  function itemDatalist() {
    return '<datalist id="itemsDL">' + state.items.map(it =>
      '<option value="' + esc(it.id) + '">' + esc(it.title || "") + "</option>").join("") + "</datalist>";
  }

  // ---- File modal ----
  function openFileModal(item) {
    const isNew = !item;
    const it = item || { id: "", title: "", theme: state.themes[0] && state.themes[0].id, type: "", order: "", phase: "", linkId: "" };
    openModal(
      '<div class="modal"><h2>' + (isNew ? "Add file" : "Edit file " + esc(it.id)) + "</h2>"
      + '<div class="mbody">'
      + '<div class="row2">'
      + field("System ID", '<input id="f_id" value="' + esc(it.id) + '"' + (isNew ? "" : " readonly") + ' placeholder="e.g. B-0012">')
      + field("Theme", '<select id="f_theme">' + themeOptions(it.theme) + "</select>")
      + "</div>"
      + field("Title / Procedure name", '<input id="f_title" value="' + esc(it.title) + '">')
      + '<div class="row2">'
      + field("Type", '<input id="f_type" value="' + esc(it.type) + '" placeholder="SOP, WI, Design…">')
      + field("DHF Phase", '<input id="f_phase" value="' + esc(it.phase) + '">')
      + "</div>"
      + '<div class="row2">'
      + field("Order", '<input id="f_order" value="' + esc(it.order) + '">')
      + field("Link ID", '<input id="f_link" value="' + esc(it.linkId) + '">')
      + "</div>"
      + (isNew ? "" : '<div class="hint">System ID is the key other files link to and cannot be changed here. Delete &amp; re-add to rename.</div>')
      + "</div>"
      + '<div class="mfoot"><button data-m="cancel">Cancel</button>'
      + '<button class="primary" data-m="save">' + (isNew ? "Add file" : "Save") + "</button></div></div>"
    );
    $("#modalHost [data-m=cancel]").onclick = closeModal;
    $("#modalHost [data-m=save]").onclick = () => {
      const id = $("#f_id").value.trim();
      if (!id) return toast("System ID is required");
      if (isNew && itemById[id]) return toast("A file with that System ID already exists");
      const rec = {
        id, title: $("#f_title").value.trim(), theme: $("#f_theme").value,
        type: $("#f_type").value.trim(), phase: $("#f_phase").value.trim(),
        order: parseMaybeNum($("#f_order").value), linkId: parseMaybeNum($("#f_link").value),
      };
      if (isNew) state.items.push(rec);
      else Object.assign(itemById[id], rec);
      commit(); activeThemes.add(rec.theme); renderThemeChips(); renderFileList(); refreshGraph();
      closeModal(); selectFile(id); toast(isNew ? "File added" : "File saved");
    };
  }
  function parseMaybeNum(v) {
    v = (v == null ? "" : String(v)).trim(); if (v === "") return null;
    const n = Number(v); return Number.isFinite(n) && String(n) === v ? n : v;
  }
  function field(label, inner) {
    return '<label class="field"><span>' + esc(label) + "</span>" + inner + "</label>";
  }

  function deleteFile(id) {
    const it = itemById[id]; if (!it) return;
    const links = state.relationships.filter(r => r.from === id || r.to === id).length;
    if (!confirm('Delete file "' + id + '"' + (links ? " and its " + links + " relationship(s)" : "") + "?")) return;
    state.items = state.items.filter(x => x.id !== id);
    state.relationships = state.relationships.filter(r => r.from !== id && r.to !== id);
    if (focusId === id) focusId = null;
    commit(); renderFileList(); refreshGraph(); closeDetail(); toast("File deleted");
  }

  // ---- Relationship modal ----
  function openRelModal(rel, presetFrom) {
    const isNew = !rel;
    const r = rel || { id: null, from: presetFrom || "", to: "", type: state.relationshipTypes[0] && state.relationshipTypes[0].id };
    openModal(
      '<div class="modal"><h2>' + (isNew ? "Add relationship" : "Edit relationship") + "</h2>"
      + '<div class="mbody">' + itemDatalist()
      + field("From (source / upstream)", '<input id="r_from" list="itemsDL" value="' + esc(r.from) + '" placeholder="System ID">')
      + field("To (target / downstream)", '<input id="r_to" list="itemsDL" value="' + esc(r.to) + '" placeholder="System ID">')
      + field("Relationship type", '<select id="r_type">' + typeOptions(r.type) + "</select>")
      + '<div class="hint">Arrow direction &amp; styling come from the relationship type (edit them via “Relationship types”). '
      + "A file can link to many others; add one relationship per pair.</div>"
      + "</div>"
      + '<div class="mfoot"><button data-m="cancel">Cancel</button>'
      + '<button class="primary" data-m="save">' + (isNew ? "Add" : "Save") + "</button></div></div>"
    );
    $("#modalHost [data-m=cancel]").onclick = closeModal;
    $("#modalHost [data-m=save]").onclick = () => {
      const from = $("#r_from").value.trim(), to = $("#r_to").value.trim(), type = $("#r_type").value;
      if (!from || !to) return toast("Both From and To are required");
      if (from === to) return toast("From and To must be different files");
      if (!itemById[from]) return toast("Unknown System ID: " + from);
      if (!itemById[to]) return toast("Unknown System ID: " + to);
      const dup = state.relationships.find(x => x.from === from && x.to === to && x.type === type && x.id !== (r.id));
      if (dup) return toast("That relationship already exists");
      if (isNew) state.relationships.push({ id: uid("rel"), from, to, type });
      else Object.assign(r, { from, to, type });
      commit(); refreshGraph();
      closeModal();
      const focusNode = presetFrom || from;
      if (itemById[focusNode]) showNodeDetail(focusNode);
      toast(isNew ? "Relationship added" : "Relationship saved");
    };
  }
  function deleteRel(id, reopenNode) {
    const r = relById(id); if (!r) return;
    state.relationships = state.relationships.filter(x => x.id !== id);
    commit(); refreshGraph();
    if (reopenNode && itemById[reopenNode]) showNodeDetail(reopenNode); else closeDetail();
    toast("Relationship removed");
  }

  // ---- Relationship types modal ----
  function openTypesModal() {
    const rows = state.relationshipTypes.map(t => typeEditRow(t)).join("");
    openModal(
      '<div class="modal wide"><h2>Relationship types</h2>'
      + '<div class="mbody"><div class="hint">Define how each relationship looks. These drive edge colour, line style and arrows across the graph and legend.</div>'
      + '<div class="type-edit-row" style="font-weight:600;color:var(--muted);font-size:11px">'
      + "<span>Name</span><span>Colour</span><span>Line</span><span>Arrow</span><span></span></div>"
      + '<div id="typeRows">' + rows + "</div>"
      + '<button class="small" id="addTypeBtn" style="margin-top:6px">+ Add type</button>'
      + "</div>"
      + '<div class="mfoot"><button data-m="cancel">Cancel</button>'
      + '<button class="primary" data-m="save">Save types</button></div></div>'
    );
    $("#addTypeBtn").onclick = () => {
      const host = $("#typeRows");
      const t = { id: uid("type"), name: "New type", color: "#3A6EA5", dashes: false, arrow: "to", width: 2 };
      host.insertAdjacentHTML("beforeend", typeEditRow(t));
    };
    $("#modalHost [data-m=cancel]").onclick = closeModal;
    $("#modalHost [data-m=save]").onclick = () => {
      const rowsEls = $$("#typeRows .type-edit-row");
      const next = [];
      for (const el of rowsEls) {
        const id = el.dataset.id;
        const name = $(".te_name", el).value.trim() || id;
        const color = $(".te_color", el).value;
        const style = $(".te_style", el).value;
        const arrow = $(".te_arrow", el).value;
        const width = parseFloat($(".te_width", el).value) || 2;
        next.push({ id, name, color, dashes: styleToDashes(style), arrow, width });
      }
      const usedMissing = state.relationships.filter(r => !next.find(t => t.id === r.type));
      if (usedMissing.length && !confirm(usedMissing.length + " relationship(s) use a type you removed. Keep them (they'll show as ‘unknown’) ?")) return;
      state.relationshipTypes = next;
      // sync visibility set
      visibleTypes.clear(); next.forEach(t => visibleTypes.add(t.id));
      commit(); renderRTypeList(); renderLegend(); refreshGraph(); closeModal(); toast("Relationship types saved");
    };
    // row delete buttons are handled by the delegated listener below.
  }
  function typeEditRow(t) {
    const style = dashesToStyle(t.dashes);
    const opt = (v, cur, label) => '<option value="' + v + '"' + (v === cur ? " selected" : "") + ">" + label + "</option>";
    return '<div class="type-edit-row" data-id="' + esc(t.id) + '">'
      + '<label class="field mini" style="margin:0"><span>Name</span><input class="te_name" value="' + esc(t.name) + '"></label>'
      + '<label class="field mini" style="margin:0"><span>Colour</span><input class="te_color" type="color" value="' + esc(t.color) + '" style="padding:2px;height:34px"></label>'
      + '<label class="field mini" style="margin:0"><span>Line</span><select class="te_style">'
        + opt("solid", style, "Solid") + opt("dashed", style, "Dashed") + opt("dotted", style, "Dotted") + "</select></label>"
      + '<label class="field mini" style="margin:0"><span>Arrow</span><select class="te_arrow">'
        + opt("to", t.arrow, "→ to") + opt("from", t.arrow, "← from") + opt("both", t.arrow, "↔ both") + opt("none", t.arrow, "none") + "</select></label>"
      + '<div style="display:flex;gap:4px;align-items:center">'
        + '<label class="field mini" style="margin:0;width:56px"><span>Width</span><input class="te_width" type="number" min="1" max="8" step="0.5" value="' + (t.width || 2) + '"></label>'
        + '<button class="small danger te_del" title="Remove type">✕</button></div>'
      + "</div>";
  }
  // delegate delete for dynamically added rows
  document.addEventListener("click", e => {
    if (e.target && e.target.classList && e.target.classList.contains("te_del")) {
      e.preventDefault(); const row = e.target.closest(".type-edit-row"); if (row) row.remove();
    }
  });

  // ------------------------------------------------------ import / export ----
  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    download(blob, "doc-trace-" + stamp() + ".json");
    toast("Exported JSON");
  }
  function exportItemsCSV() {
    const cols = ["id", "title", "theme", "type", "order", "phase", "linkId"];
    const head = ["System ID", "Title", "Theme", "Type", "Order", "DHF Phase", "Link ID"];
    const rows = [head.join(",")].concat(state.items.map(it =>
      cols.map(c => csvCell(it[c])).join(",")));
    download(new Blob([rows.join("\n")], { type: "text/csv" }), "doc-trace-items-" + stamp() + ".csv");
    toast("Exported items CSV");
  }
  function exportRelsCSV() {
    const rows = [["From", "To", "Type"].join(",")].concat(state.relationships.map(r =>
      [csvCell(r.from), csvCell(r.to), csvCell((typeById[r.type] || {}).name || r.type)].join(",")));
    download(new Blob([rows.join("\n")], { type: "text/csv" }), "doc-trace-relationships-" + stamp() + ".csv");
    toast("Exported relationships CSV");
  }
  function csvCell(v) {
    v = v == null ? "" : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function stamp() {
    const d = new Date();
    const p = n => String(n).padStart(2, "0");
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 100);
  }

  function openImportModal() {
    openModal(
      '<div class="modal"><h2>Import / Export</h2><div class="mbody">'
      + '<label class="field"><span>Import full workspace (JSON) — replaces everything</span>'
      + '<input id="imp_json" type="file" accept=".json,application/json"></label>'
      + '<label class="field"><span>Merge / update files from CSV — matches on System ID</span>'
      + '<input id="imp_csv" type="file" accept=".csv,text/csv"></label>'
      + '<div class="hint">CSV columns: System ID, Title, Theme[, Type, Order, DHF Phase, Link ID]. '
      + "Existing IDs are updated; new IDs are added. Relationships are untouched.</div>"
      + '<div style="border-top:1px solid var(--border);margin:6px 0 12px"></div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
      + '<button id="exp_json">Export JSON</button>'
      + '<button id="exp_items">Export items CSV</button>'
      + '<button id="exp_rels">Export relationships CSV</button></div>'
      + "</div><div class=\"mfoot\"><button data-m=\"cancel\">Close</button></div></div>"
    );
    $("#modalHost [data-m=cancel]").onclick = closeModal;
    $("#exp_json").onclick = exportJSON;
    $("#exp_items").onclick = exportItemsCSV;
    $("#exp_rels").onclick = exportRelsCSV;
    $("#imp_json").onchange = e => readFile(e.target.files[0], importJSON);
    $("#imp_csv").onchange = e => readFile(e.target.files[0], importCSV);
  }
  function readFile(file, cb) {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => cb(fr.result);
    fr.readAsText(file);
  }
  function importJSON(text) {
    let obj; try { obj = JSON.parse(text); } catch (e) { return toast("Invalid JSON file"); }
    if (!obj || !Array.isArray(obj.items)) return toast("JSON missing an items array");
    state = migrate(obj);
    activeThemes.clear(); state.themes.forEach(t => activeThemes.add(t.id));
    visibleTypes.clear(); state.relationshipTypes.forEach(t => visibleTypes.add(t.id));
    activePhases.clear(); state.items.forEach(it => activePhases.add(it.phase || ""));
    orderLo = ORDER_MIN; orderHi = ORDER_MAX;
    focusId = null;
    commit(); fullRender(); closeModal(); toast("Workspace imported");
  }
  function importCSV(text) {
    const rows = parseCSV(text);
    if (!rows.length) return toast("Empty CSV");
    const header = rows[0].map(h => h.trim().toLowerCase());
    const idx = names => { for (const n of names) { const i = header.indexOf(n); if (i >= 0) return i; } return -1; };
    const iId = idx(["system id", "id"]);
    const iTitle = idx(["title", "required procedure name(s)", "name"]);
    const iTheme = idx(["theme"]);
    const iType = idx(["type"]);
    const iOrder = idx(["order", "order (using qms list)"]);
    const iPhase = idx(["dhf phase", "phase"]);
    const iLink = idx(["link id", "link id to product for template", "link id to product for tempalte"]);
    if (iId < 0) return toast("CSV needs a 'System ID' column");
    let added = 0, updated = 0;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r]; const id = (row[iId] || "").trim(); if (!id) continue;
      const theme = iTheme >= 0 && row[iTheme] ? row[iTheme].trim() : (id.includes("-") ? id.split("-")[0] : id[0]);
      const rec = { id, theme };
      if (iTitle >= 0) rec.title = (row[iTitle] || "").trim();
      if (iType >= 0) rec.type = (row[iType] || "").trim();
      if (iOrder >= 0) rec.order = parseMaybeNum(row[iOrder]);
      if (iPhase >= 0) rec.phase = (row[iPhase] || "").trim();
      if (iLink >= 0) rec.linkId = parseMaybeNum(row[iLink]);
      if (itemById[id]) { Object.assign(itemById[id], rec); updated++; }
      else { state.items.push(Object.assign({ title: "", type: "", order: null, phase: "", linkId: null }, rec)); added++; }
      if (!themeById[theme]) {
        const color = ["#2E7CE4", "#E4572E", "#17A398", "#B5179E", "#F1A208", "#6A4C93", "#5C946E", "#D64550"][state.themes.length % 8];
        state.themes.push({ id: theme, name: theme, color }); activeThemes.add(theme); reindex();
      }
    }
    commit(); fullRender(); closeModal(); toast("Imported CSV — " + added + " added, " + updated + " updated");
  }
  function parseCSV(text) {
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cur); cur = ""; if (row.some(c => c !== "")) rows.push(row); row = [];
      } else cur += ch;
    }
    if (cur !== "" || row.length) { row.push(cur); if (row.some(c => c !== "")) rows.push(row); }
    return rows;
  }

  function resetAll() {
    if (!confirm("Discard all local changes and reload the original Excel seed data? This cannot be undone.")) return;
    localStorage.removeItem(STORAGE_KEY);
    state = seedState();
    activeThemes.clear(); state.themes.forEach(t => activeThemes.add(t.id));
    visibleTypes.clear(); state.relationshipTypes.forEach(t => visibleTypes.add(t.id));
    activePhases.clear(); state.items.forEach(it => activePhases.add(it.phase || ""));
    orderLo = ORDER_MIN; orderHi = ORDER_MAX;
    focusId = null; commit(); fullRender(); toast("Reset to seed data");
  }

  // -------------------------------------------------------------- glue -------
  function commit() { reindex(); saveState(); }
  function fullRender() {
    reindex(); renderThemeChips(); renderPhaseChips(); renderOrderRange(); renderRTypeList(); renderLegend(); renderFileList(); refreshGraph();
  }

  function setPhysics(on) {
    physicsOn = on; $("#btnPhysics").textContent = "Physics: " + (on ? "On" : "Off");
    if (network) network.setOptions({ physics: { enabled: on } });
  }
  function setHierarchical(on) {
    hierarchical = on; $("#btnLayout").textContent = "Layout: " + (on ? "Tree" : "Free");
    if (on) setPhysics(false);
    if (network) { network.setOptions(baseOptions()); network.stabilize && network.stabilize(); refreshGraph(); network.fit(); }
  }

  function wireTopbar() {
    $("#btnAddFile").onclick = () => openFileModal(null);
    $("#btnAddRel").onclick = () => openRelModal(null);
    $("#btnTypes").onclick = openTypesModal;
    $("#btnImport").onclick = openImportModal;
    $("#btnExport").onclick = exportJSON;
    $("#btnReset").onclick = resetAll;
    $("#btnFit").onclick = () => network && network.fit({ animation: { duration: 400 } });
    $("#btnPhysics").onclick = () => setPhysics(!physicsOn);
    $("#btnLayout").onclick = () => setHierarchical(!hierarchical);
    $("#detailClose").onclick = closeDetail;
    $("#btnAllThemes").onclick = () => {
      const allOn = activeThemes.size === state.themes.length;
      activeThemes.clear(); if (!allOn) state.themes.forEach(t => activeThemes.add(t.id));
      renderThemeChips(); renderFileList(); refreshGraph();
    };
    $("#btnAllPhases").onclick = () => {
      const allOn = activePhases.size === ALL_PHASES.length;
      activePhases.clear(); if (!allOn) ALL_PHASES.forEach(p => activePhases.add(p));
      renderPhaseChips(); renderFileList(); refreshGraph();
    };
    const search = $("#search");
    search.addEventListener("input", () => { searchText = search.value.trim(); renderFileList(); });
    search.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        const first = state.items.filter(it => activeThemes.has(it.theme) && matchesSearch(it)).sort((a, b) => a.id.localeCompare(b.id))[0];
        if (first) selectFile(first.id);
      }
    });
  }

  // ------------------------------------------------------------- boot --------
  function boot() {
    reindex();
    initNetwork();
    wireTopbar();
    fullRender();
    if (network) network.once("stabilizationIterationsDone", () => network.fit());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  // expose a little for debugging / console tinkering
  window.DocTrace = { get state() { return state; }, refreshGraph, exportJSON };
})();
