/**
 * test_archive.js — Verifies 3 archive periods × 2 billing profiles each
 */

// Inline the archive (mirrors rates.js)
const RATES = {
  archive: {
    "2025-12": {
      protectionThreshold: 200,
      protectedSlabs:   [{ min:1,max:50,ratePerUnit:3.95,label:'L1'},{min:51,max:100,ratePerUnit:7.74,label:'L2'},{min:101,max:200,ratePerUnit:11.00,label:'L3'}],
      unprotectedSlabs: [{min:1,max:100,ratePerUnit:17.60,capacityChargePerKW:225,label:'U1'},{min:101,max:200,ratePerUnit:22.15,capacityChargePerKW:250,label:'U2'},{min:201,max:300,ratePerUnit:25.30,capacityChargePerKW:285,label:'U3'},{min:301,max:400,ratePerUnit:28.12,capacityChargePerKW:320,label:'U4'},{min:401,max:500,ratePerUnit:30.18,capacityChargePerKW:400,label:'U5'},{min:501,max:600,ratePerUnit:31.42,capacityChargePerKW:520,label:'U6'},{min:601,max:700,ratePerUnit:32.65,capacityChargePerKW:520,label:'U7'},{min:701,max:Infinity,ratePerUnit:36.20,capacityChargePerKW:520,label:'U8'}],
      taxes: { neelumJhelumSurcharge:0.35, fuelAdjustmentRate:3.12, gstRate:0.18, ptvFee:35 },
      meterRent: { singlePhase:75, threePhase:150 },
      meta: { effectiveMonth:'December 2025', determinationRef:'NEPRA/Tariff/MEPCO-2025-26 (Dec)' },
    },
    "2026-03": {
      protectionThreshold: 200,
      protectedSlabs:   [{min:1,max:50,ratePerUnit:4.50,label:'L1'},{min:51,max:100,ratePerUnit:7.77,label:'L2'},{min:101,max:200,ratePerUnit:12.50,label:'L3'}],
      unprotectedSlabs: [{min:1,max:100,ratePerUnit:20.12,capacityChargePerKW:250,label:'U1'},{min:101,max:200,ratePerUnit:25.90,capacityChargePerKW:275,label:'U2'},{min:201,max:300,ratePerUnit:29.45,capacityChargePerKW:320,label:'U3'},{min:301,max:400,ratePerUnit:33.24,capacityChargePerKW:370,label:'U4'},{min:401,max:500,ratePerUnit:36.18,capacityChargePerKW:460,label:'U5'},{min:501,max:600,ratePerUnit:37.85,capacityChargePerKW:600,label:'U6'},{min:601,max:700,ratePerUnit:39.60,capacityChargePerKW:600,label:'U7'},{min:701,max:Infinity,ratePerUnit:44.20,capacityChargePerKW:600,label:'U8'}],
      taxes: { neelumJhelumSurcharge:0.35, fuelAdjustmentRate:1.42, gstRate:0.18, ptvFee:35 },
      meterRent: { singlePhase:75, threePhase:150 },
      meta: { effectiveMonth:'March 2026', determinationRef:'NEPRA/Tariff/MEPCO-2025-26 (Mar)' },
    },
    "2026-07": {
      protectionThreshold: 200,
      protectedSlabs:   [{min:1,max:50,ratePerUnit:5.00,label:'L1'},{min:51,max:100,ratePerUnit:7.77,label:'L2'},{min:101,max:200,ratePerUnit:14.00,label:'L3'}],
      unprotectedSlabs: [{min:1,max:100,ratePerUnit:22.44,capacityChargePerKW:275,label:'U1'},{min:101,max:200,ratePerUnit:28.91,capacityChargePerKW:300,label:'U2'},{min:201,max:300,ratePerUnit:33.10,capacityChargePerKW:350,label:'U3'},{min:301,max:400,ratePerUnit:36.46,capacityChargePerKW:400,label:'U4'},{min:401,max:500,ratePerUnit:38.95,capacityChargePerKW:500,label:'U5'},{min:501,max:600,ratePerUnit:40.22,capacityChargePerKW:675,label:'U6'},{min:601,max:700,ratePerUnit:41.85,capacityChargePerKW:675,label:'U7'},{min:701,max:Infinity,ratePerUnit:47.20,capacityChargePerKW:675,label:'U8'}],
      taxes: { neelumJhelumSurcharge:0.35, fuelAdjustmentRate:0.83, gstRate:0.18, ptvFee:35 },
      meterRent: { singlePhase:75, threePhase:150 },
      meta: { effectiveMonth:'July 2026', determinationRef:'NEPRA/Tariff/MEPCO-2026-27' },
    },
  }
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const _round = n => Math.round((n + Number.EPSILON) * 100) / 100;
const rs = n => `Rs. ${n.toLocaleString('en',{minimumFractionDigits:2,maximumFractionDigits:2})}`;

function _applyProgressiveSlabs(totalUnits, slabs) {
  const b = []; let r = totalUnits;
  for (const s of slabs) {
    if (r <= 0) break;
    const cap = s.max === Infinity ? r : (s.max - s.min + 1);
    const u = Math.min(r, cap);
    b.push({ label:s.label, units:u, rate:s.ratePerUnit, amount:_round(u*s.ratePerUnit) });
    r -= u;
  }
  return b;
}
function _findHighestSlab(n, slabs) {
  for (const s of slabs) { if (n <= s.max) return s; }
  return slabs[slabs.length-1];
}

function calculateBill(rawUnits, rawKW, rawPhase, rawTariffStatus, selectedMonth, selectedYear) {
  const lookupKey    = `${selectedYear}-${selectedMonth}`;
  const activeTariff = RATES.archive[lookupKey] || RATES.archive['2026-07'];
  const { protectionThreshold, protectedSlabs, unprotectedSlabs, taxes:t, meterRent:mR, meta } = activeTariff;

  const units = parseInt(rawUnits,10), sanctionedLoadKW = parseFloat(rawKW)||0;
  const connectionType = rawPhase==='three'?'three':'single';
  const isProtected = rawTariffStatus!=='unprotected' && units <= protectionThreshold;

  let slabBreakdown=[], energyCharges=0, capacityCharges=0, capacityRatePerKW=0;
  let fcSurcharge=0, electricityDuty=0, qtrAdjustment=0, fpaTaxes=0;

  if (isProtected) {
    slabBreakdown = _applyProgressiveSlabs(units, protectedSlabs);
    energyCharges = _round(slabBreakdown.reduce((s,r)=>s+r.amount,0));
  } else {
    if (units <= protectionThreshold) {
      slabBreakdown = _applyProgressiveSlabs(units, unprotectedSlabs);
      energyCharges = _round(slabBreakdown.reduce((s,r)=>s+r.amount,0));
      const hs = _findHighestSlab(units, unprotectedSlabs);
      if (sanctionedLoadKW > 0) { capacityRatePerKW=hs.capacityChargePerKW; capacityCharges=_round(capacityRatePerKW*sanctionedLoadKW); }
    } else {
      const hs = _findHighestSlab(units, unprotectedSlabs);
      energyCharges = _round(units*hs.ratePerUnit);
      slabBreakdown.push({ label:hs.label+' (Flat)', units, rate:hs.ratePerUnit, amount:energyCharges });
      if (sanctionedLoadKW > 0) { capacityRatePerKW=hs.capacityChargePerKW; capacityCharges=_round(capacityRatePerKW*sanctionedLoadKW); }
    }
    fcSurcharge=_round(units*3.23); electricityDuty=_round(energyCharges*0.015); qtrAdjustment=_round(units*0.35);
  }

  const njSurcharge = _round(units*t.neelumJhelumSurcharge);
  const fcaCharges  = _round(units*t.fuelAdjustmentRate);
  if (!isProtected) { fpaTaxes=_round(_round(fcaCharges*t.gstRate)+_round(fcaCharges*0.015)); }

  const taxableAmount = isProtected
    ? _round(energyCharges+capacityCharges)
    : _round(energyCharges+capacityCharges+fcSurcharge+electricityDuty+qtrAdjustment+njSurcharge);

  let gst = _round(taxableAmount*t.gstRate);
  if (!isProtected) gst = _round(gst+_round(fcaCharges*t.gstRate));

  const meterRent = connectionType==='three' ? mR.threePhase : mR.singlePhase;
  const extraUnprotected = isProtected ? 0 : _round(fcSurcharge+electricityDuty+qtrAdjustment+fpaTaxes);

  const totalBill = Math.round(energyCharges+capacityCharges+njSurcharge+fcaCharges+gst+meterRent+t.ptvFee+extraUnprotected);

  return { isProtected, units, energyCharges, capacityCharges, njSurcharge, fcaCharges, taxableAmount, gst, meterRent, ptvFee:t.ptvFee, totalBill, meta };
}

// ── Test runner ───────────────────────────────────────────────────────────────
let pass=0, fail=0;
function assert(label, got, exp, tol=0.05) {
  if (Math.abs(got-exp)<=tol) { console.log(`  PASS  ${label.padEnd(55)}: ${rs(got)}`); pass++; }
  else { console.log(`  FAIL  ${label.padEnd(55)}: got ${rs(got)}, exp ${rs(exp)}`); fail++; }
}

// ══════════════════════════════════════════════════════════════════════════════
// PERIOD 1 — 2025-12 (Dec 2025, FCA=3.12)
// Protected 150u, 1kW: energy=50×3.95+50×7.74+50×11=197.50+387+550=1134.50
//   NJ=52.50, FCA=150×3.12=468, GST=1134.50×0.18=204.21
//   Total=1134.50+0+52.50+468+204.21+75+35 = 1969.21 → 1969
const p1 = calculateBill(150, 1, 'single', 'protected', '12', '2025');
console.log('\n════ 2025-12 / Protected 150u, 1kW ════');
console.log('  Period :', p1.meta.effectiveMonth);
console.log('  Energy :', rs(p1.energyCharges), '  (exp 1134.50)');
console.log('  FCA    :', rs(p1.fcaCharges),    '  (exp 468.00 = 150×3.12)');
console.log('  TOTAL  :', rs(p1.totalBill),      '  (exp ~1969)');
assert('2025-12 | protected | energyCharges',  p1.energyCharges, 1134.50);
assert('2025-12 | protected | fcaCharges',     p1.fcaCharges,     468.00);
assert('2025-12 | protected | totalBill',      p1.totalBill,      1969);

// ══════════════════════════════════════════════════════════════════════════════
// PERIOD 2 — 2025-12 (Dec 2025), Forced-Unprotected 168u, 2kW
// Progressive unprotected: 100×17.60=1760 + 68×22.15=1506.20 = energy=3266.20
// capacity: highest slab for 168u = U2(101-200) → 250/kW × 2 = 500
// FCA = 168×3.12 = 524.16
const p2 = calculateBill(168, 2, 'single', 'unprotected', '12', '2025');
console.log('\n════ 2025-12 / Unprotected 168u, 2kW (critical case) ════');
console.log('  Period   :', p2.meta.effectiveMonth);
console.log('  Energy   :', rs(p2.energyCharges),   '  (exp 3266.20)');
console.log('  Capacity :', rs(p2.capacityCharges), '  (exp 500.00 = 2×250)');
console.log('  FCA      :', rs(p2.fcaCharges),      '  (exp 524.16 = 168×3.12)');
console.log('  TOTAL    :', rs(p2.totalBill));
assert('2025-12 | unprotected-low | energyCharges',   p2.energyCharges,   3266.20);
assert('2025-12 | unprotected-low | capacityCharges', p2.capacityCharges,  500.00);
assert('2025-12 | unprotected-low | fcaCharges',      p2.fcaCharges,       524.16);

// ══════════════════════════════════════════════════════════════════════════════
// PERIOD 3 — 2026-03 (March 2026, FCA=1.42), Protected 150u
// energy=50×4.50+50×7.77+50×12.50=225+388.50+625=1238.50
// FCA=150×1.42=213  NJ=52.50  GST=1238.50×0.18=222.93
// Total=1238.50+0+52.50+213+222.93+75+35=1836.93→1837
const p3 = calculateBill(150, 1, 'single', 'protected', '03', '2026');
console.log('\n════ 2026-03 / Protected 150u, 1kW ════');
console.log('  Period :', p3.meta.effectiveMonth);
console.log('  Energy :', rs(p3.energyCharges), '  (exp 1238.50)');
console.log('  FCA    :', rs(p3.fcaCharges),    '  (exp 213.00 = 150×1.42)');
console.log('  TOTAL  :', rs(p3.totalBill),      '  (exp ~1837)');
assert('2026-03 | protected | energyCharges', p3.energyCharges, 1238.50);
assert('2026-03 | protected | fcaCharges',    p3.fcaCharges,     213.00);
assert('2026-03 | protected | totalBill',     p3.totalBill,      1837);

// ══════════════════════════════════════════════════════════════════════════════
// PERIOD 4 — 2026-07 (July 2026, current, FCA=0.83), Protected 150u
// energy=50×5+50×7.77+50×14=250+388.50+700=1338.50
// FCA=150×0.83=124.50  GST=1338.50×0.18=240.93  Total→1866
const p4 = calculateBill(150, 1, 'single', 'protected', '07', '2026');
console.log('\n════ 2026-07 / Protected 150u, 1kW (default) ════');
console.log('  Period :', p4.meta.effectiveMonth);
console.log('  Energy :', rs(p4.energyCharges), '  (exp 1338.50)');
console.log('  FCA    :', rs(p4.fcaCharges),    '  (exp 124.50 = 150×0.83)');
console.log('  TOTAL  :', rs(p4.totalBill),      '  (exp 1866)');
assert('2026-07 | protected | energyCharges', p4.energyCharges, 1338.50);
assert('2026-07 | protected | fcaCharges',    p4.fcaCharges,     124.50);
assert('2026-07 | protected | totalBill',     p4.totalBill,      1866);

// ══════════════════════════════════════════════════════════════════════════════
// PERIOD 5 — Unknown key "2025-06" → fallback to 2026-07
const p5 = calculateBill(150, 1, 'single', 'protected', '06', '2025');
console.log('\n════ 2025-06 (UNKNOWN KEY → fallback 2026-07) ════');
console.log('  Period :', p5.meta.effectiveMonth, '  (should say July 2026 — fallback)');
assert('2025-06 | fallback | energyCharges (=2026-07)', p5.energyCharges, 1338.50);
assert('2025-06 | fallback | totalBill     (=2026-07)', p5.totalBill,     1866);

console.log(`\n  ── ${pass} PASSED / ${fail} FAILED ──\n`);
