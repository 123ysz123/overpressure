/* ==========================================================================
   OVERPRESSURE — physics.js unit tests
   Run with:  node --test tests/
   Uses only Node's built-in test runner; no dependencies.
   ========================================================================== */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/* physics.js is a browser IIFE that attaches to window.NE — evaluate it in a
   minimal sandbox so the tests exercise the exact file shipped to the page. */
function loadPhysics() {
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'physics.js'), 'utf8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'js/physics.js' });
  return sandbox.window.NE.physics;
}
const P = loadPhysics();

const BASE = { windTo: 70, windSpeed: 10, density: 0.5 };
function calc(overrides) {
  return P.compute(Object.assign({}, BASE, overrides));
}
function close(actual, expected, tol, msg) {
  assert.ok(Math.abs(actual - expected) <= tol,
    (msg || 'value') + ': expected ' + expected + ' ± ' + tol + ', got ' + actual);
}
function cubeRoot(y) { return Math.cbrt(y); }

/* ─────────────────────────── blast scaling ─────────────────────────── */

test('optimal burst height scales with the cube root of yield', () => {
  const h1 = P.optimalHobM(1, 5);
  const h8 = P.optimalHobM(8, 5);
  const h1000 = P.optimalHobM(1000, 5);
  assert.ok(h1 > 0);
  close(h8 / h1, 2, 1e-9, '8 kt vs 1 kt');
  close(h1000 / h1, 10, 1e-9, '1000 kt vs 1 kt');
  // higher overpressure contours peak closer to the ground
  assert.ok(P.optimalHobM(20, 20) < P.optimalHobM(20, 5));
  assert.ok(P.optimalHobM(20, 5) < P.optimalHobM(20, 1));
});

test('blast radius at optimal airburst scales with yield^(1/3)', () => {
  const y1 = 20, y2 = 160; // 8× yield → 2× radius
  const a = calc({ yieldKt: y1, hobM: P.optimalHobM(y1, 5) });
  const b = calc({ yieldKt: y2, hobM: P.optimalHobM(y2, 5) });
  close(b.r5Km / a.r5Km, 2, 1e-9, '5 psi ratio');
  close(b.r20Km / a.r20Km, 2, 1e-9, '20 psi ratio');
  close(b.r1Km / a.r1Km, 2, 1e-9, '1 psi ratio');
});

test('blast radius grows monotonically with yield at fixed height of burst', () => {
  // surface burst: monotonic across the full yield range
  let prev = 0;
  for (const y of [0.02, 1, 15, 300, 15000]) {
    const r = calc({ yieldKt: y, hobM: 0 }).r5Km;
    assert.ok(r > prev, 'r5 should increase (surface): yield ' + y);
    prev = r;
  }
  // at 500 m HOB only yields whose optimum exceeds that height keep a 5 psi ring
  prev = 0;
  for (const y of [1, 15, 300, 15000]) {
    const r = calc({ yieldKt: y, hobM: 500 }).r5Km;
    assert.ok(r > prev, 'r5 should increase (hob 500 m): yield ' + y);
    prev = r;
  }
  // at a fixed scaled height (half the optimal HOB) radius scales exactly as Y^(1/3)
  const a = calc({ yieldKt: 10, hobM: P.optimalHobM(10, 5) * 0.5 });
  const b = calc({ yieldKt: 80, hobM: P.optimalHobM(80, 5) * 0.5 });
  close(b.r5Km / a.r5Km, 2, 1e-9, 'fixed scaled height ratio');
});

test('5 psi radius peaks near optimal HOB and decays above it', () => {
  const Y = 20;
  const opt = P.optimalHobM(Y, 5);
  const surface = calc({ yieldKt: Y, hobM: 0 });
  const nearOpt = calc({ yieldKt: Y, hobM: opt });
  const high = calc({ yieldKt: Y, hobM: opt * 2 });
  const extreme = calc({ yieldKt: Y, hobM: 20000 });

  assert.ok(surface.r5Km > 0);
  assert.ok(nearOpt.r5Km > surface.r5Km, 'airburst near optimum should out-range surface burst');
  assert.ok(high.r5Km < nearOpt.r5Km, 'radius should shrink above optimum height');
  assert.ok(high.r5Km > 0);
  assert.equal(extreme.r5Km, 0, 'radius collapses to 0 once HOB exceeds the optimum radius');

  // surface burst is monotonic up to the optimum
  const low = calc({ yieldKt: Y, hobM: opt * 0.25 });
  assert.ok(low.r5Km > surface.r5Km && low.r5Km < nearOpt.r5Km);
});

test('blast rings are ordered 20 psi < 5 psi < 1 psi at optimum airburst', () => {
  const e = calc({ yieldKt: 100, hobM: P.optimalHobM(100, 5) });
  assert.ok(e.r20Km > 0);
  assert.ok(e.r20Km < e.r5Km);
  assert.ok(e.r5Km < e.r1Km);
});

/* ─────────────────────────── thermal radiation ─────────────────────────── */

