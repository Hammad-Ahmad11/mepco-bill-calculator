/**
 * app.js
 * ─────────────────────────────────────────────────────────────────────────────
 * DOM controller for the MEPCO Bill Calculator.
 * Reads from:  #units-input, #load-input, #phase-select, #tariff-select
 * Writes to:   #results-section and all result target elements
 * Depends on:  window.RATES (rates.js), window.Calculator (calculator.js)
 *
 * ES module execution order is guaranteed by the browser:
 *   rates.js → calculator.js → app.js
 * So window.RATES and window.Calculator are both available at module load time.
 *
 * All calculation is triggered in real-time on every input event.
 * No "Calculate" button required — the bill updates as the user types.
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

// ── Module-scope aliases ─────────────────────────────────────────────────────
// rates.js and calculator.js have already executed (document module order)
// and set these on window. Pull them once at module load time.
const RATES      = window.RATES;
const Calculator = window.Calculator;

// ═══════════════════════════════════════════════════════════════════════════
// 1.  DOM ELEMENT CACHE
//     Resolved once on DOMContentLoaded; reused on every input event.
// ═══════════════════════════════════════════════════════════════════════════

let $units;           // <input  id="units-input">
let $load;            // <input  id="load-input">
let $phase;           // <select id="phase-select">
let $tariff;          // <select id="tariff-select">  — 'protected' | 'unprotected'
let $resetBtn;        // <button id="reset-btn">
let $resultsSection;  // <section id="results-section">
let $errorBox;        // <div    id="error-box">
let $errorText;       // <span   id="error-text">  — message target inside error-box
let $statusBadge;     // <span   id="status-badge"> — Protected / Unprotected label
let $metaLine;        // <p      id="meta-line">    — tariff effective month

// Generic result-span cache (keyed by element ID, populated in init)
const $r = {};

// ═══════════════════════════════════════════════════════════════════════════
// 2.  FORMATTING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Format a number as a PKR locale string (2 decimal places).
 * @param   {number} n
 * @returns {string} e.g. "1,234.50"
 */
