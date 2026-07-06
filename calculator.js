/**
 * calculator.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure bill-calculation engine for the MEPCO Bill Calculator.
 * Zero DOM access – only math.  Reads tariff data from window.RATES (rates.js).
 *
 * Public API  →  window.Calculator.calculateBill(units, sanctionedLoadKW, connectionType)
 *
 * ── How the tariff works (Feb 2026 NEPRA) ───────────────────────────────────
 *
 *  PROTECTED (≤ 200 units / month)
 *  ┌─────────────────────────────────────────────────────────┐
 *  │ Progressive slabs: only units inside each band are      │
 *  │ charged at that band's rate.                            │
 *  │ No per-kW capacity charge.                              │
 *  │ Meter rent = Rs. 75 (single) / Rs. 150 (three-phase).  │
 *  └─────────────────────────────────────────────────────────┘
 *
 *  UNPROTECTED (> 200 units / month)
 *  ┌─────────────────────────────────────────────────────────┐
 *  │ ALL units re-priced at the higher unprotected rates –   │
 *  │ no credit for the first 200 units at protected rates.   │
 *  │ Progressive slabs still apply within the unprotected    │
 *  │ schedule.                                               │
 *  │ Capacity charge = highest-slab rate (Rs./kW) × kW load  │
 *  └─────────────────────────────────────────────────────────┘
 *
 *  TAXES applied on top (both categories)
 *  ┌─────────────────────────────────────────────────────────┐
 *  │ GST 18%  → on (energyCharges + capacityCharges)        │
 *  │ NJ surcharge → Rs./unit × total units                   │
 *  │ FCA          → Rs./unit × total units                   │
 *  │ Meter rent   → flat (GST-exempt)                        │
 *  │ PTV fee      → flat Rs. 35 (GST-exempt)                 │
 *  └─────────────────────────────────────────────────────────┘
 *
 * BillResult shape
 * ────────────────
 *  {
 *    isProtected       : boolean,
 *    units             : number,
 *    sanctionedLoadKW  : number,
 *    connectionType    : 'single' | 'three',
 *    slabBreakdown     : SlabLine[],
 *    energyCharges     : number,   // PKR – sum of all slab amounts
 *    capacityCharges   : number,   // PKR – per-kW charge × load (0 if protected)
 *    capacityRatePerKW : number,   // Rs./kW used (0 if protected)
 *    njSurcharge       : number,   // PKR
 *    fcaCharges        : number,   // PKR – Fuel Cost Adjustment
 *    taxableAmount     : number,   // energyCharges + capacityCharges
 *    gst               : number,   // PKR – 18% of taxableAmount
 *    meterRent         : number,   // PKR – flat monthly
 *    ptvFee            : number,   // PKR – flat Rs. 35
 *    totalBill         : number,   // PKR – grand total (2 dp)
 *    meta              : object,   // from RATES.meta (month, ref, notes)
 *  }
 *
 * SlabLine shape
 * ──────────────
 *  { label: string, units: number, rate: number, amount: number }
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

// ── Module-scope alias ──────────────────────────────────────────────────────
// rates.js runs before this module (document order) and sets window.RATES.
// ES modules are strict and don't resolve bare globals via window, so we
// pull the reference explicitly here once, at module load time.
const RATES = window.RATES;

const Calculator = (() => {

  // ═══════════════════════════════════════════════════════════════════════════
  // PRIVATE HELPERS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Round a number to exactly 2 decimal places (banker's-style avoided; plain
   * half-up rounding is sufficient for PKR billing purposes).
   * @param   {number} n
   * @returns {number}
   */
  function _round(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  /**
   * Distribute totalUnits progressively across the given slab array.
   *
   * Example – 150 units, protected slabs:
   *   Slab  1–50  → 50 units × 5.00  = 250.00
   *   Slab 51–100 → 50 units × 7.77  = 388.50
   *   Slab101–200 → 50 units × 14.00 = 700.00
   *                                  ─────────
   *                             Total = 1,338.50
   *
   * @param   {number}   totalUnits  – consumed kWh (already sanitised)
   * @param   {object[]} slabs       – RATES.protectedSlabs or .unprotectedSlabs
   * @returns {SlabLine[]}
   */
  function _applyProgressiveSlabs(totalUnits, slabs) {
    const breakdown = [];
    let remaining = totalUnits;

    for (const slab of slabs) {
      if (remaining <= 0) break;

      // How many units this slab can absorb
      const slabCapacity = slab.max === Infinity
        ? remaining
        : (slab.max - slab.min + 1);

      const unitsInSlab = Math.min(remaining, slabCapacity);
      const amount      = _round(unitsInSlab * slab.ratePerUnit);

      breakdown.push({
        label:  slab.label,
        units:  unitsInSlab,
        rate:   slab.ratePerUnit,
        amount,
      });

      remaining -= unitsInSlab;
    }

    return breakdown;
  }

  /**
   * Find the slab tier in which totalUnits falls (used to look up the
   * per-kW capacity charge for unprotected consumers).
   *
   * "Highest slab reached" = the slab whose [min, max] range contains the
   * last consumed unit.  For example, 350 units → slab 301–400.
   *
   * @param   {number}   totalUnits
   * @param   {object[]} slabs – RATES.unprotectedSlabs
   * @returns {object}   slab entry
   */
  function _findHighestSlab(totalUnits, slabs) {
    for (const slab of slabs) {
      if (totalUnits <= slab.max) return slab;
    }
    return slabs[slabs.length - 1]; // safeguard: return last slab
  }

  /**
   * Validate and sanitise raw inputs from the DOM.
   * Returns a clean { units, sanctionedLoadKW, connectionType } object,
   * or throws a descriptive Error if inputs are invalid.
   *
   * @param   {*} rawUnits
   * @param   {*} rawKW
   * @param   {*} rawPhase
   * @returns {{ units: number, sanctionedLoadKW: number, connectionType: string }}
   */
  function _sanitise(rawUnits, rawKW, rawPhase) {
    const units = parseInt(rawUnits, 10);
    if (isNaN(units) || units < 0) {
      throw new Error('Please enter a valid number of units consumed (0 or more).');
    }
    if (units > 99999) {
      throw new Error('Units entered seem unusually high. Please double-check.');
    }

    const sanctionedLoadKW = parseFloat(rawKW) || 0;
    if (sanctionedLoadKW < 0) {
      throw new Error('Sanctioned load (kW) cannot be negative.');
    }

    const connectionType = rawPhase === 'three' ? 'three' : 'single';
    return { units, sanctionedLoadKW, connectionType };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PUBLIC API
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Calculate the full monthly electricity bill.
   *
   * @param   {number|string} rawUnits          – consumed kWh (from input field)
   * @param   {number|string} rawSanctionedKW   – sanctioned load in kW
   * @param   {string}        rawConnectionType – 'single' | 'three'
   * @returns {BillResult}
   * @throws  {Error} on invalid inputs (message is safe to display to the user)
   */
  function calculateBill(rawUnits, rawSanctionedKW, rawConnectionType) {

    // ── Step 0: Validate inputs ──────────────────────────────────────────────
    const { units, sanctionedLoadKW, connectionType } =
      _sanitise(rawUnits, rawSanctionedKW, rawConnectionType);

    // ── Step 1: Determine protection status & choose slab table ─────────────
    const isProtected = units <= RATES.protectionThreshold; // ≤ 200
    const slabs       = isProtected
      ? RATES.protectedSlabs
      : RATES.unprotectedSlabs;

    // ── Step 2: Progressive slab breakdown → energy charges ─────────────────
    const slabBreakdown = _applyProgressiveSlabs(units, slabs);
    const energyCharges = _round(
      slabBreakdown.reduce((sum, row) => sum + row.amount, 0)
    );

    // ── Step 3: Per-kW capacity charge (unprotected only) ───────────────────
    let capacityCharges   = 0;
    let capacityRatePerKW = 0;

    if (!isProtected && sanctionedLoadKW > 0) {
      const highestSlab   = _findHighestSlab(units, slabs);
      capacityRatePerKW   = highestSlab.capacityChargePerKW;
      capacityCharges     = _round(capacityRatePerKW * sanctionedLoadKW);
    }

    // ── Step 4: Per-unit surcharges (applied to all consumers) ──────────────
    const t             = RATES.taxes;
    const njSurcharge   = _round(units * t.neelumJhelumSurcharge);  // Rs. 0.35/unit
    const fcaCharges    = _round(units * t.fuelAdjustmentRate);      // Rs. 1.42/unit

    // ── Step 5: GST – only on energy + capacity charges ─────────────────────
    const taxableAmount = _round(energyCharges + capacityCharges);
    const gst           = _round(taxableAmount * t.gstRate);         // 18%

    // ── Step 6: Flat monthly fees (GST-exempt) ───────────────────────────────
    const meterRent = connectionType === 'three'
      ? RATES.meterRent.threePhase    // Rs. 150
      : RATES.meterRent.singlePhase;  // Rs. 75
    const ptvFee = t.ptvFee;           // Rs. 35

    // ── Step 7: Grand total ──────────────────────────────────────────────────
    const totalBill = _round(
      energyCharges +
      capacityCharges +
      njSurcharge +
      fcaCharges +
      gst +
      meterRent +
      ptvFee
    );

    // ── Return full BillResult ───────────────────────────────────────────────
    return {
      isProtected,
      units,
      sanctionedLoadKW,
      connectionType,
      slabBreakdown,       // array of { label, units, rate, amount }
      energyCharges,       // Σ slab amounts
      capacityCharges,     // 0 if protected
      capacityRatePerKW,   // Rs./kW for the highest tier reached
      njSurcharge,         // Neelum-Jhelum per-unit surcharge total
      fcaCharges,          // Fuel Cost Adjustment total
      taxableAmount,       // energyCharges + capacityCharges (GST base)
      gst,                 // 18% GST amount
      meterRent,           // flat Rs. 75 or Rs. 150
      ptvFee,              // flat Rs. 35
      totalBill,           // grand total (PKR, 2 dp)
      meta: RATES.meta,    // { effectiveMonth, determinationRef, lastUpdated }
    };
  }

  // Expose public surface
  return { calculateBill };

})();

// Make Calculator available to app.js (loaded after this file)
window.Calculator = Calculator;
