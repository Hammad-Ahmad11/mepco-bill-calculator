/**
 * rates.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Official NEPRA Tariff Rates & Regulatory Surcharges — MEPCO Domestic (2026).
 *
 * This file is the single source of truth for all tariff data.
 * It sets window.RATES which is consumed by calculator.js.
 *
 * Source : NEPRA Schedule of Tariffs Determination — February 2026
 * Ref    : NEPRA/Tariff/MEPCO-2025-26
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

window.RATES = Object.freeze({

  // ── Consumer Protection Threshold ──────────────────────────────────────────
  // A consumer is PROTECTED if monthly consumption <= protectionThreshold units.
  // Above this threshold ALL units are billed at a FLAT unprotected rate.
  protectionThreshold: 200,

  // ── Protected Consumer Slabs (<= 200 units/month) ─────────────────────────
  // Progressive billing: only units within each band charged at that band's rate.
  // No capacity charge applies to protected consumers.
  protectedSlabs: Object.freeze([
    Object.freeze({ min: 1,   max: 50,  ratePerUnit: 5.00,  label: 'Lifeline (1–50 units)'    }),
    Object.freeze({ min: 51,  max: 100, ratePerUnit: 7.77,  label: 'Protected (51–100 units)'  }),
    Object.freeze({ min: 101, max: 200, ratePerUnit: 14.00, label: 'Protected (101–200 units)' }),
  ]),

  // ── Unprotected Consumer Slabs (> 200 units/month) ────────────────────────
  // FLAT billing: ALL units billed at the rate of the highest reached slab.
  // Capacity charge (Rs./kW/month) also comes from the highest reached slab.
  unprotectedSlabs: Object.freeze([
    Object.freeze({ min: 1,   max: 100,      ratePerUnit: 22.44, capacityChargePerKW: 275, label: 'Unprotected (1–100 units)'     }),
    Object.freeze({ min: 101, max: 200,      ratePerUnit: 28.91, capacityChargePerKW: 300, label: 'Unprotected (101–200 units)'   }),
    Object.freeze({ min: 201, max: 300,      ratePerUnit: 33.10, capacityChargePerKW: 350, label: 'Unprotected (201–300 units)'   }),
    Object.freeze({ min: 301, max: 400,      ratePerUnit: 36.46, capacityChargePerKW: 400, label: 'Unprotected (301–400 units)'   }),
    Object.freeze({ min: 401, max: 500,      ratePerUnit: 38.95, capacityChargePerKW: 500, label: 'Unprotected (401–500 units)'   }),
    Object.freeze({ min: 501, max: 600,      ratePerUnit: 40.22, capacityChargePerKW: 675, label: 'Unprotected (501–600 units)'   }),
    Object.freeze({ min: 601, max: 700,      ratePerUnit: 41.85, capacityChargePerKW: 675, label: 'Unprotected (601–700 units)'   }),
    Object.freeze({ min: 701, max: Infinity, ratePerUnit: 47.20, capacityChargePerKW: 675, label: 'Unprotected (Above 700 units)' }),
  ]),

  // ── Taxes & Surcharges ─────────────────────────────────────────────────────
  taxes: Object.freeze({
    neelumJhelumSurcharge: 0.35,   // Rs. 0.35/unit — NJ Hydropower Project levy
    fuelAdjustmentRate:    0.83,   // Rs. 0.83/unit — FCA (calculated from actual bill averages)
    gstRate:               0.18,   // 18% General Sales Tax
    ptvFee:                35,     // Rs. 35/month — fixed, GST-exempt
  }),

  // ── Meter Rent (GST-exempt flat monthly charge) ───────────────────────────
  meterRent: Object.freeze({
    singlePhase: 75,    // Rs. 75/month for single-phase connections
    threePhase:  150,   // Rs. 150/month for three-phase connections
  }),

  // ── Connection Types (populates the phase <select> in the UI) ────────────
  connectionTypes: Object.freeze([
    Object.freeze({ id: 'single', label: 'Single Phase (1-Phase) — Rs. 75 meter rent' }),
    Object.freeze({ id: 'three',  label: 'Three Phase (3-Phase)  — Rs. 150 meter rent' }),
  ]),

  // ── Metadata ───────────────────────────────────────────────────────────────
  meta: Object.freeze({
    effectiveMonth:   'February 2026',
    determinationRef: 'NEPRA/Tariff/MEPCO-2025-26',
    lastUpdated:      '2026-02-01',
    notes:            'FCA of Rs. 0.83/unit derived from actual bill averages for Feb 2026.',
  }),

});