function _pkr(n) {
  return n.toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Prefix a formatted PKR amount with the Rs. symbol.
 * @param   {number} n
 * @returns {string} e.g. "Rs. 1,234.50"
 */
function _rs(n) {
  return `Rs.\u00a0${_pkr(n)}`;
}

// ═══════════════════════════════════════════════════════════════════════════
// 3.  INITIALISATION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Bootstrap the app after the DOM is ready:
 *  • Cache element references
 *  • Populate phase <select> from RATES.connectionTypes
 *  • Attach real-time event listeners
 *  • Write tariff metadata into the footer meta-line
 *  • Fire one initial calculation pass (handles browser autofill)
 */
function init() {

  // Cache form inputs
  $units          = document.getElementById('units-input');
  $load           = document.getElementById('load-input');
  $phase          = document.getElementById('phase-select');
  $tariff         = document.getElementById('tariff-select');
  $resetBtn       = document.getElementById('reset-btn');
  $resultsSection = document.getElementById('results-section');
  $errorBox       = document.getElementById('error-box');
  $errorText      = document.getElementById('error-text');
  $statusBadge    = document.getElementById('status-badge');
  $metaLine       = document.getElementById('meta-line');

  // Cache all individually-targetted result elements
  const resultIds = [
    // Detailed breakdown
    'energy-charges',
    'capacity-rate',
    'capacity-charges',
    'nj-surcharge',
    'fca-charges',
    'taxable-amount',
    'gst',
    'meter-rent',
    'ptv-fee',
    'total-bill',
    // Table body
    'slab-tbody',
    // Row-level visibility toggle
    'sanctioned-load-row',
    // Summary grid cards
    'summary-energy',
    'summary-fixed',
    'summary-gst',
    'summary-total',
  ];
  resultIds.forEach(id => { $r[id] = document.getElementById(id); });

  // Populate phase <select> from RATES.connectionTypes
  $phase.innerHTML = '';
  RATES.connectionTypes.forEach(ct => {
    const opt       = document.createElement('option');
    opt.value       = ct.id;
    opt.textContent = ct.label;
    $phase.appendChild(opt);
  });

  // Write tariff reference into the footer meta line
  if ($metaLine) {
    $metaLine.textContent =
      `${RATES.meta.effectiveMonth} · ${RATES.meta.determinationRef} · ` +
      `Last updated ${RATES.meta.lastUpdated}`;
  }

  // Attach real-time listeners
  $units.addEventListener('input',   _onInputChange);
  $load.addEventListener('input',    _onInputChange);
  $phase.addEventListener('change',  _onInputChange);
  $tariff.addEventListener('change', _onInputChange);

  // Reset button
  $resetBtn.addEventListener('click', _onReset);

  // Initial pass in case the browser auto-fills field values on page load
  _onInputChange();
}

// ═══════════════════════════════════════════════════════════════════════════
// 4.  EVENT HANDLERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Fired on every input / change event across the three form fields.
 * Validates input, runs the calculation, and updates the DOM.
 */
function _onInputChange() {
  _clearError();

  const rawUnits = $units.value.trim();
  const rawLoad  = $load.value.trim();
  const rawPhase = $phase.value;

  // Wait until the user has typed at least the units field
  if (rawUnits === '') {
    _hideResults();
    return;
  }

  try {
    const result = Calculator.calculateBill(
      rawUnits,
      rawLoad || 0,
      rawPhase,
      $tariff ? $tariff.value : 'protected'
    );
    _renderResults(result);
  } catch (err) {
    _showError(err.message);
    _hideResults();
  }
}

/**
 * Reset all inputs and collapse the results panel.
 */
function _onReset() {
  $units.value         = '';
  $load.value          = '';
  $phase.selectedIndex  = 0;
  if ($tariff) $tariff.selectedIndex = 0;
  _clearError();
  _hideResults();
  $units.focus();
}

// ═══════════════════════════════════════════════════════════════════════════
// 5.  RENDERING
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Inject a full BillResult into every display element, then reveal the panel.
 * @param {BillResult} r – returned by Calculator.calculateBill()
 */
function _renderResults(r) {

  // ── 5a. Status badge ────────────────────────────────────────────────────
  if ($statusBadge) {
    $statusBadge.textContent = r.isProtected ? 'Protected' : 'Unprotected';
    $statusBadge.className   = r.isProtected
      ? 'status-badge status-protected'
      : 'status-badge status-unprotected';
  }

  // ── 5b. Summary grid  (4 headline cards) ────────────────────────────────
  // "Other Charges" = everything that is NOT energy charges and NOT GST
  const summaryFixed = Math.round(
    (r.capacityCharges + r.njSurcharge + r.fcaCharges + r.meterRent + r.ptvFee) * 100
  ) / 100;

  _setText('summary-energy', _rs(r.energyCharges));
  _setText('summary-fixed',  _rs(summaryFixed));
  _setText('summary-gst',    _rs(r.gst));
  _setText('summary-total',  _rs(r.totalBill));

  // ── 5c. Slab breakdown table body ────────────────────────────────────────
  if ($r['slab-tbody']) {
    $r['slab-tbody'].innerHTML = r.slabBreakdown.map(row => `
      <tr class="slab-row">
        <td class="slab-label">${row.label}</td>
        <td class="slab-units">${row.units}&nbsp;units</td>
        <td class="slab-rate">Rs.&nbsp;${row.rate.toFixed(2)}</td>
        <td class="slab-amount">${_rs(row.amount)}</td>
      </tr>`
    ).join('');
  }

  // ── 5d. Energy charges total ─────────────────────────────────────────────
  _setText('energy-charges', _rs(r.energyCharges));

  // ── 5e. Capacity charges row (visible for unprotected with load > 0) ─────
  const $loadRow = $r['sanctioned-load-row'];
  if ($loadRow) {
    const showCapacity = !r.isProtected && r.sanctionedLoadKW > 0;
    $loadRow.style.display = showCapacity ? '' : 'none';
    if (showCapacity) {
      _setText('capacity-rate',    `${r.capacityRatePerKW}&nbsp;Rs./kW`);
      _setText('capacity-charges', _rs(r.capacityCharges));
    }
  }

  // ── 5f. Per-unit surcharges ──────────────────────────────────────────────
  _setText('nj-surcharge', _rs(r.njSurcharge));
  _setText('fca-charges',  _rs(r.fcaCharges));

  // ── 5g. GST ─────────────────────────────────────────────────────────────
  _setText('taxable-amount', _rs(r.taxableAmount));
  _setText('gst',            _rs(r.gst));

  // ── 5h. Flat fees ────────────────────────────────────────────────────────
  _setText('meter-rent', _rs(r.meterRent));
  _setText('ptv-fee',    _rs(r.ptvFee));

  // ── 5i. Grand total ──────────────────────────────────────────────────────
  _setText('total-bill', _rs(r.totalBill));

  // ── 5j. Reveal results panel ─────────────────────────────────────────────
  $resultsSection.removeAttribute('hidden');
  $resultsSection.classList.add('results-visible');
}

/**
 * Safely set textContent on a cached element by its ID key.
 * Silently no-ops if the element is missing (future-proof).
 * @param {string} key   – key in the $r cache (= element ID)
 * @param {string} value – text to inject
 */
function _setText(key, value) {
  if ($r[key]) $r[key].textContent = value;
}

/**
 * Collapse and hide the results section.
 */
function _hideResults() {
  if (!$resultsSection) return;
  $resultsSection.setAttribute('hidden', '');
  $resultsSection.classList.remove('results-visible');
}

// ═══════════════════════════════════════════════════════════════════════════
// 6.  ERROR HANDLING
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Show a validation or calculation error above the results panel.
 * @param {string} message – user-safe error text from Calculator
 */
function _showError(message) {
  if (!$errorBox) return;
  if ($errorText) $errorText.textContent = message;
  else $errorBox.textContent = `⚠ ${message}`;
  $errorBox.removeAttribute('hidden');
}

/**
 * Clear and hide any visible error message.
 */
function _clearError() {
  if (!$errorBox) return;
  if ($errorText) $errorText.textContent = '';
  else $errorBox.textContent = '';
  $errorBox.setAttribute('hidden', '');
}

// ═══════════════════════════════════════════════════════════════════════════
// 7.  BOOTSTRAP
// ═══════════════════════════════════════════════════════════════════════════

// ES modules with type="module" at the bottom of <body> execute after the DOM
// is fully parsed, so DOMContentLoaded fires after all three modules run.
document.addEventListener('DOMContentLoaded', init);
