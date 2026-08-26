/**
 * SOP & Standards Reference Traceability – Application
 *
 * Standalone vis.js network app for viewing and managing cross-references
 * between SOPs, work instructions, standards, and other quality-system
 * documents. Full CRUD via in-browser modals; state persisted to localStorage.
 */
(function () {
  "use strict";

  /* ================================================================== */
  /*  Constants & helpers                                                */
  /* ================================================================== */
  var STORAGE_KEY = "sopTraceState_v1";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };

  function esc(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
  function uid() { return "id-" + Math.random().toString(36).slice(2, 10) + "-" + Date.now().toString(36); }

  /** Darken (neg) or lighten (pos) a hex colour by `pct` percent. */
  function shade(hex, pct) {
    hex = hex.replace("#", "");
    var r = parseInt(hex.substring(0, 2), 16);
    var g = parseInt(hex.substring(2, 4), 16);
    var b = parseInt(hex.substring(4, 6), 16);
    r = Math.min(255, Math.max(0, Math.round(r + (pct / 100) * 255)));
    g = Math.min(255, Math.max(0, Math.round(g + (pct / 100) * 255)));
    b = Math.min(255, Math.max(0, Math.round(b + (pct / 100) * 255)));
    return "#" + [r, g, b].map(function (c) { return c.toString(16).padStart(2, "0"); }).join("");
  }

  /* ================================================================== */
  /*  State                                                              */
  /* ================================================================== */
  var state; // { documentTypes, documents }
  var typeById = {};   // id → type record
  var docById  = {};   // id → document record

  function loadState() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    if (raw) {
      try { state = JSON.parse(raw); } catch (e) { raw = null; }
    }
    if (!raw) {
      var seed = window.SOP_TRACE_SEED;
      state = {
        documentTypes: JSON.parse(JSON.stringify(seed.documentTypes)),
        documents:     JSON.parse(JSON.stringify(seed.documents))
      };
    }
    rebuildIndexes();
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function rebuildIndexes() {
    typeById = {};
    state.documentTypes.forEach(function (t) { typeById[t.id] = t; });
    docById = {};
    state.documents.forEach(function (d) { docById[d.id] = d; });
  }

  /* ================================================================== */
  /*  Edge derivation                                                    */
  /* ================================================================== */
  function deriveEdges() {
    var edges = [];
    var counter = 0;
    state.documents.forEach(function (doc) {
      if (!doc.references || !doc.references.length) return;
      doc.references.forEach(function (refId) {
        if (!docById[refId]) return;
        edges.push({ id: "edge-" + (++counter), from: doc.id, to: refId });
      });
    });
    return edges;
  }

  /* ================================================================== */
  /*  vis.js graph                                                       */
  /* ================================================================== */
  var visNodes, visEdges, network;
  var allEdges = [];

  // Filter state
  var hiddenTypes = {};  // typeId → true if hidden
  var searchText = "";
  var focusId = null;

  function typeColor(doc) {
    var t = typeById[doc.type];
    return t ? t.color : "#999999";
  }

  function buildVisNode(doc) {
    var color = typeColor(doc);
    var hasRefs = doc.references && doc.references.length > 0;
    return {
      id:    doc.id,
      label: doc.id,
      title: doc.title + "\n[" + (typeById[doc.type] ? typeById[doc.type].name : doc.type) + "]",
      shape: "dot",
      size:  hasRefs ? 18 : 12,
      color: {
        background: color,
        border:     shade(color, -20),
        highlight:  { background: shade(color, 15), border: "#1f2733" },
        hover:      { background: shade(color, 10), border: shade(color, -25) }
      },
      font: { size: hasRefs ? 14 : 12 }
    };
  }

  function buildVisEdge(edge) {
    return {
      id:    edge.id,
      from:  edge.from,
      to:    edge.to,
      arrows: { to: { enabled: true, scaleFactor: 0.7 } },
      color: { color: "#8894a5", highlight: "#556070", hover: "#8894a5", opacity: 0.8 },
      width: 1.5,
      smooth: { type: "dynamic" }
    };
  }

  function computeVisible() {
    var visible = new Set();
    state.documents.forEach(function (doc) {
      if (hiddenTypes[doc.type]) return;
      if (searchText) {
        var q = searchText.toLowerCase();
        var hay = (doc.id + " " + doc.title + " " + (doc.citation || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return;
      }
      visible.add(doc.id);
    });

    if (focusId && docById[focusId]) {
      var neighbours = new Set([focusId]);
      allEdges.forEach(function (e) {
        if (e.from === focusId) neighbours.add(e.to);
        if (e.to   === focusId) neighbours.add(e.from);
      });
      var pruned = new Set();
      visible.forEach(function (id) { if (neighbours.has(id)) pruned.add(id); });
      visible = pruned;
    }
    return visible;
  }

  function refreshGraph() {
    allEdges = deriveEdges();
    var visible = computeVisible();

    var nodeArr = [];
    state.documents.forEach(function (doc) {
      if (visible.has(doc.id)) nodeArr.push(buildVisNode(doc));
    });
    visNodes.clear();
    visNodes.add(nodeArr);

    var edgeArr = [];
    allEdges.forEach(function (e) {
      if (visible.has(e.from) && visible.has(e.to)) edgeArr.push(buildVisEdge(e));
    });
    visEdges.clear();
    visEdges.add(edgeArr);

    updateStats(nodeArr.length, edgeArr.length);
  }

  function initNetwork() {
    visNodes = new vis.DataSet();
    visEdges = new vis.DataSet();

    network = new vis.Network($("#graph"), { nodes: visNodes, edges: visEdges }, {
      nodes: {
        shape: "dot",
        font: { size: 13, face: "system-ui, sans-serif", color: "#1f2733", strokeWidth: 3, strokeColor: "#ffffff" },
        borderWidth: 1.5
      },
      edges: { smooth: { enabled: true, type: "dynamic" } },
      interaction: { hover: true, tooltipDelay: 200, navigationButtons: false, keyboard: false },
      physics: {
        enabled: true,
        barnesHut: { gravitationalConstant: -8000, springLength: 150, springConstant: 0.03, damping: 0.5, avoidOverlap: 0.2 },
        stabilization: { iterations: 200 }
      },
      layout: { hierarchical: { enabled: false } }
    });

    network.on("click", function (p) {
      if (p.nodes.length) showDetail(p.nodes[0]);
      else closeDetail();
    });

    network.on("doubleClick", function (p) {
      if (p.nodes.length) toggleFocus(p.nodes[0]);
    });

    network.once("stabilizationIterationsDone", function () { network.fit(); });
  }

  /* ================================================================== */
  /*  Stats bar                                                          */
  /* ================================================================== */
  function updateStats(nodeCount, edgeCount) {
    var total = state.documents.length;
    var totalEdges = allEdges.length;
    var parts = [];
    if (nodeCount < total) parts.push(nodeCount + " of " + total + " documents");
    else parts.push(total + " documents");
    parts.push(edgeCount + " of " + totalEdges + " references");
    if (focusId) parts.push("focused on " + focusId);
    $("#stats").textContent = parts.join(" · ");
  }

  /* ================================================================== */
  /*  Sidebar – type filter chips                                        */
  /* ================================================================== */
  function renderTypeChips() {
    var host = $("#typeChips");
    host.innerHTML = "";
    state.documentTypes.forEach(function (t) {
      var chip = document.createElement("button");
      chip.className = "chip" + (hiddenTypes[t.id] ? " off" : "");
      chip.innerHTML = '<span class="cdot" style="background:' + esc(t.color) + '"></span>' + esc(t.name);
      chip.onclick = function () {
        hiddenTypes[t.id] = !hiddenTypes[t.id];
        renderTypeChips();
        refreshGraph();
        renderDocList();
      };
      host.appendChild(chip);
    });
  }

  /* ================================================================== */
  /*  Sidebar – document list                                            */
  /* ================================================================== */
  function renderDocList() {
    var host = $("#docList");
    host.innerHTML = "";

    var sorted = state.documents.slice().sort(function (a, b) {
      if (a.type !== b.type) {
        var ai = state.documentTypes.findIndex(function (t) { return t.id === a.type; });
        var bi = state.documentTypes.findIndex(function (t) { return t.id === b.type; });
        return ai - bi;
      }
      return a.id.localeCompare(b.id);
    });

    var visible = computeVisible();

    sorted.forEach(function (doc) {
      if (!visible.has(doc.id)) return;
      var color = typeColor(doc);
      var el = document.createElement("div");
      el.className = "doc-item" + (focusId === doc.id ? " active" : "");
      el.innerHTML = '<span class="cdot" style="background:' + esc(color) + '"></span>'
        + '<span class="di-text"><span class="di-id">' + esc(doc.id) + '</span>'
        + '<span class="di-title">' + esc(doc.title) + '</span></span>';
      el.onclick = function () { selectNode(doc.id); };
      host.appendChild(el);
    });
  }

  function selectNode(id) {
    if (!docById[id]) return;
    showDetail(id);
    if (network) {
      network.selectNodes([id]);
      network.focus(id, { scale: 1.2, animation: { duration: 400, easingFunction: "easeInOutQuad" } });
    }
  }

  /* ================================================================== */
  /*  Focus mode                                                         */
  /* ================================================================== */
  function toggleFocus(id) {
    focusId = (focusId === id) ? null : id;
    refreshGraph();
    renderDocList();
    if (focusId) showDetail(focusId);
  }

  /* ================================================================== */
  /*  Detail panel                                                       */
  /* ================================================================== */
  function showDetail(id) {
    var doc = docById[id];
    if (!doc) return;
    var panel = $("#detail");
    panel.classList.add("open");

    var t = typeById[doc.type];
    var color = t ? t.color : "#999";
    var typeName = t ? t.name : doc.type;

    // Header
    var h = '<span class="badge" style="background:' + esc(color) + '">' + esc(typeName) + '</span>'
      + '<h2>' + esc(doc.id) + '</h2>'
      + '<div class="det-title">' + esc(doc.title) + '</div>';
    if (doc.citation) {
      h += '<div class="det-citation">Citation: ' + esc(doc.citation) + '</div>';
    }
    $("#detailHead").innerHTML = h;

    // Body
    var b = "";

    // Outgoing references
    var outRefs = (doc.references || []).filter(function (rid) { return docById[rid]; });
    b += '<div class="rel-section"><h4>References (' + outRefs.length + ')</h4>';
    if (outRefs.length) {
      outRefs.forEach(function (rid) {
        var ref = docById[rid];
        var rc = typeColor(ref);
        b += '<div class="rel-row" data-goto="' + esc(rid) + '">'
          + '<span class="cdot" style="background:' + esc(rc) + '"></span>'
          + '<span class="rr-id">' + esc(rid) + '</span>'
          + '<span class="rr-title">' + esc(ref.title) + '</span>'
          + '<button class="btn-icon btn-del-ref" data-from="' + esc(doc.id) + '" data-to="' + esc(rid) + '" title="Remove reference">×</button>'
          + '</div>';
      });
    } else {
      b += '<div class="rel-empty">No outgoing references</div>';
    }
    b += '<button class="btn-sm btn-add-ref" data-doc="' + esc(doc.id) + '">+ Add reference</button></div>';

    // Incoming references (who references this doc?)
    var incoming = state.documents.filter(function (d) {
      return d.references && d.references.indexOf(id) !== -1;
    });
    b += '<div class="rel-section"><h4>Referenced by (' + incoming.length + ')</h4>';
    if (incoming.length) {
      incoming.forEach(function (src) {
        var sc = typeColor(src);
        b += '<div class="rel-row" data-goto="' + esc(src.id) + '">'
          + '<span class="cdot" style="background:' + esc(sc) + '"></span>'
          + '<span class="rr-id">' + esc(src.id) + '</span>'
          + '<span class="rr-title">' + esc(src.title) + '</span></div>';
      });
    } else {
      b += '<div class="rel-empty">Not referenced by any document</div>';
    }
    b += '</div>';

    // Action buttons
    b += '<div class="det-actions">'
      + '<button class="btn-sm" id="btnEditDoc">Edit</button>'
      + '<button class="btn-sm btn-danger" id="btnDeleteDoc">Delete</button>'
      + '<button class="btn-sm" id="btnFocusDoc">' + (focusId === id ? "Show all" : "Focus") + '</button>'
      + '</div>';

    $("#detailBody").innerHTML = b;

    // Wire events
    $$("[data-goto]", panel).forEach(function (el) {
      el.style.cursor = "pointer";
      el.addEventListener("click", function (e) {
        if (e.target.classList.contains("btn-del-ref")) return;
        selectNode(el.dataset.goto);
      });
    });

    $$(".btn-del-ref", panel).forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        removeReference(btn.dataset.from, btn.dataset.to);
      });
    });

    $$(".btn-add-ref", panel).forEach(function (btn) {
      btn.addEventListener("click", function () {
        openAddReferenceModal(btn.dataset.doc);
      });
    });

    $("#btnEditDoc").onclick = function () { openEditDocModal(id); };
    $("#btnDeleteDoc").onclick = function () { deleteDocument(id); };
    $("#btnFocusDoc").onclick = function () { toggleFocus(id); };
  }

  function closeDetail() {
    $("#detail").classList.remove("open");
  }

  /* ================================================================== */
  /*  Legend                                                              */
  /* ================================================================== */
  function renderLegend() {
    var host = $("#legend");
    var h = '<h4>Node Types</h4>';
    state.documentTypes.forEach(function (t) {
      // Only show types that have at least one document
      var count = state.documents.filter(function (d) { return d.type === t.id; }).length;
      if (count === 0) return;
      h += '<div class="lg-row"><span class="cdot" style="background:' + esc(t.color) + '"></span>' + esc(t.name) + ' (' + count + ')</div>';
    });
    h += '<h4>Edges</h4>';
    h += '<div class="lg-row"><span class="lg-line"></span>References →</div>';
    host.innerHTML = h;
  }

  /* ================================================================== */
  /*  CRUD – Document                                                    */
  /* ================================================================== */
  function openAddDocModal() {
    var m = openModal("Add Document");
    m.innerHTML = buildDocForm(null);
    wireDocForm(m, null);
  }

  function openEditDocModal(id) {
    var doc = docById[id];
    if (!doc) return;
    var m = openModal("Edit Document");
    m.innerHTML = buildDocForm(doc);
    wireDocForm(m, doc);
  }

  function buildDocForm(doc) {
    var isEdit = !!doc;
    var h = '<div class="form-group"><label>Document ID</label>'
      + '<input type="text" id="fDocId" value="' + (isEdit ? esc(doc.id) : "") + '"' + (isEdit ? " disabled" : "") + ' placeholder="e.g. SOP-7.1-01"></div>'
      + '<div class="form-group"><label>Title</label>'
      + '<input type="text" id="fDocTitle" value="' + (isEdit ? esc(doc.title) : "") + '" placeholder="Full document title"></div>'
      + '<div class="form-group"><label>Type</label><select id="fDocType">';
    state.documentTypes.forEach(function (t) {
      var sel = (isEdit && doc.type === t.id) ? " selected" : "";
      h += '<option value="' + esc(t.id) + '"' + sel + '>' + esc(t.name) + '</option>';
    });
    h += '</select></div>'
      + '<div class="form-group"><label>Citation (optional)</label>'
      + '<input type="text" id="fDocCitation" value="' + (isEdit && doc.citation ? esc(doc.citation) : "") + '" placeholder="Formal citation string"></div>'
      + '<div class="form-actions">'
      + '<button class="btn-primary" id="fDocSave">' + (isEdit ? "Save" : "Add") + '</button>'
      + '<button class="btn-secondary" id="fDocCancel">Cancel</button></div>';
    return h;
  }

  function wireDocForm(modal, existing) {
    $("#fDocSave").onclick = function () {
      var id = (existing ? existing.id : $("#fDocId").value.trim());
      var title = $("#fDocTitle").value.trim();
      var type = $("#fDocType").value;
      var citation = $("#fDocCitation").value.trim() || undefined;

      if (!id)    return toast("Document ID is required");
      if (!title) return toast("Title is required");

      if (existing) {
        existing.title = title;
        existing.type  = type;
        if (citation) existing.citation = citation; else delete existing.citation;
      } else {
        if (docById[id]) return toast("A document with ID \"" + id + "\" already exists");
        var newDoc = { id: id, title: title, type: type, references: [] };
        if (citation) newDoc.citation = citation;
        state.documents.push(newDoc);
      }

      rebuildIndexes();
      saveState();
      closeModal();
      refreshGraph();
      renderDocList();
      renderLegend();
      if (docById[id]) showDetail(id);
      toast(existing ? "Document updated" : "Document added");
    };
    $("#fDocCancel").onclick = closeModal;
  }

  function deleteDocument(id) {
    if (!confirm("Delete \"" + id + "\" and all its references?")) return;
    state.documents = state.documents.filter(function (d) { return d.id !== id; });
    // Remove references TO this doc from all other docs
    state.documents.forEach(function (d) {
      if (d.references) {
        d.references = d.references.filter(function (r) { return r !== id; });
      }
    });
    rebuildIndexes();
    saveState();
    closeDetail();
    refreshGraph();
    renderDocList();
    renderLegend();
    toast("Document deleted");
  }

  /* ================================================================== */
  /*  CRUD – References                                                  */
  /* ================================================================== */
  function openAddReferenceModal(fromId) {
    var m = openModal("Add Reference from " + fromId);
    var doc = docById[fromId];
    if (!doc) return;
    var existing = new Set(doc.references || []);
    existing.add(fromId); // can't reference self

    var candidates = state.documents.filter(function (d) { return !existing.has(d.id); })
      .sort(function (a, b) { return a.id.localeCompare(b.id); });

    var h = '<div class="form-group"><label>Reference target</label><select id="fRefTarget">';
    candidates.forEach(function (d) {
      h += '<option value="' + esc(d.id) + '">' + esc(d.id) + ' — ' + esc(d.title) + '</option>';
    });
    h += '</select></div>'
      + '<div class="form-actions">'
      + '<button class="btn-primary" id="fRefSave">Add</button>'
      + '<button class="btn-secondary" id="fRefCancel">Cancel</button></div>';
    m.innerHTML = h;

    if (candidates.length === 0) {
      m.innerHTML = '<p>No available documents to reference.</p>'
        + '<div class="form-actions"><button class="btn-secondary" id="fRefCancel">Close</button></div>';
      $("#fRefCancel").onclick = closeModal;
      return;
    }

    $("#fRefSave").onclick = function () {
      var target = $("#fRefTarget").value;
      if (!doc.references) doc.references = [];
      doc.references.push(target);
      saveState();
      closeModal();
      refreshGraph();
      renderDocList();
      showDetail(fromId);
      toast("Reference added");
    };
    $("#fRefCancel").onclick = closeModal;
  }

  function removeReference(fromId, toId) {
    var doc = docById[fromId];
    if (!doc || !doc.references) return;
    doc.references = doc.references.filter(function (r) { return r !== toId; });
    saveState();
    refreshGraph();
    renderDocList();
    showDetail(fromId);
    toast("Reference removed");
  }

  /* ================================================================== */
  /*  CRUD – Document Types                                              */
  /* ================================================================== */
  function openAddTypeModal() {
    var m = openModal("Add Document Type");
    m.innerHTML = buildTypeForm(null);
    wireTypeForm(m, null);
  }

  function openEditTypeModal(typeId) {
    var t = typeById[typeId];
    if (!t) return;
    var m = openModal("Edit Document Type");
    m.innerHTML = buildTypeForm(t);
    wireTypeForm(m, t);
  }

  function buildTypeForm(t) {
    var isEdit = !!t;
    var h = '<div class="form-group"><label>Type ID</label>'
      + '<input type="text" id="fTypeId" value="' + (isEdit ? esc(t.id) : "") + '"' + (isEdit ? " disabled" : "") + ' placeholder="e.g. REG"></div>'
      + '<div class="form-group"><label>Display Name</label>'
      + '<input type="text" id="fTypeName" value="' + (isEdit ? esc(t.name) : "") + '" placeholder="e.g. Regulation"></div>'
      + '<div class="form-group"><label>Color</label>'
      + '<input type="color" id="fTypeColor" value="' + (isEdit ? t.color : "#6A4C93") + '"></div>';

    if (isEdit) {
      var count = state.documents.filter(function (d) { return d.type === t.id; }).length;
      h += '<div class="form-group"><span class="det-citation">' + count + ' document(s) use this type</span></div>';
    }

    h += '<div class="form-actions">'
      + '<button class="btn-primary" id="fTypeSave">' + (isEdit ? "Save" : "Add") + '</button>';
    if (isEdit) {
      h += '<button class="btn-danger" id="fTypeDelete">Delete</button>';
    }
    h += '<button class="btn-secondary" id="fTypeCancel">Cancel</button></div>';
    return h;
  }

  function wireTypeForm(modal, existing) {
    $("#fTypeSave").onclick = function () {
      var id   = existing ? existing.id : $("#fTypeId").value.trim();
      var name = $("#fTypeName").value.trim();
      var color = $("#fTypeColor").value;

      if (!id)   return toast("Type ID is required");
      if (!name) return toast("Display name is required");

      if (existing) {
        existing.name  = name;
        existing.color = color;
      } else {
        if (typeById[id]) return toast("A type with ID \"" + id + "\" already exists");
        state.documentTypes.push({ id: id, name: name, color: color });
      }

      rebuildIndexes();
      saveState();
      closeModal();
      renderTypeChips();
      refreshGraph();
      renderDocList();
      renderLegend();
      toast(existing ? "Type updated" : "Type added");
    };

    if (existing && $("#fTypeDelete")) {
      $("#fTypeDelete").onclick = function () {
        var count = state.documents.filter(function (d) { return d.type === existing.id; }).length;
        if (count > 0) return toast("Cannot delete: " + count + " document(s) still use this type. Reassign them first.");
        if (!confirm("Delete type \"" + existing.name + "\"?")) return;
        state.documentTypes = state.documentTypes.filter(function (t) { return t.id !== existing.id; });
        delete hiddenTypes[existing.id];
        rebuildIndexes();
        saveState();
        closeModal();
        renderTypeChips();
        refreshGraph();
        renderDocList();
        renderLegend();
        toast("Type deleted");
      };
    }

    $("#fTypeCancel").onclick = closeModal;
  }

  /* ================================================================== */
  /*  Manage Types panel                                                 */
  /* ================================================================== */
  function openManageTypesModal() {
    var m = openModal("Manage Document Types");
    var h = '<div class="type-list">';
    state.documentTypes.forEach(function (t) {
      var count = state.documents.filter(function (d) { return d.type === t.id; }).length;
      h += '<div class="type-row">'
        + '<span class="cdot" style="background:' + esc(t.color) + '"></span>'
        + '<span class="tr-name">' + esc(t.name) + ' (' + count + ')</span>'
        + '<button class="btn-sm" data-edit-type="' + esc(t.id) + '">Edit</button>'
        + '</div>';
    });
    h += '</div>'
      + '<div class="form-actions">'
      + '<button class="btn-primary" id="fAddNewType">+ New Type</button>'
      + '<button class="btn-secondary" id="fTypesClose">Close</button></div>';
    m.innerHTML = h;

    $$("[data-edit-type]", m).forEach(function (btn) {
      btn.onclick = function () { closeModal(); openEditTypeModal(btn.dataset.editType); };
    });
    $("#fAddNewType").onclick = function () { closeModal(); openAddTypeModal(); };
    $("#fTypesClose").onclick = closeModal;
  }

  /* ================================================================== */
  /*  Import / Export                                                    */
  /* ================================================================== */
  function exportData() {
    var json = JSON.stringify(state, null, 2);
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "sop-references-export.json";
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported");
  }

  function importData() {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = function () {
      var file = input.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var data = JSON.parse(e.target.result);
          if (!data.documentTypes || !data.documents) throw new Error("Invalid format");
          state = data;
          rebuildIndexes();
          saveState();
          closeDetail();
          focusId = null;
          searchText = "";
          $("#search").value = "";
          hiddenTypes = {};
          renderTypeChips();
          refreshGraph();
          renderDocList();
          renderLegend();
          toast("Data imported successfully");
        } catch (err) {
          toast("Import failed: " + err.message);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  function resetData() {
    if (!confirm("Reset all data to the original seed? This cannot be undone.")) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    loadState();
    closeDetail();
    focusId = null;
    searchText = "";
    $("#search").value = "";
    hiddenTypes = {};
    renderTypeChips();
    refreshGraph();
    renderDocList();
    renderLegend();
    toast("Data reset to seed");
  }

  /* ================================================================== */
  /*  Modal system                                                       */
  /* ================================================================== */
  function openModal(title) {
    var overlay = $("#modalOverlay");
    overlay.classList.add("open");
    $("#modalTitle").textContent = title;
    var body = $("#modalBody");
    body.innerHTML = "";
    return body;
  }

  function closeModal() {
    $("#modalOverlay").classList.remove("open");
  }

  /* ================================================================== */
  /*  Toast                                                              */
  /* ================================================================== */
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2500);
  }

  /* ================================================================== */
  /*  Top bar wiring                                                     */
  /* ================================================================== */
  function wireTopbar() {
    // Search
    var searchInput = $("#search");
    searchInput.addEventListener("input", function () {
      searchText = searchInput.value.trim();
      refreshGraph();
      renderDocList();
    });
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        searchInput.value = "";
        searchText = "";
        refreshGraph();
        renderDocList();
      }
    });

    // Buttons
    $("#btnAddDoc").onclick = openAddDocModal;
    $("#btnManageTypes").onclick = openManageTypesModal;
    $("#btnFit").onclick = function () { if (network) network.fit({ animation: { duration: 400 } }); };
    $("#btnPhysics").onclick = function () {
      var on = !network.physics.physicsEnabled;
      network.setOptions({ physics: { enabled: on } });
      this.classList.toggle("active", on);
      this.textContent = on ? "⚡ Physics" : "⚡ Static";
    };
    $("#btnExport").onclick = exportData;
    $("#btnImport").onclick = importData;
    $("#btnReset").onclick = resetData;

    // Clear focus when clicking background
    $("#btnClearFocus").onclick = function () {
      focusId = null;
      refreshGraph();
      renderDocList();
      this.style.display = "none";
    };
  }

  /* ================================================================== */
  /*  Boot                                                               */
  /* ================================================================== */
  function boot() {
    loadState();
    initNetwork();
    renderTypeChips();
    renderLegend();
    wireTopbar();
    refreshGraph();
    renderDocList();

    // Show/hide clear-focus button
    var origRefresh = refreshGraph;
    refreshGraph = function () {
      origRefresh();
      $("#btnClearFocus").style.display = focusId ? "inline-block" : "none";
    };
    refreshGraph();

    // Close modal on overlay click
    $("#modalOverlay").addEventListener("click", function (e) {
      if (e.target === this) closeModal();
    });

    // Close detail on Escape
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if ($("#modalOverlay").classList.contains("open")) closeModal();
        else closeDetail();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

})();
