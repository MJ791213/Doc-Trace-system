#!/usr/bin/env node
/**
 * apply-corrections.js
 *
 * Applies expert-reviewed corrections to the DocTrace medical device
 * lifecycle relationship JSON:
 *   - Fixes 3 reversed relationships
 *   - Adds 21 critical missing relationships
 *   - Adds 14 moderate missing relationships
 *   - Fixes 8 data quality issues
 *
 * Usage: node scripts/apply-corrections.js
 */

const fs = require('fs');
const path = require('path');

const INPUT  = path.join(__dirname, '..', 'data', 'doctrace-original.json');
const OUTPUT = path.join(__dirname, '..', 'data', 'doctrace-corrected.json');

const data = JSON.parse(fs.readFileSync(INPUT, 'utf8'));

// ============================================================
// Track changes for the summary
// ============================================================
const changelog = {
  reversed: [],
  added: [],
  dataFixes: [],
};

// ============================================================
// 1. FIX REVERSED RELATIONSHIPS
// ============================================================

function reverseRelationship(id, reason) {
  const rel = data.relationships.find(r => r.id === id);
  if (!rel) {
    console.warn(`  ⚠  Relationship ${id} not found — skipping reversal`);
    return;
  }
  const oldFrom = rel.from;
  const oldTo   = rel.to;
  rel.from = oldTo;
  rel.to   = oldFrom;
  changelog.reversed.push(`${id}: ${oldFrom}→${oldTo}  ⇒  ${rel.from}→${rel.to} (${reason})`);
}

// Finding 1: Product Description → Project Charter (should be Charter → Description)
reverseRelationship('rel-107e9rw-apsw-33',
  'Project Charter precedes Product Description');

// Finding 2: Clinical Eval Report → Lit Review (should be Lit Review → CER)
reverseRelationship('rel-ggesd4o-4abk-82',
  'Literature review is input to Clinical Evaluation Report');

// Finding 3: Rework → Nonconforming Product (should be NCR → Rework)
reverseRelationship('rel-2jb8cr-255r-4',
  'Nonconforming product triggers rework, not the reverse');

// ============================================================
// 2. ADD MISSING RELATIONSHIPS
// ============================================================

let addCounter = 0;

function addRelationship(from, to, type, reason, severity) {
  addCounter++;
  // Check for duplicates
  const exists = data.relationships.some(
    r => r.from === from && r.to === to && r.type === type
  );
  if (exists) {
    console.warn(`  ⚠  ${from}→${to} (${type}) already exists — skipping`);
    return;
  }
  const id = `rel-fix-${String(addCounter).padStart(3, '0')}`;
  data.relationships.push({ id, from, to, type });
  changelog.added.push(`${id}: ${from}→${to} [${type}] — ${reason} (${severity})`);
}

// --- CRITICAL: Risk ↔ Design Feedback Loop (ISO 14971) ---

addRelationship('F-0002', 'B-0030', 'input',
  'Risk control measures must generate product requirements',
  'CRITICAL');

addRelationship('F-0002', 'B-0010', 'input',
  'Risk mitigations must flow into design specifications',
  'CRITICAL');

addRelationship('D-0010', 'D-0008', 'input',
  'Use-related risk analysis drives summative HFE critical tasks',
  'CRITICAL');

// --- CRITICAL: Regulatory Submission Inputs ---

addRelationship('F-0008', 'B-0024', 'input',
  'Risk Management Report is mandatory for regulatory submissions',
  'CRITICAL');

addRelationship('D-0011', 'B-0024', 'input',
  'HFE Summary Report required for 510(k)/PMA/CE submissions',
  'CRITICAL');

addRelationship('D-0007', 'B-0024', 'input',
  'Clinical Evaluation Report required for EU MDR / increasingly for FDA',
  'CRITICAL');

addRelationship('B-0007', 'B-0024', 'input',
  'Design Traceability Matrix is standard submission component',
  'CRITICAL');

addRelationship('C-0023', 'B-0024', 'input',
  'Biocompatibility Report required for patient-contact devices',
  'CRITICAL');

