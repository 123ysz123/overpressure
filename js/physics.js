/* ==========================================================================
   OVERPRESSURE — effects engine
   Simplified nuclear weapons effects model.
   Curve fits and scaling relations follow:
     - Fletcher, Albright, Perret et al., "Nuclear Bomb Effects Computer", CEX-62.2 (1962)
     - Glasstone & Dolan, "The Effects of Nuclear Weapons", 3rd ed. (1977)
     - Wellerstein, NUKEMAP (methodology reference)
   All outputs are estimates for education / simulation, not operational values.
   ========================================================================== */
(function () {
  'use strict';
  var NE = (window.NE = window.NE || {});

  var MI_TO_KM = 1.609344;
  var FT_TO_KM = 0.0003048;
  var KM_TO_MI = 1 / MI_TO_KM;

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  /* log10-polynomial evaluated as 10^(sum(c_i * (log10 x)^i)) */
  function logPoly(x, coeffs) {
    var l = Math.log10(x), s = 0, p = 1;
    for (var i = 0; i < coeffs.length; i++) { s += coeffs[i] * p; p *= l; }
    return Math.pow(10, s);
  }
  /* polynomial in ln(x) (used for thermal burn thresholds) */
  function lnPoly(x, coeffs) {
    var l = Math.log(x), s = 0, p = 1;
    for (var i = 0; i < coeffs.length; i++) { s += coeffs[i] * p; p *= l; }
    return s;
  }

  /* ---------- CEX-62.2 curve fits ---------- */
  var EQ = {
    surfR: [-0.1307982, -0.6836211, 0.1091296, -0.0167348],      // 2-5  psi -> scaled ground range (mi at 1 kt, surface)
    optR: [0.1292768, -0.7227471, 0.0147366, 0.0135239],         // 2-61 psi -> scaled ground range (mi at 1 kt, optimum HOB)
    optH: [3.2015016, -0.3263444],                               // 2-78 psi -> scaled optimum HOB (ft at 1 kt)
    thermQ: [-0.0193419, -0.4804553, -0.0055685, 0.0002013],     // 2-108 Q/Y -> slant distance (mi)
    arrival: [0.6078753, 1.1039021, -0.2836934, 0.1006855],      // 2-12 scaled range -> arrival time (s)
    duration: [-0.1739890, 0.5265382, -0.0772505, 0.0654855],    // 2-8  scaled range -> positive phase (s)
    radScale: [-2.1343121, 5.6948378, -5.7707609, 2.7712520, -0.6206012, 0.0526380] // 2-115
  };

  var Q_FITS = {
    1: [1.93566176470914, 0.325315457507999, -0.113516274769641, 0.0300971575115961, -0.00330445814836616, 0.000129665656335876],
    2: [4.0147058823566697, 0.37180525416799937, -0.045026131075683193, 0.013549565337157871, -0.0016559848551158524, 0.000070380159845451207],
    3: [5.9981617647112317, 0.53350791551060528, -0.023435878115600033, 0.010395274013807305, -0.0014366360115630195, 0.000063930657856814399]
  };

  var Y_MIN = 0.01;
  var Y_MAX = 100000;

  /* ---------- geometry helpers ---------- */
  function destPoint(lat, lon, bearingDeg, distKm) {
    var R = 6371.0088;
    var br = bearingDeg * Math.PI / 180;
    var p1 = lat * Math.PI / 180, l1 = lon * Math.PI / 180;
    var p2 = Math.asin(Math.sin(p1) * Math.cos(distKm / R) + Math.cos(p1) * Math.sin(distKm / R) * Math.cos(br));
    var l2 = l1 + Math.atan2(Math.sin(br) * Math.sin(distKm / R) * Math.cos(p1), Math.cos(distKm / R) - Math.sin(p1) * Math.sin(p2));
    return { lat: p2 * 180 / Math.PI, lon: ((l2 * 180 / Math.PI + 540) % 360) - 180 };
  }
  function haversineKm(lat1, lon1, lat2, lon2) {
    var R = 6371.0088, d2r = Math.PI / 180;
    var dp = (lat2 - lat1) * d2r, dl = (lon2 - lon1) * d2r;
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(lat1 * d2r) * Math.cos(lat2 * d2r) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* ---------- height of burst ---------- */
  function optimalHobM(yieldKt, psi) {
    psi = psi || 5;
    return logPoly(clamp(psi, 1, 200), EQ.optH) * Math.cbrt(yieldKt) * FT_TO_KM * 1000;
  }
  function niceCeil(v) {
    if (v <= 500) return 500;
    if (v <= 1000) return Math.ceil(v / 100) * 100;
    if (v <= 10000) return Math.ceil(v / 500) * 500;
    if (v <= 40000) return Math.ceil(v / 1000) * 1000;
    return Math.ceil(v / 5000) * 5000;
  }
  function hobMaxM(yieldKt) {
    var opt = optimalHobM(yieldKt, 5);
    return niceCeil(Math.max(600, opt * 3.4));
  }
  function hobStep(maxM) {
    if (maxM <= 1000) return 5;
    if (maxM <= 5000) return 10;
    if (maxM <= 15000) return 25;
    return 50;
  }

  /* ---------- blast ---------- */
  function surfaceRadiusKm(yieldKt, psi) {
    psi = clamp(psi, 1, 200);
    return logPoly(psi, EQ.surfR) * Math.cbrt(yieldKt) * MI_TO_KM;
  }
  function optimumRadiusKm(yieldKt, psi) {
    psi = clamp(psi, 1, 200);
    return logPoly(psi, EQ.optR) * Math.cbrt(yieldKt) * MI_TO_KM;
  }
  /*
    Ground range at arbitrary HOB. Interpolates from surface-burst coupling to the
    optimum airburst radius, then decays elliptically above the optimum height.
  */
  function blastRadiusKm(yieldKt, psi, hobM) {
    var rs = surfaceRadiusKm(yieldKt, psi);
    if (hobM <= 0) return rs;
    var ro = optimumRadiusKm(yieldKt, psi);
    var ho = optimalHobM(yieldKt, psi) / 1000; // km
    var h = hobM / 1000;                        // km
    if (h <= ho) {
      var t = ho > 0 ? h / ho : 1;
      return rs + (ro - rs) * Math.pow(t, 0.85);
    }
    var dh = h - ho;
    return Math.sqrt(Math.max(0, ro * ro - dh * dh * 0.94));
  }

  function fireballRadiusKm(yieldKt, hobM) {
    var y = Math.max(yieldKt, 0.001);
    var hobFt = hobM / (FT_TO_KM * 1000); // metres -> feet
    var contact = 290 * Math.pow(y, 0.4);       // ft, max fireball radius (contact burst)
    var air = 220 * Math.pow(y, 0.4);           // ft, max fireball radius (airburst)
    var contactHob = 5 * Math.pow(y, 0.3);       // ft
    var airHob = 180 * Math.pow(y, 0.4);         // ft
    var r;
    if (hobFt <= contactHob) r = contact;
    else if (hobFt >= airHob) r = air;
    else r = lerp(contact, air, (hobFt - contactHob) / (airHob - contactHob));
    return r * FT_TO_KM;
  }

  function craterKm(yieldKt) {
    var c = Math.cbrt(yieldKt);
    return {
      lipKm: 0.02398 * c * MI_TO_KM,
      radiusKm: 0.01199 * c * MI_TO_KM,
      depthKm: 0.005739 * c * MI_TO_KM
    };
  }

  /* ---------- thermal ---------- */
  function thermalQ(yieldKt, degree) {
    var y = clamp(yieldKt, 1, 20000);
    return lnPoly(y, Q_FITS[degree]);
  }
  function thermalSlantAt(q, yieldKt, airburst) {
    var denom = airburst ? yieldKt : 0.7 * yieldKt;
    var x = clamp(q / denom, 0.0001, 100);
    return logPoly(x, EQ.thermQ) * MI_TO_KM;
  }
  function thermalSlantKm(yieldKt, degree, airburst) {
    if (yieldKt < 1) {
      return thermalSlantAt(thermalQ(1, degree), 1, airburst) * Math.cbrt(yieldKt);
    }
    if (yieldKt > 20000) {
      return thermalSlantAt(thermalQ(20000, degree), 20000, airburst) * Math.cbrt(yieldKt / 20000);
    }
    return thermalSlantAt(thermalQ(yieldKt, degree), yieldKt, airburst);
  }
  function thermalRadiusKm(yieldKt, degree, hobM) {
    var air = hobM > 0;
    var slant = thermalSlantKm(yieldKt, degree, air);
    if (!air) return slant;
    var h = hobM / 1000;
    return Math.sqrt(Math.max(0, slant * slant - h * h));
  }
  function thermalPulseSec(yieldKt) {
    return clamp(0.30 * Math.pow(Math.max(yieldKt, 0.001), 0.58), 0.2, 95);
  }

  /* ---------- prompt radiation ---------- */
  function radDose(yieldKt, distMi, airburst) {
    var y = yieldKt, yscale = 1;
    if (y < 1) { yscale = 100; y = y * 100; }
    var sf = y < 10 ? 1 : logPoly(y, EQ.radScale);
    var surface = airburst ? 1 : 2 / 3;
    var rho = airburst ? 0.9 : 1;
    var r = (y / (distMi * distMi)) * (
      4997.41 * Math.exp(-9.263158 * rho * distMi) +
      surface * 1033 * sf * Math.exp(-5.415384 * rho * distMi)
    );
    return r / yscale;
  }
  function radSlantKm(yieldKt, rem, airburst) {
    var yFit = clamp(yieldKt, 0.001, 20000);
    var scale = 1;
    if (yieldKt > 20000) scale = Math.cbrt(yieldKt / 20000);
    var lo = 0.0005, hi = 40; // miles
    for (var i = 0; i < 70; i++) {
      var mid = (lo + hi) / 2;
      if (radDose(yFit, mid, airburst) > rem) lo = mid; else hi = mid;
    }
    return ((lo + hi) / 2) * MI_TO_KM * scale;
  }
  function radiationRadiusKm(yieldKt, rem, hobM) {
    var air = hobM > 0;
    var slant = radSlantKm(yieldKt, rem, air);
    if (!air) return slant;
    var h = hobM / 1000;
    return Math.sqrt(Math.max(0, slant * slant - h * h));
  }

  /* ---------- blast wave timing ---------- */
  function arrivalTimeSec(yieldKt, groundKm, hobM) {
    var slantMi = Math.sqrt(groundKm * groundKm + (hobM / 1000) * (hobM / 1000)) * KM_TO_MI;
    var x = slantMi / Math.cbrt(yieldKt);
    if (x < 0.057) return null;
    x = Math.min(x, 1.10);
    return logPoly(x, EQ.arrival) * Math.cbrt(yieldKt);
  }
  function positivePhaseSec(yieldKt, groundKm, hobM) {
    var slantMi = Math.sqrt(groundKm * groundKm + (hobM / 1000) * (hobM / 1000)) * KM_TO_MI;
    var x = slantMi / Math.cbrt(yieldKt);
    if (x < 0.0677) return null;
    x = Math.min(x, 0.74);
    return logPoly(x, EQ.duration) * Math.cbrt(yieldKt);
  }

  /* ---------- fallout ---------- */
  function falloutThresholdM(yieldKt) {
    return 0.03409 * Math.pow(Math.max(yieldKt, 0.001), 0.4) * MI_TO_KM * 1000;
  }
  function computeFallout(yieldKt, hobM, windToDeg, windSpeedKmh) {
    var thresholdM = falloutThresholdM(yieldKt);
    var fraction;
    if (hobM <= 0) fraction = 1;
    else if (hobM >= thresholdM) fraction = 0;
    else fraction = Math.pow(1 - hobM / thresholdM, 1.25);

    if (fraction <= 0.001) {
      return {
        exists: false, fraction: 0, thresholdM: thresholdM, state: 'negligible',
        L500Km: 0, L100Km: 0, halfW500Km: 0, halfW100Km: 0, totalExtentKm: 0,
        windTo: windToDeg, windSpeed: windSpeedKmh, calm: false, effectiveYieldKt: 0
      };
    }
    var ye = yieldKt * fraction;
    var speed = Math.max(0, windSpeedKmh);
    var calm = speed < 0.5;
    var wf = calm ? 0.5 : (speed >= 15 ? 1 + (speed - 15) / 60 : Math.max(0.45, 1 - (15 - speed) / 30));
    var L500, halfW500, L100, halfW100;
    if (calm) {
      L500 = 0.85 * Math.pow(ye, 0.42);
      halfW500 = L500 * 0.78;
      L100 = L500 * 1.65;
      halfW100 = halfW500 * 1.55;
    } else {
      L500 = 1.5 * Math.pow(ye, 0.42) * wf;
      halfW500 = 0.10 * L500 + 0.25 * Math.cbrt(ye);
      L100 = L500 * 2.05;
      halfW100 = halfW500 * 1.72;
    }
    return {
      exists: true, fraction: fraction, thresholdM: thresholdM,
      state: fraction >= 0.82 ? 'significant' : 'partial',
      L500Km: L500, L100Km: L100, halfW500Km: halfW500, halfW100Km: halfW100,
      totalExtentKm: L100,
      windTo: ((windToDeg % 360) + 360) % 360, windSpeed: speed, calm: calm,
      effectiveYieldKt: ye
    };
  }

  /* ---------- casualties (homogeneous density rings) ---------- */
  function computeCasualties(eff, density) {
    var rA = Math.max(eff.fireballKm, eff.r20Km);
    var rB = Math.max(eff.r5Km, eff.thermal3Km, eff.rad500Km, rA);
    var rC = Math.max(eff.r1Km, eff.thermal2Km, eff.rad100Km, rB);
    var rD = Math.max(eff.thermal1Km, rC);

    function ring(rOuter, rInner) { return Math.PI * Math.max(0, rOuter * rOuter - rInner * rInner); }
    var aA = ring(rA, 0);
    var aB = ring(rB, rA);
    var aC = ring(rC, rB);
    var aD = ring(rD, rC);

    var pA = aA * density, pB = aB * density, pC = aC * density, pD = aD * density;
    var pop = pA + pB + pC + pD;
    var fatal = pA * 0.95 + pB * 0.45 + pC * 0.06 + pD * 0.002;
    var injured = pA * 0.04 + pB * 0.40 + pC * 0.22 + pD * 0.02;
    fatal = Math.round(fatal);
    injured = Math.round(Math.min(injured, Math.max(0, pop - fatal)));

    return {
      rA: rA, rB: rB, rC: rC, rD: rD,
      areaA: aA, areaB: aB, areaC: aC, areaD: aD,
      totalAreaKm2: aA + aB + aC + aD,
      population: pop, fatalities: fatal, injuries: injured,
      density: density
    };
  }

  /* ---------- master calculation ---------- */
  function compute(params) {
    var Y = clamp(Number(params.yieldKt) || 15, Y_MIN, Y_MAX);
    var hobM = Math.max(0, Number(params.hobM) || 0);
    var windTo = ((Number(params.windTo) || 0) % 360 + 360) % 360;
    var windSpeed = clamp(Number(params.windSpeed) || 0, 0, 120);
    var density = Number(params.density) || 0.5;

    var hopt5 = optimalHobM(Y, 5);
    var maxHob = hobMaxM(Y);
    var ratio = hobM / hopt5;
    var air = hobM > 0;

    var regime, regimeEn;
    if (hobM < 0.5) { regime = '触地爆'; regimeEn = 'SURFACE BURST'; }
    else if (ratio < 0.08) { regime = '近触地爆'; regimeEn = 'NEAR-SURFACE'; }
    else if (ratio < 0.55) { regime = '低空爆'; regimeEn = 'LOW AIRBURST'; }
    else if (ratio <= 1.35) { regime = '最优空爆'; regimeEn = 'OPTIMAL AIRBURST'; }
    else if (ratio <= 2.6) { regime = '高空爆'; regimeEn = 'HIGH AIRBURST'; }
    else { regime = '超高空爆'; regimeEn = 'EXO-ATMOSPHERIC'; }

    var e = {
      yieldKt: Y,
      hobM: hobM,
      windTo: windTo,
      windSpeed: windSpeed,
      airburst: air,
      hopt5M: hopt5,
      hobMaxM: maxHob,
      hobRatio: ratio,
      regime: regime,
      regimeEn: regimeEn,

      fireballKm: fireballRadiusKm(Y, hobM),
      r20Km: blastRadiusKm(Y, 20, hobM),
      r5Km: blastRadiusKm(Y, 5, hobM),
      r1Km: blastRadiusKm(Y, 1, hobM),
      thermal3Km: thermalRadiusKm(Y, 3, hobM),
      thermal2Km: thermalRadiusKm(Y, 2, hobM),
      thermal1Km: thermalRadiusKm(Y, 1, hobM),
      rad500Km: radiationRadiusKm(Y, 500, hobM),
      rad100Km: radiationRadiusKm(Y, 100, hobM),
      craterLipKm: air ? 0 : craterKm(Y).lipKm,
      craterDepthKm: air ? 0 : craterKm(Y).depthKm
    };

    e.plume = computeFallout(Y, hobM, windTo, windSpeed);
    e.falloutState = e.plume.state;
    e.falloutThresholdM = e.plume.thresholdM;

    e.arrival5Sec = e.r5Km > 0 ? arrivalTimeSec(Y, e.r5Km, hobM) : null;
    e.positive5Sec = e.r5Km > 0 ? positivePhaseSec(Y, e.r5Km, hobM) : null;
    e.thermalPulseSec = thermalPulseSec(Y);
    e.seismicMag = clamp(4.0 + 0.85 * Math.log10(Math.max(Y, 0.001)), 2.5, 9.0);
    e.scaledHob = hobM / Math.cbrt(Y);

    e.casualties = computeCasualties(e, density);

    /* outer extent used by fit / cinematic */
    e.outerRadiusKm = Math.max(e.fireballKm, e.r20Km, e.r5Km, e.r1Km, e.thermal3Km, e.rad500Km, 0.05);
    e.fitRadiusKm = Math.max(e.outerRadiusKm, e.plume.exists ? e.plume.L100Km * 0.72 : 0);

    return e;
  }

  /* ---------- formatting ---------- */
  function trimNum(v, digits) {
    return v.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1');
  }
  function formatYield(kt, htmlSpace) {
    var sp = htmlSpace ? '\u2009' : ' ';
    if (kt >= 1000) {
      var mt = kt / 1000;
      var d = mt >= 100 ? 0 : mt >= 10 ? 1 : 2;
      return trimNum(mt, d) + sp + 'Mt';
    }
    if (kt >= 10) return Math.round(kt).toLocaleString('en-US') + sp + 'kt';
    if (kt >= 1) return trimNum(kt, 1) + sp + 'kt';
    return trimNum(kt, 2) + sp + 'kt';
  }
  function formatYieldValue(kt) {
    if (kt >= 1000) {
      var mt = kt / 1000;
      var d = mt >= 100 ? 0 : mt >= 10 ? 1 : 2;
      return { value: trimNum(mt, d), unit: 'Mt' };
    }
    if (kt >= 10) return { value: Math.round(kt).toLocaleString('en-US'), unit: 'kt' };
    if (kt >= 1) return { value: trimNum(kt, 1), unit: 'kt' };
    return { value: trimNum(kt, 2), unit: 'kt' };
  }
  function formatDist(km) {
    if (!isFinite(km) || km <= 0.0005) return '0 m';
    if (km < 1) {
      var m = km * 1000;
      if (m < 100) return Math.round(m) + ' m';
      return (Math.round(m / 10) * 10) + ' m';
    }
    if (km < 10) return km.toFixed(2) + ' km';
    if (km < 100) return km.toFixed(1) + ' km';
    return Math.round(km).toLocaleString('en-US') + ' km';
  }
  function formatCount(n) {
    if (n <= 0) return '0';
    if (n >= 10000) return trimNum(n / 10000, 1) + ' 万';
    return Math.round(n).toLocaleString('en-US');
  }
  function compassLabel(deg) {
    var names = ['北', '东北偏北', '东北', '东北偏东', '东', '东南偏东', '东南', '东南偏南', '南', '西南偏南', '西南', '西南偏西', '西', '西北偏西', '西北', '西北偏北'];
    var idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
    return names[idx];
  }
  function compassEn(deg) {
    var names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    var idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
    return names[idx];
  }
  function formatCoord(lat, lon) {
    var ns = lat >= 0 ? 'N' : 'S', ew = lon >= 0 ? 'E' : 'W';
    return Math.abs(lat).toFixed(4) + '°' + ns + ' / ' + Math.abs(lon).toFixed(4) + '°' + ew;
  }

  NE.physics = {
    Y_MIN: Y_MIN, Y_MAX: Y_MAX,
    compute: compute,
    optimalHobM: optimalHobM,
    hobMaxM: hobMaxM,
    hobStep: hobStep,
    falloutThresholdM: falloutThresholdM,
    destPoint: destPoint,
    haversineKm: haversineKm,
    formatYield: formatYield,
    formatYieldValue: formatYieldValue,
    formatDist: formatDist,
    formatCount: formatCount,
    formatCoord: formatCoord,
    compassLabel: compassLabel,
    compassEn: compassEn,
    clamp: clamp,
    smoothstep: smoothstep,
    lerp: lerp
  };
})();
