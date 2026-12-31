/* ==========================================================================
   OVERPRESSURE — application state, UI binding, search, armory
   ========================================================================== */
(function () {
  'use strict';
  var NE = window.NE;
  var P = NE.physics;
  var DATA = NE;
  var $ = function (id) { return document.getElementById(id); };
  var DEG = Math.PI / 180;

  /* ─────────────────────────── state ─────────────────────────── */
  var state = {
    weaponId: 'b83',
    yieldKt: 1200,
    hobM: 3047,
    hobManual: false,
    windTo: 70,
    windSpeed: 10,
    densityId: 'desert',
    lat: 0,
    lon: -160,
    placeId: null,
    target: { name: '太平洋 · 无人海域', region: '公海 · 无常住人口', placeId: null },
    layers: { fireball: true, blast: true, thermal: true, radiation: true, fallout: true },
    basemap: 'sat',
    audio: true,
    phase: 'preview',
    compare: { on: false, yieldKt: 1000 },
    effects: null,
    effectsB: null
  };

  var armoryFilter = 'all';
  var armoryQuery = '';
  var afterTimer = null, afterStart = 0, clockTimer = null, toastTimer = null;
  var lastFocus = null;
  var searchState = { open: false, focus: -1 };
  var POPULAR = ['beijing', 'shanghai', 'newyork', 'london', 'tokyo'];
  var CLASS_EN = { tactical: 'TACTICAL', strategic: 'STRATEGIC' };

  /* ─────────────────────────── icons ─────────────────────────── */
  var ICONS = {
    bomb: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M20 4.5c4.2 5 7 10.2 7 16.1 0 6.6-3 11.6-7 14.9-4-3.3-7-8.3-7-14.9 0-5.9 2.8-11.1 7-16.1z"/><path d="M13.4 25.4l-5.2 4.9 5.2-1M26.6 25.4l5.2 4.9-5.2-1M16.2 32.4l-2.1 3.6M23.8 32.4l2.1 3.6"/><path d="M17.2 17.5h5.6M20 14.6v5.8"/></svg>',
    missile: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M20 3.8c4.1 4 6 9 6 15.2v13.2H14V19c0-6.2 1.9-11.2 6-15.2z"/><path d="M14 25.8l-5.2 6.4H14M26 25.8l5.2 6.4H26M16.8 35.2L15 37.8M23.2 35.2l1.8 2.6"/><path d="M17.2 17.4h5.6M17.2 21.4h5.6M20 8.8v4"/></svg>',
    sub: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M4.5 25.5c4.6-4.2 10.4-6.2 17-6.2h7.6c4.2 0 6.9 2.4 6.9 5.6 0 3.3-2.8 5.7-7.2 5.7H11.6c-4 0-6.3-2-7.1-5.1z"/><path d="M17.5 19.2v-4.5h7.2v4.9M20.2 10.2v4.5M24.4 11.4v3.3M9.8 21.6l-3.4-2.8v8"/><path d="M33.6 28.8c1.6-.8 2.4-2 2.4-3.9"/></svg>',
    cruise: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M4.5 21.8c4-2.8 8.8-4.2 14.4-4.2h8.8l7.8-5.4v11.6l-7.8-1.2h-8.8c-5.6 0-10.4-.6-14.4.8z"/><path d="M14.6 17.6l3.2-5.2h5.6l-2.2 5.2M13.6 27.8l4.2 4.2h5.4l-2.1-4.2"/><circle cx="31.4" cy="19.4" r="1.3"/></svg>',
    artillery: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><circle cx="25.2" cy="11.2" r="5.4"/><path d="M8.4 30.2l12-12.2 4.6 4.4-12.2 12zM20.8 34.8l-4.8-8M28.8 30.8l6 4.2M15 18.4l4.4 4.2"/><circle cx="25.2" cy="11.2" r="1.4" fill="currentColor" stroke="none"/></svg>',
    test: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M11 35h18M20 35V21.5M16.2 35l3.8-13.5L23.8 35M13.6 29.8h12.8"/><path d="M12.4 17.6c-3-2.7-2.3-7.6 1.8-8.6 1-4 7.8-4.4 9.8-.4 4.1-.2 6.2 3.8 4.3 6.8 1.2 3.1-1.8 5.4-5 4.5-3.4 1.9-8.2 1.7-10.9-2.3z"/></svg>'
  };
  function iconSvg(type) { return ICONS[type] || ICONS.bomb; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function weaponById(id) { for (var i = 0; i < DATA.WEAPONS.length; i++) if (DATA.WEAPONS[i].id === id) return DATA.WEAPONS[i]; return DATA.WEAPONS[1]; }
  function densityById(id) { for (var i = 0; i < DATA.DENSITIES.length; i++) if (DATA.DENSITIES[i].id === id) return DATA.DENSITIES[i]; return DATA.DENSITIES[1]; }
  function placeById(id) { for (var i = 0; i < DATA.PLACES.length; i++) if (DATA.PLACES[i].id === id) return DATA.PLACES[i]; return null; }

  /* ─────────────────────────── utilities ─────────────────────────── */
  function trimNum(v, d) { return v.toFixed(d).replace(/\.0+$|(\.\d*?)0+$/, '$1'); }
  function niceYield(kt) {
    if (kt >= 1000) return Math.round(kt);
    if (kt >= 100) return Math.round(kt * 10) / 10;
    if (kt >= 10) return Math.round(kt * 10) / 10;
    if (kt >= 1) return Math.round(kt * 100) / 100;
    return Math.round(kt * 1000) / 1000;
  }
  function yieldInputValue(kt) {
    if (kt >= 1000) return String(Math.round(kt));
    if (kt >= 100) return trimNum(kt, 1);
    if (kt >= 1) return trimNum(kt, 2);
    return trimNum(kt, 3);
  }
  function yieldEqText(kt) {
    if (kt < 1) return '= ' + trimNum(kt * 1000, 2) + ' t';
    return '= ' + trimNum(kt / 1000, kt >= 1000 ? 3 : 4) + ' Mt';
  }
  function setRangeFill(el, pct) { el.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(2) + '%'); }
  function showToast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2400);
  }
  /* ─────────────────────────── debounce ─────────────────────────── */
  var debouncedFns = [];
  function debounce(fn, ms) {
    var timer = null, lastArgs = null;
    function run() {
      timer = null;
      if (!lastArgs) return;
      var a = lastArgs; lastArgs = null;
      fn.apply(null, a);
    }
    function wrapped() {
      lastArgs = arguments;
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, ms);
    }
    wrapped.flush = function () { if (timer) { clearTimeout(timer); run(); } };
    wrapped.cancel = function () { if (timer) { clearTimeout(timer); timer = null; lastArgs = null; } };
    debouncedFns.push(wrapped);
    return wrapped;
  }
  function flushDebounced() {
    for (var i = 0; i < debouncedFns.length; i++) debouncedFns[i].flush();
  }

  function latLonText(lat, lon) {
    return Math.abs(lat).toFixed(4) + '°' + (lat >= 0 ? 'N' : 'S') + ' / ' + Math.abs(lon).toFixed(4) + '°' + (lon >= 0 ? 'E' : 'W');
  }
  function latLonShort(lat, lon) {
    return Math.abs(lat).toFixed(3) + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lon).toFixed(3) + (lon >= 0 ? 'E' : 'W');
  }
  function reverseLookup(lat, lon) {
    var best = null, bd = 1e9;
    for (var i = 0; i < DATA.PLACES.length; i++) {
      var p = DATA.PLACES[i];
      var d = P.haversineKm(lat, lon, p.lat, p.lon);
      if (d < bd) { bd = d; best = p; }
    }
    if (best && bd <= 35) {
      return {
        name: best.name + (bd > 1.5 ? ' · 近郊 ' + bd.toFixed(0) + ' km' : ''),
        region: best.region, placeId: best.id, dist: bd
      };
    }
    return { name: '未标记区域', region: '自定义爆心 · 手动标定', placeId: null, dist: Infinity };
  }

  /* ══════════════════════════════════════════════════════════════════════════
     RENDER — weapon card, density, armory
     ══════════════════════════════════════════════════════════════════════════ */
  function syncWeaponCard() {
    var w = weaponById(state.weaponId);
    var yv = P.formatYieldValue(state.yieldKt);
    $('wcIdx').textContent = w.idx;
    $('wcClass').textContent = w.clsLabel + ' · ' + CLASS_EN[w.cls];
    $('wcIcon').innerHTML = iconSvg(w.icon);
    $('wcName').textContent = w.name;
    $('wcCn').textContent = w.cn;
    $('wcYield').textContent = yv.value;
    $('wcYieldUnit').textContent = yv.unit;
    $('wcType').textContent = w.type;
    $('wcPlatform').textContent = w.platform;
    $('wcOrigin').textContent = w.country + ' · ' + w.year;
  }

  function buildDensityBars() {
    var wrap = $('densityBars');
    var html = '';
    DATA.DENSITIES.forEach(function (d) {
      var bars = '';
      for (var i = 0; i < d.bars; i++) bars += '<i></i>';
      html += '<button class="density-btn" type="button" data-density="' + d.id + '" title="' + esc(d.label + ' · ' + d.density.toLocaleString('en-US') + ' 人/km²') + '">' +
        '<span class="db-bars">' + bars + '</span><span class="db-label">' + esc(d.label.replace(' / ', '/')) + '</span></button>';
    });
    wrap.innerHTML = html;
  }
  function syncDensity() {
    var d = densityById(state.densityId);
    var btns = $('densityBars').querySelectorAll('.density-btn');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].getAttribute('data-density') === d.id);
    $('densityLabel').innerHTML = esc(d.label) + ' <em>' + d.en + '</em>';
    $('densityValue').textContent = '≈ ' + d.density.toLocaleString('en-US') + ' 人/km²';
  }

  function armoryCardHtml(w) {
    var sel = w.id === state.weaponId;
    var pct = Math.max(4, Math.min(100, (Math.log10(w.yieldKt) + 2) / 7 * 100));
    return '<button class="arm-card' + (sel ? ' is-selected' : '') + '" type="button" data-weapon="' + w.id + '">' +
      '<div class="ac-top"><span>' + w.idx + '</span><span class="ac-class ' + w.cls + '">' + w.clsLabel + ' · ' + CLASS_EN[w.cls] + '</span></div>' +
      '<div class="ac-main"><div class="ac-icon">' + iconSvg(w.icon) + '</div><div class="ac-titles">' +
        '<div class="ac-name">' + esc(w.name) + '</div><div class="ac-cn">' + esc(w.cn) + '</div></div></div>' +
      '<div class="ac-yieldline"><b>' + P.formatYield(w.yieldKt) + '</b><span>标称 · ' + esc(w.rangeLabel) + '</span></div>' +
      '<div class="ac-bar"><i style="--w:' + pct.toFixed(1) + '%"></i></div>' +
      '<div class="ac-blurb">' + esc(w.blurb) + '</div>' +
      '<div class="ac-meta"><span>' + esc(w.country) + ' · ' + w.year + '</span><b>' + esc(w.platform) + '</b></div>' +
      '</button>';
  }
  function armoryYieldPredicate(raw) {
    var q = String(raw || '').toLowerCase()
      .replace(/[＞﹥]/g, '>').replace(/[＜﹤]/g, '<')
      .replace(/[≥]/g, '>=').replace(/[≤]/g, '<=')
      .replace(/[～~—–－]/g, '-').replace(/\s+/g, ' ').trim();
    if (!q) return null;
    var unit = '(t|kt|mt|吨|千吨|万吨|百万吨)';
    function toKt(v, u) {
      if (u === 'mt' || u === '百万吨') return v * 1000;
      if (u === '万吨') return v * 10;
      if (u === 'kt' || u === '千吨') return v;
      if (u === 't' || u === '吨') return v / 1000;
      return v;
    }
    // 纯单位：kt / Mt / t
    if (/^(kt|千吨)$/.test(q)) return function (y) { return y >= 1 && y < 1000; };
    if (/^(mt|百万吨)$/.test(q)) return function (y) { return y >= 1000; };
    if (/^(t|吨)$/.test(q)) return function (y) { return y < 1; };
    var m;
    // 比较：> 100 kt / >= 1 Mt / 小于 50 kt
    m = q.match(new RegExp('^(>=|<=|>|<|大于|超过|高于|小于|低于)\\s*(\\d+(?:\\.\\d+)?)\\s*' + unit + '?$'));
    if (m) {
      var op = m[1], val = toKt(parseFloat(m[2]), m[3] || 'kt');
      if (op === '>' || op === '大于' || op === '超过' || op === '高于') return function (y) { return y > val; };
      if (op === '>=') return function (y) { return y >= val; };
      if (op === '<' || op === '小于' || op === '低于') return function (y) { return y < val; };
      return function (y) { return y <= val; };
    }
    // 范围：0.1–20 kt / 1-50 Mt
    m = q.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*' + unit + '?\\s*-\\s*(\\d+(?:\\.\\d+)?)\\s*' + unit + '?$'));
    if (m) {
      var lo = toKt(parseFloat(m[1]), m[2] || m[4] || 'kt');
      var hi = toKt(parseFloat(m[3]), m[4] || m[2] || 'kt');
      if (lo > hi) { var tmp = lo; lo = hi; hi = tmp; }
      return function (y) { return y >= lo && y <= hi; };
    }
    // 单值：100 kt（±15% 视为同级当量）
    m = q.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*' + unit + '?$'));
    if (m) {
      var v = toKt(parseFloat(m[1]), m[2] || 'kt');
      var a = v * 0.85, b = v * 1.15;
      if (!m[2]) {
        // 纯数字：同时允许型号文本匹配（如 83 → B83）
        return function (y, hay) { return (y >= a && y <= b) || hay.indexOf(q) !== -1; };
      }
      return function (y) { return y >= a && y <= b; };
    }
    return null;
  }
  function armoryMatches(w) {
    var q = armoryQuery.trim();
    if (!q) return true;
    var hay = [w.name, w.cn, w.code, w.idx, w.country, w.platform, w.type, w.typeEn, w.clsLabel, w.blurb, P.formatYield(w.yieldKt)].join(' ').toLowerCase();
    var pred = armoryYieldPredicate(q);
    if (pred) return pred(w.yieldKt, hay);
    var tokens = q.toLowerCase().split(/\s+/);
    for (var i = 0; i < tokens.length; i++) if (tokens[i] && hay.indexOf(tokens[i]) === -1) return false;
    return true;
  }
  function renderArmory() {
    var total = DATA.WEAPONS.length;
    var base = DATA.WEAPONS.filter(armoryMatches);
    // filters
    var fhtml = '';
    DATA.WEAPON_CLASSES.forEach(function (c) {
      var count = c.id === 'all' ? base.length : base.filter(function (w) { return w.cls === c.id; }).length;
      fhtml += '<button type="button" data-filter="' + c.id + '" class="' + (armoryFilter === c.id ? 'active' : '') + '">' +
        esc(c.label) + ' <em>' + count + '</em></button>';
    });
    $('armoryFilters').innerHTML = fhtml;
    // grid
    var list = base.filter(function (w) { return armoryFilter === 'all' || w.cls === armoryFilter; });
    $('armoryGrid').innerHTML = list.length ? list.map(armoryCardHtml).join('') :
      '<div class="armory-empty"><b>没有匹配的弹头</b><span>试试 0.1–20 kt、&gt; 100 kt、kt / Mt，或名称关键词（如 B61、W88、DF-5）</span></div>';
    $('armoryGrid').scrollTop = 0;
    var countEl = $('armoryCount');
    if (countEl) countEl.innerHTML = '显示 <b>' + list.length + '</b> / ' + total;
  }
  function openArmory() {
    armoryQuery = '';
    var qi = $('armoryQuery');
    if (qi) qi.value = '';
    renderArmory();
    openModal('armoryModal');
    NE.cinema.audio.click(600, .02, .04);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     RENDER — yield, geometry, wind, effects, telemetry
     ══════════════════════════════════════════════════════════════════════════ */
  function syncYield() {
    var y = state.yieldKt;
    var logv = Math.log10(y);
    var slider = $('yieldSlider');
    slider.value = logv;
    setRangeFill(slider, (logv + 2) / 7 * 100);
    var input = $('yieldInput');
    if (document.activeElement !== input) input.value = yieldInputValue(y);
    $('yieldEq').textContent = yieldEqText(y);
    var w = weaponById(state.weaponId);
    var nominal = Math.abs(y - w.yieldKt) <= Math.max(0.0005, w.yieldKt * 0.0015);
    var badge = $('yieldBadge');
    badge.textContent = nominal ? 'NOMINAL' : 'CUSTOM / 自定义';
    badge.classList.toggle('is-custom', !nominal);
    $('yieldResetBtn').disabled = nominal;
  }

  function buildSchematic(eff) {
    var groundY = 82, gx = 142, right = 306;
    var maxH = Math.max(eff.hobM, eff.hopt5M * 1.15, 100);
    var usable = groundY - 14 - 4;
    var by = groundY - usable * Math.min(1, eff.hobM / maxH);
    var outer = Math.max(eff.r1Km, eff.thermal3Km, eff.r5Km, 0.001);
    var pxKm = (right - gx - 6) / outer;
    var parts = [];
    parts.push('<line class="sch-ground" x1="8" y1="' + groundY + '" x2="312" y2="' + groundY + '"/>');

    function arc(km, cls) {
      if (!(km > 0.001)) return '';
      var rx = Math.max(3, km * pxKm);
      var ry = Math.max(3.5, rx * 0.24);
      var x2 = Math.min(right, gx + rx);
      return '<path class="sch-arc ' + cls + '" d="M' + gx + ' ' + groundY + ' A ' + rx.toFixed(1) + ' ' + ry.toFixed(1) + ' 0 0 1 ' + x2.toFixed(1) + ' ' + groundY + '"/>';
    }
    parts.push(arc(eff.thermal3Km, 'sch-arc-thermal'));
    parts.push(arc(eff.r5Km, 'sch-arc-blast'));
    parts.push(arc(eff.rad500Km, 'sch-arc-rad'));

    parts.push('<line class="sch-proj" x1="' + gx + '" y1="' + by.toFixed(1) + '" x2="' + gx + '" y2="' + groundY + '"/>');
    parts.push('<line class="sch-tick" x1="' + (gx - 4) + '" y1="' + groundY + '" x2="' + (gx + 4) + '" y2="' + groundY + '"/>');
    parts.push('<text class="sch-label" x="' + (gx + 6) + '" y="' + (groundY + 9) + '">GZ</text>');

    if (eff.hobM > 0.5) {
      var lx = gx - 10;
      parts.push('<line class="sch-hobline" x1="' + lx + '" y1="' + by.toFixed(1) + '" x2="' + lx + '" y2="' + groundY + '"/>');
      parts.push('<line class="sch-hobline" x1="' + (lx - 3) + '" y1="' + by.toFixed(1) + '" x2="' + (lx + 3) + '" y2="' + by.toFixed(1) + '"/>');
      parts.push('<line class="sch-hobline" x1="' + (lx - 3) + '" y1="' + groundY + '" x2="' + (lx + 3) + '" y2="' + groundY + '"/>');
      var ly = Math.max(14, Math.min(groundY - 4, (by + groundY) / 2 + 2));
      parts.push('<text class="sch-label amber" x="' + (lx - 5) + '" y="' + ly.toFixed(1) + '" text-anchor="end">HOB ' + Math.round(eff.hobM).toLocaleString('en-US') + ' m</text>');
    } else {
      parts.push('<text class="sch-label amber" x="' + (gx - 10) + '" y="' + (groundY - 4) + '" text-anchor="end">SURFACE</text>');
    }

    var fbR = Math.max(2.5, Math.min(15, eff.fireballKm * pxKm));
    parts.push('<circle class="sch-burst-halo" cx="' + gx + '" cy="' + by.toFixed(1) + '" r="' + (fbR + 7).toFixed(1) + '"/>');
    if (fbR > 4.5) parts.push('<circle class="sch-fb" cx="' + gx + '" cy="' + by.toFixed(1) + '" r="' + fbR.toFixed(1) + '"/>');
    parts.push('<circle class="sch-burst" cx="' + gx + '" cy="' + by.toFixed(1) + '" r="2.2"/>');

    parts.push('<text class="sch-label" x="10" y="13">' + esc(eff.regimeEn) + '</text>');
    parts.push('<text class="sch-label" x="10" y="23">HOB / Hopt ' + eff.hobRatio.toFixed(2) + '×</text>');

    if (eff.r5Km > 0.001) {
      var rx5 = eff.r5Km * pxKm, ry5 = Math.max(3.5, rx5 * 0.24);
      var lx5 = gx + rx5 * 0.66;
      var ly5 = groundY - ry5 * Math.sqrt(1 - 0.66 * 0.66);
      parts.push('<text class="sch-label blast" x="' + lx5.toFixed(1) + '" y="' + (ly5 - 4).toFixed(1) + '" text-anchor="middle">5 psi</text>');
    }
    if (eff.thermal3Km > 0.001) {
      var rxT = eff.thermal3Km * pxKm, ryT = Math.max(3.5, rxT * 0.24);
      var lxT = gx + rxT * 0.4;
      var lyT = groundY - ryT * Math.sqrt(1 - 0.4 * 0.4);
      parts.push('<text class="sch-label thermal" x="' + lxT.toFixed(1) + '" y="' + (lyT - 4).toFixed(1) + '" text-anchor="middle">热辐射</text>');
    }
    return parts.join('');
  }

  function syncGeometry() {
    var eff = state.effects;
    var max = eff.hobMaxM;
    var slider = $('hobSlider');
    var cur = Math.min(state.hobM, max);
    slider.max = max;
    slider.step = P.hobStep(max);
    slider.value = cur;
    setRangeFill(slider, cur / max * 100);
    $('hobValue').textContent = Math.round(state.hobM).toLocaleString('en-US');
    var opt = eff.hopt5M;
    $('hobOptMarker').style.left = Math.max(0, Math.min(100, opt / max * 100)).toFixed(2) + '%';
    var marker = $('hobOptMarker');
    marker.title = '最优 5 psi 高度 ≈ ' + Math.round(opt).toLocaleString('en-US') + ' m';
    $('hobRegime').textContent = eff.regime + ' · ' + eff.regimeEn;
    $('hobRatio').innerHTML = eff.hobRatio.toFixed(2) + ' × H<sub>opt</sub>';
    var air = state.hobM > 0;
    var btns = $('burstSeg').querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var on = (btns[i].getAttribute('data-mode') === 'air') === air;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    $('hobSchematic').innerHTML = buildSchematic(eff);
  }

  function buildWindDial(deg) {
    var s = '<circle cx="40" cy="40" r="25" fill="none" stroke="#2b352d" stroke-width="1"/>';
    for (var i = 0; i < 16; i++) {
      var a = i * 22.5 * DEG, major = i % 4 === 0;
      var r1 = major ? 27 : 29, r2 = major ? 33 : 31.5;
      var x1 = 40 + Math.sin(a) * r1, y1 = 40 - Math.cos(a) * r1;
      var x2 = 40 + Math.sin(a) * r2, y2 = 40 - Math.cos(a) * r2;
      s += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + (major ? '#7d897f' : '#3a473c') + '" stroke-width="' + (major ? 1.2 : 1) + '"/>';
    }
    s += '<text x="40" y="22" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="7" fill="#8e988e">N</text>';
    s += '<text x="61" y="42.5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="7" fill="#5f6a61">E</text>';
    s += '<text x="40" y="62" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="7" fill="#5f6a61">S</text>';
    s += '<text x="19" y="42.5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="7" fill="#5f6a61">W</text>';
    s += '<g transform="rotate(' + deg.toFixed(1) + ' 40 40)">' +
      '<line x1="40" y1="57" x2="40" y2="25" stroke="#77d4ff" stroke-width="2"/>' +
      '<path d="M40 17 L45 28 L40 25.5 L35 28 Z" fill="#77d4ff"/>' +
      '<circle cx="40" cy="57" r="2" fill="#77d4ff"/>' +
      '</g>';
    s += '<circle cx="40" cy="40" r="2.6" fill="#070a08" stroke="#77d4ff" stroke-width="1.2"/>';
    return s;
  }
  function syncWind() {
    var dirS = $('windDirSlider'), spdS = $('windSpeedSlider');
    dirS.value = state.windTo; spdS.value = state.windSpeed;
    setRangeFill(dirS, state.windTo / 359 * 100);
    setRangeFill(spdS, state.windSpeed / 80 * 100);
    $('windDirLabel').textContent = String(Math.round(state.windTo)).padStart(3, '0') + '° ' + P.compassEn(state.windTo);
    var compass = document.querySelector('.compass');
    if (compass) compass.setAttribute('aria-valuenow', String(Math.round(state.windTo)));
    $('windSpeedLabel').textContent = state.windSpeed + ' km/h';
    $('windDial').innerHTML = buildWindDial(state.windTo);
  }

  function setFxValue(el, text, isText) {
    el.textContent = text;
    el.classList.toggle('is-text', !!isText);
  }
  function syncEffectsUI() {
    var eff = state.effects;
    $('fxFireball').textContent = P.formatDist(eff.fireballKm);
    $('fx20').textContent = P.formatDist(eff.r20Km);
    $('fx5').textContent = P.formatDist(eff.r5Km);
    $('fx1').textContent = P.formatDist(eff.r1Km);
    $('fxThermal').textContent = P.formatDist(eff.thermal3Km);
    $('fxRad').textContent = eff.rad500Km > 0.0005 ? P.formatDist(eff.rad500Km) : '—';
    var radNote = $('fxRadNote');
    if (radNote) {
      radNote.textContent = eff.rad500Km > 0.0005
        ? '未防护人员约 50% 致死'
        : (eff.hobM > 0 ? '空爆过高 · 地面未达 500 rem' : '当量过小 · 辐射范围可忽略');
    }
    var pl = eff.plume;
    if (pl.exists) {
      setFxValue($('fxFallout'), P.formatDist(pl.L500Km), false);
      $('fxFalloutNote').textContent = (pl.state === 'partial' ? '局部沉降 · ' : '') + '下风向 ' + P.formatDist(pl.L100Km) + ' · 100 rem 外缘';
    } else {
      setFxValue($('fxFallout'), '可忽略', true);
      $('fxFalloutNote').textContent = '空爆充分 · 局部沉降可忽略';
    }

    // layer buttons
    var rows = $('fxList').querySelectorAll('.fx-row');
    for (var i = 0; i < rows.length; i++) {
      var layer = rows[i].getAttribute('data-layer');
      rows[i].setAttribute('aria-pressed', state.layers[layer] ? 'true' : 'false');
    }

    // fallout note
    var note = $('falloutNote');
    note.classList.remove('is-clear', 'is-partial', 'is-significant');
    if (!pl.exists) {
      note.classList.add('is-clear');
      $('falloutNoteText').textContent = '空爆高度充分 · 局部沉降可忽略（阈值 ' + P.formatDist(pl.thresholdM / 1000) + '）';
    } else if (pl.state === 'partial') {
      note.classList.add('is-partial');
      $('falloutNoteText').textContent = '低空爆局部沉降 · 下风向 ' + P.formatDist(pl.L500Km) + ' 内 500 rem（24 h）';
    } else {
      note.classList.add('is-significant');
      $('falloutNoteText').textContent = '触地爆显著沉降 · 下风向 ' + P.formatDist(pl.L500Km) + ' 内 500 rem · 100 rem 延伸 ' + P.formatDist(pl.L100Km);
    }

    // casualties
    var c = eff.casualties;
    var fatalEl = $('casFatal'), injEl = $('casInjury');
    fatalEl.textContent = c.fatalities > 0 ? '≈ ' + P.formatCount(c.fatalities) : '0';
    injEl.textContent = c.injuries > 0 ? '≈ ' + P.formatCount(c.injuries) : '0';
    fatalEl.classList.toggle('is-zero', c.fatalities === 0);
    injEl.classList.toggle('is-zero', c.injuries === 0);
    $('casPop').textContent = '暴露人口 ' + (c.population >= 1 ? '≈ ' + P.formatCount(Math.round(c.population)) : '< 1');
    $('casDensity').textContent = densityById(state.densityId).density.toLocaleString('en-US') + ' 人/km²';

    // telemetry
    $('tmArrival').textContent = eff.arrival5Sec != null ? eff.arrival5Sec.toFixed(1) : '—';
    $('tmPositive').textContent = eff.positive5Sec != null ? eff.positive5Sec.toFixed(1) : '—';
    $('tmPulse').textContent = eff.thermalPulseSec >= 10 ? Math.round(eff.thermalPulseSec).toString() : eff.thermalPulseSec.toFixed(1);
    $('tmSeismic').textContent = eff.seismicMag.toFixed(1);
    $('tmCrater').textContent = eff.craterDepthKm > 0 ? Math.round(eff.craterDepthKm * 1000) + ' m' : '—';
    $('tmCraterUnit').textContent = '';
    $('tmRatio').textContent = eff.hobRatio.toFixed(2);

    // target card tags
    $('tcBurst').textContent = (eff.hobM > 0 ? 'AIRBURST' : 'SURFACE') + ' · ' + (eff.hobM > 0 ? Math.round(eff.hobM).toLocaleString('en-US') + ' m' : '0 m');
    $('tcWeapon').textContent = weaponById(state.weaponId).name.toUpperCase() + ' · ' + P.formatYield(eff.yieldKt);
  }

  function syncCompare() {
    var on = state.compare.on;
    var block = $('cmpBlock'), toggle = $('compareToggle');
    block.hidden = !on;
    toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    toggle.classList.toggle('is-on', on);
    document.body.classList.toggle('cmp-on', on);
    if (!on) return;
    var yb = state.compare.yieldKt;
    var logv = Math.log10(yb);
    var sl = $('cmpSlider');
    sl.value = logv;
    setRangeFill(sl, (logv + 2) / 7 * 100);
    var inp = $('cmpYieldInput');
    if (document.activeElement !== inp) inp.value = yieldInputValue(yb);
    var eff = state.effects;
    if (!eff || !eff.compare) return;
    $('cmpAVal').textContent = P.formatYield(eff.yieldKt);
    $('cmpAR5').textContent = P.formatDist(eff.r5Km);
    $('cmpBVal').textContent = P.formatYield(yb);
    $('cmpBR5').textContent = P.formatDist(eff.compare.r5Km);
    var ratio = eff.r5Km > 0.0005 ? eff.compare.r5Km / eff.r5Km : 0;
    $('cmpRatio').textContent = ratio > 0 ? '×' + (ratio >= 100 ? ratio.toFixed(0) : ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(2)) : '—';
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  /* shock-front timeline HUD: maps the 2.7 s map reveal onto the real
     arrival / positive-phase timings so the scale of the event is legible */
  function initShockHud(eff) {
    var outerKm = Math.max(eff.r1Km, eff.thermal3Km, eff.rad500Km, eff.r5Km, 0.05);
    var markerPct = Math.max(2, Math.min(98, eff.r5Km / (1.06 * outerKm) * 100));
    $('shockMark').style.left = markerPct.toFixed(1) + '%';
    $('shockArr').textContent = eff.arrival5Sec != null ? eff.arrival5Sec.toFixed(1) + ' s' : '—';
    $('shockPos').textContent = eff.positive5Sec != null ? eff.positive5Sec.toFixed(1) + ' s' : '—';
    $('shockFill').style.width = '0%';
    $('shockState').textContent = '波至倒计时';
    $('shockState').className = 'sh-state';
    $('shockClock').textContent = 'T+ 0.0 s';
  }

  function onAfterFrame(p) {
    if (state.phase !== 'aftermath') return;
    var eff = state.effects;
    if (!eff) return;
    var e = easeOutCubic(p);
    $('shockFill').style.width = (e * 100).toFixed(1) + '%';
    var arr = eff.arrival5Sec, pos = eff.positive5Sec;
    var stateEl = $('shockState'), clockEl = $('shockClock');
    if (!(arr > 0) || !(eff.r5Km > 0)) {
      stateEl.textContent = '无 5 psi 数据';
      stateEl.className = 'sh-state';
      clockEl.textContent = 'T+ —';
      return;
    }
    var outerKm = Math.max(eff.r1Km, eff.thermal3Km, eff.rad500Km, eff.r5Km, 0.05);
    var frontKm = 1.06 * outerKm * e;
    var r5 = eff.r5Km;
    if (frontKm < r5) {
      var frac = frontKm / r5;
      stateEl.textContent = '波至倒计时 ' + Math.max(0, arr * (1 - frac)).toFixed(1) + ' s';
      stateEl.className = 'sh-state';
      clockEl.textContent = 'T+ ' + (arr * frac).toFixed(1) + ' s';
    } else {
      var p2 = pos > 0 ? Math.min(1, (frontKm - r5) / Math.max(1e-6, 1.06 * outerKm - r5)) : 1;
      if (p2 >= 1) {
        stateEl.textContent = '正压结束 · 冲击波已过';
        stateEl.className = 'sh-state is-done';
        clockEl.textContent = 'T+ ' + (arr + (pos || 0)).toFixed(1) + ' s';
      } else {
        stateEl.textContent = '正压持续 · 余 ' + (pos * (1 - p2)).toFixed(1) + ' s';
        stateEl.className = 'sh-state is-pos';
        clockEl.textContent = 'T+ ' + (arr + pos * p2).toFixed(1) + ' s';
      }
    }
  }

  function syncTargetUI() {
    $('targetName').textContent = state.target.name;
    $('targetRegion').textContent = state.target.region;
    $('targetCoords').textContent = latLonText(state.lat, state.lon);
    $('topCoords').textContent = Math.abs(state.lat).toFixed(4) + (state.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(state.lon).toFixed(4) + (state.lon >= 0 ? 'E' : 'W');
    $('feedPlace').textContent = state.target.name;
    NE.cinema.setFeedPlace(state.target.name);
  }

  function syncPhaseUI() {
    var after = state.phase === 'aftermath';
    $('tcStatus').innerHTML = '<i></i> ' + (after ? 'DETONATED' : 'PREVIEW');
    $('topStatus').textContent = after ? 'AFTERMATH / 爆后' : 'PREVIEW / 待命';
    $('dockStatus').textContent = after ? 'HOT / 爆后' : 'SAFE / 待命';
    $('dtCn').textContent = after ? '再起爆' : '起爆';
    $('dtEn').textContent = after ? 'RE-DETONATE' : 'DETONATE';
    $('dtNote').textContent = after ? '以当前参数重新推演' : '单击触发推演';
    $('resetBtn').disabled = !after;
    $('liveTag').style.color = after ? 'var(--orange)' : '';
  }

  /* ══════════════════════════════════════════════════════════════════════════
     CORE UPDATE
     ══════════════════════════════════════════════════════════════════════════ */
  function recompute() {
    var d = densityById(state.densityId);
    var eff = P.compute({
      yieldKt: state.yieldKt, hobM: state.hobM,
      windTo: state.windTo, windSpeed: state.windSpeed, density: d.density
    });
    eff.lat = state.lat; eff.lon = state.lon;
    eff.compare = null;
    state.effectsB = null;
    if (state.compare.on) {
      /* Yield B is evaluated at its own optimal airburst height over the same GZ */
      var yb = state.compare.yieldKt;
      var hobB = Math.round(P.optimalHobM(yb, 5));
      var eb = P.compute({ yieldKt: yb, hobM: hobB, windTo: state.windTo, windSpeed: state.windSpeed, density: d.density });
      eb.lat = state.lat; eb.lon = state.lon;
      state.effectsB = eb;
      eff.compare = {
        yieldKt: yb, hobM: hobB,
        r5Km: eb.r5Km, r1Km: eb.r1Km, r20Km: eb.r20Km,
        thermal3Km: eb.thermal3Km, fireballKm: eb.fireballKm,
        outerRadiusKm: eb.outerRadiusKm
      };
    }
    state.effects = eff;
    return eff;
  }

  function updateAll() {
    var eff = recompute();
    syncWeaponCard();
    syncYield();
    syncGeometry();
    syncWind();
    syncDensity();
    syncEffectsUI();
    syncCompare();
    syncTargetUI();
    syncPhaseUI();
    NE.mapView.update(eff, state.layers, state.phase);
    return eff;
  }

  function clearAftermath() {
    if (state.phase !== 'aftermath') return;
    state.phase = 'preview';
    document.body.setAttribute('data-phase', 'preview');
    if (afterTimer) { clearInterval(afterTimer); afterTimer = null; }
    $('aftermathClock').textContent = 'T+ 00:00';
    NE.mapView.setPhase('preview');
    NE.cinema.setFeed('standby', { target: state.target });
    syncPhaseUI();
  }

  function startAfterClock() {
    if (afterTimer) clearInterval(afterTimer);
    afterStart = performance.now();
    var tick = function () {
      var s = Math.floor((performance.now() - afterStart) / 1000);
      $('aftermathClock').textContent = 'T+ ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    };
    tick();
    afterTimer = setInterval(tick, 250);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     ACTIONS
     ══════════════════════════════════════════════════════════════════════════ */
  function setTargetState(lat, lon, info) {
    state.lat = P.clamp(lat, -85, 85);
    state.lon = ((lon + 540) % 360) - 180;
    state.placeId = info.placeId || null;
    state.target = { name: info.name, region: info.region, placeId: info.placeId || null };
  }

  function selectWeapon(id, opts) {
    opts = opts || {};
    var w = weaponById(id);
    clearAftermath();
    state.weaponId = w.id;
    state.yieldKt = w.yieldKt;
    state.hobManual = false;
    state.hobM = Math.round(P.optimalHobM(w.yieldKt, 5));
    updateAll();
    NE.mapView.fit(state.effects, true);
    if (opts.close !== false) closeModal('armoryModal');
    showToast('弹头已载入 · ' + w.name + ' / 标称 ' + P.formatYield(w.yieldKt) + ' · 最优空爆');
    NE.cinema.audio.click(780, .03, .05);
  }

  function setYield(kt, opts) {
    opts = opts || {};
    kt = niceYield(P.clamp(kt, P.Y_MIN, P.Y_MAX));
    state.yieldKt = kt;
    var max = P.hobMaxM(kt);
    if (state.hobM > max) state.hobM = max;
    if (state.hobM > 0 && !state.hobManual) state.hobM = Math.min(Math.round(P.optimalHobM(kt, 5)), max);
    clearAftermath();
    updateAll();
    if (opts.fromInput) {
      var inp = $('yieldInput');
      inp.value = yieldInputValue(kt);
      inp.blur();
    }
  }

  function setCompare(on, opts) {
    opts = opts || {};
    if (state.compare.on === on) return;
    state.compare.on = on;
    clearAftermath();
    updateAll();
    NE.mapView.fit(state.effects, true);
    if (!opts.silent) {
      showToast(on ? '对比模式已开启 · B = ' + P.formatYield(state.compare.yieldKt) + '（B 按自身最优空爆计算）' : '对比模式已关闭');
      NE.cinema.audio.click(on ? 720 : 460, .025, .05);
    }
  }

  function setCompareYield(kt, opts) {
    opts = opts || {};
    kt = niceYield(P.clamp(kt, P.Y_MIN, P.Y_MAX));
    state.compare.yieldKt = kt;
    clearAftermath();
    updateAll();
    if (opts.fromInput) {
      var inp = $('cmpYieldInput');
      inp.value = yieldInputValue(kt);
      inp.blur();
    }
  }

  function onTargetFromMap(lat, lon, opts) {
    opts = opts || {};
    if (opts.dragging) {
      state.lat = P.clamp(lat, -85, 85);
      state.lon = ((lon + 540) % 360) - 180;
      state.target = { name: '爆心标定中…', region: '拖动准星 · 松开确认', placeId: null };
      state.placeId = null;
      clearAftermath();
      updateAll();
      NE.mapView.setGz(state.lat, state.lon);
      return;
    }
    var info = reverseLookup(lat, lon);
    clearAftermath();
    setTargetState(lat, lon, info);
    NE.mapView.setTarget(state.lat, state.lon);
    updateAll();
    if (opts.finalDrag) showToast('爆心已标定 · ' + state.target.name);
  }

  function onReset() {
    if (NE.cinema.isPlaying()) return;
    flushDebounced();
    if (state.phase !== 'aftermath') {
      showToast('当前已处于待命预览状态');
      return;
    }
    clearAftermath();
    updateAll();
    NE.mapView.fit(state.effects, true);
    showToast('已清除爆后状态 · 返回待命预览');
    NE.cinema.audio.click(540, .025, .05);
  }

  function onDetonate() {
    if (NE.cinema.isPlaying()) return;
    flushDebounced();
    if (state.phase === 'aftermath') clearAftermath();
    recompute();
    var snap = {
      weapon: weaponById(state.weaponId),
      eff: JSON.parse(JSON.stringify(state.effects)),
      target: { name: state.target.name, region: state.target.region, lat: state.lat, lon: state.lon }
    };
    NE.cinema.audio.unlock();
    NE.cinema.audio.click(920, .04, .06);
    NE.cinema.play(snap);
  }

  function handleReveal(snap) {
    state.phase = 'aftermath';
    document.body.setAttribute('data-phase', 'aftermath');
    initShockHud(snap.eff);
    NE.mapView.setPhase('aftermath');
    startAfterClock();
    syncPhaseUI();
    NE.mapView.fit(snap.eff, true);
  }
  function handleCinemaDone() {
    if (state.phase !== 'aftermath') {
      // safety if reveal was somehow skipped
      state.phase = 'aftermath';
      document.body.setAttribute('data-phase', 'aftermath');
      NE.mapView.setPhase('aftermath');
      startAfterClock();
      syncPhaseUI();
    }
    showToast('推演完成 · 爆后效应已投射至地图，点击效应矩阵可切换图层', 3200);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     MODALS
     ══════════════════════════════════════════════════════════════════════════ */
  function anyModalOpen() { return !!document.querySelector('.modal.is-open'); }
  function openModal(id) {
    var m = $(id);
    if (!m) return;
    lastFocus = document.activeElement;
    m.classList.add('is-open');
    m.setAttribute('aria-hidden', 'false');
    var btn = m.querySelector('.modal-close');
    if (btn) setTimeout(function () { btn.focus(); }, 60);
  }
  function closeModal(id) {
    var m = $(id);
    if (!m) return;
    m.classList.remove('is-open');
    m.setAttribute('aria-hidden', 'true');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }
  function closeAllModals() {
    var mods = document.querySelectorAll('.modal.is-open');
    for (var i = 0; i < mods.length; i++) closeModal(mods[i].id);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     SEARCH
     ══════════════════════════════════════════════════════════════════════════ */
  function normalize(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function parseCoord(q) {
    var m = String(q).trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m) return null;
    var lat = parseFloat(m[1]), lon = parseFloat(m[2]);
    if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat: lat, lon: lon };
  }
  function matchPlaces(q) {
    if (!q) {
      return POPULAR.map(placeById).filter(Boolean);
    }
    var qn = normalize(q);
    var terms = qn.split(' ').filter(Boolean);
    var scored = [];
    DATA.PLACES.forEach(function (p) {
      var hay = normalize(p.name + ' ' + p.en + ' ' + p.region + ' ' + p.aliases);
      var ok = terms.every(function (t) { return hay.indexOf(t) !== -1; });
      if (!ok) return;
      var score = 0;
      if (normalize(p.name).indexOf(qn) === 0 || normalize(p.en).indexOf(qn) === 0) score += 20;
      scored.push({ p: p, score: score });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, 9).map(function (x) { return x.p; });
  }
  function renderSearch() {
    var input = $('searchInput');
    var q = input.value.trim();
    var box = $('searchResults');
    var coord = parseCoord(q);
    var qn = normalize(q);
    var html = '';
    searchState.focus = -1;

    if (coord) {
      html += '<div class="sr-group-title">坐标标定 / COORDINATE</div>';
      html += '<button class="sr-item" type="button" data-coord="' + coord.lat + ',' + coord.lon + '">' +
        '<span class="sr-name">使用该坐标作为爆心 <em>DROP GZ</em></span>' +
        '<span class="sr-region">纬度 ' + coord.lat.toFixed(4) + ' · 经度 ' + coord.lon.toFixed(4) + '</span>' +
        '<span class="sr-coord">' + latLonShort(coord.lat, coord.lon) + '</span></button>';
    }

    var places = coord ? [] : matchPlaces(q);
    if (places.length) {
      html += '<div class="sr-group-title">' + (q ? '匹配地点 / RESULTS' : '常用地点 / QUICK TARGETS') + '</div>';
      places.forEach(function (p) {
        html += '<button class="sr-item" type="button" data-place="' + p.id + '">' +
          '<span class="sr-name">' + esc(p.name) + '<em>' + esc(p.en) + '</em></span>' +
          '<span class="sr-region">' + esc(p.region) + ' · ' + (DATA.CAT_LABELS[p.cat] || '') + '</span>' +
          '<span class="sr-coord">' + latLonShort(p.lat, p.lon) + '</span></button>';
      });
    }

    if (!html) {
      html = '<div class="sr-empty">未找到匹配地点。可直接点击地图选点，或输入「纬度, 经度」，例如 <b>0.00, -160.00</b>。</div>';
    }
    html += '<div class="sr-foot">↑↓ 选择 · ENTER 确认 · ESC 关闭<br>点击地图任意位置亦可重定位爆心</div>';
    box.innerHTML = html;
    box.hidden = false;
    searchState.open = true;
  }
  function openSearch() {
    $('searchResults').hidden = false;
    renderSearch();
  }
  function closeSearch(blur) {
    $('searchResults').hidden = true;
    searchState.open = false;
    searchState.focus = -1;
    if (blur) $('searchInput').blur();
  }
  function searchFocusMove(delta) {
    var items = Array.prototype.slice.call($('searchResults').querySelectorAll('.sr-item'));
    if (!items.length) return;
    searchState.focus = (searchState.focus + delta + items.length) % items.length;
    items.forEach(function (el, i) { el.classList.toggle('is-focus', i === searchState.focus); });
    items[searchState.focus].scrollIntoView({ block: 'nearest' });
  }
  function choosePlace(place) {
    if (!place) return;
    $('searchInput').value = place.name;
    closeSearch(true);
    clearAftermath();
    var dens = place.cat === 'city' ? 'urban' : state.densityId;
    state.densityId = dens;
    setTargetState(place.lat, place.lon, { name: place.name, region: place.region, placeId: place.id });
    NE.mapView.setTarget(state.lat, state.lon);
    updateAll();
    NE.mapView.fit(state.effects, true);
    showToast('爆心已锁定 · ' + place.name);
    NE.cinema.audio.click(700, .03, .05);
  }
  function chooseCoord(lat, lon) {
    if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      showToast('坐标超出范围 · 纬度 ±90°，经度 ±180°');
      return;
    }
    $('searchInput').value = lat.toFixed(4) + ', ' + lon.toFixed(4);
    closeSearch(true);
    var info = reverseLookup(lat, lon);
    clearAftermath();
    setTargetState(lat, lon, info);
    NE.mapView.setTarget(state.lat, state.lon);
    updateAll();
    NE.mapView.fit(state.effects, true);
    showToast('坐标爆心已标定 · ' + latLonText(state.lat, state.lon));
    NE.cinema.audio.click(700, .03, .05);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     EVENTS
     ══════════════════════════════════════════════════════════════════════════ */
  function bindUI() {
    // yield
    var yieldSliderApply = debounce(function (v) {
      setYield(Math.pow(10, Number(v)), { fromSlider: true });
    }, 100);
    $('yieldSlider').addEventListener('input', function (e) { yieldSliderApply(e.target.value); });
    $('yieldSlider').addEventListener('change', function () { yieldSliderApply.flush(); });
    var yInput = $('yieldInput');
    function commitYieldInput() {
      var raw = yInput.value.replace(/[,，\s]/g, '');
      var v = parseFloat(raw);
      if (!isFinite(v) || raw === '') {
        showToast('无效当量输入 · 请输入 0.01 – 100,000 kt');
        yInput.value = yieldInputValue(state.yieldKt);
        return;
      }
      var clamped = P.clamp(v, P.Y_MIN, P.Y_MAX);
      if (clamped !== v) showToast('当量范围 0.01 kt – 100 Mt · 已自动限制为 ' + P.formatYield(clamped));
      setYield(clamped, { fromInput: true });
    }
    yInput.addEventListener('change', commitYieldInput);
    yInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commitYieldInput(); yInput.blur(); }
      if (e.key === 'Escape') { yInput.value = yieldInputValue(state.yieldKt); yInput.blur(); }
    });
    $('yieldResetBtn').addEventListener('click', function () {
      var w = weaponById(state.weaponId);
      setYield(w.yieldKt, { fromInput: true });
      showToast('已恢复标称当量 · ' + P.formatYield(w.yieldKt));
      NE.cinema.audio.click(600, .025, .05);
    });

    // comparison (yield B)
    $('compareToggle').addEventListener('click', function () { setCompare(!state.compare.on); });
    var cmpSliderApply = debounce(function (v) {
      setCompareYield(Math.pow(10, Number(v)), { fromSlider: true });
    }, 100);
    $('cmpSlider').addEventListener('input', function (e) { cmpSliderApply(e.target.value); });
    $('cmpSlider').addEventListener('change', function () { cmpSliderApply.flush(); });
    var cInput = $('cmpYieldInput');
    function commitCompareInput() {
      var raw = cInput.value.replace(/[,，\s]/g, '');
      var v = parseFloat(raw);
      if (!isFinite(v) || raw === '') {
        showToast('无效对比当量 · 请输入 0.01 – 100,000 kt');
        cInput.value = yieldInputValue(state.compare.yieldKt);
        return;
      }
      var clamped = P.clamp(v, P.Y_MIN, P.Y_MAX);
      if (clamped !== v) showToast('当量范围 0.01 kt – 100 Mt · 已自动限制为 ' + P.formatYield(clamped));
      setCompareYield(clamped, { fromInput: true });
    }
    cInput.addEventListener('change', commitCompareInput);
    cInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commitCompareInput(); cInput.blur(); }
      if (e.key === 'Escape') { cInput.value = yieldInputValue(state.compare.yieldKt); cInput.blur(); }
    });

    // burst geometry
    $('burstSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      var mode = btn.getAttribute('data-mode');
      clearAftermath();
      if (mode === 'air') { state.hobM = Math.round(P.optimalHobM(state.yieldKt, 5)); state.hobManual = false; }
      else { state.hobM = 0; state.hobManual = false; }
      updateAll();
      NE.cinema.audio.click(mode === 'air' ? 660 : 480, .025, .05);
    });
    var hobSliderApply = debounce(function () {
      clearAftermath();
      updateAll();
    }, 100);
    $('hobSlider').addEventListener('input', function (e) {
      state.hobM = Number(e.target.value);
      state.hobManual = true;
      clearAftermath();
      hobSliderApply();
    });
    $('hobSlider').addEventListener('change', function () { hobSliderApply.flush(); });
    $('hobOptBtn').addEventListener('click', function () {
      clearAftermath();
      state.hobM = Math.round(P.optimalHobM(state.yieldKt, 5));
      state.hobManual = false;
      updateAll();
      showToast('已设为最优空爆高度 · ' + state.hobM.toLocaleString('en-US') + ' m');
      NE.cinema.audio.click(660, .025, .05);
    });

    // environment
    var envApply = debounce(function () { clearAftermath(); updateAll(); }, 100);
    $('windDirSlider').addEventListener('input', function (e) {
      state.windTo = Number(e.target.value);
      clearAftermath(); envApply();
    });
    $('windDirSlider').addEventListener('change', function () { envApply.flush(); });
    $('windSpeedSlider').addEventListener('input', function (e) {
      state.windSpeed = Number(e.target.value);
      clearAftermath(); envApply();
    });
    $('windSpeedSlider').addEventListener('change', function () { envApply.flush(); });

    // compass: drag / tap to rotate wind direction, arrow keys on focus
    (function bindCompass() {
      var compass = document.querySelector('.compass');
      if (!compass) return;
      var dragging = false, lastAngle = 0;
      var windMapApply = envApply;
      function norm(deg) { return ((Math.round(deg) % 360) + 360) % 360; }
      function angleAt(e) {
        var r = compass.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      }
      function applyWind(deg, flush) {
        state.windTo = norm(deg);
        syncWind();
        if (flush) windMapApply.flush(); else windMapApply();
      }
      compass.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        dragging = true;
        compass.classList.add('is-dragging');
        try { compass.setPointerCapture(e.pointerId); } catch (err) {}
        lastAngle = angleAt(e);
        clearAftermath();
        applyWind(lastAngle, false);
        e.preventDefault();
      });
      compass.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var a = angleAt(e);
        var delta = a - lastAngle;
        if (delta > 180) delta -= 360; else if (delta < -180) delta += 360;
        lastAngle = a;
        applyWind(state.windTo + delta, false);
        e.preventDefault();
      });
      function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        compass.classList.remove('is-dragging');
        try { compass.releasePointerCapture(e.pointerId); } catch (err) {}
        windMapApply.flush();
      }
      compass.addEventListener('pointerup', endDrag);
      compass.addEventListener('pointercancel', endDrag);
      compass.addEventListener('keydown', function (e) {
        var step = e.shiftKey ? 15 : 5;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          clearAftermath(); applyWind(state.windTo + step, false); e.preventDefault();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          clearAftermath(); applyWind(state.windTo - step, false); e.preventDefault();
        } else if (e.key === 'Home') {
          clearAftermath(); applyWind(0, true); e.preventDefault();
        }
      });
    })();

    // density (does not clear aftermath)
    $('densityBars').addEventListener('click', function (e) {
      var btn = e.target.closest('.density-btn'); if (!btn) return;
      state.densityId = btn.getAttribute('data-density');
      recompute(); syncDensity(); syncEffectsUI();
      NE.mapView.update(state.effects, state.layers, state.phase);
      NE.cinema.audio.click(600, .02, .04);
    });

    // effect layer toggles
    $('fxList').addEventListener('click', function (e) {
      var row = e.target.closest('.fx-row'); if (!row) return;
      var layer = row.getAttribute('data-layer');
      state.layers[layer] = !state.layers[layer];
      syncEffectsUI();
      NE.mapView.update(state.effects, state.layers, state.phase);
      NE.cinema.audio.click(state.layers[layer] ? 680 : 420, .022, .04);
    });
    $('fxList').addEventListener('mouseover', function (e) {
      var row = e.target.closest('.fx-row'); if (!row) return;
      NE.mapView.setHover(row.getAttribute('data-layer'));
    });
    $('fxList').addEventListener('mouseleave', function () { NE.mapView.setHover(null); });

    // map tools
    $('basemapSwitch').addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      var mode = btn.getAttribute('data-base');
      if (mode === state.basemap) return;
      state.basemap = mode;
      var all = $('basemapSwitch').querySelectorAll('button');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === btn);
      NE.mapView.setBasemap(mode);
      NE.cinema.audio.click(620, .02, .04);
    });
    $('fitBtn').addEventListener('click', function () { NE.mapView.fit(state.effects, true); NE.cinema.audio.click(620, .02, .04); });
    $('zoomInBtn').addEventListener('click', function () { NE.mapView.zoomIn(); });
    $('zoomOutBtn').addEventListener('click', function () { NE.mapView.zoomOut(); });

    // audio / help / armory
    $('audioBtn').addEventListener('click', function () {
      state.audio = !state.audio;
      NE.cinema.audio.setEnabled(state.audio);
      $('audioBtn').setAttribute('aria-pressed', state.audio ? 'true' : 'false');
      $('audioLabel').textContent = state.audio ? 'AUDIO ON' : 'AUDIO OFF';
      if (state.audio) NE.cinema.audio.click(760, .03, .05);
      showToast(state.audio ? '音效已开启' : '音效已静音', 1500);
    });
    $('helpBtn').addEventListener('click', function () { openModal('helpModal'); NE.cinema.audio.click(600, .02, .04); });
    $('openArmoryBtn').addEventListener('click', openArmory);

    // modal interactions
    document.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-close]');
      if (closer) {
        var id = closer.getAttribute('data-close');
        closeModal(id === 'armory' ? 'armoryModal' : 'helpModal');
        return;
      }
      if (anyModalOpen()) return;
      if (!e.target.closest('#mapSearch')) {
        if (searchState.open) closeSearch(false);
      }
    });
    $('armoryFilters').addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      armoryFilter = btn.getAttribute('data-filter');
      renderArmory();
      NE.cinema.audio.click(620, .02, .04);
    });
    var armoryInput = $('armoryQuery');
    if (armoryInput) {
      armoryInput.addEventListener('input', function () {
        armoryQuery = armoryInput.value;
        renderArmory();
      });
      armoryInput.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          if (armoryInput.value) {
            e.preventDefault(); e.stopPropagation();
            armoryInput.value = ''; armoryQuery = '';
            renderArmory();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          var cards = $('armoryGrid').querySelectorAll('.arm-card');
          if (cards.length === 1) selectWeapon(cards[0].getAttribute('data-weapon'));
        }
      });
    }
    $('armoryGrid').addEventListener('click', function (e) {
      var card = e.target.closest('.arm-card'); if (!card) return;
      selectWeapon(card.getAttribute('data-weapon'));
    });

    // search
    var sInput = $('searchInput');
    sInput.addEventListener('focus', function () { openSearch(); });
    sInput.addEventListener('input', function () { openSearch(); });
    sInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!searchState.open) openSearch(); searchFocusMove(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); searchFocusMove(-1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        var items = Array.prototype.slice.call($('searchResults').querySelectorAll('.sr-item'));
        if (!items.length) return;
        var target = searchState.focus >= 0 ? items[searchState.focus] : items[0];
        if (target) target.click();
      } else if (e.key === 'Escape') { e.preventDefault(); closeSearch(true); }
    });
    $('searchResults').addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      if (btn.hasAttribute('data-place')) {
        choosePlace(placeById(btn.getAttribute('data-place')));
      } else if (btn.hasAttribute('data-coord')) {
        var parts = btn.getAttribute('data-coord').split(',');
        chooseCoord(parseFloat(parts[0]), parseFloat(parts[1]));
      }
    });
    $('searchResults').addEventListener('mouseover', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      var items = Array.prototype.slice.call($('searchResults').querySelectorAll('.sr-item'));
      searchState.focus = items.indexOf(btn);
      items.forEach(function (el, i) { el.classList.toggle('is-focus', i === searchState.focus); });
    });

    // detonation / reset
    $('detonateBtn').addEventListener('click', onDetonate);
    $('resetBtn').addEventListener('click', onReset);

    // keyboard
    document.addEventListener('keydown', function (e) {
      if (NE.cinema.isPlaying()) {
        if (e.code === 'Space' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); NE.cinema.skip(); }
        return;
      }
      if (e.key === 'Escape') {
        if (anyModalOpen()) { e.preventDefault(); closeAllModals(); return; }
        if (searchState.open) { e.preventDefault(); closeSearch(true); return; }
      }
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;
      if (anyModalOpen()) return;
      if (e.key === 'w' || e.key === 'W') { e.preventDefault(); openArmory(); }
      else if (e.key === '/') { e.preventDefault(); sInput.focus(); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); NE.mapView.fit(state.effects, true); }
    });

    // unlock audio on first gesture
    document.addEventListener('pointerdown', function () { NE.cinema.audio.unlock(); }, { once: true });

    // map readout
    $('mapReadout').innerHTML = 'CURSOR / WGS 84<b>—</b>';
  }

  function onCursor(latlng) {
    var el = $('mapReadout');
    if (!latlng) { el.innerHTML = 'CURSOR / WGS 84<b>—</b>'; return; }
    el.innerHTML = 'CURSOR / WGS 84<b>' + latLonShort(latlng.lat, latlng.lng) + '</b>';
  }

  /* ─────────────────────────── boot ─────────────────────────── */
  function startClock() {
    function tick() {
      try { $('clockZulu').textContent = new Date().toISOString().slice(11, 19); } catch (e) {}
    }
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  function init() {
    buildDensityBars();
    bindUI();
    startClock();

    NE.mapView.init({
      onMapClick: function (lat, lon) {
        if (NE.cinema.isPlaying()) return;
        if (searchState.open) closeSearch(false);
        onTargetFromMap(lat, lon, {});
      },
      onMarkerDrag: function (lat, lon, final) {
        if (NE.cinema.isPlaying()) return;
        onTargetFromMap(lat, lon, final ? { finalDrag: true } : { dragging: true });
      },
      onMarkerDragStart: function () {},
      onCursor: onCursor,
      onUserZoom: function () {},
      onAfterFrame: onAfterFrame
    });

    NE.cinema.init({
      onReveal: handleReveal,
      onDone: handleCinemaDone
    });

    updateAll();
    NE.mapView.setTarget(state.lat, state.lon);
    $('searchInput').placeholder = '搜索城市、地点，或输入 0.00, -160.00';

    setTimeout(function () {
      NE.mapView.invalidate();
      NE.mapView.fit(state.effects, false);
    }, 160);
    setTimeout(function () { NE.mapView.invalidate(); }, 600);

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { NE.mapView.invalidate(); }, 120);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