addRelationship('C-0023', 'C-0016', 'input',
  'Biocompatibility results feed V&V Summary',
  'CRITICAL');

// --- CRITICAL: CAPA Feedback Loop ---

addRelationship('A-0081', 'A-0061', 'input',
  'Customer complaints must trigger CAPAs when threshold met',
  'CRITICAL');

addRelationship('A-0008', 'A-0061', 'input',
  'Adverse events indicating systematic issues must trigger CAPAs',
  'CRITICAL');

addRelationship('A-0059', 'A-0061', 'input',
  'Recurring/significant nonconformances must trigger CAPAs',
  'CRITICAL');

addRelationship('A-0061', 'A-0040', 'input',
  'CAPA corrective actions frequently result in design changes',
  'CRITICAL');

addRelationship('A-0081', 'A-0006', 'input',
  'Complaint trend data is a primary PMS data source',
  'CRITICAL');

addRelationship('A-0008', 'A-0006', 'input',
  'Adverse event data is a core input to PMS analysis',
  'CRITICAL');

// --- CRITICAL: Software Lifecycle (IEC 62304) ---

addRelationship('B-0022', 'F-0008', 'input',
  'Unresolved anomalies must be risk-assessed per IEC 62304 §5.7.2',
  'CRITICAL');

addRelationship('F-0006', 'F-0009', 'input',
  'Secure code review findings feed cybersecurity report',
  'CRITICAL');

// --- CRITICAL: Sterile / Biocompatibility ---

addRelationship('A-0066', 'C-0019', 'input',
  'Sterile device procedure drives sterilization validation planning',
  'CRITICAL');

addRelationship('C-0024', 'C-0016', 'input',
  'Packaging shelf-life results feed V&V Summary',
  'CRITICAL');

addRelationship('C-0024', 'B-0024', 'input',
  'Packaging shelf-life data required in regulatory submissions',
  'CRITICAL');

// --- CRITICAL: Requirements Traceability ---

addRelationship('B-0005', 'B-0030', 'input',
  'Product description (intended use, population) scopes requirements',
  'CRITICAL');

addRelationship('B-0001', 'B-0030', 'input',
  'User needs are the primary source of design input requirements',
  'CRITICAL');

addRelationship('D-0007', 'B-0013', 'input',
  'CER residual questions must be addressed in PMS plan (EU MDR Art 61)',
  'CRITICAL');

// --- MODERATE: Additional important links ---

addRelationship('A-0042', 'B-0017', 'input',
  'Product labeling requirements drive user manual content',
  'MODERATE');

addRelationship('A-0041', 'E-0009', 'type-fe0ddk-cuyo-11',
  'UDI marking is a labeling deployment checkpoint',
  'MODERATE');

addRelationship('B-0029', 'E-0001', 'input',
  'Design transfer readiness gates manufacturing planning',
  'MODERATE');

addRelationship('B-0038', 'C-0003', 'type-fe0ddk-cuyo-11',
  'Software development plan defines tool validation scope',
  'MODERATE');

addRelationship('B-0019', 'C-0006', 'input',
  'Software build is the subject of validation/UAT testing',
  'MODERATE');

addRelationship('A-0076', 'A-0079', 'reference',
  'Purchase specifications define receiving inspection criteria',
  'MODERATE');

addRelationship('E-0001', 'E-0007', 'input',
  'Manufacturing plan drives assembly instruction development',
  'MODERATE');

addRelationship('D-0002', 'D-0006', 'input',
  'Clinical evaluation plan scope drives the literature search',
  'MODERATE');

addRelationship('C-0016', 'B-0040', 'input',
  'V&V conclusions reviewed at design gates',
  'MODERATE');

addRelationship('F-0008', 'B-0040', 'input',
  'Risk status reviewed at design gate reviews',
  'MODERATE');

addRelationship('F-0004', 'F-0006', 'input',
  'Threat model findings direct secure code review scope',
  'MODERATE');

addRelationship('B-0016', 'F-0008', 'input',
  'AI/ML risks must be captured in risk management report',
  'MODERATE');