test('thermal ground radius is the slant range projected by burst height', () => {
  const Y = 20;
  // for airbursts the slant range depends only on yield (not HOB), so
  // sqrt(ground² + h²) must stay constant as HOB changes below the slant range
  const a = calc({ yieldKt: Y, hobM: 100 });
  const b = calc({ yieldKt: Y, hobM: 300 });
  const slantA = Math.hypot(a.thermal3Km, 0.1);
  const slantB = Math.hypot(b.thermal3Km, 0.3);
  close(slantA, slantB, 1e-9, 'third-degree slant range');
  assert.ok(b.thermal3Km < a.thermal3Km, 'ground radius shrinks as HOB rises');

  // surface burst returns the surface-coupled slant range directly
  const s = calc({ yieldKt: Y, hobM: 0 });
  assert.ok(s.thermal3Km > 0);
  assert.ok(s.thermal3Km < slantA, 'surface coupling (0.7×) gives a shorter slant range than airburst');

  // burn degree ordering
  assert.ok(a.thermal3Km < a.thermal2Km);
  assert.ok(a.thermal2Km < a.thermal1Km);
});

test('thermal radius returns 0 when burst height exceeds the slant range', () => {
  const e = calc({ yieldKt: 20, hobM: 20000 });
  assert.equal(e.thermal3Km, 0);
  assert.equal(e.thermal2Km, 0);
  assert.equal(e.thermal1Km, 0);
  // never negative, even far above the atmosphere-like extremes
  assert.ok(e.thermal1Km >= 0);
});

/* ─────────────────────────── prompt radiation ─────────────────────────── */

test('radiation contour projects slant range onto the ground', () => {
  const Y = 20;
  const a = calc({ yieldKt: Y, hobM: 50 });
  const b = calc({ yieldKt: Y, hobM: 200 });
  assert.ok(a.rad500Km > 0);
  const slantA = Math.hypot(a.rad500Km, 0.05);
  const slantB = Math.hypot(b.rad500Km, 0.2);
  close(slantA, slantB, 1e-9, '500 rem slant range');
  assert.ok(b.rad500Km < a.rad500Km);
  assert.ok(a.rad500Km < a.rad100Km, '100 rem contour reaches farther than 500 rem');
  // surface burst is weaker than airburst at the same yield
  const s = calc({ yieldKt: Y, hobM: 0 });
  assert.ok(s.rad500Km > 0);
});

test('radiation contour returns 0 when HOB exceeds slant range', () => {
  // 20 kt at 2 km: above the prompt-radiation slant range → contour vanishes
  const high = calc({ yieldKt: 20, hobM: 2000 });
  assert.equal(high.rad500Km, 0);
  assert.equal(high.rad100Km, 0);
  // 1.2 Mt at its optimal airburst (~3.05 km): 500 rem contour is below ground
  const b83 = calc({ yieldKt: 1200, hobM: P.optimalHobM(1200, 5) });
  assert.equal(b83.rad500Km, 0);
  assert.ok(b83.rad100Km >= 0);
});

/* ─────────────────────────── fallout ─────────────────────────── */

test('fallout plume disappears at or above the stabilisation threshold', () => {
  const Y = 20;
  const thr = P.falloutThresholdM(Y);
  assert.ok(thr > 0);

  const surface = calc({ yieldKt: Y, hobM: 0 });
  assert.equal(surface.plume.exists, true);
  assert.equal(surface.plume.fraction, 1);
  assert.ok(surface.plume.L500Km > 0);

  const half = calc({ yieldKt: Y, hobM: thr * 0.5 });
  assert.equal(half.plume.exists, true);
  assert.ok(half.plume.fraction > 0 && half.plume.fraction < 1);

  const atThreshold = calc({ yieldKt: Y, hobM: thr });
  assert.equal(atThreshold.plume.exists, false);
  assert.equal(atThreshold.plume.fraction, 0);
  assert.equal(atThreshold.plume.L500Km, 0);

  const above = calc({ yieldKt: Y, hobM: thr * 1.5 });
  assert.equal(above.plume.exists, false);

  // threshold itself scales as Y^0.4
  close(P.falloutThresholdM(160) / P.falloutThresholdM(10), Math.pow(16, 0.4), 1e-9, 'threshold scaling');
});

test('surface burst produces fallout, high airburst does not', () => {
  const surface = calc({ yieldKt: 20, hobM: 0 });
  const air = calc({ yieldKt: 20, hobM: P.optimalHobM(20, 5) });
  assert.equal(surface.plume.exists, true);
  assert.equal(air.plume.exists, false);
  assert.ok(surface.plume.L100Km > surface.plume.L500Km);
});

/* ─────────────────────────── master compute() ─────────────────────────── */

