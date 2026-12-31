/* ==========================================================================
   OVERPRESSURE — map view, custom effects overlay, ground-zero marker
   ========================================================================== */
(function () {
  'use strict';
  var NE = (window.NE = window.NE || {});
  var P = NE.physics;

  var MI_TO_KM = 1.609344;
  var DEG = Math.PI / 180;

  var map, marker, effectsLayer, callbacks = {};
  var tileState = { base: null, labels: null, offline: false, errors: 0, loaded: 0, offlineNote: null, watchdog: 0, watchMs: 7000 };
  var currentBase = 'sat';
  var baseLayers = {}, labelLayers = {};

  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  var BASE_URLS = {
    sat: ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}',
    tac: ESRI + 'Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
  };
  var LABEL_URL = ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

  /* Callout bearings (radians, canvas coords: 0 = east, -PI/2 = north) so the
     six ring labels fan out around ground zero instead of stacking in one column. */
  var RING_LABEL_DIR = {
    thermal: -2.30,   // NW
    r1: -0.52,        // ENE
    r5: 2.55,         // WSW
    r20: -1.25,       // N
    radiation: 0.95,  // SSE
    fireball: -0.12   // E
  };
  var RING_LABEL_SIDE = {
    thermal: -1, r1: 1, r5: -1, r20: 1, radiation: 1, fireball: 1
  };
  /* comparison (yield B) rings use a single cool tone so they read apart from A */
  var CMP_COLOR = '#77d4ff', CMP_RGB = '119,212,255', CMP_TEXT = '#a8e4ff';
  var CMP_LABEL_DIR = { thermal: -1.82, r1: 0.42, r5: 2.96 };
  var CMP_LABEL_SIDE = { thermal: -1, r1: 1, r5: -1 };

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /* ─────────────────────────── effects canvas layer ─────────────────────────── */
  var EffectsLayer = L.Layer.extend({
    initialize: function (opts) {
      this._opts = opts || {};
      this._eff = null;
      this._layers = { fireball: true, blast: true, thermal: true, radiation: true, fallout: true };
      this._phase = 'preview';
      this._afterStart = 0;
      this._raf = 0;
      this._hover = null;
      this._pattern = null;
      this._gz = { lat: 0, lon: 0 };
      this._w = 0; this._h = 0; this._dpr = 1;
    },
    onAdd: function (m) {
      this._map = m;
      var canvas = this._canvas = L.DomUtil.create('canvas', 'ne-effects-canvas');
      canvas.style.position = 'absolute';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '1';
      m.getPanes().overlayPane.appendChild(canvas);
      m.on('moveend zoomend resize viewreset', this._reset, this);
      this._reset();
    },
    onRemove: function (m) {
      m.off('moveend zoomend resize viewreset', this._reset, this);
      if (this._raf) cancelAnimationFrame(this._raf);
      if (this._canvas && this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
    },
    setData: function (eff, layers, phase) {
      this._eff = eff;
      if (layers) this._layers = layers;
      if (phase) this._phase = phase;
      this._draw(performance.now());
    },
    setGz: function (lat, lon) { this._gz = { lat: lat, lon: lon }; this._draw(performance.now()); },
    setPhase: function (phase) {
      this._phase = phase;
      if (phase === 'aftermath') {
        this._afterStart = performance.now();
        this._startLoop();
      } else {
        this._stopLoop();
        this._draw(performance.now());
      }
    },
    setHover: function (layer) {
      if (this._hover === layer) return;
      this._hover = layer;
      this._draw(performance.now());
    },
    _startLoop: function () {
      var self = this;
      this._stopLoop();
      var tick = function (now) {
        self._draw(now);
        if (now - self._afterStart < 4300) {
          self._raf = requestAnimationFrame(tick);
        } else {
          self._raf = 0;
          self._draw(now);
        }
      };
      this._raf = requestAnimationFrame(tick);
    },
    _stopLoop: function () { if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; },
    _reset: function () {
      if (!this._map || !this._canvas) return;
      var size = this._map.getSize();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._w = size.x; this._h = size.y; this._dpr = dpr;
      this._canvas.width = Math.round(size.x * dpr);
      this._canvas.height = Math.round(size.y * dpr);
      this._canvas.style.width = size.x + 'px';
      this._canvas.style.height = size.y + 'px';
      var topLeft = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, topLeft);
      this._pattern = null;
      this._draw(performance.now());
    },
    _ensurePattern: function (ctx) {
      if (this._pattern) return this._pattern;
      var c = document.createElement('canvas'); c.width = 8; c.height = 8;
      var x = c.getContext('2d');
      x.strokeStyle = 'rgba(255, 150, 60, 0.55)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(-1, 9); x.lineTo(9, -1); x.moveTo(3, 11); x.lineTo(11, 3); x.stroke();
      this._pattern = ctx.createPattern(c, 'repeat');
      return this._pattern;
    },
    _plumeShape: function (u) {
      if (u <= 0 || u >= 1) return 0;
      var a = 0.06;
      var f = Math.pow(u + a, 0.38) * Math.pow(1 - u, 0.62);
      var peak = Math.pow(0.3428 + a, 0.38) * Math.pow(1 - 0.3428, 0.62);
      return f / peak;
    },
    _plumePath: function (ctx, eff, L, W, bearing) {
      var N = 38, a = 0.10, pts = [], i, u, s, w, p, lat, lon;
      // +t side
      for (i = 0; i <= N; i++) {
        u = i / N; s = (-a + u * (1 + a)) * L;
        w = W * this._plumeShape(u);
        p = P.destPoint(this._gz.lat, this._gz.lon, bearing, s);
        p = P.destPoint(p.lat, p.lon, bearing + 90, w);
        pts.push(this._map.latLngToContainerPoint([p.lat, p.lon]));
      }
      // -t side
      for (i = N; i >= 0; i--) {
        u = i / N; s = (-a + u * (1 + a)) * L;
        w = W * this._plumeShape(u);
        p = P.destPoint(this._gz.lat, this._gz.lon, bearing, s);
        p = P.destPoint(p.lat, p.lon, bearing - 90, w);
        pts.push(this._map.latLngToContainerPoint([p.lat, p.lon]));
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    },
    _draw: function (now) {
      if (!this._map || !this._canvas) return;
      var ctx = this._canvas.getContext('2d');
      if (!ctx) return;
      var W = this._w, H = this._h;
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var eff = this._eff;
      if (!eff) return;

      var lat = this._gz.lat, lon = this._gz.lon;
      var gz = this._map.latLngToContainerPoint([lat, lon]);
      var zoom = this._map.getZoom();
      var mpp = 156543.03392 * Math.cos(lat * DEG) / Math.pow(2, zoom);
      var pxPerKm = 1000 / mpp;
      var layers = this._layers;
      var aftermath = this._phase === 'aftermath';
      var elapsed = aftermath ? Math.max(0, now - this._afterStart) : 0;
      var revealP = aftermath ? Math.min(1, elapsed / 2700) : 0;
      var hover = this._hover;
      if (aftermath && callbacks.onAfterFrame) callbacks.onAfterFrame(revealP, elapsed);

      /* Oversized rings (>= 10 Mt at high zoom) are drawn in simplified form:
         a ring wider than the viewport is either a flat fill or skipped outright,
         so we never stroke, glow or label arcs that cannot be seen. */
      var viewDiag = Math.sqrt(W * W + H * H);
      var farR = viewDiag * 2.2;
      var farCorner = Math.max(
        Math.hypot(gz.x, gz.y), Math.hypot(gz.x - W, gz.y),
        Math.hypot(gz.x, gz.y - H), Math.hypot(gz.x - W, gz.y - H)
      );
      var nearCorner = Math.hypot(Math.max(0, -gz.x, gz.x - W), Math.max(0, -gz.y, gz.y - H));

      // rings definition (outer -> inner drawing order)
      var rings = [
        { key: 'thermal', layer: 'thermal', km: eff.thermal3Km, color: '#ffd24a', rgb: '255,210,74', fillA: 0.052, dash: [5, 4], width: 1.25, label: '热辐射 · 三度', sub: '3RD DEGREE BURN', text: '#ffd24a' },
        { key: 'r1', layer: 'blast', km: eff.r1Km, color: '#c8bca4', rgb: '200,188,164', fillA: 0.018, dash: [2, 5], width: 1.0, label: '1 PSI', sub: '玻璃破碎 · 轻微损伤', text: '#c8bca4' },
        { key: 'r5', layer: 'blast', km: eff.r5Km, color: '#ff8a2a', rgb: '255,138,42', fillA: 0.058, dash: null, width: 1.5, label: '5 PSI', sub: '民用建筑普遍损毁', text: '#ff9b45' },
        { key: 'r20', layer: 'blast', km: eff.r20Km, color: '#ff4b1f', rgb: '255,75,31', fillA: 0.085, dash: null, width: 1.5, label: '20 PSI', sub: '重型结构倒塌', text: '#ff6a42' },
        { key: 'radiation', layer: 'radiation', km: eff.rad500Km, color: '#b6ff3b', rgb: '182,255,63', fillA: 0.032, dash: [1.5, 4], width: 1.3, label: '早期辐射', sub: '500 REM · 50% 致死', text: '#b6ff3b' },
        { key: 'fireball', layer: 'fireball', km: eff.fireballKm, color: '#fff1c2', rgb: '255,241,194', fillA: 0.22, dash: null, width: 1.5, label: '火球', sub: 'FIREBALL · 物质汽化', text: '#fff1c2' }
      ];

      /* ---------- 1. fallout plume (behind rings) ---------- */
      var plume = eff.plume;
      var plumeOn = layers.fallout && plume && plume.exists;
      var plumeLabel = null;
      if (plumeOn) {
        var bearing = plume.windTo;
        var dimmed = hover && hover !== 'fallout';
        var fade = dimmed ? 0.45 : 1;
        // outer 100 rem contour
        this._plumePath(ctx, eff, plume.L100Km, plume.halfW100Km, bearing);
        var tail100 = P.destPoint(lat, lon, bearing, plume.L100Km);
        var tailPt = this._map.latLngToContainerPoint([tail100.lat, tail100.lon]);
        var gOuter = ctx.createLinearGradient(gz.x, gz.y, tailPt.x, tailPt.y);
        gOuter.addColorStop(0, 'rgba(182,255,63,0.075)');
        gOuter.addColorStop(0.55, 'rgba(143,209,79,0.06)');
        gOuter.addColorStop(1, 'rgba(143,209,79,0.012)');
        ctx.save();
        ctx.globalAlpha = (aftermath ? 1 : 0.9) * fade;
        ctx.fillStyle = gOuter; ctx.fill();
        ctx.strokeStyle = 'rgba(170,235,90,0.5)'; ctx.lineWidth = 1.1; ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();

        // inner 500 rem contour
        this._plumePath(ctx, eff, plume.L500Km, plume.halfW500Km, bearing);
        var tail500 = P.destPoint(lat, lon, bearing, plume.L500Km);
        var tailPt5 = this._map.latLngToContainerPoint([tail500.lat, tail500.lon]);
        var gInner = ctx.createLinearGradient(gz.x, gz.y, tailPt5.x, tailPt5.y);
        gInner.addColorStop(0, 'rgba(255,107,44,0.22)');
        gInner.addColorStop(0.6, 'rgba(255,138,42,0.11)');
        gInner.addColorStop(1, 'rgba(255,182,39,0.03)');
        ctx.save();
        ctx.globalAlpha = (aftermath ? 1 : 0.92) * fade;
        ctx.fillStyle = gInner; ctx.fill();
        var pat = this._ensurePattern(ctx);
        if (pat) { ctx.globalAlpha = 0.42 * fade; ctx.fillStyle = pat; ctx.fill(); }
        ctx.globalAlpha = fade;
        ctx.strokeStyle = 'rgba(255,150,60,0.8)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
        if (hover === 'fallout') { ctx.shadowColor = '#ff9b45'; ctx.shadowBlur = 14; }
        ctx.stroke();
        ctx.restore();

        // centreline + wind arrow
        if (!plume.calm && plume.L100Km > 0.01) {
          var p0 = this._map.latLngToContainerPoint(P.destPoint(lat, lon, bearing, 0));
          var p1 = this._map.latLngToContainerPoint(P.destPoint(lat, lon, bearing, plume.L100Km * 0.94));
          ctx.save();
          ctx.globalAlpha = 0.7 * fade;
          ctx.strokeStyle = 'rgba(255,220,150,0.7)'; ctx.lineWidth = 1; ctx.setLineDash([6, 5]);
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          ctx.setLineDash([]);
          var ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          ctx.fillStyle = 'rgba(255,220,150,0.9)';
          ctx.beginPath();
          ctx.moveTo(p1.x + Math.cos(ang) * 8, p1.y + Math.sin(ang) * 8);
          ctx.lineTo(p1.x + Math.cos(ang + 2.55) * 8, p1.y + Math.sin(ang + 2.55) * 8);
          ctx.lineTo(p1.x + Math.cos(ang - 2.55) * 8, p1.y + Math.sin(ang - 2.55) * 8);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        var labelAnchor = this._map.latLngToContainerPoint(P.destPoint(lat, lon, bearing, plume.L500Km * 0.98));
        plumeLabel = {
          anchor: labelAnchor, layer: 'fallout', color: '#b6d97a', text: '#d9efb3',
          title: '沉降羽流 · 500 rem', sub: '下风向 ' + P.formatDist(plume.L500Km) + ' · 宽 ' + P.formatDist(plume.halfW500Km * 2)
        };
      }

      /* ---------- 2. detonation bloom & shock front ---------- */
      var outerKm = Math.max(eff.r1Km, eff.thermal3Km, eff.rad500Km, eff.r5Km, 0.05);
      var outerPx = Math.max(outerKm * pxPerKm, 30);
      if (aftermath) {
        var bloomA = Math.pow(1 - revealP, 2.4);
        if (bloomA > 0.005) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var br = Math.min(outerPx * (0.55 + 0.45 * easeOutCubic(revealP)), viewDiag * 1.6);
          var bg = ctx.createRadialGradient(gz.x, gz.y, 0, gz.x, gz.y, Math.max(br, 40));
          bg.addColorStop(0, 'rgba(255,250,230,' + (0.95 * bloomA) + ')');
          bg.addColorStop(0.12, 'rgba(255,214,120,' + (0.72 * bloomA) + ')');
          bg.addColorStop(0.35, 'rgba(255,107,44,' + (0.28 * bloomA) + ')');
          bg.addColorStop(1, 'rgba(255,60,20,0)');
          ctx.fillStyle = bg;
          ctx.beginPath(); ctx.arc(gz.x, gz.y, Math.max(br, 40), 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        // shock front ring
        if (revealP < 1) {
          var frontR = outerPx * 1.06 * easeOutCubic(revealP);
          var fa = 1 - revealP;
          if (frontR < farR) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = 'rgba(255,248,225,' + (0.9 * fa) + ')';
            ctx.lineWidth = 2.4;
            if (frontR < viewDiag) { ctx.shadowColor = 'rgba(255,170,80,0.95)'; ctx.shadowBlur = 24; }
            ctx.beginPath(); ctx.arc(gz.x, gz.y, frontR, 0, Math.PI * 2); ctx.stroke();
            if (frontR < viewDiag * 1.4) {
              ctx.strokeStyle = 'rgba(255,130,50,' + (0.5 * fa) + ')'; ctx.lineWidth = 8; ctx.shadowBlur = 34;
              ctx.beginPath(); ctx.arc(gz.x, gz.y, Math.max(0, frontR - 5), 0, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
          }
        }
        // steady thermal afterglow
        if (revealP >= 1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var gr = Math.min(Math.max(eff.fireballKm * pxPerKm * 3.2, 26), viewDiag * 1.5);
          var glow = ctx.createRadialGradient(gz.x, gz.y, 0, gz.x, gz.y, gr);
          glow.addColorStop(0, 'rgba(255,130,50,0.24)');
          glow.addColorStop(0.45, 'rgba(255,90,30,0.09)');
          glow.addColorStop(1, 'rgba(255,90,30,0)');
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(gz.x, gz.y, gr, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      /* ---------- 3. rings ---------- */
      var labels = [];
      rings.forEach(function (ring, idx) {
        if (!layers[ring.layer] || ring.km <= 0.001) return;
        var rPx = ring.km * pxPerKm;
        if (rPx < 1.2) return;
        var local = 1;
        if (aftermath) {
          local = P.clamp((elapsed - idx * 95) / 620, 0, 1);
          if (local <= 0.001) return;
          local = easeOutCubic(local);
        }
        var drawR = rPx * (aftermath ? (0.9 + 0.1 * local) : 1);
        var alpha = local;
        if (hover && hover !== ring.layer) alpha *= 0.38;
        var isHover = hover === ring.layer;
        var fillMul = aftermath ? 1.45 : 1;

        // simplified drawing for rings far larger than the viewport
        if (drawR > farR) {
          if (drawR <= nearCorner) return;                 // ring lies entirely outside the view
          if (drawR >= farCorner) {                        // view lies entirely inside the ring
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'rgba(' + ring.rgb + ',' + (ring.fillA * fillMul) + ')';
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
            return;                                        // boundary off-screen: no stroke, no label
          }
          // boundary crosses the view but the radius is enormous: stroke only, no glow/label
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ring.color; ctx.lineWidth = ring.width; ctx.setLineDash(ring.dash || []);
          ctx.beginPath(); ctx.arc(gz.x, gz.y, drawR, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          return;
        }

        // fill
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(' + ring.rgb + ',' + (ring.fillA * fillMul) + ')';
        ctx.beginPath(); ctx.arc(gz.x, gz.y, drawR, 0, Math.PI * 2); ctx.fill();

        // main stroke
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.width + (isHover ? 0.8 : 0);
        ctx.setLineDash(ring.dash || []);
        if (isHover) { ctx.shadowColor = ring.color; ctx.shadowBlur = 18; }
        else if (ring.key === 'fireball') { ctx.shadowColor = 'rgba(255,220,150,0.85)'; ctx.shadowBlur = aftermath ? 22 : 14; }
        ctx.beginPath(); ctx.arc(gz.x, gz.y, drawR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();

        // inner faint ring for fireball
        if (ring.key === 'fireball' && drawR > 8) {
          ctx.save();
          ctx.globalAlpha = alpha * 0.8;
          ctx.strokeStyle = 'rgba(255,241,194,0.55)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(gz.x, gz.y, drawR * 0.58, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }

        // afterglow flicker on fireball
        if (aftermath && ring.key === 'fireball') {
          var fl = 0.72 + 0.28 * Math.sin(now / 130) * Math.sin(now / 57 + 1.3);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var fr = Math.max(drawR * (1.9 + 0.25 * fl), 18);
          var fg = ctx.createRadialGradient(gz.x, gz.y, 0, gz.x, gz.y, fr);
          fg.addColorStop(0, 'rgba(255,245,215,' + (0.55 * local * fl) + ')');
          fg.addColorStop(0.3, 'rgba(255,170,70,' + (0.3 * local * fl) + ')');
          fg.addColorStop(1, 'rgba(255,90,30,0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(gz.x, gz.y, fr, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        // ring label — each ring gets its own bearing so callouts fan out around GZ
        if (aftermath && local < 0.55) return;
        var ang = RING_LABEL_DIR[ring.key] != null ? RING_LABEL_DIR[ring.key] : -0.62;
        var side = RING_LABEL_SIDE[ring.key] != null ? RING_LABEL_SIDE[ring.key] : 1;
        labels.push({
          anchor: { x: gz.x + Math.cos(ang) * drawR, y: gz.y + Math.sin(ang) * drawR },
          ang: ang, side: side, rPx: drawR,
          color: ring.color, text: ring.text,
          title: ring.label + ' · ' + P.formatDist(ring.km),
          sub: ring.sub, layer: ring.layer, alpha: Math.min(1, local)
        });
      });

      /* ---------- 3b. comparison rings (yield B, cool dashed overlay) ---------- */
      var cmp = eff.compare;
      if (cmp) {
        var cmpRings = [
          { key: 'thermal', layer: 'thermal', km: cmp.thermal3Km, dash: [3, 4], width: 1.0, fillA: 0.02, label: true },
          { key: 'r1', layer: 'blast', km: cmp.r1Km, dash: [2, 5], width: 1.0, fillA: 0.012, label: true },
          { key: 'r5', layer: 'blast', km: cmp.r5Km, dash: [7, 3], width: 1.7, fillA: 0.028, label: true },
          { key: 'r20', layer: 'blast', km: cmp.r20Km, dash: [6, 3], width: 1.2, fillA: 0.032, label: false },
          { key: 'fireball', layer: 'fireball', km: cmp.fireballKm, dash: null, width: 1.2, fillA: 0.1, label: false }
        ];
        var cmpYieldTxt = P.formatYield(cmp.yieldKt);
        var cmpLocal = aftermath ? easeOutCubic(P.clamp((elapsed - 320) / 760, 0, 1)) : 1;
        if (cmpLocal > 0.001) {
          cmpRings.forEach(function (ring) {
            if (!layers[ring.layer] || ring.km <= 0.001) return;
            var rPx = ring.km * pxPerKm;
            if (rPx < 1.2) return;
            var alpha = cmpLocal;
            if (hover && hover !== ring.layer) alpha *= 0.38;
            if (rPx > farR) {
              if (rPx <= nearCorner) return;
              if (rPx >= farCorner) {
                ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = 'rgba(' + CMP_RGB + ',' + ring.fillA + ')';
                ctx.fillRect(0, 0, W, H); ctx.restore();
                return;
              }
              ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = CMP_COLOR; ctx.lineWidth = ring.width; ctx.setLineDash(ring.dash || []);
              ctx.beginPath(); ctx.arc(gz.x, gz.y, rPx, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
              return;
            }
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'rgba(' + CMP_RGB + ',' + ring.fillA + ')';
            ctx.beginPath(); ctx.arc(gz.x, gz.y, rPx, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = CMP_COLOR; ctx.lineWidth = ring.width; ctx.setLineDash(ring.dash || []);
            ctx.beginPath(); ctx.arc(gz.x, gz.y, rPx, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
            if (ring.label && (!aftermath || cmpLocal > 0.55)) {
              var ang = CMP_LABEL_DIR[ring.key], side = CMP_LABEL_SIDE[ring.key];
              var title = ring.key === 'thermal' ? 'B · 热辐射 · ' + P.formatDist(ring.km)
                : 'B · ' + (ring.key === 'r5' ? '5 PSI' : '1 PSI') + ' · ' + P.formatDist(ring.km);
              var sub = ring.key === 'thermal' ? 'YIELD B · 3RD DEGREE' : 'YIELD B · ' + cmpYieldTxt;
              labels.push({
                anchor: { x: gz.x + Math.cos(ang) * rPx, y: gz.y + Math.sin(ang) * rPx },
                ang: ang, side: side, rPx: rPx,
                color: CMP_COLOR, text: CMP_TEXT, title: title, sub: sub,
                layer: ring.layer, alpha: Math.min(1, cmpLocal)
              });
            }
          });
        }
      }

      if (plumeLabel) {
        plumeLabel.alpha = hover && hover !== 'fallout' ? 0.45 : 1;
        labels.push(plumeLabel);
      }

      /* ---------- 4. labels with collision avoidance ---------- */
      if (labels.length) this._drawLabels(ctx, labels, W, H, gz);

      /* ---------- 5. crosshair on GZ (subtle canvas registration) ---------- */
      ctx.save();
      ctx.globalAlpha = aftermath ? 0.6 : 0.42;
      ctx.strokeStyle = aftermath ? 'rgba(255,150,90,0.8)' : 'rgba(214,255,63,0.65)';
      ctx.lineWidth = 1;
      var cr = 11;
      ctx.beginPath();
      ctx.moveTo(gz.x - cr - 4, gz.y); ctx.lineTo(gz.x - 4, gz.y);
      ctx.moveTo(gz.x + 4, gz.y); ctx.lineTo(gz.x + cr + 4, gz.y);
      ctx.moveTo(gz.x, gz.y - cr - 4); ctx.lineTo(gz.x, gz.y - 4);
      ctx.moveTo(gz.x, gz.y + 4); ctx.lineTo(gz.x, gz.y + cr + 4);
      ctx.stroke();
      ctx.restore();
    },
    _drawLabels: function (ctx, labels, W, H, gz) {
      var pad = 8;
      // narrow maps (phones) drop the sub-line and shrink the boxes so six callouts still fit
      var compact = W < 560;
      var f1 = compact ? '600 10px "Barlow Condensed", "Arial Narrow", sans-serif' : '600 12px "Barlow Condensed", "Arial Narrow", sans-serif';
      var f2 = compact ? '8px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif' : '9px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
      var boxH = compact ? 18 : 31, gapX = compact ? 5 : 6, gapY = compact ? 4 : 5, off = compact ? 8 : 12;
      var i, j;

      // 1. measure every label box first
      for (i = 0; i < labels.length; i++) {
        var l = labels[i];
        ctx.font = f1; var w1 = ctx.measureText(l.title).width;
        ctx.font = f2; var w2 = compact ? 0 : ctx.measureText(l.sub).width;
        l.bw = Math.ceil(Math.max(w1, w2)) + (compact ? 11 : 16);
        l.bh = boxH;
      }

      // keep callouts clear of the GZ reticle/tag and of DOM overlays on the map
      var gzZone = compact ? { x: gz.x - 40, y: gz.y - 38, w: 80, h: 102 } : { x: gz.x - 46, y: gz.y - 40, w: 92, h: 106 };
      var zones = [gzZone];
      if (this._canvas) {
        var cr = this._canvas.getBoundingClientRect();
        var overlays = ['targetCard', 'mapTools', 'detonateDock', 'aftermathBadge', 'shockHud'];
        for (var oi = 0; oi < overlays.length; oi++) {
          var oe = document.getElementById(overlays[oi]);
          if (!oe || !oe.getClientRects().length) continue;
          var or = oe.getBoundingClientRect();
          if (or.width < 1 || or.bottom <= cr.top || or.top >= cr.bottom || or.right <= cr.left || or.left >= cr.right) continue;
          zones.push({ x: or.left - cr.left - 6, y: or.top - cr.top - 6, w: or.width + 12, h: or.height + 12 });
        }
        var sf = document.querySelector('#mapSearch .search-field');
        if (sf) {
          var sr = sf.getBoundingClientRect();
          if (sr.width > 0 && sr.bottom > cr.top && sr.top < cr.bottom && sr.right > cr.left && sr.left < cr.right) {
            zones.push({ x: sr.left - cr.left - 6, y: sr.top - cr.top - 6, w: sr.width + 12, h: sr.height + 12 });
          }
        }
      }
      var placed = [];
      function collides(x, y, bw, bh) {
        if (x < pad || y < pad || x + bw > W - pad || y + bh > H - pad) return true;
        for (var z = 0; z < zones.length; z++) {
          var q = zones[z];
          if (x < q.x + q.w && x + bw > q.x && y < q.y + q.h && y + bh > q.y) return true;
        }
        for (var k = 0; k < placed.length; k++) {
          var p = placed[k];
          if (x < p.x + p.w + gapX && x + bw + gapX > p.x && y < p.y + p.h + gapY && y + bh + gapY > p.y) return true;
        }
        return false;
      }
      function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

      // 2. preferred position: radially outside the ring edge, box on the chosen side
      for (i = 0; i < labels.length; i++) {
        var lb = labels[i];
        var ax = lb.anchor.x, ay = lb.anchor.y, bw = lb.bw, bh = lb.bh;
        var side = lb.side || (ax > gz.x ? 1 : -1);
        var x0, y0;
        if (lb.ang != null) {
          var rr = Math.max(lb.rPx, compact ? 40 : 46);
          var ox = gz.x + Math.cos(lb.ang) * rr;
          var oy = gz.y + Math.sin(lb.ang) * rr;
          x0 = side > 0 ? ox + off : ox - off - bw;
          y0 = oy - bh / 2;
        } else {
          x0 = side > 0 ? ax + off : ax - bw - off;
          y0 = ay - bh / 2;
        }
        x0 = clamp(x0, pad, Math.max(pad, W - pad - bw));
        y0 = clamp(y0, pad, Math.max(pad, H - pad - bh));

        // 3. search nearby offsets (vertical first, then flipped side) for a free slot
        var best = null, bestScore = 1e9;
        var stepY = compact ? 12 : 16;
        var dys = [0, -stepY, stepY, -2 * stepY, 2 * stepY, -3 * stepY, 3 * stepY, -4 * stepY, 4 * stepY, -5 * stepY, 5 * stepY, -6 * stepY, 6 * stepY];
        var flips = [0, side * (bw + off * 2)];
        for (var fi = 0; fi < flips.length && !best; fi++) {
          for (var di = 0; di < dys.length; di++) {
            var cx = clamp(x0 + flips[fi], pad, Math.max(pad, W - pad - bw));
            var cy = clamp(y0 + dys[di], pad, Math.max(pad, H - pad - bh));
            if (!collides(cx, cy, bw, bh)) { best = { x: cx, y: cy }; break; }
          }
        }
        if (!best) {
          // fallback: slide downward from the clamped position until a gap opens
          var fx = x0, fy = y0, guard = 0;
          while (collides(fx, fy, bw, bh) && guard < 30) {
            fy += 10; guard++;
            if (fy + bh > H - pad) { fy = pad + (guard % 5) * 12; fx = clamp(fx + 18, pad, W - pad - bw); }
          }
          best = { x: fx, y: fy };
        }
        lb.x = best.x; lb.y = best.y; lb.side = side;
        placed.push({ x: best.x, y: best.y, w: bw, h: bh });
      }

      // 4. paint
      ctx.save();
      ctx.textBaseline = 'top';
      for (i = 0; i < labels.length; i++) {
        var l = labels[i];
        var ax = l.anchor.x, ay = l.anchor.y;
        var x = l.x, y = l.y, bw = l.bw, bh = l.bh, side = l.side;
        var a = l.alpha == null ? 1 : l.alpha;

        // leader: anchor → elbow → box edge
        var lx = side > 0 ? x : x + bw;
        var ly = y + bh / 2;
        ctx.globalAlpha = a * 0.62;
        ctx.strokeStyle = l.color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + side * 7, ly); ctx.lineTo(lx, ly); ctx.stroke();

        // anchor tick
        ctx.globalAlpha = a;
        ctx.fillStyle = l.color;
        ctx.beginPath(); ctx.arc(ax, ay, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(6,9,7,0.85)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(ax, ay, 3.6, 0, Math.PI * 2); ctx.stroke();

        // box
        ctx.fillStyle = 'rgba(6, 9, 7, 0.84)';
        ctx.fillRect(x, y, bw, bh);
        ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 1;
        ctx.strokeRect(x + .5, y + .5, bw - 1, bh - 1);
        ctx.fillStyle = l.color;
        ctx.fillRect(x, y, 2, bh);
        ctx.fillStyle = l.text || l.color;
        ctx.font = f1;
        ctx.fillText(l.title, x + (compact ? 6 : 8), y + (compact ? 3 : 4));
        if (!compact) {
          ctx.fillStyle = 'rgba(190, 198, 188, 0.82)';
          ctx.font = f2;
          ctx.fillText(l.sub, x + 8, y + 17);
        }
      }
      ctx.restore();
    }
  });

  /* ─────────────────────────── marker ─────────────────────────── */
  function makeMarker(lat, lon) {
    var html = '' +
      '<div class="gz-marker" id="gzMarker">' +
        '<div class="gz-ring"></div><div class="gz-ring r2"></div><div class="gz-ring r3"></div>' +
        '<div class="gz-core"></div>' +
        '<div class="gz-tag">GZ-01 · 爆心</div>' +
      '</div>';
    var icon = L.divIcon({ className: 'gz-wrap', html: html, iconSize: [76, 76], iconAnchor: [38, 38] });
    var m = L.marker([lat, lon], { icon: icon, draggable: true, keyboard: false, zIndexOffset: 1200, autoPan: true });
    m.on('click', function (e) { L.DomEvent.stopPropagation(e); });
    m.on('dragstart', function () {
      map.dragging.disable();
      if (callbacks.onMarkerDragStart) callbacks.onMarkerDragStart();
    });
    m.on('drag', function (e) {
      var ll = e.target.getLatLng();
      if (callbacks.onMarkerDrag) callbacks.onMarkerDrag(ll.lat, ll.lng, false);
    });
    m.on('dragend', function (e) {
      map.dragging.enable();
      var ll = e.target.getLatLng();
      if (callbacks.onMarkerDrag) callbacks.onMarkerDrag(ll.lat, ll.lng, true);
    });
    return m;
  }

  /* ─────────────────────────── tiles / offline fallback ─────────────────────────── */
  function onTileError() {
    if (tileState.offline) return;
    tileState.errors++;
    if (tileState.errors >= 3) activateOffline();
  }
  function onTileLoad() { tileState.loaded++; }
  /* If tile requests neither load nor fail (captive portal, black-holed host, dead
     proxy), no tileerror ever fires — so fall back once nothing has arrived in time. */
  function armTileWatchdog() {
    if (tileState.watchdog) clearTimeout(tileState.watchdog);
    tileState.watchdog = setTimeout(function () {
      tileState.watchdog = 0;
      if (!tileState.offline && tileState.loaded === 0) activateOffline();
    }, tileState.watchMs);
  }
  function buildBaseLayer(mode) {
    var isTac = mode === 'tac';
    var layer = L.tileLayer(BASE_URLS[mode], {
      pane: 'base', minZoom: 2, maxZoom: 18, maxNativeZoom: isTac ? 16 : 19,
      detectRetina: false, crossOrigin: false, keepBuffer: 3, updateWhenIdle: false
    });
    layer.on('tileerror', onTileError);
    layer.on('tileload', onTileLoad);
    return layer;
  }
  function buildLabelLayer() {
    var layer = L.tileLayer(LABEL_URL, { pane: 'labels', minZoom: 2, maxZoom: 18, maxNativeZoom: 18, keepBuffer: 3 });
    layer.on('tileerror', function () { /* label failures are non-fatal */ });
    return layer;
  }
  function activateOffline() {
    if (tileState.offline) return;
    tileState.offline = true;
    if (tileState.watchdog) { clearTimeout(tileState.watchdog); tileState.watchdog = 0; }
    if (tileState.base) { map.removeLayer(tileState.base); tileState.base = null; }
    if (tileState.labels) { map.removeLayer(tileState.labels); tileState.labels = null; }
    if (window.NE_WORLD_LAND) {
      L.geoJSON(window.NE_WORLD_LAND, {
        pane: 'fallback', interactive: false,
        style: function () { return { color: '#34443a', weight: 0.8, fillColor: '#111a15', fillOpacity: 0.92 }; }
      }).addTo(map);
    }
    if (!tileState.offlineNote) {
      var note = L.DomUtil.create('div', 'map-offline-note', document.getElementById('mapWrap'));
      note.textContent = 'OFFLINE FALLBACK · 底图瓦片不可用，已切换离线矢量轮廓';
      tileState.offlineNote = note;
    }
  }
  function setBasemap(mode) {
    if (mode !== 'sat' && mode !== 'tac') mode = 'sat';
    currentBase = mode;
    document.body.setAttribute('data-basemap', mode);
    if (tileState.offline) return;
    // genuinely offline at startup: skip tile requests entirely (no console noise)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { activateOffline(); return; }
    if (tileState.base) map.removeLayer(tileState.base);
    if (tileState.labels) map.removeLayer(tileState.labels);
    tileState.errors = 0; tileState.loaded = 0;
    tileState.base = buildBaseLayer(mode);
    tileState.labels = buildLabelLayer();
    tileState.base.addTo(map);
    tileState.labels.addTo(map);
    tileState.base.bringToBack();
    armTileWatchdog();
  }

  /* ─────────────────────────── public API ─────────────────────────── */
  function init(opts) {
    callbacks = opts || {};
    map = L.map('map', {
      zoomControl: false,
      attributionControl: false,
      doubleClickZoom: false,
      minZoom: 3,
      maxZoom: 18,
      zoomSnap: 0.25,
      zoomDelta: 0.75,
      wheelPxPerZoomLevel: 110,
      worldCopyJump: true,
      preferCanvas: false,
      fadeAnimation: true,
      markerZoomAnimation: true
    });
    map.createPane('base'); map.getPane('base').style.zIndex = 210;
    map.createPane('labels'); map.getPane('labels').style.zIndex = 250;
    map.createPane('fallback'); map.getPane('fallback').style.zIndex = 220;

    map.setView([0, -160], 6);
    setBasemap('sat');
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('offline', function () { activateOffline(); });
    }

    effectsLayer = new EffectsLayer();
    effectsLayer.addTo(map);

    marker = makeMarker(0, -160);
    marker.addTo(map);

    map.on('click', function (e) {
      if (callbacks.onMapClick) callbacks.onMapClick(e.latlng.lat, e.latlng.lng);
    });
    map.on('mousemove', function (e) {
      if (callbacks.onCursor) callbacks.onCursor(e.latlng);
    });
    map.on('mouseout', function () {
      if (callbacks.onCursor) callbacks.onCursor(null);
    });
    map.on('zoomstart', function () {
      if (callbacks.onUserZoom) callbacks.onUserZoom();
    });

    return map;
  }

  function setTarget(lat, lon, opts) {
    opts = opts || {};
    if (marker) marker.setLatLng([lat, lon]);
    if (effectsLayer) effectsLayer.setGz(lat, lon);
    if (opts.center) map.panTo([lat, lon], { animate: opts.animate !== false, duration: .45 });
  }
  function update(eff, layers, phase) {
    if (effectsLayer) effectsLayer.setData(eff, layers, phase);
  }
  function setGz(lat, lon) {
    if (effectsLayer) effectsLayer.setGz(lat, lon);
  }
  function setPhase(phase) {
    if (marker) {
      var el = marker.getElement();
      if (el) { var inner = el.querySelector('.gz-marker'); if (inner) inner.classList.toggle('is-hot', phase === 'aftermath'); }
    }
    if (effectsLayer) effectsLayer.setPhase(phase);
  }
  function setHover(layer) { if (effectsLayer) effectsLayer.setHover(layer); }
  function fit(eff, animate) {
    if (!eff || !map) return;
    var lat = eff.lat, lon = eff.lon;
    var pts = [];
    var R = Math.max(eff.outerRadiusKm * 1.14, 0.08);
    if (eff.compare) {
      R = Math.max(R, Math.max(eff.compare.r1Km, eff.compare.thermal3Km, eff.compare.r5Km, 0.05) * 1.14);
    }
    var dirs = [0, 90, 180, 270];
    for (var i = 0; i < dirs.length; i++) {
      var p = P.destPoint(lat, lon, dirs[i], R);
      pts.push([p.lat, p.lon]);
    }
    if (eff.plume && eff.plume.exists) {
      var tail = P.destPoint(lat, lon, eff.plume.windTo, eff.plume.L100Km * 1.04);
      pts.push([tail.lat, tail.lon]);
      var sideA = P.destPoint(lat, lon, eff.plume.windTo + 90, eff.plume.halfW100Km * 1.25);
      var sideB = P.destPoint(lat, lon, eff.plume.windTo - 90, eff.plume.halfW100Km * 1.25);
      pts.push([sideA.lat, sideA.lon], [sideB.lat, sideB.lon]);
    }
    var bounds = L.latLngBounds(pts);
    var wide = window.innerWidth <= 900;
    map.fitBounds(bounds, {
      paddingTopLeft: wide ? [34, 70] : [64, 84],
      paddingBottomRight: wide ? [34, 92] : [78, 116],
      animate: animate !== false,
      duration: 0.72,
      maxZoom: 16
    });
  }
  function zoomIn() { if (map) map.zoomIn(0.75); }
  function zoomOut() { if (map) map.zoomOut(0.75); }
  function invalidate() { if (map) { map.invalidateSize(); if (effectsLayer) effectsLayer._reset(); } }
  function setOfflineNote() {}
  function getMap() { return map; }

  NE.mapView = {
    init: init,
    setTarget: setTarget,
    setGz: setGz,
    update: update,
    setPhase: setPhase,
    setHover: setHover,
    fit: fit,
    setBasemap: setBasemap,
    zoomIn: zoomIn,
    zoomOut: zoomOut,
    invalidate: invalidate,
    getMap: getMap,
    isOffline: function () { return tileState.offline; }
  };
})();
