/**
 * SOP & Standards Reference Traceability – Seed Data
 *
 * This file provides the initial dataset for the SOP Reference Trace
 * application. On first load the app copies this into localStorage;
 * subsequent edits are persisted there.
 *
 * To add a new SOP or standard:
 *   1. Add an entry to the `documents` array with a unique `id`.
 *   2. Set `type` to one of the documentType ids (e.g. "SOP", "Standard").
 *   3. Add the IDs of referenced documents in the `references` array.
 *
 * To add a new document type:
 *   1. Add an entry to `documentTypes` with a unique `id`, `name`, and `color`.
 */

window.SOP_TRACE_SEED = {

  meta: {
    title: "SOP & Standards Reference Traceability",
    description: "Interactive graph showing cross-references between SOPs, work instructions, standards, and other quality-system documents.",
    generated: "2026-08-26",
    version: 1
  },

  /* ------------------------------------------------------------------ */
  /*  Document Types – each gets a distinct colour dot in the graph      */
  /* ------------------------------------------------------------------ */
  documentTypes: [
    { id: "SOP",      name: "SOP",                  color: "#2E7CE4" },
    { id: "WI",       name: "Work Instruction",      color: "#F1A208" },
    { id: "SFM",      name: "Standard Form Master",  color: "#5C946E" },
    { id: "SWI",      name: "Standard Work Instruction", color: "#17A398" },
    { id: "Standard", name: "Standard / Regulation", color: "#E4572E" }
  ],

  /* ------------------------------------------------------------------ */
  /*  Documents – every item lives in one flat array                     */
  /*  `references` lists the IDs of documents THIS item references      */
  /* ------------------------------------------------------------------ */
  documents: [

    /* === SOP-4.2.3-02 (analysed – has references) =================== */
    {
      id: "SOP-4.2.3-02",
      title: "Process for Summary of Safety and Performance",
      type: "SOP",
      references: [
        "SOP-4.1.4-01",
        "SOP-4.2.4-01",
        "SOP-4.2.3-01",
        "SOP-7.1-01",
        "SOP-7.3-01",
        "SOP-7.3-02",
        "SOP-7.3-04",
        "SOP-7.3-06",
        "SOP-7.3.6-01",
        "SOP-7.3.7-01",
        "SOP-7.3.7-02",
        "SOP-8.2.1-01",
        "SOP-8.2.3-01",
        "SOP-8.2.3-02",
        "MDCG-2022-9-R1",
        "IVDR-2017-746",
        "IVDR-ART-29",
        "IVDR-ANNEX-XIII",
        "IVDR-ART-107",
        "EU-2025-2371"
      ]
    },

    /* === Referenced SOPs (leaf nodes – not yet analysed) ============= */
    { id: "SOP-4.1.4-01",  title: "Control and Identification of Documents",                                                type: "SOP", references: [] },
    { id: "SOP-4.2.4-01",  title: "Control of Records",                                                                     type: "SOP", references: [] },
    { id: "SOP-4.2.3-01",  title: "Medical Device File - Policy on Design History File, Device Master Record, Device History Record", type: "SOP", references: [] },
    { id: "SOP-7.1-01",    title: "Risk Management",                                                                        type: "SOP", references: [] },
    { id: "SOP-7.3-01",    title: "New Product Development and Introduction (NPDI)",                                         type: "SOP", references: [] },
    { id: "SOP-7.3-02",    title: "Software Development Lifecycle Procedure (SDLC)",                                         type: "SOP", references: [] },
    { id: "SOP-7.3-04",    title: "Unique Device Identification",                                                            type: "SOP", references: [] },
    { id: "SOP-7.3-06",    title: "Regulatory Requirements - EU",                                                            type: "SOP", references: [] },
    { id: "SOP-7.3.6-01",  title: "Verification and Validation",                                                             type: "SOP", references: [] },
    { id: "SOP-7.3.7-01",  title: "Clinical Validation Planning",                                                            type: "SOP", references: [] },
    { id: "SOP-7.3.7-02",  title: "Clinical Validation Conduct",                                                             type: "SOP", references: [] },
    { id: "SOP-8.2.1-01",  title: "Post-Market Surveillance",                                                                type: "SOP", references: [] },
    { id: "SOP-8.2.3-01",  title: "Recall and Medical Device Reporting",                                                     type: "SOP", references: [] },
    { id: "SOP-8.2.3-02",  title: "Field Safety Corrective Actions and Vigilance Reporting",                                  type: "SOP", references: [] },

    /* === Referenced Standards / Regulations ========================== */
    { id: "MDCG-2022-9-R1",  title: "Summary of Safety and Performance Template (IVDR)",  type: "Standard", references: [], citation: "MDCG 2022-9 Rev. 1" },
    { id: "IVDR-2017-746",   title: "In Vitro Diagnostic Regulation EU",                  type: "Standard", references: [], citation: "IVDR (EU 2017/746)" },
    { id: "IVDR-ART-29",     title: "SSP Requirements for Class C and D Devices",         type: "Standard", references: [], citation: "IVDR Article 29" },
    { id: "IVDR-ANNEX-XIII", title: "Performance Evaluation Requirements",                type: "Standard", references: [], citation: "IVDR Annex XIII" },
    { id: "IVDR-ART-107",    title: "Commission Authority on SSP",                        type: "Standard", references: [], citation: "IVDR Article 107" },
    { id: "EU-2025-2371",    title: "EUDAMED Module Mandatory Dates",                     type: "Standard", references: [], citation: "Commission Decision (EU) 2025/2371" }
  ]
};