addRelationship('E-0003', 'E-0011', 'input',
  'Process validation planning drives pre-production build runs',
  'MODERATE');

addRelationship('F-0010', 'B-0024', 'input',
  'Risk management review conclusion belongs in regulatory submission',
  'MODERATE');

// ============================================================
// 3. FIX DATA QUALITY ISSUES
// ============================================================

function fixItem(id, field, newValue, reason) {
  const item = data.items.find(i => i.id === id);
  if (!item) {
    console.warn(`  ⚠  Item ${id} not found — skipping data fix`);
    return;
  }
  const oldValue = item[field];
  item[field] = newValue;
  changelog.dataFixes.push(`${id}.${field}: ${JSON.stringify(oldValue)} → ${JSON.stringify(newValue)} (${reason})`);
}

// Fix date strings in linkId (Excel import artifacts)
fixItem('A-0044', 'linkId', null,
  'Date string "1946-03-01T00:00:00" is an Excel serial-date conversion error — verify in source');
fixItem('A-0049', 'linkId', null,
  'Date string "1946-03-01T00:00:00" is an Excel serial-date conversion error — verify in source');
fixItem('C-0004', 'linkId', null,
  'Date string "2026-08-29T00:00:00" is an Excel serial-date conversion error — verify in source');

// Fix phase field values
fixItem('G-0005', 'phase', 'Phase 5',
  '"73" looks like order value placed in phase field');
fixItem('E-0016', 'phase', 'Phase 5',
  '"5" should be "Phase 5" for consistency');
fixItem('G-0009', 'phase', 'Phase 5',
  '"5" should be "Phase 5" for consistency');

// Fix order fields with "(Maybe)" annotations — extract numeric part
const maybeOrderItems = data.items.filter(
  i => typeof i.order === 'string' && i.order.includes('(Maybe)')
);
for (const item of maybeOrderItems) {
  const numStr = item.order.match(/\d+/);
  if (numStr) {
    const oldVal = item.order;
    const newVal = parseInt(numStr[0], 10);
    item.order = newVal;
    changelog.dataFixes.push(
      `${item.id}.order: "${oldVal}" → ${newVal} (extracted numeric; "(Maybe)" annotation removed)`
    );
  }
}

// Fix G-0005 order (was 5, should probably be higher for Phase 5)
// Actually G-0005's order=5 with phase="73" suggests both were swapped
// phase was 73 (likely the order), order was 5 (likely phase number)
fixItem('G-0005', 'order', 73,
  'order=5 and phase="73" were likely swapped — restoring order to 73');

// ============================================================
// 4. UPDATE META
// ============================================================
data.meta.correctedDate = new Date().toISOString().split('T')[0];
data.meta.corrections = {
  reversed: changelog.reversed.length,
  added: changelog.added.length,
  dataFixes: changelog.dataFixes.length,
  total: changelog.reversed.length + changelog.added.length + changelog.dataFixes.length,
};

// ============================================================
// WRITE OUTPUT
// ============================================================
fs.writeFileSync(OUTPUT, JSON.stringify(data, null, 2) + '\n', 'utf8');

// ============================================================
// PRINT SUMMARY
// ============================================================
console.log('═══════════════════════════════════════════════════');
console.log('  DocTrace Corrections Applied');
console.log('═══════════════════════════════════════════════════');
console.log();
console.log(`  Reversed relationships:  ${changelog.reversed.length}`);
changelog.reversed.forEach(r => console.log(`    ↺ ${r}`));
console.log();
console.log(`  Added relationships:     ${changelog.added.length}`);
changelog.added.forEach(r => console.log(`    + ${r}`));
console.log();
console.log(`  Data quality fixes:      ${changelog.dataFixes.length}`);
changelog.dataFixes.forEach(r => console.log(`    ✎ ${r}`));
console.log();
console.log(`  Total corrections:       ${data.meta.corrections.total}`);
console.log(`  Total relationships now: ${data.relationships.length}`);
console.log(`  Output: ${OUTPUT}`);
console.log();