test('compute() clamps yield and burst height to valid ranges', () => {
  const tiny = calc({ yieldKt: 0.0001, hobM: -50 });
  assert.equal(tiny.yieldKt, P.Y_MIN);
  assert.equal(tiny.hobM, 0);
  assert.equal(tiny.regime, '触地爆');
  assert.equal(tiny.airburst, false);
  assert.ok(tiny.craterDepthKm > 0);

  const huge = calc({ yieldKt: 1e9, hobM: 0 });
  assert.equal(huge.yieldKt, P.Y_MAX);
  assert.ok(Number.isFinite(huge.r5Km));
});

test('compute() returns a complete, finite, non-negative effect set', () => {
  const e = calc({ yieldKt: 150, hobM: P.optimalHobM(150, 5) });
  const keys = [
    'fireballKm', 'r20Km', 'r5Km', 'r1Km', 'thermal3Km', 'thermal2Km', 'thermal1Km',
    'rad500Km', 'rad100Km', 'outerRadiusKm', 'fitRadiusKm', 'seismicMag',
    'thermalPulseSec', 'hopt5M', 'hobMaxM', 'falloutThresholdM'
  ];
  for (const k of keys) {
    assert.ok(Number.isFinite(e[k]), k + ' should be finite');
    assert.ok(e[k] >= 0, k + ' should be non-negative');
  }
  assert.ok(e.outerRadiusKm >= e.r5Km && e.outerRadiusKm >= e.thermal3Km && e.outerRadiusKm >= e.fireballKm);
  assert.ok(e.fitRadiusKm >= e.outerRadiusKm);
  assert.ok(e.arrival5Sec > 0 && e.positive5Sec > 0);
  assert.ok(e.arrival5Sec > e.positive5Sec, 'arrival precedes end of positive phase');
  assert.equal(e.craterDepthKm, 0, 'airburst has no crater');
  assert.ok(e.casualties.fatalities >= 0 && e.casualties.injuries >= 0);
  assert.ok(e.casualties.population >= e.casualties.fatalities);
});

test('compute() classifies burst regime from scaled height', () => {
  const Y = 20;
  const opt = P.optimalHobM(Y, 5);
  assert.equal(calc({ yieldKt: Y, hobM: 0 }).regimeEn, 'SURFACE BURST');
  assert.equal(calc({ yieldKt: Y, hobM: opt * 0.03 }).regimeEn, 'NEAR-SURFACE');
  assert.equal(calc({ yieldKt: Y, hobM: opt * 0.3 }).regimeEn, 'LOW AIRBURST');
  assert.equal(calc({ yieldKt: Y, hobM: opt }).regimeEn, 'OPTIMAL AIRBURST');
  assert.equal(calc({ yieldKt: Y, hobM: opt * 2 }).regimeEn, 'HIGH AIRBURST');
  assert.equal(calc({ yieldKt: Y, hobM: opt * 4 }).regimeEn, 'EXO-ATMOSPHERIC');
});

test('reference cases match the published fit outputs', () => {
  // 15 kt at 580 m (near-optimal airburst)
  const ref15 = calc({ yieldKt: 15, hobM: 580 });
  close(ref15.r5Km, 1.619, 0.005, '15 kt / 580 m 5 psi radius (km)');
  close(ref15.r20Km, 0.684, 0.005, '15 kt / 580 m 20 psi radius (km)');
  close(ref15.thermal3Km, 2.078, 0.005, '15 kt / 580 m 3rd-degree thermal radius (km)');
  close(ref15.arrival5Sec, 3.60, 0.02, '15 kt / 580 m 5 psi arrival (s)');
  close(ref15.positive5Sec, 1.03, 0.02, '15 kt / 580 m 5 psi positive phase (s)');

  // B83: 1.2 Mt at its optimal 5 psi airburst
  const b83 = calc({ yieldKt: 1200, hobM: P.optimalHobM(1200, 5) });
  close(b83.r5Km, 7.40, 0.02, 'B83 5 psi radius (km)');
  close(b83.r1Km, 19.30, 0.05, 'B83 1 psi radius (km)');
  close(b83.fireballKm, 1.143, 0.005, 'B83 fireball radius (km)');
});

test('fireball radius converts burst height from metres to feet', () => {
  // 20 kt: contact 290*Y^0.4 ft = 0.293 km, airburst 220*Y^0.4 ft = 0.222 km
  close(calc({ yieldKt: 20, hobM: 0 }).fireballKm, 0.2930, 0.001, '20 kt contact fireball (km)');
  close(calc({ yieldKt: 20, hobM: 30 }).fireballKm, 0.2825, 0.001, '20 kt at 30 m interpolated fireball (km)');
  close(calc({ yieldKt: 20, hobM: 778 }).fireballKm, 0.2223, 0.001, '20 kt optimal airburst fireball (km)');
  // 50 Mt at 4 000 m lies between the contact and airburst plateaus
  const fb50 = calc({ yieldKt: 50000, hobM: 4000 }).fireballKm;
  close(fb50, 5.144, 0.01, '50 Mt / 4 000 m fireball (km)');
  assert.ok(fb50 > 5.083 && fb50 < 6.700, '50 Mt / 4 000 m fireball between airburst and contact limits');
});
